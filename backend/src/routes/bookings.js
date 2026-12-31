import { Router } from "express";
import { z } from "zod";
import db from "../db/knex.js";
import { AppError, asyncHandler, toMinor } from "../utils/helpers.js";
import { dateStr, timeStr } from "../utils/validation.js";
import { getBookings, presentBooking } from "../services/tripData.js";

const router = Router({ mergeParams: true });

export const BOOKING_KINDS = ["flight", "train", "bus", "stay", "activity", "other"];

const base = z.object({
  kind: z.enum(BOOKING_KINDS).optional(),
  title: z.string().trim().min(1).max(150),
  provider: z.string().trim().max(100).optional(),
  reference: z.string().trim().max(60).optional(),
  fromPlace: z.string().trim().max(100).optional(),
  toPlace: z.string().trim().max(100).optional(),
  startDate: dateStr.optional(),
  startTime: timeStr.optional(),
  endDate: dateStr.optional(),
  amount: z.number().min(0).max(100_000_000).optional(),
  notes: z.string().max(2000).optional(),
});

const columns = (b) => ({
  ...(b.kind !== undefined && { kind: b.kind }),
  ...(b.title !== undefined && { title: b.title }),
  ...(b.provider !== undefined && { provider: b.provider || null }),
  ...(b.reference !== undefined && { reference: b.reference || null }),
  ...(b.fromPlace !== undefined && { from_place: b.fromPlace || null }),
  ...(b.toPlace !== undefined && { to_place: b.toPlace || null }),
  ...(b.startDate !== undefined && { start_date: b.startDate }),
  ...(b.startTime !== undefined && { start_time: b.startTime }),
  ...(b.endDate !== undefined && { end_date: b.endDate }),
  ...(b.amount !== undefined && { amount_minor: toMinor(b.amount) }),
  ...(b.notes !== undefined && { notes: b.notes || null }),
});

function assertDates(b) {
  if (b.startDate && b.endDate && b.endDate < b.startDate) throw new AppError(400, "End date must be on or after the start date");
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ bookings: await getBookings(req.trip.id) });
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const body = base.extend({ kind: z.enum(BOOKING_KINDS).default("other") }).parse(req.body);
    assertDates(body);
    const [row] = await db("bookings").insert({ trip_id: req.trip.id, created_by: req.user.id, ...columns(body) }).returning("id");
    const id = typeof row === "object" ? row.id : row;
    res.status(201).json({ booking: presentBooking(await db("bookings").where({ id }).first()) });
  })
);

router.patch(
  "/:bookingId",
  asyncHandler(async (req, res) => {
    const body = base.partial().parse(req.body);
    const current = await db("bookings").where({ id: req.params.bookingId, trip_id: req.trip.id }).first();
    if (!current) throw new AppError(404, "Booking not found");
    const merged = { startDate: body.startDate ?? (current.start_date ? String(current.start_date).slice(0, 10) : undefined), endDate: body.endDate ?? (current.end_date ? String(current.end_date).slice(0, 10) : undefined) };
    assertDates(merged);
    const update = columns(body);
    if (Object.keys(update).length) await db("bookings").where({ id: current.id }).update(update);
    res.json({ booking: presentBooking(await db("bookings").where({ id: current.id }).first()) });
  })
);

router.delete(
  "/:bookingId",
  asyncHandler(async (req, res) => {
    const current = await db("bookings").where({ id: req.params.bookingId, trip_id: req.trip.id }).first();
    if (!current) throw new AppError(404, "Booking not found");
    if (current.created_by !== req.user.id && req.membership.role !== "owner") {
      throw new AppError(403, "Only the person who added it or the trip owner can delete this booking");
    }
    await db("bookings").where({ id: current.id }).del();
    res.status(204).end();
  })
);

export default router;

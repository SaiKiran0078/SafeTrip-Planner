import { Router } from "express";
import { z } from "zod";
import db from "../db/knex.js";
import { requireAuth, requireTripMember, requireTripOwner } from "../middleware/auth.js";
import { AppError, asyncHandler, newInviteCode, toDateString, toMinor } from "../utils/helpers.js";
import { CATEGORY_KEYS } from "../data/categories.js";
import { dateStr, styleEnum, timeStr } from "../utils/validation.js";
import { getBookings, getExpenseSummary, getItinerary, getMembers, presentTrip } from "../services/tripData.js";
import itineraryRouter from "./itinerary.js";
import expensesRouter from "./expenses.js";
import packingRouter from "./packing.js";
import documentsRouter from "./documents.js";
import { removeUploads } from "../services/files.js";
import bookingsRouter from "./bookings.js";
import savedRouter from "./saved.js";
import safetyRouter from "./safety.js";
import boardRouter from "./board.js";
import { weatherRouter } from "./weather.js";

const router = Router();
router.use(requireAuth);

const tripBase = z.object({
  title: z.string().trim().min(2).max(150),
  destination: z.string().trim().min(2).max(150),
  destLat: z.number().min(-90).max(90).optional(),
  destLng: z.number().min(-180).max(180).optional(),
  startDate: dateStr,
  endDate: dateStr,
  // No .default() here: this object is also the base of the PATCH schema, and Zod 4 applies defaults inside .partial().
  currency: z.string().length(3).toUpperCase().optional(),
  budget: z.number().min(0).max(100_000_000).optional(),
  origin: z.string().trim().max(150).optional(),
  originLat: z.number().min(-90).max(90).optional(),
  originLng: z.number().min(-180).max(180).optional(),
  travellers: z.number().int().min(1).max(100).optional(),
  travelStyle: styleEnum.optional(),
  countryCode: z.string().length(2).toUpperCase().optional(),
  interests: z.array(z.string().trim().min(1).max(30)).max(20).optional(),
});
const dateOrder = (v) => v.endDate >= v.startDate;
const withDefaults = { currency: z.string().length(3).toUpperCase().default("INR"), budget: z.number().min(0).max(100_000_000).default(0) };
const createTripSchema = tripBase.extend(withDefaults).refine(dateOrder, { message: "endDate must be on/after startDate", path: ["endDate"] });
const updateTripSchema = tripBase.partial();

const planItem = z.object({
  day: dateStr,
  title: z.string().trim().min(1).max(150),
  notes: z.string().max(2000).optional(),
  startTime: timeStr.optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  category: z.enum([...CATEGORY_KEYS, "meal", "custom"]).optional(),
  costEstimate: z.number().min(0).max(1_000_000).optional(),
  address: z.string().max(250).optional(),
  placeRef: z.string().max(100).optional(),
  durationMin: z.number().int().min(0).max(1440).optional(),
});
const fromPlanSchema = tripBase.extend({ ...withDefaults, items: z.array(planItem).max(250) }).refine(dateOrder, { message: "endDate must be on/after startDate", path: ["endDate"] });

const tripColumns = (b) => ({
  ...(b.title !== undefined && { title: b.title }),
  ...(b.destination !== undefined && { destination: b.destination }),
  ...(b.destLat !== undefined && { dest_lat: b.destLat }),
  ...(b.destLng !== undefined && { dest_lng: b.destLng }),
  ...(b.startDate !== undefined && { start_date: b.startDate }),
  ...(b.endDate !== undefined && { end_date: b.endDate }),
  ...(b.currency !== undefined && { currency: b.currency }),
  ...(b.budget !== undefined && { budget_minor: toMinor(b.budget) }),
  ...(b.origin !== undefined && { origin: b.origin || null }),
  ...(b.originLat !== undefined && { origin_lat: b.originLat }),
  ...(b.originLng !== undefined && { origin_lng: b.originLng }),
  ...(b.travellers !== undefined && { travellers: b.travellers }),
  ...(b.travelStyle !== undefined && { travel_style: b.travelStyle }),
  ...(b.countryCode !== undefined && { country_code: b.countryCode }),
  ...(b.interests !== undefined && { interests: b.interests.join(",").slice(0, 255) }),
});

async function insertTrip(trx, userId, body) {
  const [row] = await trx("trips")
    .insert({ ...tripColumns(body), invite_code: newInviteCode(), owner_id: userId })
    .returning("id");
  const id = typeof row === "object" ? row.id : row;
  await trx("trip_members").insert({ trip_id: id, user_id: userId, role: "owner" });
  return id;
}

// ---- List & create -------------------------------------------------------
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const trips = await db("trips as t")
      .join("trip_members as m", "m.trip_id", "t.id")
      .where("m.user_id", req.user.id)
      .select("t.*", "m.role")
      .orderBy("t.start_date", "asc");
    res.json({ trips: trips.map((t) => ({ ...presentTrip(t), role: t.role })) });
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const body = createTripSchema.parse(req.body);
    const tripId = await db.transaction((trx) => insertTrip(trx, req.user.id, body));
    const trip = await db("trips").where({ id: tripId }).first();
    res.status(201).json({ trip: presentTrip(trip), inviteCode: trip.invite_code });
  })
);

/** Create a trip together with its generated itinerary in one transaction (all or nothing). */
router.post(
  "/from-plan",
  asyncHandler(async (req, res) => {
    const { items, ...body } = fromPlanSchema.parse(req.body);
    if (items.some((i) => i.day < body.startDate || i.day > body.endDate)) throw new AppError(400, "Every planned day must fall within the trip dates");
    const tripId = await db.transaction(async (trx) => {
      const id = await insertTrip(trx, req.user.id, body);
      const positions = new Map();
      const rows = items.map((i) => {
        const position = positions.get(i.day) ?? 0;
        positions.set(i.day, position + 1);
        return {
          trip_id: id, day: i.day, title: i.title, notes: i.notes ?? null, start_time: i.startTime ?? null,
          lat: i.lat ?? null, lng: i.lng ?? null, position, category: i.category ?? null,
          cost_minor: i.costEstimate != null ? toMinor(i.costEstimate) : null, address: i.address ?? null,
          place_ref: i.placeRef ?? null, duration_min: i.durationMin ?? null,
        };
      });
      for (let k = 0; k < rows.length; k += 50) await trx("itinerary_items").insert(rows.slice(k, k + 50));
      return id;
    });
    const trip = await db("trips").where({ id: tripId }).first();
    res.status(201).json({ trip: presentTrip(trip), inviteCode: trip.invite_code, itemCount: items.length });
  })
);

// ---- Join with an invite code (must be declared before /:tripId) ---------
router.post(
  "/join",
  asyncHandler(async (req, res) => {
    const { inviteCode } = z.object({ inviteCode: z.string().trim().min(4).max(12) }).parse(req.body);
    const trip = await db("trips").where({ invite_code: inviteCode }).first();
    if (!trip) throw new AppError(404, "Invalid invite code");
    const exists = await db("trip_members").where({ trip_id: trip.id, user_id: req.user.id }).first();
    if (!exists) await db("trip_members").insert({ trip_id: trip.id, user_id: req.user.id, role: "member" });
    res.status(exists ? 200 : 201).json({ trip: presentTrip(trip) });
  })
);

// ---- Single trip -----------------------------------------------------------
router.get(
  "/:tripId",
  requireTripMember,
  asyncHandler(async (req, res) => {
    const members = await getMembers(req.trip.id);
    res.json({
      trip: presentTrip(req.trip),
      role: req.membership.role,
      members,
      // Only the owner sees the invite code to share.
      inviteCode: req.membership.role === "owner" ? req.trip.invite_code : undefined,
    });
  })
);

router.patch(
  "/:tripId",
  requireTripMember,
  requireTripOwner,
  asyncHandler(async (req, res) => {
    const body = updateTripSchema.parse(req.body);
    const merged = { ...presentTrip(req.trip), ...body };
    if (!dateOrder(merged)) throw new AppError(400, "endDate must be on/after startDate");

    if (body.startDate !== undefined || body.endDate !== undefined) {
      const outside = await db("itinerary_items")
        .where({ trip_id: req.trip.id })
        .andWhere((q) => q.where("day", "<", merged.startDate).orWhere("day", ">", merged.endDate))
        .count({ n: "id" })
        .first();
      if (Number(outside.n) > 0) {
        throw new AppError(409, `${outside.n} planned ${Number(outside.n) === 1 ? "stop falls" : "stops fall"} outside the new dates. Move or delete them first.`);
      }
    }

    const update = tripColumns(body);
    if (Object.keys(update).length) await db("trips").where({ id: req.trip.id }).update(update);

    const trip = await db("trips").where({ id: req.trip.id }).first();
    res.json({ trip: presentTrip(trip) });
  })
);

router.delete(
  "/:tripId",
  requireTripMember,
  requireTripOwner,
  asyncHandler(async (req, res) => {
    const files = await db("documents").where({ trip_id: req.trip.id }).select("stored_name");
    await db("trips").where({ id: req.trip.id }).del();
    removeUploads(files);
    res.status(204).end();
  })
);

/** A fresh invite code: the old code and any old invite link stop working. */
router.post(
  "/:tripId/invite-code",
  requireTripMember,
  requireTripOwner,
  asyncHandler(async (req, res) => {
    const inviteCode = newInviteCode();
    await db("trips").where({ id: req.trip.id }).update({ invite_code: inviteCode });
    res.json({ inviteCode });
  })
);

// ---- Members ----------------------------------------------------------------
router.post(
  "/:tripId/members",
  requireTripMember,
  requireTripOwner,
  asyncHandler(async (req, res) => {
    const { email } = z.object({ email: z.string().trim().toLowerCase().email() }).parse(req.body);
    const user = await db("users").where({ email }).first();
    if (!user) throw new AppError(404, "No registered user with that email");
    const exists = await db("trip_members").where({ trip_id: req.trip.id, user_id: user.id }).first();
    if (exists) throw new AppError(409, "Already a member");
    await db("trip_members").insert({ trip_id: req.trip.id, user_id: user.id, role: "member" });
    res.status(201).json({ members: await getMembers(req.trip.id) });
  })
);

router.delete(
  "/:tripId/members/:userId",
  requireTripMember,
  asyncHandler(async (req, res) => {
    const userId = Number(req.params.userId);
    const isSelf = userId === req.user.id;
    if (!isSelf && req.membership.role !== "owner") throw new AppError(403, "Only the owner can remove others");
    if (userId === req.trip.owner_id) throw new AppError(400, "The owner cannot leave; delete the trip instead");
    const paidExpense = await db("expenses").where({ trip_id: req.trip.id, paid_by: userId }).first();
    const splitExpense = await db("expense_splits as s")
      .join("expenses as e", "e.id", "s.expense_id")
      .where({ "e.trip_id": req.trip.id, "s.user_id": userId }).first("s.id");
    if (paidExpense || splitExpense) {
      throw new AppError(409, "Member has expense history and cannot be removed without first settling or editing expenses");
    }
    await db.transaction(async (trx) => {
      await trx("trip_members").where({ trip_id: req.trip.id, user_id: userId }).del();
      // Someone who was removed must not be able to walk back in with the code they already have.
      if (!isSelf) await trx("trips").where({ id: req.trip.id }).update({ invite_code: newInviteCode() });
    });
    res.status(204).end();
  })
);

// ---- Offline-friendly summary (everything in one payload) ------------------
router.get(
  "/:tripId/summary",
  requireTripMember,
  asyncHandler(async (req, res) => {
    const [members, itinerary, expenses, packing, bookings] = await Promise.all([
      getMembers(req.trip.id),
      getItinerary(req.trip.id),
      getExpenseSummary(req.trip),
      db("packing_items").where({ trip_id: req.trip.id }).orderBy("id"),
      getBookings(req.trip.id),
    ]);
    res.set("Cache-Control", "no-store");
    res.json({
      trip: presentTrip(req.trip),
      role: req.membership.role,
      members,
      itinerary,
      expenses,
      bookings,
      packing: packing.map((p) => ({ id: p.id, label: p.label, category: p.category, checked: !!p.checked })),
      generatedAt: new Date().toISOString(),
    });
  })
);

// ---- Nested resources --------------------------------------------------------
router.use("/:tripId/itinerary", requireTripMember, itineraryRouter);
router.use("/:tripId/expenses", requireTripMember, expensesRouter);
router.use("/:tripId/packing", requireTripMember, packingRouter);
router.use("/:tripId/documents", requireTripMember, documentsRouter);
router.use("/:tripId/weather", requireTripMember, weatherRouter);
router.use("/:tripId/bookings", requireTripMember, bookingsRouter);
router.use("/:tripId/saved", requireTripMember, savedRouter);
router.use("/:tripId/safety", requireTripMember, safetyRouter);
router.use("/:tripId/board", requireTripMember, boardRouter);

export default router;

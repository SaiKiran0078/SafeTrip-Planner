import { Router } from "express";
import { z } from "zod";
import db from "../db/knex.js";
import { CATEGORY_KEYS } from "../data/categories.js";
import { AppError, asyncHandler, toMinor } from "../utils/helpers.js";
import { presentSaved } from "../services/tripData.js";

/** Shared shortlist of ideas for a trip: anyone in the group can save a place, then drag it into a day later. */
const router = Router({ mergeParams: true });

const schema = z.object({
  name: z.string().trim().min(1).max(150),
  category: z.enum([...CATEGORY_KEYS, "custom"]).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  address: z.string().max(250).optional(),
  placeRef: z.string().max(100).optional(),
  costEstimate: z.number().min(0).max(1_000_000).optional(),
  durationMin: z.number().int().min(0).max(1440).optional(),
  note: z.string().max(1000).optional(),
});

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const rows = await db("saved_places").where({ trip_id: req.trip.id }).orderBy("id", "desc");
    res.json({ places: rows.map(presentSaved) });
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const b = schema.parse(req.body);
    if (b.placeRef) {
      const existing = await db("saved_places").where({ trip_id: req.trip.id, place_ref: b.placeRef }).first();
      if (existing) return res.status(200).json({ place: presentSaved(existing) });
    }
    const [row] = await db("saved_places")
      .insert({
        trip_id: req.trip.id,
        added_by: req.user.id,
        name: b.name,
        category: b.category ?? null,
        lat: b.lat ?? null,
        lng: b.lng ?? null,
        address: b.address ?? null,
        place_ref: b.placeRef ?? null,
        cost_minor: b.costEstimate != null ? toMinor(b.costEstimate) : null,
        duration_min: b.durationMin ?? null,
        note: b.note ?? null,
      })
      .returning("id");
    const id = typeof row === "object" ? row.id : row;
    res.status(201).json({ place: presentSaved(await db("saved_places").where({ id }).first()) });
  })
);

router.patch(
  "/:placeId",
  asyncHandler(async (req, res) => {
    const { note } = z.object({ note: z.string().max(1000) }).parse(req.body);
    const n = await db("saved_places").where({ id: req.params.placeId, trip_id: req.trip.id }).update({ note });
    if (!n) throw new AppError(404, "Saved place not found");
    res.json({ place: presentSaved(await db("saved_places").where({ id: req.params.placeId }).first()) });
  })
);

router.delete(
  "/:placeId",
  asyncHandler(async (req, res) => {
    const n = await db("saved_places").where({ id: req.params.placeId, trip_id: req.trip.id }).del();
    if (!n) throw new AppError(404, "Saved place not found");
    res.status(204).end();
  })
);

export default router;

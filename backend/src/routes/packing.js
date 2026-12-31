import { Router } from "express";
import { z } from "zod";
import db from "../db/knex.js";
import { AppError, asyncHandler, datesBetween, toDateString } from "../utils/helpers.js";
import { suggestPacking } from "../services/packing.js";

const router = Router({ mergeParams: true });

const present = (p) => ({ id: p.id, label: p.label, category: p.category, checked: !!p.checked });

const createSchema = z.object({
  label: z.string().trim().min(1).max(150),
  category: z.string().trim().min(1).max(30).default("general"),
});
const updateSchema = z.object({
  label: z.string().trim().min(1).max(150).optional(),
  category: z.string().trim().min(1).max(30).optional(),
  checked: z.boolean().optional(),
});

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const items = await db("packing_items").where({ trip_id: req.trip.id }).orderBy("id");
    res.json({ items: items.map(present) });
  })
);

/** Smart suggestions from trip length, forecast, interests and country (items already on the list are skipped). */
router.get(
  "/suggestions",
  asyncHandler(async (req, res) => {
    const { trip } = req;
    const start = toDateString(trip.start_date);
    const end = toDateString(trip.end_date);
    let forecast = [];
    try {
      if (trip.dest_lat != null && trip.dest_lng != null) {
        const all = await req.app.locals.weather.forecast(trip.dest_lat, trip.dest_lng);
        forecast = all.filter((d) => d.date >= start && d.date <= end);
        if (!forecast.length && typeof req.app.locals.weather.archive === "function") {
          forecast = await req.app.locals.weather.archive(trip.dest_lat, trip.dest_lng, datesBetween(start, end, 14), 1);
        }
      }
    } catch {
      forecast = []; // suggestions still work without weather
    }
    const existing = new Set((await db("packing_items").where({ trip_id: trip.id }).pluck("label")).map((l) => l.toLowerCase()));
    const interests = trip.interests ? String(trip.interests).split(",") : [];
    const suggestions = suggestPacking({
      days: datesBetween(start, end).length,
      forecast,
      interests,
      countryCode: trip.country_code || "IN",
    }).filter((s) => !existing.has(s.label.toLowerCase()));
    res.json({ suggestions, basedOnWeather: forecast.length > 0 });
  })
);

router.post(
  "/bulk",
  asyncHandler(async (req, res) => {
    const { items } = z.object({ items: z.array(createSchema).min(1).max(60) }).parse(req.body);
    const existing = new Set((await db("packing_items").where({ trip_id: req.trip.id }).pluck("label")).map((l) => l.toLowerCase()));
    const fresh = items.filter((i) => !existing.has(i.label.toLowerCase()));
    if (fresh.length) await db("packing_items").insert(fresh.map((i) => ({ trip_id: req.trip.id, label: i.label, category: i.category })));
    const all = await db("packing_items").where({ trip_id: req.trip.id }).orderBy("id");
    res.status(201).json({ added: fresh.length, items: all.map(present) });
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const body = createSchema.parse(req.body);
    const [row] = await db("packing_items").insert({ trip_id: req.trip.id, ...body }).returning("id");
    const id = typeof row === "object" ? row.id : row;
    res.status(201).json({ item: present(await db("packing_items").where({ id }).first()) });
  })
);

router.patch(
  "/:itemId",
  asyncHandler(async (req, res) => {
    const body = updateSchema.parse(req.body);
    const item = await db("packing_items").where({ id: req.params.itemId, trip_id: req.trip.id }).first();
    if (!item) throw new AppError(404, "Item not found");
    if (Object.keys(body).length) await db("packing_items").where({ id: item.id }).update(body);
    res.json({ item: present(await db("packing_items").where({ id: item.id }).first()) });
  })
);

router.delete(
  "/:itemId",
  asyncHandler(async (req, res) => {
    const n = await db("packing_items").where({ id: req.params.itemId, trip_id: req.trip.id }).del();
    if (!n) throw new AppError(404, "Item not found");
    res.status(204).end();
  })
);

export default router;

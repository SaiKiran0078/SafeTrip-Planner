import { Router } from "express";
import { z } from "zod";
import db from "../db/knex.js";
import { CATEGORY_KEYS } from "../data/categories.js";
import { AppError, asyncHandler, isValidDateString, toDateString, toMinor } from "../utils/helpers.js";
import { getItinerary } from "../services/tripData.js";
import { orderByProximity } from "../services/planner.js";
import { timeStr } from "../utils/validation.js";

const router = Router({ mergeParams: true });

const itemSchema = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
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

function assertInsideTrip(trip, day) {
  if (!isValidDateString(day)) throw new AppError(400, "Use a real date in YYYY-MM-DD format");
  if (day < toDateString(trip.start_date) || day > toDateString(trip.end_date)) {
    throw new AppError(400, "Day must fall within the trip dates");
  }
}

const toColumns = (b) => ({
  ...(b.day !== undefined && { day: b.day }),
  ...(b.title !== undefined && { title: b.title }),
  ...(b.notes !== undefined && { notes: b.notes }),
  ...(b.startTime !== undefined && { start_time: b.startTime }),
  ...(b.lat !== undefined && { lat: b.lat }),
  ...(b.lng !== undefined && { lng: b.lng }),
  ...(b.category !== undefined && { category: b.category }),
  ...(b.costEstimate !== undefined && { cost_minor: toMinor(b.costEstimate) }),
  ...(b.address !== undefined && { address: b.address }),
  ...(b.placeRef !== undefined && { place_ref: b.placeRef }),
  ...(b.durationMin !== undefined && { duration_min: b.durationMin }),
});

const located = (i) => i.lat != null && i.lng != null;

router.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ days: await getItinerary(req.trip.id) });
  })
);

/** GET /route?day=YYYY-MM-DD – road legs between the located stops of one day, in visiting order. */
router.get(
  "/route",
  asyncHandler(async (req, res) => {
    const day = String(req.query.day || "");
    assertInsideTrip(req.trip, day);
    const items = (await db("itinerary_items").where({ trip_id: req.trip.id, day }).orderBy([{ column: "position" }, { column: "id" }])).filter(located).slice(0, 25);
    if (items.length < 2) return res.json({ day, itemIds: items.map((i) => i.id), distanceKm: 0, durationMin: 0, legs: [], geometry: items.map((i) => [i.lat, i.lng]), estimated: true, source: "none" });
    const result = await req.app.locals.routing.route(items.map((i) => ({ lat: i.lat, lng: i.lng })));
    res.json({ day, itemIds: items.map((i) => i.id), ...result });
  })
);

/** PUT /order { days: { "YYYY-MM-DD": [itemId, ...] } } – reorder stops and/or move them between days. */
router.put(
  "/order",
  asyncHandler(async (req, res) => {
    const { days } = z.object({ days: z.record(z.string(), z.array(z.number().int()).max(100)) }).parse(req.body);
    const entries = Object.entries(days);
    entries.forEach(([day]) => assertInsideTrip(req.trip, day));
    const ids = entries.flatMap(([, list]) => list);
    if (new Set(ids).size !== ids.length) throw new AppError(400, "An itinerary item appears more than once");
    const owned = ids.length ? await db("itinerary_items").where({ trip_id: req.trip.id }).whereIn("id", ids).pluck("id") : [];
    if (owned.length !== ids.length) throw new AppError(404, "Itinerary item not found");
    await db.transaction(async (trx) => {
      for (const [day, list] of entries) {
        for (const [position, id] of list.entries()) {
          await trx("itinerary_items").where({ id, trip_id: req.trip.id }).update({ day, position });
        }
      }
    });
    res.json({ days: await getItinerary(req.trip.id) });
  })
);

/** POST /optimise { day } – nearest-neighbour reorder of the located stops; unlocated stops keep their slots. */
router.post(
  "/optimise",
  asyncHandler(async (req, res) => {
    const { day, keepFirst } = z.object({ day: z.string(), keepFirst: z.boolean().default(true) }).parse(req.body);
    assertInsideTrip(req.trip, day);
    const items = await db("itinerary_items").where({ trip_id: req.trip.id, day }).orderBy([{ column: "position" }, { column: "id" }]);
    const spots = items.filter(located);
    if (spots.length < 3) throw new AppError(400, "Add at least three stops with map locations to optimise a day");
    const first = keepFirst ? spots[0] : null;
    const rest = keepFirst ? spots.slice(1) : spots;
    const tour = [...(first ? [first] : []), ...orderByProximity(rest.map((s) => ({ ...s, lng: s.lng })), first ? { lat: first.lat, lng: first.lng } : undefined)];
    const times = spots.map((s) => s.start_time);
    const queue = [...tour];
    const ordered = items.map((it) => (located(it) ? queue.shift() : it));
    await db.transaction(async (trx) => {
      let k = 0;
      for (const [position, it] of ordered.entries()) {
        const update = { position };
        if (located(it)) update.start_time = times[k++];
        await trx("itinerary_items").where({ id: it.id, trip_id: req.trip.id }).update(update);
      }
    });
    res.json({ days: await getItinerary(req.trip.id) });
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const body = itemSchema.parse(req.body);
    assertInsideTrip(req.trip, body.day);
    const { max } = await db("itinerary_items").where({ trip_id: req.trip.id, day: body.day }).max({ max: "position" }).first();
    const [row] = await db("itinerary_items")
      .insert({ trip_id: req.trip.id, position: (max ?? -1) + 1, notes: null, start_time: null, lat: null, lng: null, ...toColumns(body) })
      .returning("id");
    const id = typeof row === "object" ? row.id : row;
    res.status(201).json({ item: await db("itinerary_items").where({ id }).first() });
  })
);

router.patch(
  "/:itemId",
  asyncHandler(async (req, res) => {
    const body = itemSchema.partial().parse(req.body);
    if (body.day) assertInsideTrip(req.trip, body.day);
    const item = await db("itinerary_items").where({ id: req.params.itemId, trip_id: req.trip.id }).first();
    if (!item) throw new AppError(404, "Itinerary item not found");
    const update = toColumns(body);
    if (body.day && body.day !== toDateString(item.day)) {
      const { max } = await db("itinerary_items").where({ trip_id: req.trip.id, day: body.day }).max({ max: "position" }).first();
      update.position = (max ?? -1) + 1;
    }
    if (Object.keys(update).length) await db("itinerary_items").where({ id: item.id }).update(update);
    res.json({ item: await db("itinerary_items").where({ id: item.id }).first() });
  })
);

router.delete(
  "/:itemId",
  asyncHandler(async (req, res) => {
    const n = await db("itinerary_items").where({ id: req.params.itemId, trip_id: req.trip.id }).del();
    if (!n) throw new AppError(404, "Itinerary item not found");
    res.status(204).end();
  })
);

export default router;

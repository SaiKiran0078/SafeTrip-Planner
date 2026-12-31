import { Router } from "express";
import { z } from "zod";
import { CATEGORIES, CATEGORY_KEYS, DEFAULT_CATEGORIES, GROUPS, categoryCatalog } from "../data/categories.js";
import { AppError, asyncHandler } from "../utils/helpers.js";
import { numeric } from "../utils/validation.js";

/** Public-data discovery endpoints: places, landmarks, destination guide, photos and forecasts. */
export const discoverRouter = Router();

const geo = { lat: numeric(-90, 90), lng: numeric(-180, 180) };

function parseCategories({ categories, group }) {
  let list;
  if (categories) list = String(categories).split(",").map((s) => s.trim()).filter(Boolean);
  else if (group) {
    const groups = String(group).split(",").map((s) => s.trim());
    list = CATEGORY_KEYS.filter((k) => groups.includes(CATEGORIES[k].group));
  } else list = DEFAULT_CATEGORIES;
  const bad = list.filter((c) => !CATEGORY_KEYS.includes(c));
  if (bad.length) throw new AppError(400, `Unknown categories: ${bad.join(", ")}`);
  if (!list.length || list.length > 14) throw new AppError(400, "Choose between 1 and 14 categories");
  return list;
}

async function guarded(promise, message) {
  try {
    return await promise;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(502, message);
  }
}

discoverRouter.get("/categories", (_req, res) => res.json({ categories: categoryCatalog(), groups: GROUPS }));

discoverRouter.get(
  "/places",
  asyncHandler(async (req, res) => {
    const q = z.object({ ...geo, radius: numeric(1, 40).optional(), limit: numeric(5, 80).optional(), categories: z.string().max(300).optional(), group: z.string().max(100).optional() }).parse(req.query);
    const categories = parseCategories(q);
    const data = await guarded(
      req.app.locals.discovery.places({ lat: q.lat, lng: q.lng, radiusKm: q.radius ?? 12, categories, limitPerCategory: q.limit ?? 40 }),
      "The places service is busy right now. Please try again in a moment."
    );
    res.json(data);
  })
);

const coordinate = z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]);

/** POST /api/discover/along-route { line: [[lat,lng], ...], categories, bufferKm } -> places beside the drive, in order. */
discoverRouter.post(
  "/along-route",
  asyncHandler(async (req, res) => {
    const body = z.object({
      line: z.array(coordinate).min(2).max(1500),
      categories: z.array(z.enum(CATEGORY_KEYS)).min(1).max(4),
      bufferKm: z.number().min(0.5).max(10).default(3),
    }).parse(req.body);
    res.json(await guarded(req.app.locals.discovery.alongRoute(body), "The places service is busy right now. Please try again in a moment."));
  })
);

discoverRouter.get(
  "/landmarks",
  asyncHandler(async (req, res) => {
    const q = z.object({ ...geo, radius: numeric(1, 10).optional() }).parse(req.query);
    res.json(await guarded(req.app.locals.discovery.landmarks({ lat: q.lat, lng: q.lng, radiusKm: q.radius ?? 10 }), "Landmark lookup is unavailable right now."));
  })
);

discoverRouter.get(
  "/guide",
  asyncHandler(async (req, res) => {
    const q = z.object({ name: z.string().trim().min(2).max(100), admin: z.string().trim().max(100).optional(), country: z.string().trim().max(100).optional() }).parse(req.query);
    res.json(await guarded(req.app.locals.discovery.guide(q), "The destination guide is unavailable right now."));
  })
);

discoverRouter.get(
  "/photo",
  asyncHandler(async (req, res) => {
    const { q } = z.object({ q: z.string().trim().min(2).max(150) }).parse(req.query);
    try {
      const s = await req.app.locals.discovery.destinationSummary(q);
      res.set("Cache-Control", "private, max-age=86400");
      res.json({ image: s?.image ?? null, title: s?.title ?? null, url: s?.url ?? null });
    } catch {
      res.json({ image: null, title: null, url: null }); // photos are decoration: never fail the page
    }
  })
);

discoverRouter.get(
  "/info",
  asyncHandler(async (req, res) => {
    const { wikipedia } = z.object({ wikipedia: z.string().trim().min(3).max(200) }).parse(req.query);
    res.json(await guarded(req.app.locals.discovery.wikiInfo(wikipedia), "No Wikipedia summary available."));
  })
);

discoverRouter.get(
  "/forecast",
  asyncHandler(async (req, res) => {
    const q = z.object(geo).parse(req.query);
    const days = await guarded(req.app.locals.weather.forecast(q.lat, q.lng), "Weather service unavailable");
    res.json({ days: days.slice(0, 16) });
  })
);

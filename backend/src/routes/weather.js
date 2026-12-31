import { Router } from "express";
import { z } from "zod";
import db from "../db/knex.js";
import { AppError, asyncHandler, datesBetween, toDateString } from "../utils/helpers.js";
import { numeric } from "../utils/validation.js";

/** Place search: GET /api/geocode?q=Kondagattu (optional lat & lng rank nearby places higher) */
export function geocodeRouter(geocoder) {
  const router = Router();
  router.get(
    "/reverse",
    asyncHandler(async (req, res) => {
      const at = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) }).parse(req.query);
      let place = null;
      try { place = (await geocoder.reverse?.(at)) || null; } catch { /* a dropped pin works without a name */ }
      res.json({ place });
    })
  );
  router.get(
    "/",
    asyncHandler(async (req, res) => {
      const { q, lat, lng } = z.object({ q: z.string().trim().min(2).max(150), lat: numeric(-90, 90).optional(), lng: numeric(-180, 180).optional() }).parse(req.query);
      try {
        res.json({ results: await geocoder.search(q, lat != null && lng != null ? { lat, lng } : undefined) });
      } catch {
        throw new AppError(502, "Geocoding service unavailable");
      }
    })
  );
  return router;
}

/** Trip forecast: GET /api/trips/:tripId/weather (service injected via app.locals). */
export const weatherRouter = Router({ mergeParams: true });

weatherRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const weather = req.app.locals.weather;
    let { dest_lat: lat, dest_lng: lng } = req.trip;

    try {
      // No coordinates yet? Look them up once from the destination name and save them.
      if (lat == null || lng == null) {
        const [first] = await weather.geocode(req.trip.destination);
        if (!first) throw new AppError(404, "Could not locate the destination");
        lat = first.lat;
        lng = first.lng;
        await db("trips").where({ id: req.trip.id }).update({ dest_lat: lat, dest_lng: lng, ...(first.countryCode && !req.trip.country_code ? { country_code: first.countryCode.toUpperCase() } : {}) });
      }
      const all = await weather.forecast(lat, lng);
      const start = toDateString(req.trip.start_date);
      const end = toDateString(req.trip.end_date);
      const dates = datesBetween(start, end, 45);
      const byDate = new Map(all.filter((d) => d.date >= start && d.date <= end).map((d) => [d.date, { ...d, source: "forecast" }]));

      // Outside the 16-day forecast window: recorded weather for past trips, same dates last year for far-future trips.
      const missing = dates.filter((d) => !byDate.has(d));
      if (missing.length && typeof weather.archive === "function") {
        const windowStart = all[0]?.date;
        const past = windowStart ? missing.filter((d) => d < windowStart) : [];
        const future = windowStart ? missing.filter((d) => d >= windowStart) : missing;
        const results = await Promise.allSettled([weather.archive(lat, lng, past, 0), weather.archive(lat, lng, future, 1)]);
        for (const r of results) if (r.status === "fulfilled") for (const d of r.value) byDate.set(d.date, d);
      }

      const days = dates.map((d) => byDate.get(d)).filter(Boolean);
      const sources = new Set(days.map((d) => d.source));
      let note;
      if (!days.length) note = "No weather data is available for these dates yet.";
      else if (sources.has("last-year")) note = "Dates beyond the 16-day forecast show the weather recorded on the same dates last year. Treat it as a guide to typical conditions, not a forecast.";
      else if (sources.has("recorded")) note = "Past dates show recorded weather.";
      res.json({ destination: req.trip.destination, lat, lng, note, days });
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(502, "Weather service unavailable");
    }
  })
);

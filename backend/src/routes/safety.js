import { Router } from "express";
import db from "../db/knex.js";
import { asyncHandler } from "../utils/helpers.js";
import { emergencyFor } from "../data/emergency.js";

/** GET /api/trips/:tripId/safety – emergency numbers and travel-safety tips for the destination country. */
const router = Router({ mergeParams: true });

router.get(
  "/",
  asyncHandler(async (req, res) => {
    let code = req.trip.country_code;
    if (!code) {
      try {
        const [first] = await req.app.locals.weather.geocode(req.trip.destination);
        code = first?.countryCode?.toUpperCase() || null;
        if (code) await db("trips").where({ id: req.trip.id }).update({ country_code: code });
      } catch {
        code = null; // offline geocoder: fall back to the generic list below
      }
    }
    res.json({ ...emergencyFor(code), destination: req.trip.destination, lat: req.trip.dest_lat, lng: req.trip.dest_lng });
  })
);

export default router;

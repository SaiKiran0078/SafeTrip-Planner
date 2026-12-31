import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../utils/helpers.js";

export const routeRouter = Router();

/** POST /api/route { points: [{lat,lng}, ...] } -> road distance/time (OSRM) with an offline estimate as fallback. */
routeRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const { points, mode } = z
      .object({ points: z.array(z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })).min(2).max(25), mode: z.enum(["drive", "bike", "foot"]).default("drive") })
      .parse(req.body);
    res.json(await req.app.locals.routing.route(points, mode));
  })
);

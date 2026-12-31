import { Router } from "express";
import { z } from "zod";
import { CATEGORIES, CATEGORY_KEYS } from "../data/categories.js";
import { asyncHandler } from "../utils/helpers.js";
import { dateStr, styleEnum } from "../utils/validation.js";
import { buildItinerary } from "../services/planner.js";
import { TRANSPORT_MODES, compareOptions, estimateBudget } from "../services/budget.js";

export const planRouter = Router();

const placeSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1).max(150),
  category: z.enum(CATEGORY_KEYS),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  address: z.string().max(250).optional(),
  cuisine: z.array(z.string().max(40)).max(6).optional(),
  openingHours: z.string().max(200).optional(),
  costEstimate: z.number().min(0).max(100_000).optional(),
  durationMin: z.number().int().min(0).max(1440).optional(),
});

export const hydrate = (p) => {
  const def = CATEGORIES[p.category];
  return { ...p, group: def.group, emoji: def.emoji, label: def.label, costEstimate: p.costEstimate ?? def.cost, durationMin: p.durationMin ?? def.minutes };
};

const previewSchema = z.object({
  places: z.array(placeSchema).max(80),
  foodPool: z.array(placeSchema).max(40).default([]),
  days: z.number().int().min(1).max(21),
  startDate: dateStr,
  people: z.number().int().min(1).max(100).default(2),
  style: styleEnum.default("balanced"),
  pace: z.enum(["relaxed", "balanced", "packed"]).default("balanced"),
  includeMeals: z.boolean().default(true),
  transportMode: z.enum(TRANSPORT_MODES).default("none"),
  distanceKm: z.number().min(0).max(10_000).default(0),
  countryCode: z.string().length(2).toUpperCase().optional(),
});

/** POST /api/plan/preview – schedule the chosen places into days and estimate the budget. Nothing is saved. */
planRouter.post(
  "/preview",
  asyncHandler(async (req, res) => {
    const body = previewSchema.parse(req.body);
    const plan = buildItinerary({
      places: body.places.map(hydrate),
      foodPool: body.foodPool.map(hydrate),
      days: body.days,
      startDate: body.startDate,
      pace: body.pace,
      includeMeals: body.includeMeals,
    });
    const activityCostPerPerson = plan.days
      .flatMap((d) => d.items)
      .filter((i) => i.kind === "activity" && CATEGORIES[i.category]?.bucket === "activities")
      .reduce((sum, i) => sum + (i.costEstimate || 0), 0);
    const budget = estimateBudget({
      days: body.days,
      people: body.people,
      style: body.style,
      activityCostPerPerson,
      transportMode: body.transportMode,
      distanceKm: body.distanceKm,
      countryCode: body.countryCode ?? "IN",
    });
    res.json({ plan, budget, activityCostPerPerson, options: compareOptions(body) });
  })
);

import { z } from "zod";
import { isValidDateString } from "./helpers.js";

/** Query-string number with bounds (query values arrive as strings). */
export const numeric = (min, max) =>
  z.preprocess((v) => (v === undefined || v === "" ? undefined : Number(v)), z.number().min(min).max(max));

export const dateStr = z.string().refine(isValidDateString, "Use a real date in YYYY-MM-DD format");
export const timeStr = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");
export const styleEnum = z.enum(["budget", "balanced", "comfort"]);

import { labelFor } from "./categories.js";
import { money } from "../utils.js";

const FOOD = ["restaurant", "cafe", "streetfood", "meal"];

/** Notes saved with an itinerary stop created from a discovered place. */
export function placeNotes(p) {
  const bits = [p.label || labelFor(p.category)];
  if (p.cuisine?.length) bits.push(`Cuisine: ${p.cuisine.join(", ")}`);
  if (p.costEstimate > 0 && !FOOD.includes(p.category)) bits.push(`Est. ${money(p.costEstimate)} per person`);
  if (p.openingHours) bits.push(`Hours (OpenStreetMap): ${p.openingHours}`);
  if (p.website) bits.push(p.website);
  bits.push("Confirm timings and prices before you go.");
  return bits.join(". ").slice(0, 1900);
}

export const itineraryPayload = (p, day) => ({
  day,
  title: p.name,
  notes: placeNotes(p),
  lat: p.lat,
  lng: p.lng,
  category: p.category,
  costEstimate: p.costEstimate ?? 0,
  address: p.address || undefined,
  placeRef: String(p.id).slice(0, 100),
  durationMin: p.durationMin ?? undefined,
});

export const savedPayload = (p) => ({
  name: p.name,
  category: p.category,
  lat: p.lat,
  lng: p.lng,
  address: p.address || undefined,
  placeRef: String(p.id).slice(0, 100),
  costEstimate: p.costEstimate ?? undefined,
  durationMin: p.durationMin ?? undefined,
});

export const placeLabel = (r) => [r.name, r.admin, r.country].filter(Boolean).join(", ").slice(0, 150);

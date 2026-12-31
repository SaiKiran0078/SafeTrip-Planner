/**
 * Day-by-day itinerary builder. Pure functions (no I/O) so they are easy to test.
 * 1. sightseeing stops are ordered as a nearest-neighbour tour and cut into contiguous, evenly sized days
 * 2. each day is timed from 09:00 with estimated road time between stops
 * 3. lunch (~13:00) and dinner (~19:30) are slotted in using chosen or nearby food places
 */
import { estimateLeg } from "../utils/geo.js";
import { haversineKm } from "../utils/helpers.js";

export const PACE = { relaxed: 3, balanced: 4, packed: 6 };
const DAY_START = 9 * 60;
const LUNCH_AT = 13 * 60;
const DINNER_AT = 19 * 60 + 30;
const SOFT_END = 21 * 60 + 30;

const fmt = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const up5 = (min) => Math.ceil(min / 5) * 5;
const rupees = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Nearest-neighbour tour that starts at the stop farthest from the centroid, so days sweep across the area. */
export function orderByProximity(points, startPoint) {
  if (points.length <= 2 && !startPoint) return [...points];
  const rest = [...points];
  const out = [];
  let current = startPoint;
  if (!current) {
    const c = { lat: rest.reduce((s, p) => s + p.lat, 0) / rest.length, lng: rest.reduce((s, p) => s + p.lng, 0) / rest.length };
    let far = 0;
    rest.forEach((p, i) => { if (haversineKm(c, p) > haversineKm(c, rest[far])) far = i; });
    current = rest.splice(far, 1)[0];
    out.push(current);
  }
  while (rest.length) {
    let best = 0;
    let bestD = Infinity;
    rest.forEach((p, i) => {
      const d = haversineKm(current, p);
      if (d < bestD) { bestD = d; best = i; }
    });
    current = rest.splice(best, 1)[0];
    out.push(current);
  }
  return out;
}

export function splitEven(list, parts) {
  const base = Math.floor(list.length / parts);
  const extra = list.length % parts;
  const out = [];
  let at = 0;
  for (let i = 0; i < parts; i++) {
    const size = base + (i < extra ? 1 : 0);
    out.push(list.slice(at, at + size));
    at += size;
  }
  return out;
}

export function describePlace(p) {
  const bits = [p.label || p.category];
  if (p.cuisine?.length) bits.push(`Cuisine: ${p.cuisine.join(", ")}`);
  if (p.costEstimate > 0 && !["restaurant", "cafe", "streetfood"].includes(p.category)) bits.push(`Est. ${rupees(p.costEstimate)} per person`);
  if (p.openingHours) bits.push(`Hours (OpenStreetMap): ${p.openingHours}`);
  bits.push("Confirm timings and prices before you go.");
  return bits.join(". ").slice(0, 1900);
}

function nearest(from, candidates, used) {
  let best = null;
  let bestD = Infinity;
  for (const c of candidates) {
    if (used.has(c.id)) continue;
    const d = from ? haversineKm(from, c) : 0;
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

export function buildItinerary({ places, foodPool = [], days, startDate, pace = "balanced", includeMeals = true }) {
  const warnings = [];
  const sights = places.filter((p) => p.group !== "eat" && p.group !== "stay" && p.group !== "essentials");
  const chosenMeals = places.filter((p) => p.group === "eat");
  const stays = places.filter((p) => p.group === "stay");
  const used = new Set();
  const perDay = PACE[pace] || PACE.balanced;

  if (sights.length > days * perDay) {
    warnings.push(`${sights.length} stops over ${days} ${days === 1 ? "day" : "days"} is a lot. Remove a few or add a day for a relaxed pace.`);
  }

  const tour = orderByProximity(sights);
  const chunks = splitEven(tour, days);

  const plan = chunks.map((chunk, index) => {
    const date = addDays(startDate, index);
    const items = [];
    let t = DAY_START;
    let prev = null;
    let lunch = false;
    let dinner = false;

    const push = (place, kind, minStart = 0) => {
      const leg = prev && Number.isFinite(place.lat) ? estimateLeg(prev, place) : { distanceKm: 0, durationMin: 0 };
      const start = up5(Math.max(t + leg.durationMin, minStart));
      const duration = place.durationMin ?? 60;
      items.push({
        kind,
        title: place.name,
        startTime: fmt(start),
        endTime: fmt(start + duration),
        durationMin: duration,
        category: place.category,
        emoji: place.emoji,
        lat: Number.isFinite(place.lat) ? place.lat : undefined,
        lng: Number.isFinite(place.lng) ? place.lng : undefined,
        address: place.address,
        costEstimate: place.costEstimate ?? 0,
        placeRef: place.id,
        travelKm: leg.distanceKm,
        travelMin: leg.durationMin,
        notes: describePlace(place),
      });
      t = start + duration;
      if (Number.isFinite(place.lat)) prev = place;
    };

    const meal = (kind) => {
      const label = kind === "lunch" ? "Lunch" : "Dinner";
      const pick = nearest(prev, chosenMeals, used) || (includeMeals ? nearest(prev, foodPool, used) : null);
      if (pick) {
        used.add(pick.id);
        push({ ...pick, durationMin: 60 }, "meal", kind === "lunch" ? LUNCH_AT : DINNER_AT);
        items[items.length - 1].title = `${label}: ${pick.name}`;
      } else if (includeMeals) {
        const start = up5(Math.max(t, kind === "lunch" ? LUNCH_AT : DINNER_AT));
        items.push({
          kind: "meal", title: `${label} break`, startTime: fmt(start), endTime: fmt(start + 60), durationMin: 60,
          category: "meal", costEstimate: 0, travelKm: 0, travelMin: 0,
          notes: "Pick a place near your last stop. Ask locals for the regional speciality.",
        });
        t = start + 60;
      }
      if (kind === "lunch") lunch = true; else dinner = true;
    };

    for (const sight of chunk) {
      const eta = t + (prev ? estimateLeg(prev, sight).durationMin : 0);
      if (!lunch && eta >= LUNCH_AT - 20) meal("lunch");
      push(sight, "activity");
    }
    if (chunk.length) {
      if (!lunch && t <= 15 * 60) meal("lunch");
      if (!dinner && t <= SOFT_END - 60 && (includeMeals || chosenMeals.length)) meal("dinner");
      if (t > SOFT_END) warnings.push(`Day ${index + 1} runs past ${fmt(SOFT_END)}. Consider moving a stop to another day.`);
    }

    const totalKm = Math.round(items.reduce((s, i) => s + (i.travelKm || 0), 0) * 10) / 10;
    const totalTravelMin = items.reduce((s, i) => s + (i.travelMin || 0), 0);
    return { dayNumber: index + 1, date, items, totalKm, totalTravelMin };
  });

  // Chosen restaurants that did not fit a meal slot are appended to the last day instead of being dropped.
  for (const m of chosenMeals.filter((x) => !used.has(x.id))) {
    const day = plan[plan.length - 1];
    if (!day) break;
    const last = day.items[day.items.length - 1];
    const start = last ? toMin(last.endTime) : DINNER_AT;
    day.items.push({
      kind: "meal", title: m.name, startTime: fmt(up5(start)), endTime: fmt(up5(start) + 60), durationMin: 60,
      category: m.category, emoji: m.emoji, lat: m.lat, lng: m.lng, address: m.address, costEstimate: 0,
      placeRef: m.id, travelKm: 0, travelMin: 0, notes: describePlace(m),
    });
  }

  return { days: plan, stays: stays.map((s) => ({ id: s.id, name: s.name, address: s.address })), warnings };
}

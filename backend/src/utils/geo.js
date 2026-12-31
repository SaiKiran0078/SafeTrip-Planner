import { haversineKm } from "./helpers.js";

export const round1 = (n) => Math.round(n * 10) / 10;

/**
 * Offline estimate of a road leg between two coordinates. Used when the routing
 * service is unavailable and by the itinerary planner. Straight-line distance is
 * inflated by a detour factor and divided by a typical average speed.
 */
export function estimateLeg(a, b) {
  const km = haversineKm(a, b) * 1.35;
  const speed = km < 8 ? 18 : km < 40 ? 28 : km < 150 ? 45 : 55; // km/h
  return { distanceKm: round1(km), durationMin: Math.max(1, Math.round((km / speed) * 60)) };
}

export const isCoord = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng);

/** Douglas-Peucker on [[lat,lng], ...], loosening the tolerance until at most `max` points remain. */
export function simplifyLine(line, max, tolerance = 0.0002) {
  if (line.length <= max) return line;
  const keep = new Uint8Array(line.length);
  keep[0] = keep[line.length - 1] = 1;
  const stack = [[0, line.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ay, ax] = line[a];
    const dy = line[b][0] - ay;
    const dx = line[b][1] - ax;
    const len = dx * dx + dy * dy;
    let far = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const t = len ? Math.min(1, Math.max(0, ((line[i][1] - ax) * dx + (line[i][0] - ay) * dy) / len)) : 0;
      const d = Math.hypot(line[i][1] - ax - t * dx, line[i][0] - ay - t * dy);
      if (d > far) { far = d; at = i; }
    }
    if (far > tolerance) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  const out = line.filter((_, i) => keep[i]);
  return out.length <= max ? out : simplifyLine(out, max, tolerance * 2);
}

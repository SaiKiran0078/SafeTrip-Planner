/**
 * Road routing via OSRM. A second server is tried when the first does not answer (OSRM_URL / OSRM_FALLBACK_URL);
 * only when both fail is a clearly marked straight-line estimate returned.
 */
import { config } from "../config/index.js";
import { estimateLeg, round1, simplifyLine } from "../utils/geo.js";
import { createCache } from "./cache.js";
import { fetchJson } from "./http.js";

// The public OSRM demo only drives; OpenStreetMap Germany also offers cycling and walking.
const OTHER_MODES = { bike: "https://routing.openstreetmap.de/routed-bike", foot: "https://routing.openstreetmap.de/routed-foot" };
const SPEED_KMH = { bike: 15, foot: 5 };

const TURNS = { left: "Turn left", right: "Turn right", "slight left": "Keep slightly left", "slight right": "Keep slightly right", "sharp left": "Turn sharp left", "sharp right": "Turn sharp right", uturn: "Make a U-turn", straight: "Continue straight" };

/** One OSRM manoeuvre as a short instruction. */
export function instruction(step) {
  const { type = "", modifier = "", exit } = step.maneuver || {};
  const road = step.name || step.ref || "";
  const onto = road ? ` onto ${road}` : "";
  if (type === "depart") return road ? `Start on ${road}` : "Start";
  if (type === "arrive") return "Arrive at your destination";
  if (type === "roundabout" || type === "rotary") return `At the roundabout, take ${exit ? `exit ${exit}` : "the exit"}${onto}`;
  if (type === "merge") return `Merge${onto}`;
  if (type === "fork") return `Keep ${modifier.includes("left") ? "left" : "right"}${onto}`;
  if (type === "new name" || type === "continue" && modifier === "straight") return `Continue${onto}`;
  return `${TURNS[modifier] || "Continue"}${onto}`;
}

export function createRouteService({ fetchImpl = fetch, baseUrl = config.osrmUrl, fallbackUrl = config.osrmFallbackUrl } = {}) {
  const cache = createCache({ ttlMs: 60 * 60 * 1000, max: 500 });
  const servers = [...new Set([baseUrl, fallbackUrl].filter(Boolean))];

  function estimate(points) {
    const legs = [];
    for (let i = 1; i < points.length; i++) legs.push(estimateLeg(points[i - 1], points[i]));
    return {
      source: "estimate",
      estimated: true,
      distanceKm: round1(legs.reduce((s, l) => s + l.distanceKm, 0)),
      durationMin: legs.reduce((s, l) => s + l.durationMin, 0),
      legs,
      geometry: points.map((p) => [p.lat, p.lng]),
      alternatives: [],
    };
  }

  const shape = (r) => ({
    distanceKm: round1(r.distance / 1000),
    durationMin: Math.round(r.duration / 60),
    legs: (r.legs || []).map((l) => ({ distanceKm: round1(l.distance / 1000), durationMin: Math.max(1, Math.round(l.duration / 60)) })),
    geometry: simplifyLine((r.geometry?.coordinates || []).map(([lng, lat]) => [lat, lng]), 1500),
    steps: (r.legs || []).flatMap((l) => l.steps || []).filter((s) => s.maneuver?.location).map((s) => ({
      text: instruction(s), km: Math.round(s.distance / 10) / 100, lat: s.maneuver.location[1], lng: s.maneuver.location[0],
    })),
  });

  async function ask(coords, alternatives, mode) {
    let lastError;
    for (const server of OTHER_MODES[mode] ? [OTHER_MODES[mode]] : servers) {
      try {
        const url = `${server}/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=true${alternatives ? "&alternatives=true" : ""}`;
        const json = await fetchJson(url, { fetchImpl, timeoutMs: 9_000 });
        if (json.code !== "Ok" || !json.routes?.[0]) throw new Error("No route");
        const [best, ...others] = json.routes.map(shape);
        return { source: "osrm", estimated: false, ...best, alternatives: others };
      } catch (err) {
        // Shown in `docker compose logs backend`, to tell a blocked network from a busy server.
        console.warn(`Routing server ${server} failed: ${err.message}${err.cause?.cause?.code ? ` (${err.cause.cause.code})` : ""}`);
        lastError = err;
      }
    }
    throw lastError;
  }

  /** points: [{lat,lng}] (2-25). Never throws for upstream problems - returns an estimate instead. */
  async function route(points, mode = "drive") {
    if (points.length < 2) return { source: "none", estimated: true, distanceKm: 0, durationMin: 0, legs: [], geometry: points.map((p) => [p.lat, p.lng]), alternatives: [] };
    const coords = points.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(";");
    try {
      return await cache.wrap(`${mode}|${coords}`, () => ask(coords, points.length === 2, mode));
    } catch {
      const rough = estimate(points);
      if (SPEED_KMH[mode]) rough.durationMin = Math.round((rough.distanceKm / SPEED_KMH[mode]) * 60);
      return rough;
    }
  }

  return { route };
}

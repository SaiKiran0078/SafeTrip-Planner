import api from "../api/client.js";

const SERVERS = {
  drive: ["https://router.project-osrm.org", "https://routing.openstreetmap.de/routed-car"],
  bike: ["https://routing.openstreetmap.de/routed-bike"],
  foot: ["https://routing.openstreetmap.de/routed-foot"],
};

const shape = (r) => ({
  distanceKm: Math.round(r.distance / 100) / 10,
  durationMin: Math.round(r.duration / 60),
  geometry: r.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
  steps: [],
});

/** Asks the road servers straight from the browser, for when the SafeTrip server cannot reach them. */
async function fromBrowser(points, mode) {
  const coords = points.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(";");
  const extra = points.length === 2 ? "&alternatives=true" : "";
  for (const server of SERVERS[mode]) {
    try {
      const res = await fetch(`${server}/route/v1/driving/${coords}?overview=simplified&geometries=geojson&steps=false${extra}`, { signal: AbortSignal.timeout(20_000) });
      const json = await res.json();
      if (json.code !== "Ok" || !json.routes?.[0]) continue;
      const [best, ...others] = json.routes.map(shape);
      return { source: "osrm", estimated: false, ...best, alternatives: others };
    } catch { /* try the next server */ }
  }
  return null;
}

export async function getRoute(points, mode = "drive") {
  const body = points.map(({ lat, lng }) => ({ lat, lng }));
  const { data } = await api.post("/route", { points: body, mode });
  return data.estimated ? (await fromBrowser(body, mode)) || data : data;
}

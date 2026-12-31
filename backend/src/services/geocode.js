/**
 * Place search for any kind of place: towns, villages, temples, sights, shops, streets.
 * Photon (OpenStreetMap, built for search-as-you-type) is merged with the Open-Meteo town search,
 * so search keeps working for towns when Photon is busy. `fetchImpl` is injectable for tests.
 */
import { config } from "../config/index.js";
import { haversineKm } from "../utils/helpers.js";
import { createCache } from "./cache.js";
import { fetchJson } from "./http.js";

const SETTLEMENTS = new Set(["city", "town", "village", "hamlet", "suburb", "neighbourhood", "state", "county", "district", "municipality", "locality", "country"]);
const RELIGION = { hindu: "Temple", muslim: "Mosque", christian: "Church", sikh: "Gurudwara", buddhist: "Buddhist temple", jain: "Jain temple" };
const KINDS = {
  "amenity:place_of_worship": "Place of worship", "amenity:restaurant": "Restaurant", "amenity:fast_food": "Food", "amenity:cafe": "Café",
  "amenity:fuel": "Fuel station", "amenity:hospital": "Hospital", "amenity:bus_station": "Bus station", "railway:station": "Railway station",
  "aeroway:aerodrome": "Airport", "tourism:hotel": "Hotel", "tourism:attraction": "Attraction", "tourism:museum": "Museum",
  "tourism:viewpoint": "Viewpoint", "natural:waterfall": "Waterfall", "leisure:park": "Park", "shop:mall": "Mall",
};

const title = (s) => String(s || "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

export function normalisePhoton(feature, query = "") {
  const p = feature?.properties || {};
  const [lng, lat] = feature?.geometry?.coordinates || [];
  const name = p.name || [p.housenumber, p.street].filter(Boolean).join(" ");
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const religion = /temple|mandir|devasthanam|swamy|gudi/i.test(name) && p.osm_value === "place_of_worship" ? RELIGION.hindu : null;
  const town = p.osm_key === "place" || p.osm_key === "boundary";
  return {
    name: String(name).slice(0, 120),
    admin: p.state || p.county || undefined,
    area: [p.city, p.district, p.county].find((a) => a && a !== name && a !== p.state) || undefined,
    country: p.country,
    countryCode: p.countrycode ? String(p.countrycode).toUpperCase() : undefined,
    lat,
    lng,
    kind: religion || KINDS[`${p.osm_key}:${p.osm_value}`] || (town ? title(p.type === "other" ? p.osm_value : p.type || p.osm_value) : title(p.osm_value === "yes" ? p.osm_key : p.osm_value)),
    settlement: town && SETTLEMENTS.has(p.type || p.osm_value),
    exact: String(name).toLowerCase() === query.toLowerCase(),
  };
}

/** "17.385, 78.486" typed or pasted -> that exact point. */
export function parseCoordinates(q) {
  const m = q.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { name: `${lat}, ${lng}`, lat, lng, kind: "Map point" } : null;
}

// Lower comes first. Anything not listed is a business or street.
const TIERS = { city: 1, state: 1, country: 1, town: 2, village: 3, temple: 4, mosque: 4, church: 4, gurudwara: 4, "buddhist temple": 4, "jain temple": 4, "place of worship": 4, attraction: 4, museum: 4, viewpoint: 4, waterfall: 4, park: 4, beach: 4, airport: 5, "railway station": 5, "bus station": 5 };
const LOCALITIES = new Set(["district", "county", "municipality", "suburb", "neighbourhood", "hamlet", "locality"]);
const tierOf = (r) => TIERS[r.kind.toLowerCase()] ?? (LOCALITIES.has(r.kind.toLowerCase()) ? 6 : 7);
/** "Hyderabad District" and "Hyderabad" are the same choice to a person typing. */
const plainName = (name) => name.toLowerCase().replace(/\s+(district|mandal|urban|rural|division|tehsil|taluk|city)$/g, "").trim();

/**
 * A short list a person can choose from at a glance: one row per name and state, cities first.
 * When the text is the start of a city or town name, its suburbs, namesake villages and shops are left out.
 */
export function mergeResults(places, towns, query, limit = 5) {
  const q = query.toLowerCase().trim();
  const rows = [...places, ...towns.map((t) => ({ ...t, kind: "Town", settlement: true }))]
    .map((r, order) => ({ ...r, order, plain: plainName(r.name), tier: tierOf(r) }))
    .map((r) => ({ ...r, exact: r.plain === q }));
  const cityMatch = rows.some((r) => r.tier <= 2 && r.plain.startsWith(q));
  const wanted = cityMatch ? rows.filter((r) => r.tier <= 2 || r.tier === 4 || r.tier === 5) : rows;
  // Exact names first, then by kind; Photon's own order breaks ties (it already knows what is near).
  wanted.sort((a, b) => Number(b.exact && b.tier <= 3) - Number(a.exact && a.tier <= 3) || a.tier - b.tier || a.order - b.order);

  const out = [];
  let extras = 0;
  for (const r of wanted) {
    const same = out.some((o) => o.plain === r.plain && ((o.admin && o.admin === r.admin) || haversineKm(o, r) < (r.settlement ? 30 : 1)));
    if (same) continue;
    if (cityMatch && r.tier >= 4 && ++extras > 2) continue;
    out.push(r);
    if (out.length === limit) break;
  }
  return out.map(({ settlement, exact, order, plain, tier, ...r }) => r);
}

export function createGeocodeService({ weather, fetchImpl = fetch, photonUrl = config.photonUrl } = {}) {
  const cache = createCache({ ttlMs: 24 * 60 * 60 * 1000, max: 2000 });

  async function photon(q, bias) {
    if (!photonUrl) return [];
    const params = new URLSearchParams({ q, limit: "10", lang: "en", lat: String(bias.lat), lon: String(bias.lng), location_bias_scale: "0.3" });
    const json = await fetchJson(`${photonUrl}/api/?${params}`, { fetchImpl, timeoutMs: 7000 });
    return (json.features || []).map((f) => normalisePhoton(f, q)).filter(Boolean);
  }

  /** bias: {lat,lng} ranks places near that point higher (defaults to the middle of India). */
  async function search(query, bias) {
    const point = parseCoordinates(query);
    if (point) return [point];
    const near = bias || config.searchCentre;
    const key = `${query.toLowerCase()}|${near.lat.toFixed(1)},${near.lng.toFixed(1)}`;
    const hit = cache.get(key);
    if (hit) return hit;
    // "Mancherial, Telangana, India": the town search only understands the first part.
    const [a, b] = await Promise.allSettled([photon(query, near), weather.geocode(query.split(",")[0].trim())]);
    if (a.status === "rejected" && b.status === "rejected") throw b.reason;
    const results = mergeResults(a.value || [], b.value || [], query.split(",")[0].trim());
    // A half-failed lookup is not cached, so the next try can do better.
    return a.status === "fulfilled" && b.status === "fulfilled" ? cache.set(key, results) : results;
  }

  /** The nearest named thing to a point, or null when nothing is known. */
  async function reverse({ lat, lng }) {
    if (!photonUrl) return null;
    return cache.wrap(`at|${lat.toFixed(4)},${lng.toFixed(4)}`, async () => {
      const json = await fetchJson(`${photonUrl}/reverse?${new URLSearchParams({ lat: String(lat), lon: String(lng), lang: "en" })}`, { fetchImpl, timeoutMs: 7000 });
      const found = (json.features || []).map((f) => normalisePhoton(f)).find(Boolean);
      if (!found) return null;
      const { settlement, exact, ...place } = found;
      return place;
    });
  }

  return { search, reverse };
}

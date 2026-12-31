import test from "node:test";
import assert from "node:assert/strict";
import { buildOverpassQuery, classify, createDiscoveryService, dedupe, normaliseElement, parseSections } from "../src/services/discovery.js";
import { createCache } from "../src/services/cache.js";
import { createRouteService } from "../src/services/route.js";
import { createWeatherService, sameDayLastYear } from "../src/services/weather.js";

const center = { lat: 17.385, lng: 78.4867 };
const el = (id, tags, lat = 17.36, lon = 78.47) => ({ type: "node", id, lat, lon, tags });
const jsonResponse = (body, ok = true, status = 200) => ({ ok, status, json: async () => body });

test("overpass query has capped blocks per category (restaurants get a broader second one) and requires names", () => {
  const q = buildOverpassQuery({ lat: 17.385, lng: 78.4867, radiusM: 12000, categories: ["landmark", "restaurant"], limit: 50 });
  assert.match(q, /^\[out:json\]\[timeout:25\];/);
  assert.equal((q.match(/out center tags 50;/g) || []).length, 3);
  assert.ok(q.includes('["tourism"="attraction"]["name"]'));
  assert.ok(q.includes("around:12000,17.385,78.4867"));
});

test("classification prefers the most specific category", () => {
  assert.equal(classify({ amenity: "place_of_worship", wikidata: "Q1" }, ["landmark", "temple"]), "temple");
  assert.equal(classify({ amenity: "place_of_worship" }, ["landmark", "temple"]), "temple", "local temples are listed too");
  assert.equal(classify({ tourism: "attraction", leisure: "park" }, ["landmark", "park"]), "park");
  assert.equal(classify({ amenity: "restaurant", cuisine: "indian" }, ["restaurant"]), "restaurant");
  assert.equal(classify({ amenity: "restaurant" }, ["landmark"]), null);
});

test("normaliseElement builds a safe place object", () => {
  const p = normaliseElement(
    el(7, { name: "Haveli Biryani", amenity: "restaurant", cuisine: "indian;biryani", website: "javascript:alert(1)", opening_hours: "Mo-Su 11:00-23:00", "diet:vegetarian": "yes", "addr:street": "Main Rd", "addr:city": "Hyderabad" }),
    center,
    ["restaurant"]
  );
  assert.equal(p.id, "node-7");
  assert.equal(p.category, "restaurant");
  assert.deepEqual(p.cuisine, ["indian", "biryani"]);
  assert.equal(p.website, undefined, "non-http URLs are dropped");
  assert.equal(p.vegetarianFriendly, true);
  assert.equal(p.address, "Main Rd, Hyderabad");
  assert.ok(p.distanceKm > 2 && p.distanceKm < 4);
  assert.equal(normaliseElement(el(8, { amenity: "restaurant" }), center, ["restaurant"]), null, "unnamed places are dropped");
  const way = normaliseElement({ type: "way", id: 9, center: { lat: 17.4, lon: 78.5 }, tags: { name: "Lumbini Park", leisure: "park" } }, center, ["park"]);
  assert.equal(way.lat, 17.4);
});

test("wikipedia tag becomes a link and fee shapes the cost estimate", () => {
  const p = normaliseElement(el(1, { name: "Charminar", tourism: "attraction", wikipedia: "en:Charminar", fee: "yes" }), center, ["landmark"]);
  assert.equal(p.wikipediaUrl, "https://en.wikipedia.org/wiki/Charminar");
  assert.equal(p.costEstimate, 200);
  assert.ok(p.score > 4);
});

test("dedupe removes the same place mapped twice", () => {
  const a = normaliseElement(el(1, { name: "Zoo", tourism: "zoo" }), center, ["adventure"]);
  const b = normaliseElement(el(2, { name: "Zoo", tourism: "zoo" }), center, ["adventure"]);
  assert.equal(dedupe([a, b]).length, 1);
});

test("parseSections keeps requested level-2 sections and trims long ones", () => {
  const text = `Intro text\n\n== Understand ==\n${"Hyderabad is a big city with a long history. ".repeat(10)}\n\n=== Climate ===\nHot summers.\n\n== See ==\nshort\n\n== Eat ==\n${"Biryani is the speciality here and everyone has an opinion. ".repeat(40)}\n\n== Other ==\nignored section with plenty of text to pass the length gate for sure.`;
  const sections = parseSections(text, ["Understand", "Eat", "See"], 600);
  assert.deepEqual(sections.map((s) => s.title), ["Understand", "Eat"], "'See' is too short and 'Other' is not requested");
  assert.ok(sections[0].text.includes("Climate:"), "sub-headings are kept as labels");
  assert.ok(sections[1].text.length <= 605 && sections[1].text.endsWith("…"), "long sections are trimmed");
});

test("places(): caches, ranks by notability and falls back to the second Overpass mirror", async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (url.includes("mirror-a")) return jsonResponse({}, false, 429);
    return jsonResponse({ elements: [el(1, { name: "Plain Fort", historic: "fort" }, 17.4, 78.5), el(2, { name: "Famous Fort", historic: "fort", wikidata: "Q9", wikipedia: "en:Famous Fort" }, 17.39, 78.49), el(3, { amenity: "restaurant", cuisine: "indian", name: "Dhaba" })] });
  };
  const svc = createDiscoveryService({ fetchImpl, overpassUrls: ["https://mirror-a/api", "https://mirror-b/api"] });
  const res = await svc.places({ lat: 17.385, lng: 78.4867, categories: ["landmark", "restaurant"] });
  assert.equal(res.places[0].name, "Famous Fort");
  assert.deepEqual(res.counts, { landmark: 2, restaurant: 1 });
  assert.equal(calls.length, 2);
  await svc.places({ lat: 17.385, lng: 78.4867, categories: ["restaurant", "landmark"] });
  assert.equal(calls.length, 2, "same area and categories are served from cache");
});

test("places(): splits overloaded multi-category queries and keeps successful category results", async () => {
  const calls = [];
  const fetchImpl = async (_url, options) => {
    const query = new URLSearchParams(options.body).get("data");
    calls.push(query);
    // Simulate an overloaded provider for combined category queries.
    if ((query.match(/->\.c\d+;/g) || []).length > 1) return jsonResponse({}, false, 504);
    if (query.includes('["tourism"="attraction"]')) {
      return jsonResponse({ elements: [el(31, { name: "Kapila Theertham", tourism: "attraction" })] });
    }
    return jsonResponse({ elements: [el(32, { name: "Tirupati Cafe", amenity: "cafe" })] });
  };
  const svc = createDiscoveryService({ fetchImpl, overpassUrls: ["https://mirror-a/api"] });
  const result = await svc.places({ lat: 13.629, lng: 79.419, categories: ["landmark", "cafe"] });
  assert.deepEqual(result.counts, { landmark: 1, cafe: 1 });
  assert.equal(result.count, 2);
  assert.equal(calls.length, 3, "one combined request plus one request per category");
});

test("places(): stops category fallback immediately when a smaller query becomes rate-limited", async () => {
  let calls = 0;
  const fetchImpl = async (_url, options) => {
    calls++;
    const query = new URLSearchParams(options.body).get("data");
    if (calls <= 2) return jsonResponse({}, false, 504); // combined query: both mirrors
    return jsonResponse({}, false, 429); // first category fallback: both mirrors
  };
  const svc = createDiscoveryService({
    fetchImpl,
    overpassUrls: ["https://mirror-a/api", "https://mirror-b/api"],
  });
  await assert.rejects(() => svc.places({ lat: 13.629, lng: 79.419, categories: ["landmark", "temple", "park", "cafe"] }), /429/);
  assert.equal(calls, 4, "fallback stops after the first category receives 429 from both mirrors");
});

test("places(): stops retry fan-out and opens a short cooldown when every mirror rate-limits", async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    return jsonResponse({}, false, 429);
  };
  const svc = createDiscoveryService({
    fetchImpl,
    overpassUrls: ["https://mirror-a/api", "https://mirror-b/api"],
  });
  await assert.rejects(() => svc.places({ lat: 13.629, lng: 79.419, categories: ["landmark", "temple", "park", "cafe"] }), /429/);
  assert.equal(calls, 2, "only the two configured mirrors are tried; category fan-out is skipped");
  await assert.rejects(() => svc.places({ lat: 13.63, lng: 79.42, categories: ["cafe"] }), /rate-limiting/);
  assert.equal(calls, 2, "subsequent requests fail fast during cooldown");
});

test("places(): surfaces an error when every mirror fails", async () => {
  const svc = createDiscoveryService({ fetchImpl: async () => jsonResponse({}, false, 504), overpassUrls: ["https://x/api"] });
  await assert.rejects(() => svc.places({ lat: 1, lng: 1, categories: ["landmark"] }), /504/);
});

test("landmarks(): maps Wikipedia geosearch pages and drops non-tourist pages", async () => {
  const body = { query: { pages: [
    { pageid: 1, title: "Charminar", description: "Monument in Hyderabad", extract: "Charminar is a monument. ".repeat(6), thumbnail: { source: "https://upload.wikimedia.org/x.jpg" }, coordinates: [{ lat: 17.3616, lon: 78.4747 }] },
    { pageid: 2, title: "City Public School", description: "School in Hyderabad", coordinates: [{ lat: 17.38, lon: 78.48 }] },
  ] } };
  const svc = createDiscoveryService({ fetchImpl: async () => jsonResponse(body) });
  const res = await svc.landmarks({ lat: 17.385, lng: 78.4867 });
  assert.equal(res.count, 1);
  assert.equal(res.places[0].name, "Charminar");
  assert.equal(res.places[0].image, "https://upload.wikimedia.org/x.jpg");
  assert.equal(res.places[0].source, "Wikipedia");
});

test("guide(): combines Wikipedia and Wikivoyage and survives a missing Wikivoyage page", async () => {
  const fetchImpl = async (url) => {
    if (url.includes("wikivoyage")) return jsonResponse({ query: { pages: [{ title: "Hyderabad", missing: true }] } });
    return jsonResponse({ query: { pages: [{ index: 1, title: "Hyderabad", description: "City in Telangana", extract: "Hyderabad is the capital.", thumbnail: { source: "https://upload.wikimedia.org/h.jpg" }, fullurl: "https://en.wikipedia.org/wiki/Hyderabad" }] } });
  };
  const g = await createDiscoveryService({ fetchImpl }).guide({ name: "Hyderabad", admin: "Telangana", country: "India" });
  assert.equal(g.title, "Hyderabad");
  assert.equal(g.travel, null);
  assert.ok(g.image && g.url && g.attribution);
});

test("cache de-duplicates concurrent calls and does not cache failures", async () => {
  const cache = createCache({ ttlMs: 1000 });
  let n = 0;
  const slow = () => new Promise((r) => setTimeout(() => r(++n), 10));
  const [a, b] = await Promise.all([cache.wrap("k", slow), cache.wrap("k", slow)]);
  assert.equal(a, b);
  assert.equal(n, 1);
  await assert.rejects(() => cache.wrap("bad", async () => { throw new Error("x"); }));
  assert.equal(await cache.wrap("bad", async () => 5), 5);
});

test("route service returns OSRM data and falls back to an estimate", async () => {
  const osrm = { code: "Ok", routes: [{ distance: 12345, duration: 1500, legs: [{ distance: 12345, duration: 1500 }], geometry: { coordinates: [[78.47, 17.36], [78.48, 17.4]] } }] };
  const ok = await createRouteService({ fetchImpl: async () => jsonResponse(osrm), baseUrl: "https://osrm.test" }).route([{ lat: 17.36, lng: 78.47 }, { lat: 17.4, lng: 78.48 }]);
  assert.equal(ok.source, "osrm");
  assert.equal(ok.distanceKm, 12.3);
  assert.equal(ok.durationMin, 25);
  assert.deepEqual(ok.geometry[0], [17.36, 78.47]);
  const fallback = await createRouteService({ fetchImpl: async () => { throw new Error("offline"); }, baseUrl: "https://osrm.test" }).route([{ lat: 17.36, lng: 78.47 }, { lat: 17.4, lng: 78.48 }]);
  assert.equal(fallback.source, "estimate");
  assert.equal(fallback.estimated, true);
  assert.equal(fallback.legs.length, 1);
});

test("weather: same-day-last-year handles leap day, archive maps back to the trip dates", async () => {
  assert.equal(sameDayLastYear("2028-02-29"), "2027-02-28");
  assert.equal(sameDayLastYear("2026-12-01"), "2025-12-01");
  let url = "";
  const fetchImpl = async (u) => {
    url = u;
    return jsonResponse({ daily: { time: ["2025-12-01", "2025-12-02"], weathercode: [1, 63], temperature_2m_max: [29, 27], temperature_2m_min: [18, 19], precipitation_sum: [0, 7.5] } });
  };
  const days = await createWeatherService({ fetchImpl }).archive(17.38, 78.48, ["2026-12-01", "2026-12-02"], 1);
  assert.match(url, /archive-api\.open-meteo\.com.*start_date=2025-12-01&end_date=2025-12-02/);
  assert.deepEqual(days.map((d) => [d.date, d.source, d.summary]), [["2026-12-01", "last-year", "Mainly clear"], ["2026-12-02", "last-year", "Rain"]]);
  assert.equal(days[1].precipitationMm, 7.5);
});

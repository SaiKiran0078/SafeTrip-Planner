import { test } from "node:test";
import assert from "node:assert/strict";
import { createGeocodeService, mergeResults, parseCoordinates } from "../src/services/geocode.js";
import { createRouteService } from "../src/services/route.js";
import { buildAlongQuery, createDiscoveryService, placeOnLine } from "../src/services/discovery.js";
import { simplifyLine } from "../src/utils/geo.js";

const reply = (body) => ({ ok: true, status: 200, json: async () => body });
const feature = (name, lat, lng, extra) => ({ geometry: { coordinates: [lng, lat] }, properties: { name, state: "Telangana", country: "India", countrycode: "IN", ...extra } });

test("search finds temples and villages, not only towns", async () => {
  const fetchImpl = async () => reply({ features: [feature("Kondagattu Anjaneya Swamy Temple", 18.66, 78.94, { osm_key: "amenity", osm_value: "place_of_worship", district: "Jagtial" })] });
  const svc = createGeocodeService({ fetchImpl, photonUrl: "https://photon.test", weather: { geocode: async () => [] } });
  const [first] = await svc.search("kondagattu");
  assert.equal(first.kind, "Temple");
  assert.equal(first.area, "Jagtial");
  assert.equal(first.countryCode, "IN");
});

test("search keeps working when the place search is down, and accepts coordinates", async () => {
  const svc = createGeocodeService({
    fetchImpl: async () => { throw new Error("down"); }, photonUrl: "https://photon.test",
    weather: { geocode: async () => [{ name: "Mancherial", lat: 18.87, lng: 79.43 }] },
  });
  assert.equal((await svc.search("Mancherial, Telangana, India"))[0].name, "Mancherial");
  assert.deepEqual(parseCoordinates("17.385, 78.486").lat, 17.385);
  assert.equal(parseCoordinates("Route 66"), null);
});

test("an exact town name outranks a shop with the same name and duplicates are dropped", () => {
  const shop = { name: "Goa", lat: 17.4, lng: 78.4, exact: true, settlement: false, kind: "Restaurant" };
  const state = { name: "Goa", lat: 15.3, lng: 74.1 };
  const merged = mergeResults([shop, { ...shop }], [state], "goa");
  assert.deepEqual(merged.map((r) => r.kind), ["Town"]);
});

test("routing tries the second server before estimating, and returns alternative roads", async () => {
  const road = { distance: 249000, duration: 20000, legs: [], geometry: { coordinates: [[79.4, 18.8], [79.1, 18.4], [78.4, 17.3]] } };
  const asked = [];
  const fetchImpl = async (url) => {
    asked.push(url);
    if (url.startsWith("https://one.test")) throw new Error("down");
    return reply({ code: "Ok", routes: [road, { ...road, distance: 264000 }] });
  };
  const r = await createRouteService({ fetchImpl, baseUrl: "https://one.test", fallbackUrl: "https://two.test" }).route([{ lat: 18.8, lng: 79.4 }, { lat: 17.3, lng: 78.4 }]);
  assert.equal(r.estimated, false);
  assert.equal(r.distanceKm, 249);
  assert.equal(r.alternatives[0].distanceKm, 264);
  assert.equal(asked.length, 2);
});

test("long road lines are simplified without losing their ends", () => {
  const line = Array.from({ length: 5000 }, (_, i) => [17 + i / 5000, 78 + Math.sin(i / 100) / 20]);
  const short = simplifyLine(line, 200);
  assert.ok(short.length <= 200 && short.length > 10);
  assert.deepEqual([short[0], short.at(-1)], [line[0], line.at(-1)]);
});

test("places along a road are ordered from start to end with their distance off it", async () => {
  const line = [[17, 78], [18, 78]];
  const [p] = placeOnLine(line, [{ lat: 17.5, lng: 78.01 }]);
  assert.ok(p.alongKm > 50 && p.alongKm < 60);
  assert.ok(p.offKm > 0.9 && p.offKm < 1.2);
  const node = (id, lat, name, tags) => ({ type: "node", id, lat, lon: 78, tags: { name, ...tags } });
  const fetchImpl = async () => reply({ elements: [node(1, 17.9, "Far fuel", { amenity: "fuel" }), node(2, 17.1, "Near temple", { amenity: "place_of_worship" })] });
  const out = await createDiscoveryService({ fetchImpl, overpassUrls: ["https://op.test"] }).alongRoute({ line, categories: ["fuel", "temple"] });
  assert.deepEqual(out.places.map((x) => x.name), ["Near temple", "Far fuel"]);
  assert.match(buildAlongQuery({ line, categories: ["temple"], bufferM: 3000 }), /around:3000,17\.0000,78\.0000,18\.0000/);
});

test("suggestions for a city name are short: one row for the city, no suburbs or shops", () => {
  const at = (name, kind, lat, admin = "Telangana", settlement = true) => ({ name, kind, lat, lng: 78.4, admin, settlement });
  const merged = mergeResults(
    [
      at("Hyderabad District", "District", 17.4), at("Hyderabad", "City", 17.38), at("Hyderabad Biryani House", "Restaurant", 17.41, "Telangana", false),
      at("Hyderabad", "Suburb", 17.9), at("Hyderabad", "Village", 27.1, "Uttar Pradesh"), at("Hyderabad", "City", 25.4, "Sindh"),
    ],
    [at("Hyderabad", "Town", 17.39)],
    "hyder"
  );
  assert.deepEqual(merged.map((r) => `${r.kind} ${r.admin}`), ["City Telangana", "City Sindh"]);
});

test("a village or temple search still finds both, at most five rows", () => {
  const rows = Array.from({ length: 9 }, (_, i) => ({ name: `Kondagattu ${i}`, kind: "Temple", lat: 18 + i, lng: 78.9, admin: "Telangana" }));
  const village = { name: "Kondagattu", kind: "Village", lat: 18.66, lng: 78.94, admin: "Telangana", settlement: true };
  const merged = mergeResults([...rows, village], [], "kondagattu");
  assert.equal(merged.length, 5);
  assert.equal(merged[0].kind, "Village");
});

test("walking uses the walking server and returns readable steps", async () => {
  const asked = [];
  const step = (type, modifier, name) => ({ distance: 120, name, maneuver: { type, modifier, location: [79.4, 18.8] } });
  const road = { distance: 240, duration: 180, geometry: { coordinates: [[79.4, 18.8], [79.41, 18.81]] }, legs: [{ distance: 240, duration: 180, steps: [step("depart", "", "Main Road"), step("turn", "left", "Park Street"), step("arrive", "", "")] }] };
  const fetchImpl = async (url) => { asked.push(url); return reply({ code: "Ok", routes: [road] }); };
  const r = await createRouteService({ fetchImpl, baseUrl: "https://one.test", fallbackUrl: "" }).route([{ lat: 18.8, lng: 79.4 }, { lat: 18.81, lng: 79.41 }], "foot");
  assert.match(asked[0], /routed-foot/);
  assert.deepEqual(r.steps.map((s) => s.text), ["Start on Main Road", "Turn left onto Park Street", "Arrive at your destination"]);
});

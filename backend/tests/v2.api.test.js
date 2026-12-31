import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { auth, closeDb, createTrip, registerUser, setupApp } from "./setup.js";

let app;
let asha;
let ben;
let trip;

before(async () => {
  app = await setupApp();
  asha = await registerUser(app, "Asha");
  ben = await registerUser(app, "Ben");
  const res = await createTrip(app, asha.token, { travellers: 3, travelStyle: "comfort", countryCode: "in", interests: ["temple", "park"], origin: "Hyderabad" });
  trip = res.body.trip;
  await request(app).post("/api/trips/join").set(auth(ben.token)).send({ inviteCode: res.body.inviteCode });
});
after(closeDb);

const base = () => `/api/trips/${trip.id}`;
const post = (path, token, body) => request(app).post(path).set(auth(token)).send(body);

test("trip preferences are stored and returned", () => {
  assert.equal(trip.travellers, 3);
  assert.equal(trip.travelStyle, "comfort");
  assert.equal(trip.countryCode, "IN");
  assert.deepEqual(trip.interests, ["temple", "park"]);
});

test("PATCH only changes the fields it is given (defaults are not re-applied)", async () => {
  const res = await request(app).patch(base()).set(auth(asha.token)).send({ title: "Goa Reloaded" });
  assert.equal(res.status, 200);
  assert.equal(res.body.trip.title, "Goa Reloaded");
  assert.equal(res.body.trip.budget, 20000);
  assert.equal(res.body.trip.currency, "INR");
});

test("discover endpoints validate input and use the injected services", async () => {
  const bad = await request(app).get("/api/discover/places?lat=abc&lng=1").set(auth(asha.token));
  assert.equal(bad.status, 400);
  const unknown = await request(app).get("/api/discover/places?lat=15&lng=74&categories=nope").set(auth(asha.token));
  assert.equal(unknown.status, 400);
  const ok = await request(app).get("/api/discover/places?lat=15&lng=74&categories=landmark").set(auth(asha.token));
  assert.equal(ok.status, 200);
  assert.equal(ok.body.places[0].name, "Test Fort");
  assert.equal((await request(app).get("/api/discover/places?lat=15&lng=74")).status, 401);
  const guide = await request(app).get("/api/discover/guide?name=Goa").set(auth(asha.token));
  assert.equal(guide.body.title, "Goa");
  const photo = await request(app).get("/api/discover/photo?q=Goa").set(auth(asha.token));
  assert.ok(photo.body.image);
});

test("plan preview schedules places into days with a budget", async () => {
  const places = [
    { id: "node-1", name: "Fort Aguada", category: "landmark", lat: 15.4927, lng: 73.7737 },
    { id: "node-2", name: "Baga Beach", category: "beach", lat: 15.5522, lng: 73.7517 },
    { id: "node-3", name: "Se Cathedral", category: "temple", lat: 15.5009, lng: 73.9116 },
  ];
  const res = await post("/api/plan/preview", asha.token, { places, days: 2, startDate: "2026-12-01", people: 2, style: "balanced", transportMode: "car", distanceKm: 600 });
  assert.equal(res.status, 200);
  assert.equal(res.body.plan.days.length, 2);
  assert.equal(res.body.plan.days.flatMap((d) => d.items).filter((i) => i.kind === "activity").length, 3);
  assert.ok(res.body.budget.total > 0 && res.body.budget.breakdown.intercity > 0);
  const invalid = await post("/api/plan/preview", asha.token, { places: [{ id: "x", name: "Y", category: "bogus", lat: 1, lng: 1 }], days: 1, startDate: "2026-12-01" });
  assert.equal(invalid.status, 400);
});

test("from-plan creates a trip and its itinerary atomically", async () => {
  const body = {
    title: "Planned", destination: "Goa", startDate: "2026-12-10", endDate: "2026-12-11", budget: 15000,
    items: [{ day: "2026-12-10", title: "Fort", lat: 15.49, lng: 73.77, category: "landmark", costEstimate: 100, startTime: "09:00" }, { day: "2026-12-11", title: "Beach", category: "beach" }],
  };
  const res = await post("/api/trips/from-plan", asha.token, body);
  assert.equal(res.status, 201);
  assert.equal(res.body.itemCount, 2);
  const it = await request(app).get(`/api/trips/${res.body.trip.id}/itinerary`).set(auth(asha.token));
  assert.equal(it.body.days.length, 2);
  assert.equal(it.body.days[0].items[0].cost_estimate, 100);
  const outside = await post("/api/trips/from-plan", asha.token, { ...body, items: [{ day: "2027-01-01", title: "Too late" }] });
  assert.equal(outside.status, 400);
  const list = await request(app).get("/api/trips").set(auth(asha.token));
  assert.ok(!list.body.trips.some((t) => t.title === "Planned" && t.id !== res.body.trip.id));
});

test("itinerary: reorder, move between days, route and optimise", async () => {
  const add = (b) => post(`${base()}/itinerary`, asha.token, b).then((r) => r.body.item.id);
  const a = await add({ day: "2026-12-03", title: "A", lat: 15.0, lng: 74.0, startTime: "09:00", category: "landmark" });
  const b = await add({ day: "2026-12-03", title: "B (far)", lat: 15.5, lng: 74.0, startTime: "11:00" });
  const c = await add({ day: "2026-12-03", title: "C (near A)", lat: 15.01, lng: 74.0, startTime: "13:00" });

  const route = await request(app).get(`${base()}/itinerary/route?day=2026-12-03`).set(auth(ben.token));
  assert.equal(route.status, 200);
  assert.deepEqual(route.body.itemIds, [a, b, c]);
  assert.equal(route.body.legs.length, 2);
  assert.equal((await request(app).get(`${base()}/itinerary/route?day=2030-01-01`).set(auth(ben.token))).status, 400);

  const opt = await post(`${base()}/itinerary/optimise`, asha.token, { day: "2026-12-03" });
  assert.equal(opt.status, 200);
  const day = opt.body.days.find((d) => d.day === "2026-12-03");
  assert.deepEqual(day.items.map((i) => i.title), ["A", "C (near A)", "B (far)"]);
  assert.deepEqual(day.items.map((i) => i.start_time), ["09:00", "11:00", "13:00"], "times keep ascending after optimising");

  const moved = await request(app).put(`${base()}/itinerary/order`).set(auth(asha.token)).send({ days: { "2026-12-03": [c, a], "2026-12-04": [b] } });
  assert.equal(moved.status, 200);
  assert.deepEqual(moved.body.days.find((d) => d.day === "2026-12-04").items.map((i) => i.id), [b]);
  const foreign = await request(app).put(`${base()}/itinerary/order`).set(auth(asha.token)).send({ days: { "2026-12-03": [999999] } });
  assert.equal(foreign.status, 404);
});

test("changing trip dates is blocked while stops would fall outside", async () => {
  const res = await request(app).patch(base()).set(auth(asha.token)).send({ endDate: "2026-12-02" });
  assert.equal(res.status, 409);
  assert.match(res.body.error, /outside the new dates/);
});

test("saved places are shared, de-duplicated and removable", async () => {
  const payload = { name: "Dudhsagar Falls", category: "park", lat: 15.31, lng: 74.31, placeRef: "way-42", costEstimate: 400 };
  const first = await post(`${base()}/saved`, asha.token, payload);
  assert.equal(first.status, 201);
  const again = await post(`${base()}/saved`, ben.token, payload);
  assert.equal(again.status, 200);
  assert.equal(again.body.place.id, first.body.place.id);
  const list = await request(app).get(`${base()}/saved`).set(auth(ben.token));
  assert.equal(list.body.places.length, 1);
  assert.equal(list.body.places[0].costEstimate, 400);
  assert.equal((await request(app).delete(`${base()}/saved/${first.body.place.id}`).set(auth(ben.token))).status, 204);
});

test("bookings: create, update without resetting kind, validate dates, permissions", async () => {
  const created = await post(`${base()}/bookings`, asha.token, { kind: "train", title: "Hyderabad → Madgaon", reference: "PNR 1234567890", startDate: "2026-11-30", startTime: "18:30", amount: 2400 });
  assert.equal(created.status, 201);
  const id = created.body.booking.id;
  assert.equal(created.body.booking.amount, 2400);
  const patched = await request(app).patch(`${base()}/bookings/${id}`).set(auth(asha.token)).send({ notes: "Window seats" });
  assert.equal(patched.body.booking.kind, "train");
  assert.equal(patched.body.booking.notes, "Window seats");
  const badDates = await post(`${base()}/bookings`, asha.token, { title: "Bad", startDate: "2026-12-05", endDate: "2026-12-01" });
  assert.equal(badDates.status, 400);
  assert.equal((await request(app).delete(`${base()}/bookings/${id}`).set(auth(ben.token))).status, 403);
  const list = await request(app).get(`${base()}/bookings`).set(auth(ben.token));
  assert.equal(list.body.bookings.length, 1);
  assert.equal((await request(app).delete(`${base()}/bookings/${id}`).set(auth(asha.token))).status, 204);
});

test("packing suggestions skip existing items and can be added in bulk", async () => {
  await post(`${base()}/packing`, asha.token, { label: "Basic first-aid kit" });
  const s = await request(app).get(`${base()}/packing/suggestions`).set(auth(asha.token));
  assert.equal(s.status, 200);
  assert.ok(s.body.suggestions.length > 5);
  assert.ok(!s.body.suggestions.some((x) => x.label === "Basic first-aid kit"));
  assert.ok(s.body.suggestions.some((x) => /temple|footwear/i.test(x.label)), "interests from the trip are used");
  const bulk = await post(`${base()}/packing/bulk`, ben.token, { items: s.body.suggestions.slice(0, 3).map(({ label, category }) => ({ label, category })) });
  assert.equal(bulk.status, 201);
  assert.equal(bulk.body.added, 3);
});

test("safety returns India emergency numbers; summary includes bookings; route endpoint works", async () => {
  const safety = await request(app).get(`${base()}/safety`).set(auth(ben.token));
  assert.equal(safety.status, 200);
  assert.ok(safety.body.numbers.some((n) => n.number === "112"));
  const summary = await request(app).get(`${base()}/summary`).set(auth(ben.token));
  assert.ok(Array.isArray(summary.body.bookings));
  const route = await post("/api/route", asha.token, { points: [{ lat: 15, lng: 74 }, { lat: 15.1, lng: 74.1 }] });
  assert.equal(route.status, 200);
  assert.equal(route.body.legs.length, 1);
  assert.equal((await post("/api/route", asha.token, { points: [{ lat: 15, lng: 74 }] })).status, 400);
});

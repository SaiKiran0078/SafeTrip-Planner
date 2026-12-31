import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { auth, closeDb, createTrip, registerUser, setupApp } from "./setup.js";

let app;
let asha;
let ben;
let outsider;
let trip;
let inviteCode;

before(async () => {
  app = await setupApp();
  asha = await registerUser(app, "Asha");
  ben = await registerUser(app, "Ben");
  outsider = await registerUser(app, "Zed");
  const res = await createTrip(app, asha.token);
  trip = res.body.trip;
  inviteCode = res.body.inviteCode;
});
after(closeDb);

const base = () => `/api/trips/${trip.id}`;

test("creating a trip makes the creator the owner", async () => {
  assert.equal(trip.title, "Goa Getaway");
  const list = await request(app).get("/api/trips").set(auth(asha.token));
  assert.equal(list.body.trips.length, 1);
  assert.equal(list.body.trips[0].role, "owner");
});

test("trip dates are validated", async () => {
  const res = await createTrip(app, asha.token, { startDate: "2026-12-10", endDate: "2026-12-01" });
  assert.equal(res.status, 400);
  const impossible = await createTrip(app, asha.token, { startDate: "2026-02-30", endDate: "2026-03-02" });
  assert.equal(impossible.status, 400);
});

test("non-members cannot see a trip (404, not 403)", async () => {
  const res = await request(app).get(base()).set(auth(outsider.token));
  assert.equal(res.status, 404);
});

test("joining with an invite code adds a member", async () => {
  const bad = await request(app).post("/api/trips/join").set(auth(ben.token)).send({ inviteCode: "nope-nope" });
  assert.equal(bad.status, 404);
  const ok = await request(app).post("/api/trips/join").set(auth(ben.token)).send({ inviteCode });
  assert.equal(ok.status, 201);
  const detail = await request(app).get(base()).set(auth(ben.token));
  assert.equal(detail.body.members.length, 2);
  assert.equal(detail.body.inviteCode, undefined, "members don't see the invite code");
});

test("only the owner can edit a trip", async () => {
  const denied = await request(app).patch(base()).set(auth(ben.token)).send({ title: "Hacked" });
  assert.equal(denied.status, 403);
  const ok = await request(app).patch(base()).set(auth(asha.token)).send({ budget: 30000 });
  assert.equal(ok.body.trip.budget, 30000);
});

test("itinerary: add items, group by day, compute distance", async () => {
  const add = (body) => request(app).post(`${base()}/itinerary`).set(auth(asha.token)).send(body);
  assert.equal((await add({ day: "2026-12-02", title: "Baga Beach", lat: 15.5522, lng: 73.7517 })).status, 201);
  assert.equal((await add({ day: "2026-12-02", title: "Fort Aguada", lat: 15.4927, lng: 73.7737 })).status, 201);
  assert.equal((await add({ day: "2026-12-30", title: "Outside trip" })).status, 400);

  const res = await request(app).get(`${base()}/itinerary`).set(auth(ben.token));
  assert.equal(res.body.days.length, 1);
  assert.equal(res.body.days[0].items.length, 2);
  assert.ok(res.body.days[0].distanceKm > 5 && res.body.days[0].distanceKm < 10);
});

test("expenses: equal split and settlement", async () => {
  const post = (body, token) => request(app).post(`${base()}/expenses`).set(auth(token)).send(body);
  const res = await post(
    { description: "Hotel", category: "stay", amount: 3000, spentOn: "2026-12-01" },
    asha.token
  );
  assert.equal(res.status, 201);
  const s = res.body.summary;
  assert.equal(s.total, 3000);
  assert.equal(s.remaining, 27000);
  assert.deepEqual(s.settlements.map((x) => [x.fromName, x.toName, x.amount]), [["Ben", "Asha", 1500]]);

  // Ben paid for dinner but only Asha and Ben share it
  const dinner = await post(
    { description: "Dinner", category: "food", amount: 1000.5, spentOn: "2026-12-02" },
    ben.token
  );
  assert.equal(dinner.status, 201);
  const net = dinner.body.summary.balances.reduce((sum, b) => sum + b.balance, 0);
  assert.equal(Number(net.toFixed(2)), 0, "balances must always sum to zero");
});

test("expenses reject non-members in the split", async () => {
  const res = await request(app)
    .post(`${base()}/expenses`)
    .set(auth(asha.token))
    .send({ description: "Taxi", amount: 500, spentOn: "2026-12-02", splitAmong: [asha.user.id, outsider.user.id] });
  assert.equal(res.status, 400);
});

test("packing list: add, tick, delete", async () => {
  const add = await request(app).post(`${base()}/packing`).set(auth(asha.token)).send({ label: "Sunscreen" });
  assert.equal(add.status, 201);
  const id = add.body.item.id;
  const tick = await request(app).patch(`${base()}/packing/${id}`).set(auth(ben.token)).send({ checked: true });
  assert.equal(tick.body.item.checked, true);
  assert.equal((await request(app).delete(`${base()}/packing/${id}`).set(auth(ben.token))).status, 204);
});

test("documents: upload, list, download; bad types rejected", async () => {
  const up = await request(app)
    .post(`${base()}/documents`)
    .set(auth(asha.token))
    .attach("file", Buffer.from("PNR: ABC123"), { filename: "ticket.txt", contentType: "text/plain" });
  assert.equal(up.status, 201);
  const id = up.body.document.id;

  const dl = await request(app).get(`${base()}/documents/${id}/download`).set(auth(ben.token));
  assert.equal(dl.status, 200);
  assert.equal(dl.text, "PNR: ABC123");

  const bad = await request(app)
    .post(`${base()}/documents`)
    .set(auth(asha.token))
    .attach("file", Buffer.from("MZ"), { filename: "virus.exe", contentType: "application/x-msdownload" });
  assert.equal(bad.status, 415);

  const outsiderDl = await request(app).get(`${base()}/documents/${id}/download`).set(auth(outsider.token));
  assert.equal(outsiderDl.status, 404);
});

test("weather uses the (fake) service and filters to trip dates", async () => {
  const res = await request(app).get(`${base()}/weather`).set(auth(asha.token));
  assert.equal(res.status, 200);
  assert.equal(res.body.days.length, 1);
  assert.equal(res.body.days[0].summary, "Clear sky");
});

test("summary bundles everything for offline use", async () => {
  const res = await request(app).get(`${base()}/summary`).set(auth(ben.token));
  assert.equal(res.status, 200);
  assert.ok(res.body.itinerary.length && res.body.expenses.expenses.length && res.body.members.length);
});

test("members can leave but the owner cannot", async () => {
  const ownerLeave = await request(app).delete(`${base()}/members/${asha.user.id}`).set(auth(asha.token));
  assert.equal(ownerLeave.status, 400);
  const memberLeave = await request(app).delete(`${base()}/members/${ben.user.id}`).set(auth(ben.token));
  assert.equal(memberLeave.status, 409, "a member referenced by an expense split cannot leave");
  const kick = await request(app).delete(`${base()}/members/${asha.user.id}`).set(auth(ben.token));
  assert.equal(kick.status, 403);
});

test("only the owner can delete the trip", async () => {
  assert.equal((await request(app).delete(base()).set(auth(ben.token))).status, 403);
  assert.equal((await request(app).delete(base()).set(auth(asha.token))).status, 204);
  assert.equal((await request(app).get(base()).set(auth(asha.token))).status, 404);
});

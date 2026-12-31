import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { auth, closeDb, createTrip, registerUser, setupApp } from "./setup.js";

let app, asha, ben, cara, trip, code;
before(async () => {
  app = await setupApp();
  asha = await registerUser(app, "Asha");
  ben = await registerUser(app, "Ben");
  cara = await registerUser(app, "Cara");
  const res = await createTrip(app, asha.token);
  trip = res.body.trip;
  code = res.body.inviteCode;
});
after(closeDb);

const base = () => `/api/trips/${trip.id}`;
const join = (who, inviteCode) => request(app).post("/api/trips/join").set(auth(who.token)).send({ inviteCode });
const currentCode = async () => (await request(app).get(base()).set(auth(asha.token))).body.inviteCode;

test("a removed member cannot rejoin with the old code", async () => {
  await join(ben, code);
  assert.equal((await request(app).delete(`${base()}/members/${ben.user.id}`).set(auth(asha.token))).status, 204);
  assert.equal((await join(ben, code)).status, 404);
  assert.notEqual(await currentCode(), code);
});

test("only the owner can make a new code; leaving keeps the code", async () => {
  const fresh = await currentCode();
  await join(cara, fresh);
  assert.equal((await request(app).post(`${base()}/invite-code`).set(auth(cara.token))).status, 403);
  await request(app).delete(`${base()}/members/${cara.user.id}`).set(auth(cara.token));
  assert.equal(await currentCode(), fresh);
  const reset = await request(app).post(`${base()}/invite-code`).set(auth(asha.token));
  assert.equal(reset.status, 200);
  assert.equal((await join(cara, fresh)).status, 404);
  assert.equal((await join(cara, reset.body.inviteCode)).status, 201);
});

test("an expense can be corrected by its payer or the owner", async () => {
  const add = await request(app).post(`${base()}/expenses`).set(auth(asha.token)).send({ description: "Cab", amount: 100, spentOn: "2026-12-02" });
  assert.equal(add.status, 201);
  const url = `${base()}/expenses/${add.body.id}`;
  assert.equal((await request(app).patch(url).set(auth(cara.token)).send({ amount: 5 })).status, 403);
  const changed = await request(app).patch(url).set(auth(asha.token)).send({ amount: 300, description: "Taxi" });
  assert.equal(changed.status, 200);
  assert.equal(changed.body.summary.total, 300);
  assert.equal(changed.body.summary.expenses[0].description, "Taxi");
  assert.equal(changed.body.summary.expenses[0].category, "other");
  assert.equal((await request(app).patch(url).set(auth(asha.token)).send({ splitAmong: [999999] })).status, 400);
});

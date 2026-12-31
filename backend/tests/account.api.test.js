import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { setupApp, registerUser, createTrip, auth, closeDb } from "./setup.js";
import db from "../src/db/knex.js";

let app;
before(async () => { app = await setupApp(); });
after(closeDb);

test("changing the password signs out old sessions and checks the current one", async () => {
  const { token } = await registerUser(app, "Pia");
  const wrong = await request(app).put("/api/auth/password").set(auth(token)).send({ currentPassword: "nope-nope", newPassword: "brandnew123" });
  assert.equal(wrong.status, 400);
  const ok = await request(app).put("/api/auth/password").set(auth(token)).send({ currentPassword: "password123", newPassword: "brandnew123" });
  assert.equal(ok.status, 200);
  assert.equal((await request(app).get("/api/auth/me").set(auth(token))).status, 401);
  assert.equal((await request(app).get("/api/auth/me").set(auth(ok.body.token))).status, 200);
  const login = await request(app).post("/api/auth/login").send({ email: "pia@example.com", password: "brandnew123" });
  assert.equal((await request(app).get("/api/auth/me").set(auth(login.body.token))).status, 200);
});

test("deleting an account removes owned trips and keeps shared expenses readable", async () => {
  const owner = await registerUser(app, "Olive");
  const leaver = await registerUser(app, "Liam");
  const shared = (await createTrip(app, owner.token)).body.trip;
  const own = (await createTrip(app, leaver.token)).body.trip;
  await request(app).post(`/api/trips/${shared.id}/members`).set(auth(owner.token)).send({ email: "liam@example.com" });
  const spend = await request(app).post(`/api/trips/${shared.id}/expenses`).set(auth(leaver.token))
    .send({ description: "Cab", amount: 500, paidBy: leaver.user.id, splitAmong: [owner.user.id, leaver.user.id], category: "transport", spentOn: "2026-12-02" });
  assert.equal(spend.status, 201, JSON.stringify(spend.body));

  const refused = await request(app).delete("/api/auth/me").set(auth(leaver.token)).send({ password: "wrong-one" });
  assert.equal(refused.status, 400);
  const gone = await request(app).delete("/api/auth/me").set(auth(leaver.token)).send({ password: "password123" });
  assert.equal(gone.status, 204);

  assert.equal((await request(app).get("/api/auth/me").set(auth(leaver.token))).status, 401);
  assert.equal(await db("trips").where({ id: own.id }).first(), undefined);
  const row = await db("users").where({ id: leaver.user.id }).first();
  assert.equal(row.name, "Former member");
  assert.ok(!row.email.includes("liam"));
  assert.equal((await request(app).get(`/api/trips/${shared.id}/expenses`).set(auth(owner.token))).status, 200);
  assert.equal((await request(app).post("/api/auth/register").send({ name: "Liam", email: "liam@example.com", password: "password123" })).status, 201);
});

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { auth, closeDb, registerUser, setupApp } from "./setup.js";

let app;
before(async () => { app = await setupApp(); });
after(closeDb);

test("register returns a token and rejects duplicates", async () => {
  const { res } = await registerUser(app, "Asha");
  assert.equal(res.status, 201);
  assert.ok(res.body.token);
  assert.equal(res.body.user.email, "asha@example.com");

  const dup = await registerUser(app, "Asha");
  assert.equal(dup.res.status, 409);
});

test("register validates input", async () => {
  const res = await request(app).post("/api/auth/register").send({ name: "A", email: "nope", password: "123" });
  assert.equal(res.status, 400);
  assert.equal(res.body.error, "Validation failed");
  assert.ok(res.body.details.length >= 3);
});

test("login works and wrong password is rejected", async () => {
  await registerUser(app, "Ben");
  const ok = await request(app).post("/api/auth/login").send({ email: "ben@example.com", password: "password123" });
  assert.equal(ok.status, 200);
  const bad = await request(app).post("/api/auth/login").send({ email: "ben@example.com", password: "wrong-pass" });
  assert.equal(bad.status, 401);
});

test("protected routes need a valid token", async () => {
  assert.equal((await request(app).get("/api/trips")).status, 401);
  assert.equal((await request(app).get("/api/trips").set(auth("garbage"))).status, 401);
  const { token } = await registerUser(app, "Chen");
  const me = await request(app).get("/api/auth/me").set(auth(token));
  assert.equal(me.status, 200);
  assert.equal(me.body.user.name, "Chen");
});

test("health and database readiness endpoints are public", async () => {
  const res = await request(app).get("/health");
  assert.equal(res.body.status, "ok");
  const ready = await request(app).get("/ready");
  assert.equal(ready.status, 200);
  assert.equal(ready.body.status, "ready");
});

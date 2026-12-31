import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { auth, closeDb, createTrip, registerUser, setupApp } from "./setup.js";

let app;
let asha;
let ben;
let outsider;
let base;

before(async () => {
  app = await setupApp();
  asha = await registerUser(app, "Asha");
  ben = await registerUser(app, "Ben");
  outsider = await registerUser(app, "Omar");
  const res = await createTrip(app, asha.token);
  base = `/api/trips/${res.body.trip.id}/board`;
  await request(app).post("/api/trips/join").set(auth(ben.token)).send({ inviteCode: res.body.inviteCode });
});
after(closeDb);

const call = (method, path, who, body) => request(app)[method](`${base}${path}`).set(auth(who.token)).send(body);

test("the board is private to trip members", async () => {
  assert.equal((await call("get", "", outsider)).status, 404);
  assert.equal((await request(app).get(base)).status, 401);
});

test("notes: add, pin by anyone, edit by author only, delete by author or owner", async () => {
  assert.equal((await call("post", "/notes", ben, { body: "   " })).status, 400);
  const added = await call("post", "/notes", ben, { body: "Carry cash for the ferry" });
  assert.equal(added.status, 201);
  const note = added.body.notes[0];
  assert.equal(note.authorName, "Ben");

  const pinned = await call("patch", `/notes/${note.id}`, asha, { pinned: true });
  assert.equal(pinned.body.notes[0].pinned, true);
  assert.equal((await call("patch", `/notes/${note.id}`, asha, { body: "Changed" })).status, 403);

  const mine = (await call("post", "/notes", asha, { body: "Owner note" })).body.notes.find((n) => n.body === "Owner note");
  assert.equal((await call("delete", `/notes/${mine.id}`, ben)).status, 403);
  assert.equal((await call("delete", `/notes/${note.id}`, asha)).status, 204);
});

test("polls: one vote per member, changeable, withdrawable and locked when closed", async () => {
  assert.equal((await call("post", "/polls", asha, { question: "Where?", options: ["Goa", "goa"] })).status, 400);
  const created = await call("post", "/polls", asha, { question: "First evening?", options: ["Beach", "Old town"] });
  assert.equal(created.status, 201);
  const id = created.body.polls[0].id;

  await call("put", `/polls/${id}/vote`, ben, { option: 0 });
  const changed = await call("put", `/polls/${id}/vote`, ben, { option: 1 });
  assert.equal(changed.body.polls[0].totalVotes, 1);
  assert.equal(changed.body.polls[0].myVote, 1);
  assert.deepEqual(changed.body.polls[0].options[1].voters, ["Ben"]);

  assert.equal((await call("put", `/polls/${id}/vote`, ben, { option: 5 })).status, 400);
  assert.equal((await call("put", `/polls/${id}/vote`, ben, { option: null })).body.polls[0].totalVotes, 0);

  assert.equal((await call("patch", `/polls/${id}`, ben, { closed: true })).status, 403);
  assert.equal((await call("patch", `/polls/${id}`, asha, { closed: true })).status, 200);
  assert.equal((await call("put", `/polls/${id}/vote`, ben, { option: 0 })).status, 409);
  assert.equal((await call("delete", `/polls/${id}`, asha)).status, 204);
});

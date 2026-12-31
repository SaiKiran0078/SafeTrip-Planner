import test from "node:test";
import assert from "node:assert/strict";
import { compareOptions } from "../src/services/budget.js";

test("compares travel modes and stay styles for the group", () => {
  const o = compareOptions({ days: 3, people: 3, distanceKm: 100 });
  assert.equal(o.travel.length, 4);
  assert.equal(o.stays.find((s) => s.style === "budget").total, 1300 * 2 * 2);
  assert.deepEqual(compareOptions({ days: 1, people: 1 }).travel, []);
});

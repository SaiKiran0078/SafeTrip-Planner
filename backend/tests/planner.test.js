import test from "node:test";
import assert from "node:assert/strict";
import { buildItinerary, orderByProximity, splitEven, addDays } from "../src/services/planner.js";
import { estimateBudget, intercityCost } from "../src/services/budget.js";
import { suggestPacking } from "../src/services/packing.js";
import { emergencyFor } from "../src/data/emergency.js";
import { estimateLeg } from "../src/utils/geo.js";

const mk = (id, name, lat, lng, category = "landmark", extra = {}) => ({ id, name, lat, lng, category, group: category === "restaurant" ? "eat" : "see", costEstimate: 100, durationMin: 60, ...extra });

// Two clusters ~25 km apart: Charminar-ish area and Hussain Sagar-ish area (illustrative coordinates).
const oldCity = [mk("a", "Old Fort", 17.36, 78.47), mk("b", "Old Market", 17.362, 78.474), mk("c", "Old Mosque", 17.358, 78.476)];
const lakeSide = [mk("d", "Lake View", 17.42, 78.47), mk("e", "Lake Park", 17.423, 78.473), mk("f", "Lake Museum", 17.425, 78.468)];

test("splitEven spreads items without losing any", () => {
  assert.deepEqual(splitEven([1, 2, 3, 4, 5], 2).map((c) => c.length), [3, 2]);
  assert.deepEqual(splitEven([1], 3).map((c) => c.length), [1, 0, 0]);
});

test("addDays handles month boundaries", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("orderByProximity visits nearby stops together", () => {
  const order = orderByProximity([...oldCity, ...lakeSide]).map((p) => p.id).join("");
  assert.ok(/^(abc|acb|bac|bca|cab|cba)(def|dfe|efd|edf|fde|fed)$/.test(order) || /^(def|dfe|efd|edf|fde|fed)(abc|acb|bac|bca|cab|cba)$/.test(order), order);
});

test("buildItinerary groups geographically, times the day and keeps every stop", () => {
  const plan = buildItinerary({ places: [...oldCity, ...lakeSide], days: 2, startDate: "2026-12-01", pace: "balanced" });
  assert.equal(plan.days.length, 2);
  const day1 = plan.days[0].items.filter((i) => i.kind === "activity").map((i) => i.placeRef);
  const day2 = plan.days[1].items.filter((i) => i.kind === "activity").map((i) => i.placeRef);
  assert.equal(day1.length + day2.length, 6);
  const sameCluster = (ids) => ids.every((id) => "abc".includes(id)) || ids.every((id) => "def".includes(id));
  assert.ok(sameCluster(day1) && sameCluster(day2), "each day stays in one area");
  assert.equal(plan.days[0].items[0].startTime, "09:00");
  assert.equal(plan.days[1].date, "2026-12-02");
  // lunch and dinner slots exist and times never go backwards
  const meals = plan.days[0].items.filter((i) => i.kind === "meal");
  assert.equal(meals.length, 2);
  const times = plan.days[0].items.map((i) => i.startTime);
  assert.deepEqual([...times].sort(), times);
});

test("buildItinerary uses nearby food places for meals and never reuses one", () => {
  const food = [mk("r1", "Biryani House", 17.361, 78.472, "restaurant"), mk("r2", "Dosa Corner", 17.359, 78.471, "restaurant")];
  const plan = buildItinerary({ places: oldCity, foodPool: food, days: 1, startDate: "2026-12-01" });
  const meals = plan.days[0].items.filter((i) => i.kind === "meal");
  assert.equal(meals.length, 2);
  assert.notEqual(meals[0].placeRef, meals[1].placeRef);
  assert.ok(meals[0].title.startsWith("Lunch: "));
});

test("buildItinerary warns when a day is overloaded and with includeMeals=false adds no generic meals", () => {
  const many = Array.from({ length: 9 }, (_, i) => mk(`p${i}`, `Stop ${i}`, 17.36 + i * 0.002, 78.47));
  const plan = buildItinerary({ places: many, days: 1, startDate: "2026-12-01", pace: "relaxed", includeMeals: false });
  assert.ok(plan.warnings.length >= 1);
  assert.equal(plan.days[0].items.filter((i) => i.kind === "meal").length, 0);
});

test("hotels are kept out of the schedule", () => {
  const plan = buildItinerary({ places: [...oldCity, mk("h", "Grand Hotel", 17.36, 78.47, "hotel", { group: "stay" })], days: 1, startDate: "2026-12-01" });
  assert.equal(plan.stays.length, 1);
  assert.ok(!plan.days[0].items.some((i) => i.title === "Grand Hotel"));
});

test("estimateLeg inflates straight-line distance", () => {
  const leg = estimateLeg({ lat: 17.36, lng: 78.47 }, { lat: 17.42, lng: 78.47 });
  assert.ok(leg.distanceKm > 8 && leg.distanceKm < 11, String(leg.distanceKm));
  assert.ok(leg.durationMin > 10);
});

test("budget: scales with people, style and nights and lists assumptions", () => {
  const a = estimateBudget({ days: 3, people: 2, style: "balanced", activityCostPerPerson: 500 });
  assert.equal(a.breakdown.stay, 2 * 1 * 3000);
  assert.equal(a.breakdown.food, 3 * 2 * 850);
  assert.equal(a.breakdown.activities, 1000);
  assert.equal(a.total, a.breakdown.stay + a.breakdown.food + a.breakdown.local + a.breakdown.activities + a.breakdown.intercity + a.breakdown.buffer);
  assert.ok(a.assumptions.length >= 5);
  assert.equal(a.confidence, "medium");
  const b = estimateBudget({ days: 3, people: 5, style: "budget" });
  assert.equal(b.breakdown.stay, 2 * 3 * 1300, "5 people need 3 double rooms");
  assert.equal(estimateBudget({ days: 2, people: 2, countryCode: "TH" }).confidence, "low");
});

test("intercity cost by mode", () => {
  assert.equal(intercityCost({ mode: "none", distanceKm: 500, people: 2 }).total, 0);
  assert.equal(intercityCost({ mode: "car", distanceKm: 100, people: 4 }).total, 200 * 14);
  assert.equal(intercityCost({ mode: "train", distanceKm: 100, people: 2 }).total, Math.round(200 * 1.8 * 2));
  assert.ok(intercityCost({ mode: "flight", distanceKm: 300, people: 1 }).total >= 7000);
});

test("packing suggestions react to weather and interests and never duplicate", () => {
  const hot = suggestPacking({ days: 4, forecast: [{ tempMax: 36, tempMin: 26, rainChance: 10 }], interests: ["temple", "beach"] });
  const labels = hot.map((s) => s.label);
  assert.ok(labels.includes("Sunscreen (SPF 30+)"));
  assert.ok(labels.includes("Swimwear and quick-dry towel"));
  assert.ok(labels.includes("Modest clothes covering shoulders and knees"));
  assert.ok(!labels.some((l) => /umbrella/i.test(l)));
  assert.equal(new Set(labels.map((l) => l.toLowerCase())).size, labels.length);
  const cold = suggestPacking({ days: 10, forecast: [{ tempMax: 10, tempMin: 2, rainChance: 80 }], countryCode: "JP" });
  const cl = cold.map((s) => s.label);
  assert.ok(cl.includes("Warm layers and thermals") && cl.some((l) => /umbrella/i.test(l)) && cl.includes("Passport and visa copies"));
  assert.ok(cl.some((l) => /laundry/.test(l)));
});

test("emergency numbers: India list and generic fallback", () => {
  const india = emergencyFor("in");
  assert.equal(india.verified, true);
  assert.ok(india.numbers.some((n) => n.number === "112") && india.numbers.some((n) => n.number === "1363"));
  const unknown = emergencyFor("ZZ");
  assert.equal(unknown.verified, false);
  assert.equal(unknown.numbers[0].number, "112");
});

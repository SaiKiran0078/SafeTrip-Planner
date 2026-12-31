import test from "node:test";
import assert from "node:assert/strict";
import { fromMinor, haversineKm, isValidDateString, newInviteCode, toDateString, toMinor } from "../src/utils/helpers.js";
import { createWeatherService } from "../src/services/weather.js";

test("money helpers avoid float errors", () => {
  assert.equal(toMinor(0.1 + 0.2), 30);
  assert.equal(toMinor(12.5), 1250);
  assert.equal(fromMinor(1250), 12.5);
});

test("strict calendar date validation", () => {
  assert.equal(isValidDateString("2026-12-01"), true);
  assert.equal(isValidDateString("2026-02-30"), false);
  assert.equal(isValidDateString("2026-2-01"), false);
});

test("haversineKm: Delhi -> Jaipur is roughly 235 km", () => {
  const d = haversineKm({ lat: 28.6139, lng: 77.209 }, { lat: 26.9124, lng: 75.7873 });
  assert.ok(d > 220 && d < 250, `got ${d}`);
});

test("invite codes are 10 hex chars and unique", () => {
  const a = newInviteCode();
  assert.match(a, /^[0-9a-f]{10}$/);
  assert.notEqual(a, newInviteCode());
});

test("toDateString handles Date and string", () => {
  assert.equal(toDateString(new Date("2026-12-01T00:00:00Z")), "2026-12-01");
  assert.equal(toDateString("2026-12-01 00:00:00"), "2026-12-01");
});

test("weather service maps Open-Meteo output and caches", async () => {
  let calls = 0;
  const fakeFetch = async () => {
    calls++;
    return {
      ok: true,
      json: async () => ({
        daily: {
          time: ["2026-12-01"],
          weathercode: [63],
          temperature_2m_max: [29],
          temperature_2m_min: [21],
          precipitation_probability_max: [70],
        },
      }),
    };
  };
  const svc = createWeatherService({ fetchImpl: fakeFetch });
  const a = await svc.forecast(15.29, 74.12);
  await svc.forecast(15.29, 74.12);
  assert.equal(calls, 1, "second call should be served from cache");
  assert.deepEqual(a[0], { date: "2026-12-01", summary: "Rain", tempMax: 29, tempMin: 21, rainChance: 70 });
});

test("weather service throws on upstream errors", async () => {
  const svc = createWeatherService({ fetchImpl: async () => ({ ok: false, status: 500 }) });
  await assert.rejects(() => svc.geocode("Goa"), /500/);
});

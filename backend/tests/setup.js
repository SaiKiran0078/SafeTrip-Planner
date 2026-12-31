/** Shared helpers for API tests: in-memory DB + app with a fake weather service. */
import request from "supertest";
import db from "../src/db/knex.js";
import { createApp } from "../src/app.js";

export const fakeWeather = {
  geocode: async (q) => [{ name: q, country: "Testland", lat: 15.3, lng: 74.1 }],
  forecast: async () => [
    { date: "2026-12-02", summary: "Clear sky", tempMax: 31, tempMin: 22, rainChance: 5 },
  ],
};

export const fakeDiscovery = {
  places: async ({ lat, lng, categories }) => ({
    center: { lat, lng }, radiusKm: 12, count: 1, counts: { [categories[0]]: 1 }, attribution: "OpenStreetMap contributors",
    places: [{ id: "node-1", name: "Test Fort", category: categories[0], lat: lat + 0.01, lng, score: 5 }],
  }),
  landmarks: async () => ({ count: 0, places: [], attribution: "test" }),
  destinationSummary: async () => ({ title: "Goa", image: "https://upload.wikimedia.org/goa.jpg", url: "https://en.wikipedia.org/wiki/Goa" }),
  guide: async ({ name }) => ({ title: name, summary: "A test guide.", travel: null, attribution: "test" }),
  wikiInfo: async () => ({ title: "Test", extract: "Extract" }),
};

export const fakeRouting = {
  route: async (points) => ({
    source: "estimate", estimated: true, distanceKm: 10, durationMin: 20,
    legs: points.slice(1).map(() => ({ distanceKm: 5, durationMin: 10 })), geometry: points.map((p) => [p.lat, p.lng]),
  }),
};

export const fakeGeocoder = { search: (q) => fakeWeather.geocode(q) };

export async function setupApp() {
  await db.migrate.latest();
  return createApp({ weather: fakeWeather, discovery: fakeDiscovery, routing: fakeRouting, geocoder: fakeGeocoder });
}

export async function registerUser(app, name, email = `${name.toLowerCase()}@example.com`) {
  const res = await request(app).post("/api/auth/register").send({ name, email, password: "password123" });
  return { token: res.body.token, user: res.body.user, res };
}

export const auth = (token) => ({ Authorization: `Bearer ${token}` });

export async function createTrip(app, token, overrides = {}) {
  const res = await request(app)
    .post("/api/trips")
    .set(auth(token))
    .send({
      title: "Goa Getaway",
      destination: "Goa",
      startDate: "2026-12-01",
      endDate: "2026-12-05",
      currency: "INR",
      budget: 20000,
      ...overrides,
    });
  return res;
}

export const closeDb = () => db.destroy();

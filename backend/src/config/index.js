import "dotenv/config";

const env = process.env.NODE_ENV || "development";

if (env === "production" && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || process.env.JWT_SECRET.startsWith("replace-with"))) {
  throw new Error("JWT_SECRET must be set to a strong random value (32+ chars) in production");
}

const list = (value, fallback) =>
  (value || fallback).split(",").map((s) => s.trim()).filter(Boolean);

export const config = {
  env,
  port: Number(process.env.PORT) || 4000,
  jwtSecret: process.env.JWT_SECRET || "dev-only-secret-change-me",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  corsOrigin: list(process.env.CORS_ORIGIN, "http://localhost:5173"),
  uploadDir: process.env.UPLOAD_DIR || "uploads",
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB) || 5,
  // Public data providers. Wikimedia and Overpass ask API clients to identify themselves.
  userAgent: process.env.APP_USER_AGENT || "SafeTrip/3.7 (self-hosted travel planner; set APP_USER_AGENT with a contact URL)",
  overpassUrls: list(
    process.env.OVERPASS_URLS,
    "https://overpass-api.de/api/interpreter,https://overpass.kumi.systems/api/interpreter"
  ),
  osrmUrl: (process.env.OSRM_URL || "https://router.project-osrm.org").replace(/\/+$/, ""),
  // Second router tried when the first one does not answer.
  osrmFallbackUrl: (process.env.OSRM_FALLBACK_URL ?? "https://routing.openstreetmap.de/routed-car").replace(/\/+$/, ""),
  // Place search (towns, temples, sights, shops). Set PHOTON_URL="" to use the town search only.
  photonUrl: (process.env.PHOTON_URL ?? "https://photon.komoot.io").replace(/\/+$/, ""),
  searchCentre: { lat: Number(process.env.SEARCH_LAT) || 20.59, lng: Number(process.env.SEARCH_LNG) || 78.96 },
  // Number of reverse proxies in front of the API (nginx in Docker Compose = 1).
  trustProxy: process.env.TRUST_PROXY ?? (env === "production" ? "1" : "0"),
};

import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import { config } from "./config/index.js";
import authRouter from "./routes/auth.js";
import tripsRouter from "./routes/trips.js";
import { geocodeRouter } from "./routes/weather.js";
import { discoverRouter } from "./routes/discover.js";
import { planRouter } from "./routes/plan.js";
import { routeRouter } from "./routes/route.js";
import { requireAuth } from "./middleware/auth.js";
import { errorHandler, notFound } from "./middleware/error.js";
import { createWeatherService } from "./services/weather.js";
import { createDiscoveryService } from "./services/discovery.js";
import { createRouteService } from "./services/route.js";
import { createGeocodeService } from "./services/geocode.js";
import db from "./db/knex.js";

const trustProxy = (value) => (/^\d+$/.test(String(value)) ? Number(value) : value === "true" ? true : value === "false" ? false : value);

/** App factory: external-data services can be swapped in tests so nothing touches the network. */
export function createApp({ weather = createWeatherService(), discovery = createDiscoveryService(), routing = createRouteService(), geocoder = createGeocodeService({ weather }) } = {}) {
  const app = express();
  app.locals.weather = weather;
  app.locals.discovery = discovery;
  app.locals.routing = routing;

  app.set("trust proxy", trustProxy(config.trustProxy));
  app.disable("x-powered-by");
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: "200kb" }));
  if (config.env !== "test") app.use(morgan(config.env === "production" ? "combined" : "dev"));

  app.get("/health", (_req, res) => res.json({ status: "ok", uptime: Math.floor(process.uptime()) }));
  app.get("/ready", async (_req, res) => {
    try {
      await db.raw("select 1");
      res.json({ status: "ready" });
    } catch {
      res.status(503).json({ status: "not-ready" });
    }
  });

  // Lightweight API-wide abuse protection; authentication and upstream-heavy routes have tighter limits.
  const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 1500, standardHeaders: true, legacyHeaders: false });
  app.use("/api", apiLimiter);

  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 50, standardHeaders: true, legacyHeaders: false });
  const discoverLimiter = rateLimit({ windowMs: 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false });
  const test = config.env === "test";

  app.use("/api/auth", test ? [] : [authLimiter], authRouter);
  app.use("/api/trips", tripsRouter);
  app.use("/api/geocode", requireAuth, geocodeRouter(geocoder));
  app.use("/api/discover", test ? [] : [discoverLimiter], (req, res, next) => (req.path === "/photo" ? next() : requireAuth(req, res, next)), discoverRouter);
  app.use("/api/plan", requireAuth, planRouter);
  app.use("/api/route", requireAuth, routeRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

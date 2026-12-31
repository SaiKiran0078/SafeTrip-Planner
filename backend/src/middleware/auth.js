import jwt from "jsonwebtoken";
import db from "../db/knex.js";
import { config } from "../config/index.js";
import { AppError, asyncHandler } from "../utils/helpers.js";

export const signToken = (userId, version = 0) =>
  jwt.sign({ sub: userId, v: version }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });

/** Requires a valid `Authorization: Bearer <token>` header. Sets req.user. */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) throw new AppError(401, "Authentication required");

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new AppError(401, "Invalid or expired token");
  }
  const user = await db("users").where({ id: payload.sub }).whereNull("deleted_at").first("id", "name", "email", "token_version");
  if (!user) throw new AppError(401, "User no longer exists");
  // A password change raises the version, which signs out every other device.
  if ((payload.v ?? 0) !== user.token_version) throw new AppError(401, "Session ended. Please log in again.");
  req.user = { id: user.id, name: user.name, email: user.email };
  next();
});

/**
 * For routes shaped /trips/:tripId/... - verifies the caller is a trip member.
 * Sets req.trip and req.membership. Non-members get 404 (don't leak existence).
 */
export const requireTripMember = asyncHandler(async (req, _res, next) => {
  const tripId = Number(req.params.tripId);
  if (!Number.isInteger(tripId)) throw new AppError(400, "Invalid trip id");
  const membership = await db("trip_members").where({ trip_id: tripId, user_id: req.user.id }).first();
  if (!membership) throw new AppError(404, "Trip not found");
  req.trip = await db("trips").where({ id: tripId }).first();
  req.membership = membership;
  next();
});

export const requireTripOwner = (req, _res, next) => {
  if (req.membership.role !== "owner") return next(new AppError(403, "Only the trip owner can do this"));
  next();
};

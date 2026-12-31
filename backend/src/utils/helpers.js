import crypto from "node:crypto";

/** Error carrying an HTTP status; the error middleware turns it into JSON. */
export class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** Express 4 does not catch rejected promises - this wrapper does. */
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

/** 12.5 -> 1250 (minor units). Always store money as integers. */
export const toMinor = (amount) => {
  const value = Number(amount);
  if (!Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER / 100) {
    throw new AppError(400, "Amount is outside the supported range");
  }
  return Math.round((value + Number.EPSILON) * 100);
};

/** Strictly validate calendar dates instead of accepting regex-shaped invalid dates. */
export function isValidDateString(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

/** 1250 -> 12.5 */
export const fromMinor = (minor) => Number((minor / 100).toFixed(2));

export const newInviteCode = () => crypto.randomBytes(5).toString("hex");

/** Great-circle distance between two coordinates in kilometres. */
export function haversineKm(a, b) {
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Normalises DB date values (Date | string) to "YYYY-MM-DD". */
export function toDateString(value) {
  if (!value) return value;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

/** Every calendar date from start to end inclusive ("YYYY-MM-DD"), UTC-safe. */
export function datesBetween(start, end, max = 400) {
  const out = [];
  const d = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  while (d <= last && out.length < max) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

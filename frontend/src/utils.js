/** All dates are "YYYY-MM-DD" strings; work in UTC to avoid time-zone off-by-one bugs. */
export function datesBetween(start, end) {
  const out = [];
  const d = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  while (d <= last && out.length < 400) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Today's date in the browser's local time zone (UTC would be a day behind in India before 05:30). */
export function todayStr() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
}

export function formatDate(iso, opts = { day: "numeric", month: "short", year: "numeric" }) {
  if (!iso) return "";
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { ...opts, timeZone: "UTC" });
}

export function money(amount, currency = "INR") {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: amount % 1 ? 2 : 0 }).format(amount || 0);
}

export function daysUntil(iso) {
  return Math.round((new Date(`${iso}T00:00:00Z`) - new Date(`${todayStr()}T00:00:00Z`)) / 86400000);
}

export function tripStatus(trip) {
  const start = daysUntil(trip.startDate);
  const end = daysUntil(trip.endDate);
  if (end < 0) return { key: "done", label: "Completed", countdown: "Trip completed" };
  if (start <= 0) return { key: "live", label: "In progress", countdown: end === 0 ? "Last day of your trip" : `Day ${1 - start} of ${1 - start + end}` };
  return { key: "upcoming", label: "Upcoming", countdown: start === 1 ? "Leaves tomorrow" : `In ${start} days` };
}

export function tripLength(trip) {
  return Math.round((new Date(`${trip.endDate}T00:00:00Z`) - new Date(`${trip.startDate}T00:00:00Z`)) / 86400000) + 1;
}

export function duration(min) {
  if (min == null) return "";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}

export const routeCode = (name = "") => (name.replace(/[^A-Za-z]/g, "").slice(0, 3) || "TRP").toUpperCase();

export const initials = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("") || "?";

/** External navigation links (open in the phone's maps app). */
export const mapsPlace = (lat, lng, name) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name ? `${name} ${lat},${lng}` : `${lat},${lng}`)}`;
export function mapsDirections(points) {
  if (points.length < 2) return null;
  const q = (p) => `${p.lat},${p.lng}`;
  const mid = points.slice(1, -1).slice(0, 8).map(q).join("|");
  return `https://www.google.com/maps/dir/?api=1&origin=${q(points[0])}&destination=${q(points[points.length - 1])}${mid ? `&waypoints=${encodeURIComponent(mid)}` : ""}&travelmode=driving`;
}

export const whatsappLink = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Merge OSM places with Wikipedia landmarks: same-name entries share the Wikipedia photo and description. */
export function mergePlaces(osmPlaces, wikiPlaces) {
  const byName = new Map(wikiPlaces.map((w) => [w.name.toLowerCase(), w]));
  const used = new Set();
  const merged = osmPlaces.map((p) => {
    const w = byName.get(p.name.toLowerCase());
    if (!w) return p;
    used.add(w.id);
    return { ...p, image: w.image, description: w.description, wikipedia: p.wikipedia || w.wikipedia, wikipediaUrl: p.wikipediaUrl || w.wikipediaUrl };
  });
  return [...merged, ...wikiPlaces.filter((w) => !used.has(w.id))];
}

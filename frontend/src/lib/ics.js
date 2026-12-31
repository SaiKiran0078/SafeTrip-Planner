import { addDays } from "../utils.js";
import { downloadText } from "./share.js";

const esc = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
const day = (iso) => iso.replace(/-/g, "");
/** "2026-12-01" + "09:30" + 90 -> local ("floating") calendar time, which follows the traveller's clock. */
const stamp = (iso, time, plusMin = 0) => {
  const d = new Date(`${iso}T${time}:00Z`);
  d.setUTCMinutes(d.getUTCMinutes() + plusMin);
  return d.toISOString().slice(0, 19).replace(/[-:]/g, "");
};

function event(e, now) {
  const when = e.time
    ? [`DTSTART:${stamp(e.date, e.time)}`, `DTEND:${stamp(e.date, e.time, e.minutes || 60)}`]
    : [`DTSTART;VALUE=DATE:${day(e.date)}`, `DTEND;VALUE=DATE:${day(addDays(e.endDate || e.date, 1))}`];
  return ["BEGIN:VEVENT", `UID:${e.uid}@safetrip`, `DTSTAMP:${now}`, ...when, `SUMMARY:${esc(e.title)}`, e.where && `LOCATION:${esc(e.where)}`, e.notes && `DESCRIPTION:${esc(e.notes)}`, "END:VEVENT"].filter(Boolean);
}

/** RFC 5545 asks for lines of at most 75 bytes; continuation lines start with a space. */
const fold = (line) => {
  const size = new TextEncoder();
  let out = "";
  let used = 0;
  for (const ch of line) {
    const n = size.encode(ch).length;
    if (used + n > 74) { out += "\r\n "; used = 1; }
    out += ch;
    used += n;
  }
  return out;
};

export function buildIcs(events) {
  const now = new Date().toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z";
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SafeTrip//Trip planner//EN", "CALSCALE:GREGORIAN", ...events.flatMap((e) => event(e, now)), "END:VCALENDAR", ""].map(fold).join("\r\n");
}

/** Stops and bookings of one trip summary. Booking references stay out: calendars are often shared. */
export const summaryEvents = (s) => [
  ...s.itinerary.flatMap((d) => d.items.map((i) => ({ uid: `stop-${i.id}`, date: d.day, time: i.start_time, minutes: i.duration_min, title: i.title, where: i.address || s.trip.destination, notes: i.notes }))),
  ...s.bookings.filter((b) => b.startDate).map((b) => ({ uid: `booking-${b.id}`, date: b.startDate, time: b.startTime, endDate: b.endDate, title: b.title, where: b.toPlace || s.trip.destination, notes: b.provider || "" })),
];

export const tripEvents = (trips) => trips.map((t) => ({ uid: `trip-${t.id}`, date: t.startDate, endDate: t.endDate, title: t.title, where: t.destination }));

export const downloadIcs = (name, events) => downloadText(`${name.replace(/[^\w\- ]+/g, "").trim() || "trip"}.ics`, buildIcs(events), "text/calendar");

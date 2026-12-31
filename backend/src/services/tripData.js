/** Read-side helpers shared by several routes (and the trip summary). */
import db from "../db/knex.js";
import { fromMinor, haversineKm, toDateString } from "../utils/helpers.js";
import { computeBalances, simplifyDebts } from "./settlement.js";

export async function getMembers(tripId) {
  return db("trip_members as m")
    .join("users as u", "u.id", "m.user_id")
    .where("m.trip_id", tripId)
    .select("u.id", "u.name", "u.email", "m.role")
    .orderBy("u.id");
}

export async function getItinerary(tripId) {
  const items = await db("itinerary_items")
    .where({ trip_id: tripId })
    .orderBy([{ column: "day" }, { column: "position" }, { column: "id" }]);

  const days = new Map();
  for (const it of items) {
    const day = toDateString(it.day);
    if (!days.has(day)) days.set(day, []);
    days.get(day).push({ ...it, day, cost_estimate: it.cost_minor != null ? fromMinor(it.cost_minor) : null });
  }

  return [...days].map(([day, dayItems]) => {
    const withCoords = dayItems.filter((i) => i.lat != null && i.lng != null);
    let distanceKm = 0;
    for (let k = 1; k < withCoords.length; k++) {
      distanceKm += haversineKm(withCoords[k - 1], withCoords[k]);
    }
    return { day, items: dayItems, distanceKm: Number(distanceKm.toFixed(1)) };
  });
}

export async function getExpenseSummary(trip) {
  const members = await getMembers(trip.id);
  const expenses = await db("expenses").where({ trip_id: trip.id }).orderBy([
    { column: "spent_on", order: "desc" },
    { column: "id", order: "desc" },
  ]);
  const ids = expenses.map((e) => e.id);
  const splits = ids.length ? await db("expense_splits").whereIn("expense_id", ids) : [];

  const byCategory = {};
  let total = 0;
  for (const e of expenses) {
    total += e.amount_minor;
    byCategory[e.category] = (byCategory[e.category] || 0) + e.amount_minor;
  }

  const balances = computeBalances(expenses, splits, members.map((m) => m.id));
  const settlements = simplifyDebts(balances);
  const nameOf = new Map(members.map((m) => [m.id, m.name]));

  return {
    currency: trip.currency,
    budget: fromMinor(trip.budget_minor),
    total: fromMinor(total),
    remaining: fromMinor(trip.budget_minor - total),
    byCategory: Object.fromEntries(Object.entries(byCategory).map(([k, v]) => [k, fromMinor(v)])),
    balances: members.map((m) => ({
      userId: m.id,
      name: m.name,
      balance: fromMinor(balances.get(m.id) || 0),
    })),
    settlements: settlements.map((s) => ({
      from: s.from,
      fromName: nameOf.get(s.from),
      to: s.to,
      toName: nameOf.get(s.to),
      amount: fromMinor(s.amount),
    })),
    expenses: expenses.map((e) => ({
      id: e.id,
      description: e.description,
      category: e.category,
      amount: fromMinor(e.amount_minor),
      paidBy: e.paid_by,
      paidByName: nameOf.get(e.paid_by),
      spentOn: toDateString(e.spent_on),
      splitAmong: splits.filter((s) => s.expense_id === e.id).map((s) => s.user_id),
    })),
  };
}

export function presentTrip(t) {
  return {
    id: t.id,
    title: t.title,
    destination: t.destination,
    destLat: t.dest_lat,
    destLng: t.dest_lng,
    startDate: toDateString(t.start_date),
    endDate: toDateString(t.end_date),
    currency: t.currency,
    budget: fromMinor(t.budget_minor),
    ownerId: t.owner_id,
    origin: t.origin ?? null,
    originLat: t.origin_lat ?? null,
    originLng: t.origin_lng ?? null,
    travellers: t.travellers ?? 1,
    travelStyle: t.travel_style ?? null,
    countryCode: t.country_code ?? null,
    interests: t.interests ? String(t.interests).split(",").filter(Boolean) : [],
  };
}

export const presentBooking = (b) => ({
  id: b.id,
  kind: b.kind,
  title: b.title,
  provider: b.provider ?? null,
  reference: b.reference ?? null,
  fromPlace: b.from_place ?? null,
  toPlace: b.to_place ?? null,
  startDate: b.start_date ? toDateString(b.start_date) : null,
  startTime: b.start_time ?? null,
  endDate: b.end_date ? toDateString(b.end_date) : null,
  amount: b.amount_minor != null ? fromMinor(b.amount_minor) : null,
  notes: b.notes ?? null,
  createdBy: b.created_by,
});

export const presentSaved = (p) => ({
  id: p.id,
  name: p.name,
  category: p.category ?? null,
  lat: p.lat ?? null,
  lng: p.lng ?? null,
  address: p.address ?? null,
  placeRef: p.place_ref ?? null,
  costEstimate: p.cost_minor != null ? fromMinor(p.cost_minor) : null,
  durationMin: p.duration_min ?? null,
  note: p.note ?? null,
  addedBy: p.added_by,
});

export async function getBookings(tripId) {
  const rows = await db("bookings").where({ trip_id: tripId });
  return rows
    .map(presentBooking)
    .sort((a, b) => (a.startDate || "9999").localeCompare(b.startDate || "9999") || (a.startTime || "").localeCompare(b.startTime || "") || a.id - b.id);
}

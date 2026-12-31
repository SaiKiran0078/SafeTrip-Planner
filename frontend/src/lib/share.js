import { formatDate, money } from "../utils.js";

/** Plain-text trip plan for WhatsApp / messages (no private data such as documents or booking references). */
export function shareTripText(summary) {
  const { trip, itinerary } = summary;
  const lines = [`✈️ ${trip.title}`, `${trip.destination} · ${formatDate(trip.startDate)} to ${formatDate(trip.endDate)}`, ""];
  if (!itinerary.length) lines.push("Day plan coming soon.");
  itinerary.forEach((d, i) => {
    lines.push(`Day ${i + 1} · ${formatDate(d.day, { weekday: "short", day: "numeric", month: "short" })}`);
    d.items.forEach((it) => lines.push(`  ${it.start_time ? `${it.start_time} ` : ""}${it.title}`));
    lines.push("");
  });
  if (summary.members?.length) lines.push(`Travelling: ${summary.members.map((m) => m.name).join(", ")}`);
  lines.push("Shared from SafeTrip");
  return lines.join("\n");
}

export function settlementText(expenses, tripTitle) {
  if (!expenses.settlements.length) return `${tripTitle}: all expenses are settled. 🎉`;
  return [`${tripTitle}: who pays whom`, ...expenses.settlements.map((s) => `• ${s.fromName} pays ${s.toName} ${money(s.amount, expenses.currency)}`)].join("\n");
}

export function expensesCsv(expenses) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [["Date", "Description", "Category", "Amount", "Paid by", "Split between (count)"]];
  expenses.expenses.forEach((e) => rows.push([e.spentOn, e.description, e.category, e.amount, e.paidByName, e.splitAmong.length]));
  return rows.map((r) => r.map(esc).join(",")).join("\n");
}

export function downloadText(filename, text, type = "text/csv") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

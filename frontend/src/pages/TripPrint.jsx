import { Link, useParams } from "react-router-dom";
import api from "../api/client.js";
import { useLive } from "../hooks/useLive.js";
import { CardSkeleton, ErrorNote } from "../components/Ui.jsx";
import { formatDate, money } from "../utils.js";

/** One-page, print-friendly trip summary. Use "Print" -> "Save as PDF", or open it once while online to keep it available offline. */
export default function TripPrint() {
  const { id } = useParams();
  const live = useLive(async () => (await api.get(`/trips/${id}/summary`)).data, [id], { interval: 0 });
  const safety = useLive(async () => (await api.get(`/trips/${id}/safety`)).data, [id], { interval: 0 });
  const s = live.data;

  if (live.loading && !s) return <CardSkeleton lines={6} />;
  if (!s) return <ErrorNote message={live.error} onRetry={live.refresh} />;

  const cur = s.expenses.currency;
  return (
    <article className="print-sheet">
      <div className="row between no-print">
        <Link to={`/trips/${id}`}>Back to trip</Link>
        <button type="button" className="btn" onClick={() => window.print()}>Print / Save as PDF</button>
      </div>
      <p className="small muted no-print">Opened while online? This summary is now saved on this device and will open without internet. It is removed when you log out.</p>

      <h1>{s.trip.title}</h1>
      <p>{s.trip.destination} · {formatDate(s.trip.startDate)} – {formatDate(s.trip.endDate)}</p>
      <p>Travellers: {s.members.map((m) => m.name).join(", ")}</p>

      <h2>Day plan</h2>
      {s.itinerary.length === 0 && <p className="muted">No stops planned.</p>}
      {s.itinerary.map((d) => (
        <div key={d.day} className="print-day">
          <h3>{formatDate(d.day, { weekday: "long", day: "numeric", month: "long" })}</h3>
          <ul>{d.items.map((i) => <li key={i.id}><strong>{i.start_time ? `${i.start_time} ` : ""}{i.title}</strong>{i.address ? ` · ${i.address}` : ""}{i.notes ? <span className="muted small"> ({i.notes})</span> : null}</li>)}</ul>
        </div>
      ))}

      {s.bookings?.length > 0 && (
        <>
          <h2>Bookings</h2>
          <ul>{s.bookings.map((b) => <li key={b.id}><strong>{b.title}</strong> · {b.startDate ? formatDate(b.startDate) : ""}{b.startTime ? ` ${b.startTime}` : ""}{b.reference ? ` · Ref ${b.reference}` : ""}{b.provider ? ` · ${b.provider}` : ""}</li>)}</ul>
        </>
      )}

      <h2>Money</h2>
      <p>Spent {money(s.expenses.total, cur)} of {money(s.expenses.budget, cur)} budget.</p>
      {s.expenses.settlements.length > 0 && <ul>{s.expenses.settlements.map((p, i) => <li key={i}>{p.fromName} pays {p.toName} {money(p.amount, cur)}</li>)}</ul>}

      <h2>Packing list</h2>
      <ul className="cols">{s.packing.map((p) => <li key={p.id}>{p.checked ? "☑" : "☐"} {p.label}</li>)}</ul>

      {safety.data && (
        <>
          <h2>Emergency numbers{safety.data.country ? ` · ${safety.data.country}` : ""}</h2>
          <ul className="cols">{safety.data.numbers.map((n) => <li key={n.label}>{n.label}: <strong>{n.number}</strong></li>)}</ul>
        </>
      )}
      <p className="small muted">Generated {new Date(s.generatedAt).toLocaleString("en-IN")}. Prices and timings are estimates; confirm before you go.</p>
    </article>
  );
}

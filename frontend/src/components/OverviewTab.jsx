import { useState } from "react";
import api, { errorMessage } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { useLive } from "../hooks/useLive.js";
import { shareTripText } from "../lib/share.js";
import { copyText, daysUntil, duration, formatDate, initials, tripLength, money, todayStr, whatsappLink } from "../utils.js";
import { iconFor } from "../lib/categories.js";
import Icon from "./Icon.jsx";
import { CardSkeleton, ErrorNote, Progress, Ring } from "./Ui.jsx";

function People({ trip, members, role, onTripChange }) {
  const { user } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  async function add(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post(`/trips/${trip.id}/members`, { email });
      setEmail("");
      toast.success("Traveller added");
      onTripChange();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  async function remove(m) {
    const self = m.id === user.id;
    if (!window.confirm(self ? "Leave this trip?" : `Remove ${m.name} from this trip?`)) return;
    try {
      await api.delete(`/trips/${trip.id}/members/${m.id}`);
      toast.success(self ? "You left the trip" : "Traveller removed");
      if (self) window.location.assign("/"); else onTripChange();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <div className="card stack">
      <h3>Travellers</h3>
      <ul className="plain">
        {members.map((m) => (
          <li key={m.id} className="row between">
            <span className="row"><span className="avatar avatar-sm" aria-hidden="true">{initials(m.name)}</span><span>{m.name}{m.role === "owner" && <span className="chip chip-neutral">Owner</span>}</span></span>
            {m.role !== "owner" && (role === "owner" || m.id === user.id) && <button type="button" className="link small" onClick={() => remove(m)}>{m.id === user.id ? "Leave" : "Remove"}</button>}
          </li>
        ))}
      </ul>
      {role === "owner" && (
        <form className="row" onSubmit={add}>
          <input type="email" required aria-label="Email of a registered user" placeholder="Add by email (they need an account)" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn btn-small" disabled={busy}>Add</button>
        </form>
      )}
      <p className="small muted">{role === "owner" ? "Or share the invite code from the header." : "Ask the owner for changes to the group."}</p>
    </div>
  );
}

export default function OverviewTab({ trip, members, role, onTripChange, goTo }) {
  const toast = useToast();
  const summary = useLive(async () => (await api.get(`/trips/${trip.id}/summary`)).data, [trip.id], { interval: 20_000 });
  const weather = useLive(async () => (await api.get(`/trips/${trip.id}/weather`)).data, [trip.id], { interval: 15 * 60_000 });
  const s = summary.data;

  if (summary.loading && !s) return <CardSkeleton lines={5} />;
  if (!s) return <ErrorNote message={summary.error} onRetry={summary.refresh} />;

  const today = todayStr();
  const live = daysUntil(trip.startDate) <= 0 && daysUntil(trip.endDate) >= 0;
  const focusDay = (live ? s.itinerary.find((d) => d.day === today) : null) || s.itinerary.find((d) => d.day >= today) || s.itinerary[0];
  const stops = s.itinerary.reduce((n, d) => n + d.items.length, 0);
  const packed = s.packing.filter((p) => p.checked).length;
  const nextBooking = s.bookings.find((b) => b.startDate && b.startDate >= today);
  const e = s.expenses;
  const w = weather.data?.days?.slice(0, 3) || [];

  const checks = [
    ["A stop on every day", s.itinerary.filter((d) => d.items.length).length / tripLength(trip), "itinerary"],
    ["Bag packed", s.packing.length ? packed / s.packing.length : 0, "packing"],
    ["A booking saved", s.bookings.length ? 1 : 0, "bookings"],
    ["Budget set and respected", e.budget > 0 && e.total <= e.budget ? 1 : 0, "expenses"],
  ];
  const readiness = Math.round((checks.reduce((n, [, v]) => n + Math.min(1, v), 0) / checks.length) * 100);

  async function share() {
    const text = shareTripText(s);
    if (navigator.share) {
      try { await navigator.share({ title: trip.title, text }); return; } catch { /* cancelled: fall through to copy */ }
    }
    const ok = await copyText(text);
    if (ok) toast.success("Plan copied. Paste it anywhere."); else toast.error("Could not copy the plan");
  }

  return (
    <div className="overview">
      <section className="card readiness span-3">
        <Ring value={readiness} label={`Trip readiness ${readiness} percent`}><strong>{readiness}%</strong><small>ready</small></Ring>
        <div className="grow">
          <h3>{readiness === 100 ? "You are ready to go" : "Trip readiness"}</h3>
          <ul className="checks">
            {checks.map(([label, v, to]) => (
              <li key={label} className={v >= 1 ? "ok" : ""}>
                <button type="button" onClick={() => goTo(to)}><Icon name={v >= 1 ? "check" : "arrow"} size={16} />{label}{v > 0 && v < 1 && <small>{Math.round(v * 100)}%</small>}</button>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="card stack span-2">
        <div className="row between wrap">
          <h3>{live && focusDay?.day === today ? "Today" : focusDay ? `Next up · ${formatDate(focusDay.day, { weekday: "long", day: "numeric", month: "short" })}` : "Your plan"}</h3>
          <button type="button" className="link" onClick={() => goTo("itinerary")}>Open day plan</button>
        </div>
        {!focusDay || !focusDay.items.length ? (
          <div className="stack">
            <p className="muted">No stops planned yet. Discover places around {trip.destination.split(",")[0]} and add them to a day.</p>
            <div className="row wrap"><button type="button" className="btn" onClick={() => goTo("discover")}>Discover places</button></div>
          </div>
        ) : (
          <ol className="mini-timeline">
            {focusDay.items.slice(0, 6).map((it) => (
              <li key={it.id}><span className="time">{it.start_time || "·"}</span><span><Icon name={iconFor(it.category)} size={16} /> {it.title}{it.duration_min ? <small className="muted"> · {duration(it.duration_min)}</small> : null}</span></li>
            ))}
            {focusDay.items.length > 6 && <li className="muted small">+ {focusDay.items.length - 6} more</li>}
          </ol>
        )}
        <div className="row wrap">
          <button type="button" className="btn btn-outline btn-small" onClick={share}>Share plan with family</button>
          <a className="btn btn-outline btn-small" href={whatsappLink(shareTripText(s))} target="_blank" rel="noreferrer noopener">WhatsApp</a>
        </div>
      </section>

      <section className="card stack">
        <h3>Weather</h3>
        {weather.error && !weather.data && <p className="muted small">{weather.error}</p>}
        {w.length === 0 && !weather.error && <p className="muted small">Loading forecast…</p>}
        {w.map((d) => <div key={d.date} className="row between small"><span>{formatDate(d.date, { weekday: "short", day: "numeric", month: "short" })}</span><span>{d.summary} · {Math.round(d.tempMax)}°/{Math.round(d.tempMin)}°</span></div>)}
        {w[0]?.source === "last-year" && <p className="small muted">Typical conditions from last year.</p>}
        <button type="button" className="link small" onClick={() => goTo("weather")}>Full forecast</button>
      </section>

      <section className="card stack">
        <h3>Budget</h3>
        <div className="row between"><strong>{money(e.total, e.currency)}</strong><span className="muted small">of {money(e.budget, e.currency)}</span></div>
        <Progress value={e.total} max={e.budget} danger={e.budget > 0 && e.total / e.budget > 0.9} label="Budget used" />
        <p className="small muted">{e.settlements.length ? `${e.settlements.length} payment${e.settlements.length > 1 ? "s" : ""} to settle` : "Everyone is settled up"}</p>
        <button type="button" className="link small" onClick={() => goTo("expenses")}>Open expenses</button>
      </section>

      <section className="card stack">
        <h3>Packing</h3>
        <div className="row between"><strong>{packed}/{s.packing.length}</strong><span className="muted small">packed</span></div>
        <Progress value={packed} max={s.packing.length} label="Packing progress" />
        <button type="button" className="link small" onClick={() => goTo("packing")}>{s.packing.length ? "Open packing list" : "Get smart suggestions"}</button>
      </section>

      <section className="card stack">
        <h3>Next booking</h3>
        {nextBooking ? <p><strong>{nextBooking.title}</strong><br /><span className="muted small">{formatDate(nextBooking.startDate)}{nextBooking.startTime ? ` · ${nextBooking.startTime}` : ""}{nextBooking.reference ? ` · ${nextBooking.reference}` : ""}</span></p> : <p className="muted small">No upcoming bookings saved.</p>}
        <button type="button" className="link small" onClick={() => goTo("bookings")}>Open bookings</button>
      </section>

      <People trip={trip} members={members} role={role} onTripChange={onTripChange} />

      <section className="card stack span-2">
        <h3>At a glance</h3>
        <div className="stats stats-inline">
          <div><strong>{stops}</strong><span>stops planned</span></div>
          <div><strong>{s.itinerary.length}</strong><span>days with plans</span></div>
          <div><strong>{members.length}</strong><span>travellers</span></div>
          <div><strong>{s.bookings.length}</strong><span>bookings</span></div>
        </div>
      </section>
    </div>
  );
}

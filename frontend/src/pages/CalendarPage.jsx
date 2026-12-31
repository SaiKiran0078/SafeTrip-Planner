import { useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/client.js";
import Icon from "../components/Icon.jsx";
import { CardSkeleton, EmptyState, ErrorNote, PageHead } from "../components/Ui.jsx";
import { useLive } from "../hooks/useLive.js";
import { downloadIcs, tripEvents } from "../lib/ics.js";
import { addDays, formatDate, todayStr } from "../utils.js";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const shiftMonth = (month, by) => {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 7);
};

export default function CalendarPage() {
  const { data, error, loading, refresh } = useLive(async () => (await api.get("/trips")).data.trips, [], { interval: 60_000 });
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [selected, setSelected] = useState(todayStr());

  if (loading && !data) return <CardSkeleton lines={6} />;
  if (!data) return <ErrorNote message={error} onRetry={refresh} />;

  const first = `${month}-01`;
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, i) => addDays(first, i - lead));
  const on = (day) => data.filter((t) => t.startDate <= day && t.endDate >= day);
  const agenda = data.filter((t) => t.startDate <= addDays(first, length - 1) && t.endDate >= first);

  return (
    <div className="stack-lg">
      <PageHead title="Trip calendar" eyebrow="Every journey at a glance" actions={<button type="button" className="btn btn-outline" disabled={!data.length} onClick={() => downloadIcs("SafeTrip trips", tripEvents(data))}><Icon name="download" size={18} /> Export .ics</button>} />
      <div className="calendar-layout">
        <section className="card calendar">
          <div className="row between">
            <h2>{formatDate(first, { month: "long", year: "numeric" })}</h2>
            <div className="row">
              <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}><Icon name="back" /></button>
              <button type="button" className="btn btn-ghost btn-small" onClick={() => { setMonth(todayStr().slice(0, 7)); setSelected(todayStr()); }}>Today</button>
              <button type="button" className="icon-btn" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}><Icon name="arrow" /></button>
            </div>
          </div>
          <div className="cal-grid cal-week" aria-hidden="true">{WEEK.map((d) => <span key={d}>{d}</span>)}</div>
          <div className="cal-grid">
            {cells.map((day) => {
              const trips = on(day);
              return (
                <button key={day} type="button" className={`cal-day ${day.startsWith(month) ? "" : "dim"} ${day === todayStr() ? "today" : ""} ${day === selected ? "selected" : ""} ${trips.length ? "busy" : ""}`} onClick={() => setSelected(day)} aria-pressed={day === selected} aria-label={`${formatDate(day)}${trips.length ? `: ${trips.map((t) => t.title).join(", ")}` : ""}`}>
                  <span>{Number(day.slice(8))}</span>
                  {trips.slice(0, 2).map((t) => <i key={t.id} className={`bar-trip tone-${t.id % 4}`}>{t.title}</i>)}
                  {trips.length > 2 && <small>+{trips.length - 2}</small>}
                </button>
              );
            })}
          </div>
        </section>
        <aside className="stack">
          <section className="card stack">
            <h3>{formatDate(selected, { weekday: "long", day: "numeric", month: "long" })}</h3>
            {on(selected).length === 0 && <p className="muted small">Nothing planned. A good day to dream up a trip.</p>}
            {on(selected).map((t) => <Link key={t.id} className="agenda-item" to={`/trips/${t.id}?tab=itinerary`}><i className={`tone-${t.id % 4}`} /><span><b>{t.title}</b><small>{t.destination}</small></span></Link>)}
            <Link to="/trips/new" className="btn btn-outline btn-small">Add a trip</Link>
          </section>
          <section className="card stack">
            <h3>This month</h3>
            {!agenda.length && <EmptyState icon="calendar" title="Quiet month" />}
            {agenda.map((t) => <Link key={t.id} className="agenda-item" to={`/trips/${t.id}`}><i className={`tone-${t.id % 4}`} /><span><b>{t.title}</b><small>{formatDate(t.startDate, { day: "numeric", month: "short" })} to {formatDate(t.endDate, { day: "numeric", month: "short" })}</small></span></Link>)}
          </section>
        </aside>
      </div>
    </div>
  );
}

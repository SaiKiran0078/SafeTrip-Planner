import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api, { errorMessage } from "../api/client.js";
import DuplicateTripModal from "../components/DuplicateTripModal.jsx";
import Icon from "../components/Icon.jsx";
import { CardSkeleton, EmptyState, ErrorNote, PageHead, Synced } from "../components/Ui.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { useDestinationPhoto } from "../hooks/useDestinationPhoto.js";
import { useLive } from "../hooks/useLive.js";
import { usePins } from "../lib/local.js";
import { daysUntil, formatDate, money, tripLength, tripStatus } from "../utils.js";

const short = (d) => formatDate(d, { day: "numeric", month: "short" });

function useNow(ms) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Ticks down to local midnight on the first day of the trip. */
function Countdown({ date }) {
  const left = Math.max(0, new Date(`${date}T00:00:00`).getTime() - useNow(1000));
  const parts = [[Math.floor(left / 86400000), "days"], [Math.floor(left / 3600000) % 24, "hours"], [Math.floor(left / 60000) % 60, "min"], [Math.floor(left / 1000) % 60, "sec"]];
  return (
    <div className="countdown" role="timer" aria-label={`${parts[0][0]} days to go`}>
      {parts.map(([v, l]) => <div key={l}><strong>{String(v).padStart(2, "0")}</strong><span>{l}</span></div>)}
    </div>
  );
}

function Spotlight({ trip }) {
  const photo = useDestinationPhoto(trip.destination);
  const status = tripStatus(trip);
  return (
    <section className="spotlight" style={photo ? { "--photo": `url("${photo}")` } : undefined} aria-label="Next trip">
      <div>
        <span className={`status status-${status.key}`}>{status.label}</span>
        <h2>{trip.title}</h2>
        <p>{trip.destination} · {short(trip.startDate)} to {short(trip.endDate)}</p>
        {status.key === "upcoming" ? <Countdown date={trip.startDate} /> : <p className="now-badge">{status.countdown}</p>}
      </div>
      <nav className="quick" aria-label="Shortcuts for this trip">
        {[["overview", "Open trip", "suitcase"], ["itinerary", "Day plan", "route"], ["packing", "Packing", "backpack"], ["expenses", "Expenses", "wallet"], ["weather", "Weather", "cloud"]].map(([tab, label, icon]) => (
          <Link key={tab} to={`/trips/${trip.id}${tab === "overview" ? "" : `?tab=${tab}`}`}><Icon name={icon} />{label}</Link>
        ))}
      </nav>
    </section>
  );
}

function TripCard({ trip, pinned, onPin, onDuplicate }) {
  const photo = useDestinationPhoto(trip.destination);
  const status = tripStatus(trip);
  const n = tripLength(trip);
  return (
    <article className="trip-card">
      <Link to={`/trips/${trip.id}`} className="trip-photo" style={photo ? { backgroundImage: `url("${photo}")` } : undefined} aria-label={`Open ${trip.title}, ${status.label}`}>{!photo && <span className="photo scene"><Icon name="suitcase" size={30} /></span>}
        <span className={`status status-${status.key}`}>{status.label}</span>
      </Link>
      <div className="trip-body">
        <h3><Link to={`/trips/${trip.id}`}>{trip.title}</Link></h3>
        <p className="muted small">{trip.destination}</p>
        <p className="trip-meta">
          <span><Icon name="calendar" size={15} />{short(trip.startDate)} to {short(trip.endDate)}</span>
          <span><Icon name="clock" size={15} />{n} {n === 1 ? "day" : "days"}</span>
          {trip.budget > 0 && <span><Icon name="wallet" size={15} />{money(trip.budget, trip.currency)}</span>}
        </p>
        <p className="small accent-text">{status.countdown}</p>
      </div>
      <div className="trip-tools">
        <button type="button" className={`icon-btn ${pinned ? "on" : ""}`} aria-pressed={pinned} aria-label={pinned ? `Unpin ${trip.title}` : `Pin ${trip.title}`} title={pinned ? "Unpin" : "Pin to top"} onClick={() => onPin(trip.id)}><Icon name="star" size={18} filled={pinned} /></button>
        <button type="button" className="icon-btn" aria-label={`Duplicate ${trip.title}`} title="Duplicate" onClick={() => onDuplicate(trip)}><Icon name="copy" size={18} /></button>
      </div>
    </article>
  );
}

export default function Trips() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const { pins, toggle } = usePins();
  const { data, error, loading, updatedAt, refresh } = useLive(async () => (await api.get("/trips")).data.trips, [], { interval: 30_000 });
  const [params] = useSearchParams();
  const [code, setCode] = useState(params.get("join") || "");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("soonest");
  const [view, setView] = useState("grid");
  const [copying, setCopying] = useState(null);

  useEffect(() => {
    if (params.get("join") && data) document.getElementById("join")?.scrollIntoView({ block: "center" });
  }, [params, data]);

  async function join(e) {
    e.preventDefault();
    try {
      const res = await api.post("/trips/join", { inviteCode: code.trim() });
      toast.success(`You joined ${res.data.trip.title}`);
      navigate(`/trips/${res.data.trip.id}`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  const trips = useMemo(() => data || [], [data]);
  const stats = useMemo(() => ({
    total: trips.length,
    upcoming: trips.filter((t) => daysUntil(t.startDate) > 0).length,
    days: trips.reduce((n, t) => n + tripLength(t), 0),
    places: new Set(trips.map((t) => t.destination.split(",")[0].trim().toLowerCase())).size,
  }), [trips]);
  const next = trips.filter((t) => daysUntil(t.endDate) >= 0).sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  const order = { soonest: (a, b) => a.startDate.localeCompare(b.startDate), latest: (a, b) => b.startDate.localeCompare(a.startDate), name: (a, b) => a.title.localeCompare(b.title) };
  const visible = trips
    .filter((t) => `${t.title} ${t.destination}`.toLowerCase().includes(query.toLowerCase()))
    .filter((t) => filter === "all" || tripStatus(t).key === filter)
    .sort((a, b) => Number(pins.includes(b.id)) - Number(pins.includes(a.id)) || order[sort](a, b));

  return (
    <div className="dashboard">
      <PageHead
        eyebrow={`Hello, ${user.name.split(" ")[0]}`}
        title="Your journeys"
        actions={<><Synced at={updatedAt} onRefresh={refresh} /><Link to="/calendar" className="btn btn-outline"><Icon name="calendar" size={18} /> Calendar</Link><Link to="/trips/new" className="btn"><Icon name="plus" size={18} /> New trip</Link></>}
      />

      <ErrorNote message={error && !data ? error : ""} onRetry={refresh} />
      {loading && !data && <div className="trip-grid"><CardSkeleton /><CardSkeleton /><CardSkeleton /></div>}

      {data && (
        <>
          {next && <Spotlight trip={next} />}

          {trips.length > 0 && (
            <section className="stats" aria-label="Travel summary">
              {[["suitcase", stats.total, "Trips"], ["clock", stats.upcoming, "Upcoming"], ["calendar", stats.days, "Days planned"], ["pin", stats.places, "Destinations"]].map(([icon, value, label]) => (
                <div key={label}><Icon name={icon} /><strong>{value}</strong><span>{label}</span></div>
              ))}
            </section>
          )}

          {trips.length > 0 ? (
            <section className="stack">
              <div className="toolbar">
                <input type="search" className="grow" aria-label="Search trips" placeholder="Search trips or places" value={query} onChange={(e) => setQuery(e.target.value)} />
                <div className="pills" role="group" aria-label="Filter trips">
                  {[["all", "All"], ["upcoming", "Upcoming"], ["live", "In progress"], ["done", "Completed"]].map(([v, l]) => (
                    <button key={v} type="button" aria-pressed={filter === v} className={filter === v ? "selected" : ""} onClick={() => setFilter(v)}>{l}</button>
                  ))}
                </div>
                <select aria-label="Sort trips" value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="soonest">Earliest first</option><option value="latest">Latest first</option><option value="name">Name</option>
                </select>
                <div className="pills" role="group" aria-label="Layout">
                  {[["grid", "Grid view"], ["list", "List view"]].map(([v, l]) => <button key={v} type="button" aria-label={l} title={l} aria-pressed={view === v} className={view === v ? "selected" : ""} onClick={() => setView(v)}><Icon name={v} size={16} /></button>)}
                </div>
              </div>
              {visible.length
                ? <div className={view === "grid" ? "trip-grid" : "trip-list"}>{visible.map((t) => <TripCard key={t.id} trip={t} pinned={pins.includes(t.id)} onPin={toggle} onDuplicate={setCopying} />)}</div>
                : <EmptyState icon="search" title="No trips match">Try another word or switch the filter.</EmptyState>}
            </section>
          ) : (
            <EmptyState icon="suitcase" title="Your first trip starts here" action={<div className="row wrap center-row"><Link className="btn" to="/plan">Build a trip with suggestions</Link><Link className="btn btn-outline" to="/trips/new">Start from scratch</Link></div>}>
              Search a destination to see sights, food and adventures, then turn your picks into a day-by-day plan.
            </EmptyState>
          )}

          <section className="duo">
            <form className="card stack" id="join" onSubmit={join}>
              <h3>Joining a friend's trip?</h3>
              {params.get("join") && <p className="notice">Your invite code is filled in. Press Join trip.</p>}
              <p className="muted small">Paste the invite code the trip owner shared with you.</p>
              <div className="row">
                <input className="grow" aria-label="Trip invite code" placeholder="Invite code" value={code} onChange={(e) => setCode(e.target.value)} required />
                <button className="btn">Join trip</button>
              </div>
            </form>
            <div className="card stack">
              <h3>Need ideas first?</h3>
              <p className="muted small">Explore shows what is worth doing in any destination, with local tips, photos and the forecast.</p>
              <div className="row wrap"><Link className="btn btn-outline" to="/explore">Explore a destination</Link><Link className="btn btn-ghost" to="/saved">Open wishlist</Link></div>
            </div>
          </section>
        </>
      )}
      {copying && <DuplicateTripModal trip={copying} onClose={() => setCopying(null)} />}
    </div>
  );
}

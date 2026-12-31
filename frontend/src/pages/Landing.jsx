import { Scene } from "../components/Art.jsx";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import DestinationCard from "../components/DestinationCard.jsx";
import DestinationPicker from "../components/DestinationPicker.jsx";
import FamousPlaces from "../components/FamousPlaces.jsx";
import PhotoMap from "../components/PhotoMap.jsx";
import Icon from "../components/Icon.jsx";
import { MAP_KINDS } from "../lib/mapKinds.js";
import { useAuth } from "../context/AuthContext.jsx";
import { DESTINATIONS, MOODS, exploreUrl } from "../lib/destinations.js";
import { usePlanDefaults } from "../lib/local.js";
import { addDays, todayStr } from "../utils.js";

const FEATURES = [
  ["wand", "Trip builder", "Pick what you enjoy and get timed, routed days with an itemised budget.", "/plan"],
  ["board", "Group board", "Shared notes and quick polls, so the group decides without a long chat.", "/trips"],
  ["wallet", "Fair splits", "Record who paid and see exactly who owes whom.", "/trips"],
  ["calendar", "Calendar sync", "See every trip on one calendar and export stops to your phone.", "/calendar"],
  ["route", "Ways to reach", "See the road, stops on the way and what each way costs.", "/map?mode=route"],
  ["shield", "Safety and offline", "Emergency numbers, nearby hospitals and an offline trip summary.", "/trips"],
];
const STEPS = [
  ["Discover", "Search any destination for sights, food, stays and a local guide."],
  ["Design", "Turn picks into days that follow the map and fit your budget."],
  ["Travel together", "Invite your group, split costs, pack and keep tickets in one place."],
];

export default function Landing() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [defaults] = usePlanDefaults();
  const [query, setQuery] = useState("");
  const [start, setStart] = useState(addDays(todayStr(), 14));
  const [days, setDays] = useState(3);
  const [people, setPeople] = useState(defaults.people);
  const [mood, setMood] = useState("all");

  const submit = (e) => {
    e.preventDefault();
    const name = query.trim();
    if (name.length < 2) return;
    const known = DESTINATIONS.find((d) => d.name.toLowerCase() === name.toLowerCase());
    const params = new URLSearchParams({ name, start, days, people, ...(known ? { admin: known.admin, country: known.country, cc: "IN", lat: known.lat, lng: known.lng } : {}) });
    navigate(`/plan?${params}`);
  };
  const shown = DESTINATIONS.filter((d) => mood === "all" || d.mood === mood).slice(0, mood === "all" ? 8 : 12);

  return (
    <div className="home">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">{user ? `Welcome back, ${user.name.split(" ")[0]}` : "The calm way to plan a journey"}</p>
          <h1>Travel plans that <span className="grad">fall into place</span></h1>
          <p className="lead">Find places worth your time, shape them into unhurried days and travel with everyone on the same page.</p>
          {user && (
            <div className="hero-search">
              <h2>Search any city, temple or place</h2>
              <DestinationPicker id="home-search" label="Search any city, temple or place" placeholder="Try Hyderabad, Ramappa Temple or Araku" onSelect={(r) => navigate(exploreUrl(r))} />
            </div>
          )}
          <div className="row wrap">
            <Link className="btn" to="/plan"><Icon name="wand" size={18} /> Build a trip</Link>
            <Link className="btn btn-outline" to="/explore"><Icon name="compass" size={18} /> Explore places</Link>
            <Link className="btn btn-ghost" to="/map?mode=route"><Icon name="route" size={18} /> Get directions</Link>
          </div>
        </div>
        <div className="hero-art"><PhotoMap /></div>
        <form className="trip-search" onSubmit={submit}>
          <h2>Plan a trip</h2>
          <label className="grow">Where to
            <input list="popular-places" placeholder="Jaipur, Leh, Munnar…" value={query} onChange={(e) => setQuery(e.target.value)} required minLength={2} />
          </label>
          <datalist id="popular-places">{DESTINATIONS.map((d) => <option key={d.name} value={d.name} />)}</datalist>
          <label>Start<input type="date" min={todayStr()} value={start} onChange={(e) => setStart(e.target.value || start)} /></label>
          <label>Days<input type="number" min="1" max="14" value={days} onChange={(e) => setDays(e.target.value)} /></label>
          <label>Travellers<input type="number" min="1" max="30" value={people} onChange={(e) => setPeople(e.target.value)} /></label>
          <button className="btn"><Icon name="search" size={18} /> Plan it</button>
        </form>
      </section>

      {user && (
        <section className="near-strip">
          <h2>Around you right now</h2>
          <div className="row wrap">
            {MAP_KINDS.slice(0, 8).map((k) => <Link key={k.key} className="near-tile" to={`/map?show=${k.key}`}><Scene kind={k.art} /><span><Icon name={k.icon} size={17} /> {k.label}</span></Link>)}
          </div>
        </section>
      )}

      <section className="block">
        <div className="section-head">
          <div><h2>Where do you feel like going?</h2><p className="muted">Start from a mood, or search for any town.</p></div>
          <div className="pills" role="group" aria-label="Filter by mood">
            {MOODS.map(([k, l]) => <button key={k} type="button" aria-pressed={mood === k} className={mood === k ? "selected" : ""} onClick={() => setMood(k)}>{l}</button>)}
          </div>
        </div>
        <div className="dest-grid">{shown.map((d) => <DestinationCard key={d.name} place={d} wishlist={Boolean(user)} />)}</div>
      </section>

      <section className="block"><FamousPlaces /></section>

      <section className="block">
        <h2>One workspace for the whole journey</h2>
        <div className="bento">
          {FEATURES.map(([icon, title, text, to]) => (
            <Link key={title} to={to} className="feature">
              <span className="feature-icon"><Icon name={icon} /></span>
              <h3>{title}</h3>
              <p>{text}</p>
              <Icon name="arrow" size={18} className="feature-go" />
            </Link>
          ))}
        </div>
      </section>

      <section className="block">
        <h2>How it comes together</h2>
        <ol className="flow">
          {STEPS.map(([title, text], n) => <li key={title}><span>{n + 1}</span><h3>{title}</h3><p>{text}</p></li>)}
        </ol>
      </section>

      <footer className="foot no-print">
        <span>SafeTrip</span>
        <span className="muted">Places © OpenStreetMap contributors · Photos from Wikimedia · Guides from Wikipedia and Wikivoyage · Forecasts by Open-Meteo</span>
        <span><Link to="/help">Help</Link> · <Link to="/privacy">Privacy</Link></span>
      </footer>
    </div>
  );
}

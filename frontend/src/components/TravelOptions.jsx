import { useEffect, useState } from "react";
import api, { errorMessage } from "../api/client.js";
import { googleDirections } from "../lib/mapKinds.js";
import Icon from "./Icon.jsx";

const inr = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const hrs = (h) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)} h ${m % 60} min`; };
const rad = (d) => (d * Math.PI) / 180;
const airKm = (a, b) => 12742 * Math.asin(Math.sqrt(Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2));
const BOOKING = [["Hotels", "https://www.google.com/travel/hotels"], ["Cabs", "https://www.uber.com/in/en/ride/"], ["Car rentals", "https://www.zoomcar.com/"]];

/** Planning estimates for India; fares and timetables are not live. */
function options(km, roadHours, air, people, { petrol, car, bike }) {
  const list = [
    { name: "Own bike (fuel)", icon: "route", hours: roadHours * 1.1, cost: (km / bike) * petrol * Math.ceil(people / 2), show: km <= 600 },
    { name: "Own car (fuel)", icon: "route", hours: roadHours, cost: (km / car) * petrol * Math.ceil(people / 4), show: true },
    { name: "Cab", icon: "route", hours: roadHours, cost: km * 14 * Math.ceil(people / 4), show: true },
    { name: "Bus", icon: "ticket", hours: roadHours * 1.25, cost: km * 1.6 * people, show: true, site: ["redBus", "https://www.redbus.in"] },
    { name: "Train, sleeper", icon: "ticket", hours: km / 55 + 0.5, cost: km * 0.6 * people, show: km > 60, site: ["IRCTC", "https://www.irctc.co.in"] },
    { name: "Train, AC 3-tier", icon: "ticket", hours: km / 55 + 0.5, cost: km * 1.8 * people, show: km > 60, site: ["IRCTC", "https://www.irctc.co.in"] },
    { name: "Flight (incl. airport time)", icon: "arrow", hours: air / 650 + 3, cost: Math.max(3000, air * 5.5) * people, show: air > 300, site: ["Google Flights", "https://www.google.com/travel/flights"] },
  ];
  return list.filter((o) => o.show);
}

const SORTS = [["hours", "Fastest", "bolt"], ["cost", "Cheapest", "coin"]];
const clamp = (v, fallback) => (Number(v) > 0 ? Number(v) : fallback);

export default function TravelOptions({ from, to, km, minutes }) {
  const [people, setPeople] = useState(2);
  const [fuel, setFuel] = useState({ petrol: 108, car: 15, bike: 45 });
  const [sort, setSort] = useState("hours");
  const [trips, setTrips] = useState([]);
  const [tripId, setTripId] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState("");

  useEffect(() => {
    api.get("/trips").then((r) => setTrips(r.data.trips), () => {});
  }, []);

  const travellers = clamp(people, 1);
  const list = options(km, minutes / 60, airKm(from, to), travellers, { petrol: clamp(fuel.petrol, 108), car: clamp(fuel.car, 15), bike: clamp(fuel.bike, 45) });
  const best = Object.fromEntries(SORTS.map(([k]) => [k, Math.min(...list.map((o) => o[k]))]));

  async function addToTrip(o) {
    setSaving(true);
    setNote("");
    try {
      const d = new Date();
      const spentOn = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      await api.post(`/trips/${tripId}/expenses`, { description: `${o.name}: ${from.name} to ${to.name} (estimate)`.slice(0, 200), amount: Math.max(1, Math.round(o.cost)), spentOn });
      setNote(`Added ${o.name} to the trip's expenses.`);
    } catch (err) {
      setNote(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const field = (key, label) => (
    <label>{label}<input type="number" min="1" step="any" value={fuel[key]} onChange={(e) => setFuel((f) => ({ ...f, [key]: e.target.value }))} /></label>
  );

  return (
    <div className="stack travel">
      <div className="row between">
        <p className="small muted">Estimated cost for {travellers}</p>
        <div className="pills" role="group" aria-label="Order options by">
          {SORTS.map(([k, l, i]) => <button key={k} type="button" aria-pressed={sort === k} className={sort === k ? "selected" : ""} onClick={() => setSort(k)}><Icon name={i} size={15} /> {l}</button>)}
        </div>
      </div>
      <ul className="plain modes">
        {[...list].sort((a, b) => a[sort] - b[sort]).map((o) => {
          const expanded = open === o.name;
          return (
            <li key={o.name} className={expanded ? "open" : ""}>
              <button type="button" className="mode-row" aria-expanded={expanded} onClick={() => setOpen(expanded ? "" : o.name)}>
                <Icon name={o.icon} size={18} />
                <span className="grow"><b>{o.name}</b><small>{hrs(o.hours)}</small></span>
                {SORTS.filter(([k]) => o[k] === best[k]).map(([k, l]) => <span key={k} className="chip chip-green">{l}</span>)}
                <strong>{inr(o.cost)}</strong>
              </button>
              {expanded && (
                <div className="row wrap mode-more">
                  {o.site && <a className="btn btn-ghost btn-small" href={o.site[1]} target="_blank" rel="noreferrer noopener">Book on {o.site[0]}</a>}
                  <button type="button" className="btn btn-outline btn-small" disabled={!tripId || saving} onClick={() => addToTrip(o)}>Add cost to trip</button>
                  {!tripId && <span className="small muted">{trips.length ? "Choose a trip below first." : "Save this route as a trip first."}</span>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {note && <p role="status">{note}</p>}
      <details className="more-settings">
        <summary>Travellers, fuel price, mileage and trip</summary>
        <div className="cost-inputs">
          <label>Travellers<input type="number" min="1" max="50" value={people} onChange={(e) => setPeople(e.target.value)} /></label>
          {field("petrol", "Fuel ₹ per litre")}
          {field("car", "Car km per litre")}
          {field("bike", "Bike km per litre")}
          {trips.length > 0 && (
            <label>Trip for costs
              <select value={tripId} onChange={(e) => { setTripId(e.target.value); setNote(""); }}>
                <option value="">Choose a trip</option>
                {trips.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
            </label>
          )}
        </div>
      </details>
      <p className="small muted">Not live fares or timetables. Tolls are not included. A direct train, bus or flight may not exist.</p>
      <div className="row wrap">
        <a className="btn btn-ghost btn-small" href={googleDirections(from, to, [], "transit")} target="_blank" rel="noreferrer noopener">Live buses and trains</a>
        {BOOKING.map(([label, url]) => <a key={label} className="btn btn-ghost btn-small" href={url} target="_blank" rel="noreferrer noopener">{label}</a>)}
      </div>
    </div>
  );
}

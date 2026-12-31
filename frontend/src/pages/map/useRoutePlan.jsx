import { useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { errorMessage } from "../../api/client.js";
import api from "../../api/client.js";
import KindPicker from "../../components/KindPicker.jsx";
import DestinationPicker from "../../components/DestinationPicker.jsx";
import Icon from "../../components/Icon.jsx";
import PlaceList from "../../components/PlaceList.jsx";
import TravelOptions from "../../components/TravelOptions.jsx";
import SaveRouteModal from "../../components/SaveRouteModal.jsx";
import { Skeleton } from "../../components/Ui.jsx";
import { useKindSearch } from "../../hooks/useKindSearch.js";
import { iconFor } from "../../lib/categories.js";
import { MAP_KINDS, colourFor, googleDirections } from "../../lib/mapKinds.js";
import { placeLabel } from "../../lib/places.js";
import { getRoute } from "../../lib/route.js";
import { useRecentRoutes } from "../../lib/local.js";
import { alongLine, rankPlaces } from "../../lib/shortlist.js";

import { useToast } from "../../context/ToastContext.jsx";
const duration = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`);
const MINE = "Your location";
const PAGE = 8;


/** "Directions": starts from where you are, shows travel costs first, then places along the road. */
export function useRoutePlan({ me, problem, retry, onAround }) {
  const [params] = useSearchParams();
  const { state } = useLocation();
  const preset = params.get("tlat") ? { name: params.get("to") || "Destination", lat: Number(params.get("tlat")), lng: Number(params.get("tlng")) } : null;
  const [from, setFrom] = useState(null);
  const [to, setTo] = useState(preset);
  const [version, setVersion] = useState(0); // re-creates the text boxes when a value is set from outside
  const [trip, setTrip] = useState(null); // { from, to, roads: [{line, km, min}], estimated, id }
  const [road, setRoad] = useState(0);
  const [stops, setStops] = useState([]);
  const [via, setVia] = useState(null);
  const [tab, setTab] = useState("travel");
  const [keys, setKeys] = useState([]);
  const [count, setCount] = useState(PAGE);
  const [active, setActive] = useState(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState("drive");
  const [navigating, setNavigating] = useState(false);
  const [addKey, setAddKey] = useState(0);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const typedFrom = useRef(false);
  const firstStops = useRef(state?.stops || []);
  const seq = useRef(0);
  const lastEnds = useRef("");
  const stopsRef = useRef([]);
  stopsRef.current = stops;
  const toast = useToast();

  // The starting point is wherever you are, until you type a different one.
  useEffect(() => {
    if (!me || typedFrom.current || from) return;
    setFrom({ name: MINE, lat: me.lat, lng: me.lng, accuracy: me.accuracy });
    setVersion((v) => v + 1);
  }, [me, from]);

  const startFromMe = () => {
    typedFrom.current = false;
    retry();
    setFrom(me ? { name: MINE, lat: me.lat, lng: me.lng, accuracy: me.accuracy } : null);
    setVersion((v) => v + 1);
  };
  const swap = () => { typedFrom.current = true; setFrom(to); setTo(from); setVersion((v) => v + 1); };

  useEffect(() => {
    const mine = ++seq.current;
    setTrip(null);
    setVia(null);
    if (lastEnds.current !== `${from?.lat},${from?.lng},${to?.lat},${to?.lng}`) setStops([]);
    else firstStops.current = stopsRef.current;
    lastEnds.current = `${from?.lat},${from?.lng},${to?.lat},${to?.lng}`;
    setActive(null);
    setError("");
    if (!from || !to) { setBusy(false); return; }
    setBusy(true);
    getRoute([from, to], mode).then(
      (data) => {
        if (mine !== seq.current) return;
        const shape = (r) => ({ line: r.geometry, km: r.distanceKm, min: r.durationMin, steps: r.steps || [] });
        setTrip({ from, to, id: mine, estimated: data.estimated, roads: [shape(data), ...(data.alternatives || []).map(shape)] });
        setRoad(0);
        setStops(firstStops.current.map((s) => ({ ...s, alongKm: alongLine(data.geometry, s) })));
        firstStops.current = [];
        setBusy(false);
      },
      (err) => { if (mine === seq.current) { setError(errorMessage(err)); setBusy(false); } }
    );
  }, [from, to, attempt, mode]);

  // Re-draw the road through the chosen stops.
  useEffect(() => {
    let stale = false;
    setVia(null);
    if (!trip || !stops.length) return undefined;
    getRoute([trip.from, ...stops, trip.to], mode).then(
      (data) => { if (!stale) setVia({ line: data.geometry, km: data.distanceKm, min: data.durationMin, steps: data.steps || [] }); },
      (err) => { if (!stale) setError(errorMessage(err)); }
    );
    return () => { stale = true; };
  }, [trip, stops]);

  const moveStop = (i, by) => setStops((list) => {
    const next = [...list];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    return next;
  });
  function addSearched(place) {
    const p = { id: `at-${place.lat},${place.lng}`, name: place.name, lat: place.lat, lng: place.lng, category: "landmark" };
    setStops((list) => (list.some((s) => s.id === p.id) ? list : [...list, { ...p, alongKm: alongLine(trip.roads[road].line, p) }].slice(0, 20)));
    setAddKey((n) => n + 1);
  }

  const base = trip?.roads[road];
  const shown = via || base;
  const kinds = MAP_KINDS.filter((k) => keys.includes(k.key));
  const search = useKindSearch(trip ? `${trip.id}-${road}` : "", kinds, async (kind) => {
    const bufferKm = kind.key === "see" || kind.key === "temple" ? 6 : 2;
    const { data } = await api.post("/discover/along-route", { line: trip.roads[road].line, categories: kind.categories, bufferKm }, { timeout: 60_000 });
    return data.places;
  });

  const all = rankPlaces(search.places, { along: true, length: base?.km || 0 });
  const listed = all.slice(0, count).sort((a, b) => a.alongKm - b.alongKm);

  const toggleStop = (p) => setStops((list) => (list.some((s) => s.id === p.id) ? list.filter((s) => s.id !== p.id) : [...list, p].sort((a, b) => a.alongKm - b.alongKm).slice(0, 20)));

  function select(p, scroll) {
    setActive(p);
    if (p && scroll) { setTab("places"); setTimeout(() => document.getElementById(`row-${p.id}`)?.scrollIntoView({ block: "nearest" }), 0); }
  }

  const onMap = tab === "places" ? [...listed, ...stops.filter((s) => !listed.some((p) => p.id === s.id))] : stops;
  const markers = [
    ...(from && from.name !== MINE ? [{ id: "from", lat: from.lat, lng: from.lng, title: from.name, label: "A", color: "var(--primary)", shape: "drop" }] : []),
    ...(to ? [{ id: "to", lat: to.lat, lng: to.lng, title: to.name, label: "B", color: "var(--coral)", shape: "drop" }] : []),
    ...onMap.map((p) => {
      const stop = stops.findIndex((s) => s.id === p.id);
      return { id: p.id, lat: p.lat, lng: p.lng, title: p.name, label: stop >= 0 ? String(stop + 1) : "", icon: stop >= 0 ? undefined : iconFor(p.category), color: stop >= 0 ? "var(--iris)" : colourFor(p.category), active: p.id === active?.id };
    }),
  ];

  // Remember the last few destinations for this account, so they are one tap away.
  const [recent, setRecent] = useRecentRoutes();
  useEffect(() => {
    if (!to) return;
    const entry = { name: to.name, admin: to.admin, country: to.country, lat: to.lat, lng: to.lng };
    setRecent((list) => [entry, ...list.filter((r) => r.name !== to.name)].slice(0, 4));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [to]);

  function setDestination(place, through = []) {
    firstStops.current = through;
    setTo({ name: place.name, admin: place.admin, country: place.country, lat: place.lat, lng: place.lng });
    setTab("travel");
    setVersion((v) => v + 1);
  }

  async function copyLink() {
    const link = `${window.location.origin}/map?${new URLSearchParams({ mode: "route", to: to.name, tlat: to.lat, tlng: to.lng })}`;
    try { await navigator.clipboard.writeText(link); toast.success("Link copied"); } catch { toast.error("Could not copy the link"); }
  }

  // While a new road is being fetched, navigation keeps showing the previous one.
  const guide = useRef(null);
  if (shown) guide.current = { route: shown, to: trip.to };
  const lastReroute = useRef(0);
  // A new starting point must not lose the chosen stops.
  const fromHere = (keep = stops) => {
    firstStops.current = keep;
    setFrom({ name: MINE, lat: me.lat, lng: me.lng, accuracy: me.accuracy });
    setVersion((v) => v + 1);
  };
  function reroute(progressKm) {
    if (!me || busy || Date.now() - lastReroute.current < 20_000) return;
    lastReroute.current = Date.now();
    fromHere(stops.filter((s) => s.alongKm > progressKm));
  }

  return {
    navigating: navigating && guide.current && to ? { ...guide.current, stop: () => setNavigating(false), reroute } : null,
    setStart: (place) => { typedFrom.current = true; setFrom(place); setVersion((v) => v + 1); },
    stopAt: (place) => addSearched(place),
    ready: Boolean(trip),
    hasStop: (p) => stops.some((s) => s.id === p.id),
    addStop: (p) => toggleStop({ ...p, alongKm: alongLine(trip.roads[road].line, p) }),
    setDestination,
    panel: (
      <>
        <h2 className="panel-title">Where are you going?</h2>
        <div className="route-ends">
          <div className="stack grow">
            <DestinationPicker key={`from-${version}`} id="reach-from" label="From" placeholder={problem ? "Starting point" : "Finding your location…"} initial={from ? (from.name === MINE ? MINE : placeLabel(from)) : ""} near={me} onSelect={(r) => { typedFrom.current = true; setFrom(r); }} />
            <DestinationPicker key={`to-${version}`} id="reach-to" label="To" placeholder="Where to?" near={from} initial={to ? placeLabel(to) : ""} onSelect={setTo} />
          </div>
          <button type="button" className="icon-btn" aria-label="Swap start and destination" title="Swap" onClick={swap} disabled={!from && !to}><Icon name="swap" /></button>
        </div>
        {from?.name !== MINE && <button type="button" className="link-btn" onClick={startFromMe}><Icon name="target" size={15} /> Start from my location</button>}
        {from?.name === MINE && from.accuracy > 1000 && <p className="small muted">Your location is approximate (within about {Math.round(from.accuracy / 1000)} km). Type your start if it looks wrong.</p>}
        {problem && !from && <p className="small muted" role="status">{problem}</p>}
        <div className="travel-modes" role="group" aria-label="How you are travelling">
          {[["drive", "Drive", "car"], ["bike", "Cycle", "bike"], ["foot", "Walk", "walk"]].map(([k, l, i]) => (
            <button key={k} type="button" aria-pressed={mode === k} className={mode === k ? "selected" : ""} onClick={() => setMode(k)}><Icon name={i} size={18} /> {l}</button>
          ))}
          {from && to && <a href={googleDirections(from, to, [], "transit")} target="_blank" rel="noreferrer noopener" title="Public transport opens in Google Maps"><Icon name="bus" size={18} /> Transit</a>}
        </div>
        {!to && <>
            <p className="muted small">Choose a destination and the directions appear here.</p>
            {recent.length > 0 && (
              <div className="stack">
                <p className="small muted">Recent</p>
                <div className="kind-chips">{recent.map((r) => <button key={r.name} type="button" className="kind-chip" onClick={() => setDestination(r)}><Icon name="clock" size={15} /> {r.name}</button>)}</div>
              </div>
            )}
          </>}
        {busy && <Skeleton h={90} />}
        {error && <p className="error" role="alert">{error}</p>}

        {trip && (
          <>
            {trip.estimated && (
              <div className="notice" role="alert">
                <p>No road service answered, so the line is straight and times are rough.</p>
                <button type="button" className="btn btn-small" onClick={() => setAttempt((n) => n + 1)}><Icon name="refresh" size={16} /> Try again</button>
              </div>
            )}
            <h2 className="panel-title">{trip.roads.length > 1 ? "Choose a road" : "Your road"}</h2>
            <div className="roads" role="group" aria-label="Roads">
              {trip.roads.map((r, i) => (
                <button key={i} type="button" aria-pressed={i === road} className={i === road ? "active" : ""} onClick={() => { setRoad(i); setStops([]); setCount(PAGE); }}>
                  <b>{duration(r.min)}</b><small>{Math.round(r.km)} km · {i === 0 ? "suggested" : "other road"}</small>
                </button>
              ))}
            </div>
            {stops.length > 0 && (
              <div className="notice">
                <p><b>With {stops.length} {stops.length === 1 ? "stop" : "stops"}:</b> {via ? `${duration(via.min)}, ${Math.round(via.km)} km` : "updating…"}</p>
                <ol className="stop-list">{stops.map((s, i) => <li key={s.id}><span>{s.name}</span>
                  {i > 0 && <button type="button" className="icon-btn" aria-label={`Move ${s.name} earlier`} onClick={() => moveStop(i, -1)}><Icon name="up" size={15} /></button>}
                  {i < stops.length - 1 && <button type="button" className="icon-btn" aria-label={`Move ${s.name} later`} onClick={() => moveStop(i, 1)}><Icon name="down" size={15} /></button>}
                  <button type="button" className="icon-btn" aria-label={`Remove ${s.name}`} onClick={() => toggleStop(s)}><Icon name="x" size={15} /></button></li>)}</ol>
              </div>
            )}
            <p className="small muted arrive">Leaving now, you arrive about <b>{new Date(Date.now() + shown.min * 60_000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</b>{mode === "drive" ? " without traffic" : ""}.</p>
            <div className="add-stop"><DestinationPicker key={addKey} id="reach-stop" label="Add a stop" placeholder="Add a stop: fuel, temple, hotel…" near={trip.from} onSelect={addSearched} /></div>
            {stops.length > 9 && <p className="small muted">Google Maps links take 9 stops, so only the first 9 are sent. Phone browsers may take fewer.</p>}
            <div className="row wrap">
              <button type="button" className="btn btn-small start-nav" onClick={() => { if (from?.name !== MINE) { typedFrom.current = false; fromHere(); } setNavigating(true); }} disabled={!me}><Icon name="navigation" size={16} /> Start</button>
              <a className="btn btn-small btn-outline" href={googleDirections(trip.from, trip.to, stops, { bike: "bicycling", foot: "walking" }[mode])} target="_blank" rel="noreferrer noopener"><Icon name="navigation" size={16} /> Open in Google Maps{stops.length ? ` with ${Math.min(stops.length, 9)} ${stops.length === 1 ? "stop" : "stops"}` : ""}</a>
              <button type="button" className="btn btn-small btn-outline" onClick={() => setSaving(true)}><Icon name="suitcase" size={16} /> Save trip</button>
              <button type="button" className="btn btn-small btn-ghost" onClick={copyLink}><Icon name="link" size={16} /> Copy link</button>
              <button type="button" className="btn btn-small btn-ghost" onClick={() => onAround(trip.to)}>Around {trip.to.name.split(",")[0]}</button>
            </div>

            <div className="pills panel-tabs" role="tablist">
              {[["travel", mode === "drive" ? "Fares" : "About", "ticket"], ["steps", "Steps", "list"], ["places", "On the way", "pin"]].map(([k, l, i]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "selected" : ""} onClick={() => setTab(k)}><Icon name={i} size={16} /> {l}</button>)}
            </div>

            <div hidden={tab !== "travel"}>{mode === "drive" ? <TravelOptions from={trip.from} to={trip.to} km={shown.km} minutes={shown.min} /> : <p className="muted">{mode === "foot" ? "Walking" : "Cycling"}: {Math.round(shown.km * 10) / 10} km, about {duration(shown.min)}. Choose Drive to compare fares.</p>}</div>

            {tab === "steps" && (
              shown.steps?.length ? (
                <ol className="steps">{shown.steps.map((s, i) => (
                  <li key={i}><button type="button" onClick={() => setActive({ id: `step-${i}`, lat: s.lat, lng: s.lng })}><Icon name={/left/i.test(s.text) ? "turnLeft" : /right/i.test(s.text) ? "turnRight" : /Arrive/.test(s.text) ? "pin" : "straight"} size={18} /><span>{s.text}</span><small>{s.km >= 1 ? `${s.km.toFixed(1)} km` : s.km > 0 ? `${Math.round(s.km * 1000)} m` : ""}</small></button></li>
                ))}</ol>
              ) : <p className="muted">Turn-by-turn steps are not available for this road. Try again, or open it in Google Maps.</p>
            )}

            {tab === "places" && (
              <>
                <KindPicker title="Find along the road" kinds={MAP_KINDS} selected={keys}
                  onToggle={(key) => { setCount(PAGE); setKeys((list) => (list.includes(key) ? list.filter((x) => x !== key) : [...list, key])); }}
                  onReset={() => setKeys([])} />
                {!keys.length && <p className="small muted">Pick one or more types, then add the places you like as stops.</p>}
                {search.error && <p className="error" role="alert">{search.error} <button type="button" className="btn btn-small btn-outline" onClick={search.retry}>Try again</button></p>}
                {keys.length > 0 && !search.busy && !search.error && !all.length && <p className="muted">Nothing mapped beside this road for that choice.</p>}
                {all.length > 0 && <p className="small muted" role="status">{listed.length} top picks of {all.length}, in road order</p>}
                <PlaceList
                  places={listed}
                  activeId={active?.id}
                  onSelect={select}
                  meta={(p) => `at ${Math.round(p.alongKm)} km, ${p.offKm} km off`}
                  actions={(p) => {
                    const added = stops.some((s) => s.id === p.id);
                    return <button type="button" className={`btn btn-small ${added ? "btn-outline" : ""}`} onClick={() => toggleStop(p)}><Icon name={added ? "check" : "plus"} size={15} /> {added ? "Added" : "Add stop"}</button>;
                  }}
                />
                {search.busy && Array.from({ length: 3 }, (_, i) => <Skeleton key={i} h={52} />)}
                {all.length > count && <button type="button" className="btn btn-outline btn-small" onClick={() => setCount((n) => n + PAGE)}>Show more</button>}
              </>
            )}
          </>
        )}
        {saving && trip && <SaveRouteModal from={trip.from} to={trip.to} stops={stops} onClose={() => setSaving(false)} />}
      </>
    ),
    map: {
      markers,
      route: shown?.line,
      alternatives: via ? [] : (trip?.roads || []).map((r, i) => ({ id: i, line: r.line })).filter((a) => a.id !== road),
      onPickAlternative: (i) => { setRoad(i); setStops([]); },
      focus: active,
      fitKey: `route|${trip?.id || "none"},${road},${to?.lat},${active ? "one" : "all"}`,
      onMarkerClick: (m) => select(listed.find((p) => p.id === m.id) || null, true),
    },
  };
}

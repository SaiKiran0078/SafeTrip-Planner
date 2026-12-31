import Icon from "./Icon.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import api, { errorMessage } from "../api/client.js";
import { CATEGORIES, GROUPS, iconFor, keysInGroup } from "../lib/categories.js";
import { datesBetween, formatDate, mergePlaces } from "../utils.js";
import MapView from "./MapView.jsx";
import PlaceCard from "./PlaceCard.jsx";
import { EmptyState, ErrorNote, Skeleton } from "./Ui.jsx";

const SORTS = [["best", "Best match"], ["nearest", "Nearest"], ["cheapest", "Lowest cost"]];

function TripActions({ place, trip, inItinerary, isSaved, onAddToDay, onSave }) {
  const dates = datesBetween(trip.startDate, trip.endDate);
  const [day, setDay] = useState(dates[0]);
  const [busy, setBusy] = useState("");
  const run = async (kind, fn) => { setBusy(kind); try { await fn(); } finally { setBusy(""); } };
  if (inItinerary) return <span className="chip chip-green">In your day plan</span>;
  return (
    <>
      <select aria-label={`Day for ${place.name}`} value={day} onChange={(e) => setDay(e.target.value)}>
        {dates.map((d, i) => <option key={d} value={d}>Day {i + 1} · {formatDate(d, { day: "numeric", month: "short" })}</option>)}
      </select>
      <button type="button" className="btn btn-small" disabled={Boolean(busy)} onClick={() => run("add", () => onAddToDay(place, day))}>{busy === "add" ? "Adding…" : "Add to day"}</button>
      {isSaved ? <span className="chip chip-neutral">Saved</span> : <button type="button" className="btn btn-small btn-outline" disabled={Boolean(busy)} onClick={() => run("save", () => onSave(place))}>{busy === "save" ? "Saving…" : "Save"}</button>}
    </>
  );
}

/**
 * Live place discovery around a point: pick a group (sights, food, adventure, stay, shopping), refine by category,
 * sort and filter, see everything on a map. In trip mode cards add to a day or to the shared ideas list; otherwise
 * `onAddToTrip(place)` opens the trip picker.
 */
export default function PlaceExplorer({ center, trip, itineraryRefs = new Set(), savedRefs = new Set(), onAddToDay, onSave, onAddToTrip, initialGroup = "see" }) {
  const [group, setGroup] = useState(initialGroup);
  const [cats, setCats] = useState(keysInGroup(initialGroup));
  const [radius, setRadius] = useState(12);
  const [sort, setSort] = useState("best");
  const [vegOnly, setVegOnly] = useState(false);
  const [text, setText] = useState("");
  const [showMap, setShowMap] = useState(false);
  const [count, setCount] = useState(12);
  const [activeId, setActiveId] = useState(null);
  const [reload, setReload] = useState(0);
  const [state, setState] = useState({ loading: true, error: "", places: [] });
  const seq = useRef(0);

  const catKey = cats.join(",");
  useEffect(() => {
    if (!center) return undefined;
    const mine = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: "" }));
    const timer = setTimeout(async () => {
      try {
        const calls = [api.get("/discover/places", { params: { lat: center.lat, lng: center.lng, radius, categories: catKey, limit: 40 } })];
        const wantWiki = cats.includes("landmark");
        if (wantWiki) calls.push(api.get("/discover/landmarks", { params: { lat: center.lat, lng: center.lng, radius: Math.min(radius, 10) } }).catch(() => ({ data: { places: [] } })));
        const [osm, wiki] = await Promise.all(calls);
        if (mine !== seq.current) return;
        const places = wantWiki ? mergePlaces(osm.data.places, wiki.data.places) : osm.data.places;
        setState({ loading: false, error: "", places });
      } catch (err) {
        if (mine === seq.current) setState({ loading: false, error: errorMessage(err), places: [] });
      }
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center?.lat, center?.lng, catKey, radius, reload]);

  function chooseGroup(key) {
    setCount(12);
    setGroup(key);
    setCats(keysInGroup(key));
    setVegOnly(false);
    setText("");
  }
  function toggleCat(key) {
    setCats((list) => (list.includes(key) ? (list.length > 1 ? list.filter((k) => k !== key) : list) : [...list, key]));
  }

  const places = useMemo(() => {
    const q = text.trim().toLowerCase();
    let list = state.places.filter((p) => cats.includes(p.category));
    if (q) list = list.filter((p) => `${p.name} ${p.address || ""} ${(p.cuisine || []).join(" ")}`.toLowerCase().includes(q));
    if (vegOnly) list = list.filter((p) => p.vegetarianFriendly || (p.cuisine || []).some((c) => /vegetarian|vegan/i.test(c)));
    const sorted = [...list];
    if (sort === "nearest") sorted.sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
    else if (sort === "cheapest") sorted.sort((a, b) => (a.costEstimate ?? 0) - (b.costEstimate ?? 0));
    else sorted.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    return sorted;
  }, [state.places, cats, text, vegOnly, sort]);

  const visible = places.slice(0, count);
  const markers = visible.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng, icon: iconFor(p.category), title: p.name, subtitle: p.label, active: p.id === activeId }));
  const focus = (id) => {
    setActiveId(id);
    document.getElementById(`place-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div className="explorer">
      <div className="explorer-main">
        <div className="group-tabs" role="tablist" aria-label="What are you looking for?">
          {GROUPS.map((g) => (
            <button key={g.key} type="button" role="tab" aria-selected={group === g.key} className={group === g.key ? "active" : ""} onClick={() => chooseGroup(g.key)}>
              {g.label}
            </button>
          ))}
        </div>

        <div className="chips chips-filter" aria-label="Categories">
          {keysInGroup(group).map((k) => (
            <button key={k} type="button" className={`chip-btn ${cats.includes(k) ? "active" : ""}`} aria-pressed={cats.includes(k)} onClick={() => toggleCat(k)}>
              <Icon name={CATEGORIES[k].icon} size={15} /> {CATEGORIES[k].label}
            </button>
          ))}
        </div>

        <div className="toolbar">
          <input className="toolbar-search" type="search" aria-label="Filter results" placeholder="Filter by name, area or cuisine" value={text} onChange={(e) => setText(e.target.value)} />
          <label className="inline">Sort
            <select value={sort} onChange={(e) => setSort(e.target.value)}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </label>
          <label className="inline">Within
            <select value={radius} onChange={(e) => setRadius(Number(e.target.value))}>{[5, 12, 25, 40].map((r) => <option key={r} value={r}>{r} km</option>)}</select>
          </label>
          {group === "eat" && <label className="inline check"><input type="checkbox" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} /> Vegetarian friendly</label>}
          <button type="button" className="btn btn-small btn-outline" onClick={() => setReload((n) => n + 1)} disabled={state.loading}>Refresh</button>
          <button type="button" className="btn btn-small btn-outline map-toggle" onClick={() => setShowMap((v) => !v)}>{showMap ? "Show list" : "Show map"}</button>
        </div>

        <ErrorNote message={state.error} onRetry={() => setReload((n) => n + 1)} />

        <div className={`explorer-list ${showMap ? "hide-mobile" : ""}`} aria-busy={state.loading}>
          {state.loading && Array.from({ length: 4 }, (_, i) => <div className="card stack" key={i}><Skeleton h={20} w="55%" /><Skeleton w="85%" /><Skeleton w="40%" /></div>)}
          {!state.loading && !state.error && !places.length && (
            <EmptyState icon="compass" title="Nothing matched here">Try a wider radius, turn on more categories or clear the filter. Open map data is community-maintained, so small towns can have fewer listings.</EmptyState>
          )}
          {!state.loading && visible.map((p) => (
            <PlaceCard
              key={p.id}
              place={p}
              active={p.id === activeId}
              onHover={setActiveId}
              actions={trip
                ? <TripActions place={p} trip={trip} inItinerary={itineraryRefs.has(p.id)} isSaved={savedRefs.has(p.id)} onAddToDay={onAddToDay} onSave={onSave} />
                : <button type="button" className="btn btn-small" onClick={() => onAddToTrip(p)}>Add to a trip…</button>}
            />
          ))}
          {!state.loading && places.length > count && <button type="button" className="btn btn-outline" onClick={() => setCount((n) => n + 12)}>Show more ({places.length - count} left)</button>}
          {!state.loading && places.length > 0 && <p className="small muted attribution">Places: © OpenStreetMap contributors. Landmark text and photos: Wikipedia and Wikimedia Commons (CC BY-SA). Prices are rough estimates; confirm hours and fees locally.</p>}
        </div>
      </div>

      <aside className={`explorer-map ${showMap ? "show-mobile" : ""}`}>
        <MapView markers={markers} center={center} fitKey={`${center?.lat}|${center?.lng}|${catKey}|${radius}|${state.places.length}|${visible.length}`} onMarkerClick={(m) => focus(m.id)} />
      </aside>
    </div>
  );
}

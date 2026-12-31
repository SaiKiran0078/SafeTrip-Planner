import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../../api/client.js";
import AddToTripModal from "../../components/AddToTripModal.jsx";
import KindPicker from "../../components/KindPicker.jsx";
import DestinationPicker from "../../components/DestinationPicker.jsx";
import Icon from "../../components/Icon.jsx";
import PlaceList from "../../components/PlaceList.jsx";
import { Skeleton } from "../../components/Ui.jsx";
import { useKindSearch } from "../../hooks/useKindSearch.js";
import { iconFor } from "../../lib/categories.js";
import { useWishlist } from "../../lib/local.js";
import { MAP_KINDS, colourFor, googleDirections, toggleKind } from "../../lib/mapKinds.js";
import { placeLabel } from "../../lib/places.js";
import { km, rankPlaces } from "../../lib/shortlist.js";
import { mergePlaces } from "../../utils.js";

const PAGE = 10;

/** "Explore": search anywhere (or start where you are) and see what is around. */
export function useNearby({ me, problem, retry, active: on, onDirections, onThrough, route }) {
  const [params, setParams] = useSearchParams();
  const { has, toggle } = useWishlist();
  const lat = Number(params.get("lat"));
  const lng = Number(params.get("lng"));
  const centre = params.get("lat") && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng, name: params.get("name") || "Chosen area" } : null;
  const asked = (params.get("show") || "see").split(",");
  const kinds = MAP_KINDS.filter((k) => asked.includes(k.key));
  const keys = kinds.map((k) => k.key);
  const [radius, setRadius] = useState(10);
  const [sort, setSort] = useState("best");
  const [count, setCount] = useState(PAGE);
  const [active, setActive] = useState(null);
  const [picked, setPicked] = useState([]);
  const [moved, setMoved] = useState(null);
  const [adding, setAdding] = useState(null);
  const located = useRef(false);

  const go = (next) => setParams({ ...Object.fromEntries(params), ...next }, { replace: true });
  const showArea = (p, name) => go({ lat: p.lat.toFixed(5), lng: p.lng.toFixed(5), name });

  // With no place chosen yet, start where the person is.
  useEffect(() => {
    if (on && me && !centre && !located.current) {
      located.current = true;
      showArea(me, "Your location");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, on]);

  const context = centre ? `${centre.lat},${centre.lng},${radius}` : "";
  useEffect(() => { setActive(null); setMoved(null); setPicked([]); setCount(PAGE); }, [context]);

  const search = useKindSearch(context, kinds, async (kind) => {
    const query = { lat: centre.lat, lng: centre.lng, radius, categories: kind.categories.join(","), limit: 30 };
    const calls = [api.get("/discover/places", { params: query, timeout: 60_000 })];
    // Wikipedia adds photos and short descriptions for the well-known sights.
    if (kind.key === "see") calls.push(api.get("/discover/landmarks", { params: { lat: centre.lat, lng: centre.lng, radius: Math.min(radius, 10) } }).catch(() => ({ data: { places: [] } })));
    const [osm, wiki] = await Promise.all(calls);
    const list = wiki ? mergePlaces(osm.data.places, wiki.data.places) : osm.data.places;
    return list.map((p) => ({ ...p, distanceKm: p.distanceKm ?? km(centre, p) }));
  });

  const all = rankPlaces(search.places);
  if (sort === "near") all.sort((a, b) => a.distanceKm - b.distanceKm);
  const shown = all.slice(0, count);

  function select(p, scroll) {
    setActive(p);
    if (p && scroll) setTimeout(() => document.getElementById(`row-${p.id}`)?.scrollIntoView({ block: "nearest" }), 0);
  }
  const check = (p) => setPicked((list) => (list.some((x) => x.id === p.id) ? list.filter((x) => x.id !== p.id) : [...list, p].slice(0, 9)));

  /** The selected places, nearest first; the farthest one is the destination. */
  function inOrder() {
    const origin = me || centre;
    const ordered = [...picked].sort((a, b) => km(origin, a) - km(origin, b));
    const last = ordered.pop();
    return [last, ordered];
  }
  function routeThrough() { onThrough(...inOrder()); }
  const googleSelected = () => { if (!picked.length) return ""; const [last, through] = inOrder(); return googleDirections(me, last, through); };

  const markers = [
    ...(centre && centre.name !== "Your location" ? [{ id: "centre", ...centre, title: centre.name, label: "★", color: "var(--iris)", shape: "drop" }] : []),
    ...shown.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng, icon: iconFor(p.category), title: p.name, color: colourFor(p.category), active: p.id === active?.id })),
  ];

  return {
    showArea: (p, name) => { located.current = true; showArea(p, name); },
    panel: (
      <>
        <DestinationPicker key={centre ? `${centre.lat},${centre.lng}` : "none"} id="map-search" label="Search the map" initial={centre?.name || ""} near={centre || me} onSelect={(r) => { located.current = true; showArea(r, placeLabel(r)); }} />
        <div className="row wrap">
          <button type="button" className="btn btn-outline btn-small" onClick={() => { retry(); if (me) showArea(me, "Your location"); else located.current = false; }}><Icon name="target" size={16} /> Near me</button>
          <label className="inline">Within
            <select value={radius} onChange={(e) => setRadius(Number(e.target.value))}>{[3, 10, 20, 40].map((r) => <option key={r} value={r}>{r} km</option>)}</select>
          </label>
          {centre && centre.name !== "Your location" && <button type="button" className="btn btn-small" onClick={() => onDirections(centre)}><Icon name="route" size={16} /> Directions</button>}
          {centre && centre.name !== "Your location" && <button type="button" className="icon-btn" aria-label="Save this place to wishlist" title="Wishlist" aria-pressed={has(centre.name.split(",")[0])} onClick={() => toggle({ name: centre.name.split(",")[0], lat: centre.lat, lng: centre.lng })}><Icon name="heart" /></button>}
        </div>
        {!centre && <p className="muted small" role="status">{problem || "Finding your location… or search for any town, temple or landmark."}</p>}
        <KindPicker title="What to show" kinds={MAP_KINDS} selected={keys} resetLabel="Reset"
          onToggle={(key) => { setCount(PAGE); go({ show: toggleKind(keys, key).join(",") }); }}
          onReset={() => { setCount(PAGE); go({ show: "see" }); }} />

        {search.error && <p className="error" role="alert">{search.error} <button type="button" className="btn btn-small btn-outline" onClick={search.retry}>Try again</button></p>}
        {all.length > 0 && (
          <div className="row between">
            <p className="small muted" role="status">{shown.length} of {all.length} shown</p>
            <div className="pills" role="group" aria-label="Order">
              {[["best", "Top picks"], ["near", "Nearest"]].map(([k, l]) => <button key={k} type="button" aria-pressed={sort === k} className={sort === k ? "selected" : ""} onClick={() => setSort(k)}>{l}</button>)}
            </div>
          </div>
        )}
        {centre && !search.busy && !search.error && !all.length && <p className="muted">Nothing mapped within {radius} km. Try a wider distance.</p>}
        <PlaceList
          places={shown}
          activeId={active?.id}
          onSelect={select}
          checked={picked}
          onCheck={check}
          meta={(p) => `${p.distanceKm.toFixed(1)} km`}
          actions={(p) => (
            <>
              <button type="button" className="btn btn-small btn-outline" onClick={() => onDirections(p)}>Directions</button>
              {route.ready && <button type="button" className="btn btn-small btn-outline" onClick={() => route.addStop(p)}>{route.hasStop(p) ? "Remove stop" : "Add to route"}</button>}
              <button type="button" className="btn btn-small btn-ghost" onClick={() => setAdding(p)}>Add to trip</button>
              <a className="btn btn-small btn-ghost" href={googleDirections(me, p)} target="_blank" rel="noreferrer noopener">Google Maps</a>
            </>
          )}
        />
        {search.busy && Array.from({ length: 3 }, (_, i) => <Skeleton key={i} h={52} />)}
        {all.length > count && <button type="button" className="btn btn-outline btn-small" onClick={() => setCount((n) => n + PAGE)}>Show more</button>}
        {picked.length > 0 && (
          <div className="pick-bar">
            <b>{picked.length} selected</b>
            <button type="button" className="btn btn-small" onClick={routeThrough}><Icon name="route" size={16} /> Directions</button>
            <a className="btn btn-small btn-outline" href={googleSelected()} target="_blank" rel="noreferrer noopener"><Icon name="navigation" size={16} /> Google Maps</a>
            <button type="button" className="btn btn-small btn-ghost" onClick={() => setPicked([])}>Clear</button>
          </div>
        )}
        {adding && <AddToTripModal place={adding} onClose={() => setAdding(null)} />}
      </>
    ),
    overlay: moved && centre && km(moved, centre) > radius / 3 && (
      <button type="button" className="btn btn-small search-area" onClick={() => showArea(moved, "Map area")}><Icon name="search" size={16} /> Search this area</button>
    ),
    map: { markers, center: centre, focus: active, onMove: setMoved, fitKey: `near|${context}|${shown.length}`, onMarkerClick: (x) => select(shown.find((p) => p.id === x.id) || null, true) },
  };
}

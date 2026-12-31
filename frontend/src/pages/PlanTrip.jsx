import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api, { errorMessage } from "../api/client.js";
import DestinationPicker from "../components/DestinationPicker.jsx";
import MapView from "../components/MapView.jsx";
import { ErrorNote, Skeleton } from "../components/Ui.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { useDebounced } from "../hooks/useDebounced.js";
import { INTERESTS, iconFor, labelFor } from "../lib/categories.js";
import { mergePlaces, addDays, duration, formatDate, mapsPlace, money, todayStr } from "../utils.js";
import CostSheet from "../components/CostSheet.jsx";
import Icon from "../components/Icon.jsx";
import { usePlanDefaults } from "../lib/local.js";

const PACES = [["relaxed", "Relaxed (about 3 stops a day)"], ["balanced", "Balanced (about 4)"], ["packed", "Packed (up to 6)"]];
const PER_DAY = { relaxed: 3, balanced: 4, packed: 6 };
const DAY_COLORS = ["#17303a", "var(--primary)", "#a94a33", "#6b5a85", "#9b3f63", "#2b6585", "#3b7250"];
const MODES = [["none", "Not travelling far"], ["car", "Car / cab"], ["train", "Train"], ["bus", "Bus"], ["flight", "Flight"]];

const STEPS = ["Where and when", "What you enjoy", "Pick places", "Your day plan"];
const toServer = (p) => ({ id: String(p.id).slice(0, 100), name: p.name.slice(0, 150), category: p.category, lat: p.lat, lng: p.lng, address: p.address?.slice(0, 250), cuisine: p.cuisine?.slice(0, 6), openingHours: p.openingHours?.slice(0, 200), costEstimate: p.costEstimate, durationMin: p.durationMin });

export default function PlanTrip() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [defaults] = usePlanDefaults();
  const [step, setStep] = useState(0);
  const number = (key, fallback, max) => Math.max(1, Math.min(max, Number(params.get(key)) || fallback));

  const [dest, setDest] = useState(() => {
    const lat = Number(params.get("lat"));
    const lng = Number(params.get("lng"));
    return params.get("name") && params.get("lat") && Number.isFinite(lat) && Number.isFinite(lng)
      ? { name: params.get("name"), admin: params.get("admin") || "", country: params.get("country") || "", countryCode: params.get("cc") || "", lat, lng }
      : null;
  });
  const [origin, setOrigin] = useState(null);
  const [mode, setMode] = useState("none");
  const [route, setRoute] = useState(null);
  const [interests, setInterests] = useState(["landmark", "temple", "food", "park"]);
  const [days, setDays] = useState(() => number("days", 3, 14));
  const [people, setPeople] = useState(() => number("people", defaults.people, 30));
  const [style, setStyle] = useState(defaults.style);
  const [pace, setPace] = useState(defaults.pace);
  const [includeMeals, setIncludeMeals] = useState(defaults.includeMeals);
  const [startDate, setStartDate] = useState(() => (params.get("start") >= todayStr() ? params.get("start") : addDays(todayStr(), 14)));
  const [budgetTarget, setBudgetTarget] = useState("");

  const [places, setPlaces] = useState([]);
  const [placesState, setPlacesState] = useState({ loading: false, error: "" });
  const [selected, setSelected] = useState([]);
  const [tab, setTab] = useState("sights");
  const [preview, setPreview] = useState(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);
  const loadedFor = useRef(null);

  const categories = useMemo(() => {
    const set = new Set(INTERESTS.filter((i) => interests.includes(i.key)).flatMap((i) => i.categories));
    if (includeMeals) ["restaurant", "streetfood", "cafe"].forEach((c) => set.add(c));
    set.add("hotel");
    return [...set];
  }, [interests, includeMeals]);
  const catKey = categories.join(",");

  // Arriving with only a name (from the home search): locate it once.
  useEffect(() => {
    const name = params.get("name");
    if (dest || !name) return undefined;
    let alive = true;
    api.get("/geocode", { params: { q: name } })
      .then((r) => { if (alive && r.data.results?.[0]) setDest((cur) => cur || r.data.results[0]); })
      .catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- live place discovery for the chosen destination and interests ----
  useEffect(() => {
    if (!dest || !interests.length) return undefined;
    let alive = true;
    setPlacesState({ loading: true, error: "" });
    const timer = setTimeout(async () => {
      try {
        const calls = [api.get("/discover/places", { params: { lat: dest.lat, lng: dest.lng, radius: 15, categories: catKey, limit: 40 } })];
        const wantWiki = categories.includes("landmark");
        if (wantWiki) calls.push(api.get("/discover/landmarks", { params: { lat: dest.lat, lng: dest.lng, radius: 10 } }).catch(() => ({ data: { places: [] } })));
        const [osm, wiki] = await Promise.all(calls);
        if (!alive) return;
        const list = wantWiki ? mergePlaces(osm.data.places, wiki.data.places) : osm.data.places;
        setPlaces(list);
        setPlacesState({ loading: false, error: list.length ? "" : "No mapped places matched. Try more interests or a larger city." });
        const key = `${dest.lat},${dest.lng}`;
        if (loadedFor.current !== key) {
          loadedFor.current = key; // first load for this destination: pre-select the best sights
          const sights = list.filter((p) => ["see", "do", "shop"].includes(p.group)).sort((a, b) => b.score - a.score);
          setSelected(sights.slice(0, days * PER_DAY[pace]).map((p) => p.id));
        } else {
          setSelected((cur) => cur.filter((id) => list.some((p) => p.id === id)));
        }
      } catch (err) {
        if (alive) setPlacesState({ loading: false, error: errorMessage(err) });
      }
    }, 300);
    return () => { alive = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dest?.lat, dest?.lng, catKey, reload]);

  // ---- road distance from the starting city ----
  useEffect(() => {
    if (!origin || !dest) { setRoute(null); return undefined; }
    let alive = true;
    api.post("/route", { points: [{ lat: origin.lat, lng: origin.lng }, { lat: dest.lat, lng: dest.lng }] })
      .then((r) => alive && setRoute(r.data))
      .catch(() => alive && setRoute(null));
    return () => { alive = false; };
  }, [origin, dest]);

  const byId = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);
  const chosen = useMemo(() => selected.map((id) => byId.get(id)).filter(Boolean), [selected, byId]);
  const foodPool = useMemo(() => places.filter((p) => p.group === "eat" && !selected.includes(p.id)).sort((a, b) => b.score - a.score).slice(0, 15), [places, selected]);
  const stays = useMemo(() => places.filter((p) => p.group === "stay").sort((a, b) => b.score - a.score).slice(0, 5), [places]);
  const sightList = places.filter((p) => ["see", "do", "shop"].includes(p.group)).sort((a, b) => b.score - a.score);
  const foodList = places.filter((p) => p.group === "eat").sort((a, b) => b.score - a.score);
  const distanceKm = route?.distanceKm || 0;
  const autoPick = () => setSelected(sightList.slice(0, Math.min(40, days * (pace === "relaxed" ? 2 : pace === "packed" ? 5 : 3))).map((p) => p.id));

  // ---- schedule + budget preview (server-side, debounced) ----
  const request = useDebounced(JSON.stringify({ ids: selected, days, startDate, people, style, pace, includeMeals, mode, distanceKm, cc: dest?.countryCode, n: places.length }), 400);
  const seq = useRef(0);
  useEffect(() => {
    if (!dest || !chosen.length) { setPreview(null); setPreviewError(""); return undefined; }
    const mine = ++seq.current;
    setPreviewBusy(true);
    api.post("/plan/preview", {
      places: chosen.map(toServer), foodPool: foodPool.map(toServer), days, startDate, people, style, pace, includeMeals,
      transportMode: mode, distanceKm, countryCode: dest.countryCode || undefined,
    })
      .then((r) => { if (mine === seq.current) { setPreview(r.data); setPreviewError(""); } })
      .catch((e) => { if (mine === seq.current) setPreviewError(errorMessage(e)); })
      .finally(() => { if (mine === seq.current) setPreviewBusy(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const toggle = (id) => setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const toggleInterest = (key) => setInterests((cur) => (cur.includes(key) ? (cur.length > 1 ? cur.filter((k) => k !== key) : cur) : [...cur, key]));

  const budget = preview?.budget;
  const target = Number(budgetTarget) || budget?.suggestedBudget || 0;
  const markers = (preview?.plan.days || []).flatMap((d) => d.items.filter((i) => i.lat != null).map((i, n) => ({ id: `${d.dayNumber}-${n}`, lat: i.lat, lng: i.lng, label: String(n + 1), title: i.title, subtitle: `Day ${d.dayNumber} · ${i.startTime}`, color: DAY_COLORS[(d.dayNumber - 1) % DAY_COLORS.length] })));

  async function save() {
    if (!dest || !preview) return;
    setSaving(true);
    try {
      const items = preview.plan.days.flatMap((d) => d.items.map((i) => ({
        day: d.date, title: i.title.slice(0, 150), notes: i.notes, startTime: i.startTime, lat: i.lat, lng: i.lng, category: i.kind === "meal" && i.category === "meal" ? "meal" : i.category,
        costEstimate: i.kind === "meal" ? 0 : i.costEstimate, address: i.address, placeRef: i.placeRef ? String(i.placeRef).slice(0, 100) : undefined, durationMin: i.durationMin,
      })));
      const res = await api.post("/trips/from-plan", {
        title: `${dest.name} ${days}-day trip`.slice(0, 150),
        destination: [dest.name, dest.admin, dest.country].filter(Boolean).join(", "),
        destLat: dest.lat, destLng: dest.lng, countryCode: dest.countryCode || undefined,
        startDate, endDate: addDays(startDate, days - 1), currency: "INR", budget: target,
        origin: origin ? [origin.name, origin.admin].filter(Boolean).join(", ") : undefined, originLat: origin?.lat, originLng: origin?.lng,
        travellers: people, travelStyle: style, interests, items,
      });
      toast.success("Trip created with your day plan");
      navigate(`/trips/${res.data.trip.id}?tab=itinerary`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const listFor = tab === "food" ? foodList : sightList;
  const goTo = (n) => { setStep(n); window.scrollTo({ top: 0, behavior: "smooth" }); };

  return (
    <div className="planner">
      <header className="page-head">
        <div>
          <p className="eyebrow">Step {step + 1} of {STEPS.length}</p>
          <h1>Trip builder</h1>
          <p className="lead">Choose where and what you enjoy. We find real places, group them by area, time each day and estimate the cost.</p>
        </div>
      </header>

      <ol className="stepper" aria-label="Steps">
        {STEPS.map((label, n) => (
          <li key={label} className={n === step ? "current" : n < step ? "done" : ""}>
            <button type="button" disabled={n > 0 && !dest} aria-current={n === step ? "step" : undefined} onClick={() => goTo(n)}>
              <span>{n < step ? <Icon name="check" size={16} /> : n + 1}</span>{label}
            </button>
          </li>
        ))}
      </ol>

      <div className="planner-layout">
        <div className="planner-main">
          {step === 0 && (
          <section className="card stack">
            <h2>Where and when</h2>
            <DestinationPicker key={dest ? `${dest.lat},${dest.lng}` : "none"} initial={dest ? [dest.name, dest.admin, dest.country].filter(Boolean).join(", ") : ""} onSelect={(r) => { loadedFor.current = null; setSelected([]); setDest(r); }} autoFocus={!dest} id="plan-destination" />
            <div className="form-grid">
              <label>Start date<input type="date" min={todayStr()} value={startDate} onChange={(e) => setStartDate(e.target.value || startDate)} /></label>
              <label>Duration
                <select value={days} onChange={(e) => setDays(Number(e.target.value))}>{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14].map((n) => <option key={n} value={n}>{n} {n === 1 ? "day" : "days"}</option>)}</select>
              </label>
              <label>Travellers<input type="number" min="1" max="30" value={people} onChange={(e) => setPeople(Math.max(1, Math.min(30, Number(e.target.value) || 1)))} /></label>
              <label>Style
                <select value={style} onChange={(e) => setStyle(e.target.value)}><option value="budget">Budget friendly</option><option value="balanced">Balanced</option><option value="comfort">Comfort</option></select>
              </label>
              <label>Pace
                <select value={pace} onChange={(e) => setPace(e.target.value)}>{PACES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </label>
              <label className="check inline-check"><input type="checkbox" checked={includeMeals} onChange={(e) => setIncludeMeals(e.target.checked)} /> Add lunch and dinner suggestions</label>
            </div>
            <details className="more">
              <summary>Add where you are travelling from (for travel cost)</summary>
              <div className="stack">
                <DestinationPicker onSelect={setOrigin} placeholder="Your starting city" id="plan-origin" label="Starting city" />
                <label>How will you get there
                  <select value={mode} onChange={(e) => setMode(e.target.value)}>{MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                </label>
                {route && <p className="small">{route.estimated ? "Estimated" : "By road"}: about <strong>{Math.round(route.distanceKm)} km</strong>, roughly {duration(route.durationMin)} one way{route.estimated ? " (routing service unavailable; straight-line estimate)" : ""}.</p>}
              </div>
            </details>
          </section>
          )}

          {step === 1 && (
          <section className="card stack">
            <h2>What do you enjoy?</h2>
            <p className="muted small">Choose as many as you like. You can change them later.</p>
            <div className="interest-grid">
              {INTERESTS.map((i) => (
                <button key={i.key} type="button" className={`interest ${interests.includes(i.key) ? "picked" : ""}`} aria-pressed={interests.includes(i.key)} onClick={() => toggleInterest(i.key)}>
                  <Icon name={i.icon} size={17} />{i.label}
                </button>
              ))}
            </div>
          </section>
          )}

          {step === 2 && dest && (
            <section className="card stack">
              <div className="section-head">
                <h2>Pick your places <span className="chip">{chosen.length} selected</span></h2>
                <div className="row wrap">
                  <div className="pills" role="tablist" aria-label="Place type">
                    <button type="button" role="tab" aria-selected={tab === "sights"} className={tab === "sights" ? "selected" : ""} onClick={() => setTab("sights")}>Sights & activities</button>
                    <button type="button" role="tab" aria-selected={tab === "food"} className={tab === "food" ? "selected" : ""} onClick={() => setTab("food")}>Food</button>
                  </div>
                  <button type="button" className="btn btn-small" onClick={autoPick} disabled={!sightList.length}><Icon name="wand" size={16} /> Pick the best for me</button>
                  <button type="button" className="btn btn-small btn-ghost" onClick={() => setSelected([])} disabled={!chosen.length}>Clear</button>
                  <button type="button" className="btn btn-small btn-outline" onClick={() => setReload((n) => n + 1)} disabled={placesState.loading}><Icon name="refresh" size={16} /> Refresh</button>
                </div>
              </div>
              <ErrorNote message={placesState.error} onRetry={() => setReload((n) => n + 1)} />
              {placesState.loading && <div className="stack"><Skeleton h={54} /><Skeleton h={54} /><Skeleton h={54} /></div>}
              {!placesState.loading && (
                <div className="pick-grid">
                  {listFor.slice(0, 60).map((p) => (
                    <button type="button" key={p.id} className={`pick ${selected.includes(p.id) ? "selected" : ""}`} aria-pressed={selected.includes(p.id)} onClick={() => toggle(p.id)}>
                      <span className="pick-emoji" aria-hidden="true"><Icon name={iconFor(p.category)} /></span>
                      <span className="pick-body"><b>{p.name}</b><small>{p.label || labelFor(p.category)}{p.distanceKm != null ? ` · ${p.distanceKm} km` : ""}{p.costEstimate > 0 ? ` · ${money(p.costEstimate)}` : ""}</small></span>
                      <span className="pick-check" aria-hidden="true"><Icon name={selected.includes(p.id) ? "check" : "plus"} size={18} /></span>
                    </button>
                  ))}
                </div>
              )}
              {!placesState.loading && !listFor.length && !placesState.error && <p className="muted">Nothing here for this selection yet.</p>}
              <p className="small muted attribution">Places © OpenStreetMap contributors; landmark data from Wikipedia. Costs are rough estimates.</p>
            </section>
          )}

          {step === 3 && !preview && <section className="card stack"><h2>Your draft day plan</h2><p className="muted">{previewError || (previewBusy || placesState.loading ? "Building your days…" : "Pick at least one place to see your days.")}</p></section>}

          {step === 3 && preview && (
            <section className="card stack" aria-live="polite">
              <div className="section-head"><h2>Your draft day plan {previewBusy && <span className="spinner" aria-label="Updating" />}</h2></div>
              <ErrorNote message={previewError} />
              {preview.plan.warnings.map((w) => <p key={w} className="notice notice-warn">{w}</p>)}
              <div className="day-grid">
                {preview.plan.days.map((d) => (
                  <article key={d.date} className="day-card" style={{ "--day": DAY_COLORS[(d.dayNumber - 1) % DAY_COLORS.length] }}>
                    <header><strong>Day {d.dayNumber}</strong><span className="muted small">{formatDate(d.date, { weekday: "short", day: "numeric", month: "short" })}{d.totalKm ? ` · ${Math.round(d.totalKm)} km` : ""}</span></header>
                    {d.items.length === 0 && <p className="muted small">A free day. Add a place or keep it flexible.</p>}
                    <ol>
                      {d.items.map((i, n) => (
                        <li key={`${i.title}-${n}`}>
                          <span className="time">{i.startTime}</span>
                          <div>
                            <b>{i.kind !== "meal" && <Icon name={iconFor(i.category)} size={16} />} {i.title}</b>
                            <small className="muted">{i.travelMin ? `${i.travelMin} min drive · ${i.travelKm} km · ` : ""}{duration(i.durationMin)}{i.kind === "activity" && i.costEstimate > 0 ? ` · ${money(i.costEstimate)} pp` : ""}</small>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </article>
                ))}
              </div>
              {markers.length > 0 && <MapView markers={markers} center={dest} fitKey={`${dest.lat}|${markers.length}|${days}`} className="map map-short" />}
              {stays.length > 0 && (
                <div>
                  <h3>Places to stay nearby</h3>
                  <ul className="plain stays">
                    {stays.map((s) => <li key={s.id}><span><strong>{s.name}</strong> <span className="muted small">{s.label}{s.address ? ` · ${s.address}` : ""}</span></span><a className="small" href={mapsPlace(s.lat, s.lng, s.name)} target="_blank" rel="noreferrer noopener">Directions</a></li>)}
                  </ul>
                  <p className="small muted">Check current rates and reviews on a booking site before reserving.</p>
                </div>
              )}
            </section>
          )}
          {step === 3 && preview && <CostSheet preview={preview} people={people} style={style} />}

          <div className="wizard-nav no-print">
            <button type="button" className="btn btn-ghost" disabled={step === 0} onClick={() => goTo(step - 1)}><Icon name="back" size={18} /> Previous</button>
            {step < STEPS.length - 1
              ? <button type="button" className="btn" disabled={!dest} onClick={() => goTo(step + 1)}>Next: {STEPS[step + 1].toLowerCase()} <Icon name="arrow" size={18} /></button>
              : <button type="button" className="btn" disabled={!preview || saving || !startDate} onClick={save}>{saving ? "Creating your trip…" : "Create this trip"}</button>}
          </div>
        </div>

        <aside className="planner-side">
          <div className="card stack budget">
            <h2>{dest ? dest.name : "Your trip"}</h2>
            <p className="muted small">{days} {days === 1 ? "day" : "days"} · {people} {people === 1 ? "traveller" : "travellers"} · {style}</p>
            {!budget && <p className="muted small">{dest ? "Select a few places to see the schedule and budget." : "Choose a destination to begin."}</p>}
            {budget && (
              <>
                <div className="budget-total"><small>Estimated total</small><strong>{money(budget.total)}</strong><span>{money(budget.perPerson)} per person</span></div>
                <dl className="breakdown">
                  {[["Stay", budget.breakdown.stay], ["Food", budget.breakdown.food], ["Local transport", budget.breakdown.local], ["Activities", budget.breakdown.activities], ["Getting there", budget.breakdown.intercity], ["Buffer (10%)", budget.breakdown.buffer]].filter(([, v]) => v > 0).map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{money(v)}</dd></div>)}
                </dl>
                <label>Your budget for the trip (₹)
                  <input type="number" min="0" step="500" placeholder={String(budget.suggestedBudget)} value={budgetTarget} onChange={(e) => setBudgetTarget(e.target.value)} />
                </label>
                <p className={`budget-status ${target >= budget.total ? "within" : "over"}`}>{target >= budget.total ? "The estimate fits your budget" : `The estimate is ${money(budget.total - target)} above your budget`}</p>
                <details className="more"><summary>How this is estimated</summary><ul className="small">{budget.assumptions.map((a) => <li key={a}>{a}</li>)}</ul></details>
                {budget.confidence === "low" && <p className="small muted">Low confidence: the rates are calibrated for India.</p>}
              </>
            )}
            <button type="button" className="btn" disabled={!preview || saving || !startDate} onClick={save}>{saving ? "Creating your trip…" : "Create this trip"}</button>
            <p className="small muted">Planning estimates, not live quotes. Prices change with season and availability.</p>
          </div>
          <p className="small"><Link to="/trips">Back to my trips</Link></p>
        </aside>
      </div>
    </div>
  );
}

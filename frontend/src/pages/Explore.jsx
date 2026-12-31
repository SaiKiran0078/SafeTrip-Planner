import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api, { errorMessage } from "../api/client.js";
import AddToTripModal from "../components/AddToTripModal.jsx";
import DestinationPicker from "../components/DestinationPicker.jsx";
import PlaceExplorer from "../components/PlaceExplorer.jsx";
import FamousPlaces from "../components/FamousPlaces.jsx";
import DestinationCard from "../components/DestinationCard.jsx";
import Icon from "../components/Icon.jsx";
import { ErrorNote, Skeleton } from "../components/Ui.jsx";
import { useDestinationPhoto } from "../hooks/useDestinationPhoto.js";
import { useLive } from "../hooks/useLive.js";
import { DESTINATIONS, MOODS } from "../lib/destinations.js";
import { useWishlist } from "../lib/local.js";
import { formatDate } from "../utils.js";

function Forecast({ lat, lng }) {
  const { data, error } = useLive(async () => (await api.get("/discover/forecast", { params: { lat, lng } })).data.days, [lat, lng], { interval: 15 * 60_000 });
  if (error && !data) return null;
  if (!data) return <Skeleton h={90} />;
  return (
    <div className="forecast" aria-label="Weather forecast">
      {data.slice(0, 7).map((d) => (
        <div key={d.date} className="forecast-day">
          <strong>{formatDate(d.date, { weekday: "short", day: "numeric" })}</strong>
          <span>{d.summary}</span>
          <span>{Math.round(d.tempMax)}° / {Math.round(d.tempMin)}°</span>
          <small>Rain {d.rainChance ?? 0}%</small>
        </div>
      ))}
    </div>
  );
}

export default function Explore() {
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(null);
  const [resolveError, setResolveError] = useState("");
  const [fullSummary, setFullSummary] = useState(false);

  const [mood, setMood] = useState("all");
  const { has, toggle } = useWishlist();
  const name = params.get("name") || "";
  const lat = Number(params.get("lat"));
  const lng = Number(params.get("lng"));
  const hasPoint = Number.isFinite(lat) && Number.isFinite(lng) && params.get("lat") && params.get("lng");
  const dest = useMemo(() => (name && hasPoint ? { name, admin: params.get("admin") || "", country: params.get("country") || "", cc: params.get("cc") || "", lat, lng } : null), [name, hasPoint, lat, lng, params]);

  const setDest = (r) => setParams({ name: r.name, admin: r.admin || "", country: r.country || "", cc: r.countryCode || "", lat: String(r.lat), lng: String(r.lng) });

  // A name without coordinates (popular chips, shared links): resolve it once, then keep the full address in the URL.
  useEffect(() => {
    if (!name || hasPoint) return;
    let alive = true;
    setResolveError("");
    api.get("/geocode", { params: { q: name } })
      .then((r) => {
        if (!alive) return;
        const first = r.data.results?.[0];
        if (first) setDest(first); else setResolveError(`We could not find "${name}". Try another spelling.`);
      })
      .catch((e) => alive && setResolveError(errorMessage(e)));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, hasPoint]);

  const guide = useLive(async () => (await api.get("/discover/guide", { params: { name: dest.name, admin: dest.admin || undefined, country: dest.country || undefined } })).data, [dest?.lat, dest?.lng], { enabled: Boolean(dest), interval: 0 });
  const g = guide.data;
  const planLink = dest ? `/plan?name=${encodeURIComponent(dest.name)}&admin=${encodeURIComponent(dest.admin)}&country=${encodeURIComponent(dest.country)}&cc=${dest.cc}&lat=${dest.lat}&lng=${dest.lng}` : "/plan";

  return (
    <div className="explore">
      <header className="page-head">
        <div>
          <p className="eyebrow">Local guides, forecasts and places</p>
          <h1>Explore</h1>
          <p className="lead">Search any destination to see what is worth your time there.</p>
        </div>
        <Link to="/saved" className="btn btn-outline"><Icon name="heart" size={18} /> Wishlist</Link>
      </header>
      <DestinationPicker key={dest ? `${dest.lat},${dest.lng}` : "empty"} initial={dest ? [dest.name, dest.admin, dest.country].filter(Boolean).join(", ") : ""} onSelect={setDest} autoFocus={!dest && !name} id="explore-destination" />
      <ErrorNote message={resolveError} />

      {!dest && !name && (
        <section aria-label="Popular destinations" className="stack">
          <div className="section-head">
            <h2>Popular in India</h2>
            <div className="pills" role="group" aria-label="Filter by mood">
              {MOODS.map(([k, l]) => <button key={k} type="button" aria-pressed={mood === k} className={mood === k ? "selected" : ""} onClick={() => setMood(k)}>{l}</button>)}
            </div>
          </div>
          <div className="dest-grid">{DESTINATIONS.filter((d) => mood === "all" || d.mood === mood).map((d) => <DestinationCard key={d.name} place={d} />)}</div>
        </section>
      )}
      {!dest && !name && <FamousPlaces />}
      {name && !dest && !resolveError && <Skeleton h={120} />}

      {dest && (
        <>
          <section className="guide">
            <div className="guide-hero" style={g?.image ? { backgroundImage: `linear-gradient(180deg,rgba(9,52,62,.15),rgba(9,52,62,.8)),url("${g.image}")` } : undefined}>
              <h2>{dest.name}</h2>
              <p>{[dest.admin, dest.country].filter(Boolean).join(", ")}{g?.description ? ` · ${g.description}` : ""}</p>
              <div className="row wrap">
                <Link className="btn" to={planLink}><Icon name="wand" size={18} /> Plan a trip here</Link>
                <button type="button" className="btn btn-glass" aria-pressed={has(dest.name)} onClick={() => toggle({ name: dest.name, admin: dest.admin, country: dest.country, countryCode: dest.cc, lat: dest.lat, lng: dest.lng })}><Icon name="heart" size={18} filled={has(dest.name)} /> {has(dest.name) ? "In wishlist" : "Add to wishlist"}</button>
                {g?.url && <a className="btn btn-glass" href={g.url} target="_blank" rel="noreferrer noopener">Read on Wikipedia</a>}
              </div>
            </div>
            <div className="guide-body">
              <div>
                {guide.loading && !g && <div className="stack"><Skeleton h={18} /><Skeleton h={18} w="92%" /><Skeleton h={18} w="80%" /></div>}
                {guide.error && !g && <ErrorNote message={guide.error} onRetry={guide.refresh} />}
                {g?.summary && (
                  <>
                    <p className={fullSummary ? "" : "clamp-4"}>{g.summary}</p>
                    {g.summary.length > 320 && <button type="button" className="link" onClick={() => setFullSummary((v) => !v)}>{fullSummary ? "Show less" : "Read more"}</button>}
                  </>
                )}
                {g && !g.summary && !guide.loading && <p className="muted">No written overview was found for this place. The map suggestions below still work.</p>}
              </div>
              <div>
                <h3>Next 7 days</h3>
                <Forecast lat={dest.lat} lng={dest.lng} />
              </div>
            </div>

            {g?.travel?.sections?.length > 0 && (
              <div className="knowledge">
                <h3>Local knowledge from travellers</h3>
                {g.travel.sections.map((s, i) => (
                  <details key={s.key} open={i === 0}>
                    <summary>{s.title}</summary>
                    <p className="pre">{s.text}</p>
                  </details>
                ))}
                <p className="small muted attribution">{g.attribution} <a href={g.travel.url} target="_blank" rel="noreferrer noopener">Full Wikivoyage guide</a></p>
              </div>
            )}
          </section>

          <FamousPlaces key={`${dest.lat},${dest.lng}`} title={`Famous places near ${dest.name}`} near={dest} within={150} />

          <section>
            <h2 className="section-title">What to do around {dest.name}</h2>
            <PlaceExplorer center={{ lat: dest.lat, lng: dest.lng }} onAddToTrip={setAdding} />
          </section>
        </>
      )}
      {adding && <AddToTripModal place={adding} onClose={() => setAdding(null)} />}
    </div>
  );
}

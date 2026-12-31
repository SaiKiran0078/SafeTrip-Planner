import { useState } from "react";
import { Link } from "react-router-dom";
import { FAMOUS, FAMOUS_KINDS } from "../lib/famous.js";
import { directionsPath } from "../lib/mapKinds.js";
import { exploreUrl } from "../lib/destinations.js";
import { km } from "../lib/shortlist.js";
import { Photo } from "./Art.jsx";
import Icon from "./Icon.jsx";
import KindPicker from "./KindPicker.jsx";

const iconOf = Object.fromEntries(FAMOUS_KINDS.map((k) => [k.key, k.icon]));
const onGoogle = (p) => `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: `${p.name}, ${p.city}` })}`;

/** Well-known places with photos. With `near`, only those within `within` km, closest first. */
export default function FamousPlaces({ title = "Famous places", near, within = 250 }) {
  const [kinds, setKinds] = useState([]);
  const [count, setCount] = useState(8);
  const pool = near ? FAMOUS.map((p) => ({ ...p, away: km(near, p) })).filter((p) => p.away <= within).sort((a, b) => a.away - b.away) : FAMOUS;
  if (near && !pool.length) return null;
  let list = kinds.length ? pool.filter((p) => kinds.includes(p.kind)) : pool;
  // With nothing filtered, mix the types so the first screen is not all temples.
  if (!near && !kinds.length) {
    const groups = FAMOUS_KINDS.map((k) => list.filter((p) => p.kind === k.key));
    list = Array.from({ length: list.length }, (_, i) => groups.map((g) => g[i])).flat().filter(Boolean);
  }
  const toggle = (key) => { setCount(8); setKinds((all) => (all.includes(key) ? all.filter((k) => k !== key) : [...all, key])); };

  return (
    <section className="stack famous">
      <KindPicker title={title} kinds={FAMOUS_KINDS} selected={kinds} onToggle={toggle} onReset={() => setKinds([])} />
      {!list.length && <p className="muted">None of the picks of that type are near here.</p>}
      <div className="famous-grid">
        {list.slice(0, count).map((p) => (
          <article key={p.name} className="famous-card">
            <Link to={exploreUrl({ ...p, country: "India", countryCode: "IN" })} aria-label={`Explore around ${p.name}`}><Photo query={p.wiki} icon={iconOf[p.kind]} className="famous-photo" size={32} /></Link>
            <div>
              <h3>{p.name}</h3>
              <p className="small muted">{p.city}{p.away != null ? ` · ${Math.round(p.away)} km` : ""}</p>
              <div className="row wrap">
                <Link className="btn btn-small" to={directionsPath(p)}><Icon name="route" size={15} /> Directions</Link>
                <a className="btn btn-small btn-ghost" href={onGoogle(p)} target="_blank" rel="noreferrer noopener"><Icon name="pin" size={15} /> Google Maps</a>
              </div>
            </div>
          </article>
        ))}
      </div>
      {list.length > count && <button type="button" className="btn btn-outline" onClick={() => setCount((n) => n + 8)}>Show more ({list.length - count} left)</button>}
      <p className="small muted">Photos from Wikipedia and Wikimedia Commons.</p>
    </section>
  );
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/client.js";
import DestinationCard from "../components/DestinationCard.jsx";
import DestinationPicker from "../components/DestinationPicker.jsx";
import { EmptyState, PageHead } from "../components/Ui.jsx";
import { useWishlist } from "../lib/local.js";
import { formatDate } from "../utils.js";

/** Seven-day forecast for one saved place; places saved by name alone are located first. */
function Outlook({ place }) {
  const [days, setDays] = useState(undefined);
  useEffect(() => {
    let alive = true;
    (async () => {
      let { lat, lng } = place;
      if (lat == null) {
        const first = (await api.get("/geocode", { params: { q: place.name } })).data.results?.[0];
        if (!first) throw new Error("not found");
        ({ lat, lng } = first);
      }
      const r = await api.get("/discover/forecast", { params: { lat, lng } });
      if (alive) setDays(r.data.days.slice(0, 7));
    })().catch(() => alive && setDays(null));
    return () => { alive = false; };
    // Refetch only when the location changes, not while a note is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place.name, place.lat, place.lng]);

  if (days === undefined) return <td colSpan={4} className="muted">Loading forecast…</td>;
  if (!days?.length) return <td colSpan={4} className="muted">Forecast unavailable right now.</td>;
  const avg = (k) => Math.round(days.reduce((s, d) => s + (d[k] ?? 0), 0) / days.length);
  const rain = days.filter((d) => (d.rainChance ?? 0) >= 50).length;
  const best = [...days].sort((a, b) => (a.rainChance ?? 0) - (b.rainChance ?? 0) || a.tempMax - b.tempMax)[0];
  return (
    <>
      <td>{avg("tempMax")}° / {avg("tempMin")}°C</td>
      <td>{avg("rainChance")}%</td>
      <td>{rain} of {days.length}</td>
      <td>{formatDate(best.date, { weekday: "short", day: "numeric", month: "short" })}</td>
    </>
  );
}

export default function Saved() {
  const { list, has, toggle, setNote } = useWishlist();
  const [picked, setPicked] = useState([]);
  const chosen = list.filter((p) => picked.includes(p.name)).slice(0, 3);
  const pick = (name) => setPicked((cur) => (cur.includes(name) ? cur.filter((n) => n !== name) : [...cur.filter((n) => list.some((p) => p.name === n)), name].slice(-3)));

  return (
    <div className="stack-lg">
      <PageHead eyebrow="Saved on this device" title="Wishlist">Keep places you are dreaming about, jot why, and compare the week's weather before you choose.</PageHead>
      <div className="card stack">
        <h3>Add a place</h3>
        <DestinationPicker key={list.length} id="wishlist-add" label="Add to wishlist" onSelect={(r) => { if (!has(r.name)) toggle(r); }} />
      </div>

      {!list.length && <EmptyState icon="heart" title="No places saved yet" action={<Link className="btn" to="/">Browse destinations</Link>}>Tap the heart on any destination and it will wait for you here.</EmptyState>}

      {chosen.length > 1 && (
        <section className="card stack" aria-live="polite">
          <h2>Compare the next 7 days</h2>
          <div className="table-scroll">
            <table>
              <thead><tr><th>Place</th><th>Average high / low</th><th>Rain chance</th><th>Wet days</th><th>Driest day</th></tr></thead>
              <tbody>{chosen.map((p) => <tr key={p.name}><th scope="row">{p.name}</th><Outlook place={p} /></tr>)}</tbody>
            </table>
          </div>
        </section>
      )}

      {list.length > 0 && (
        <>
          {list.length > 1 && <p className="muted small">Tick two or three places to compare them.</p>}
          <div className="dest-grid">
            {list.map((p) => (
              <div key={p.name} className="saved-item">
                <DestinationCard place={p} />
                <input aria-label={`Note about ${p.name}`} placeholder="Why this place? Add a note" value={p.note || ""} maxLength={200} onChange={(e) => setNote(p.name, e.target.value)} />
                {list.length > 1 && <label className="check"><input type="checkbox" checked={picked.includes(p.name)} onChange={() => pick(p.name)} /> Compare</label>}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

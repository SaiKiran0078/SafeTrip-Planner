import Icon from "./Icon.jsx";
import api from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import { useLive } from "../hooks/useLive.js";
import { iconFor } from "../lib/categories.js";
import { mapsPlace } from "../utils.js";
import { CardSkeleton, ErrorNote } from "./Ui.jsx";

export default function SafetyTab({ trip }) {
  const toast = useToast();
  const safety = useLive(async () => (await api.get(`/trips/${trip.id}/safety`)).data, [trip.id], { interval: 0 });
  const hasPoint = trip.destLat != null && trip.destLng != null;
  const nearby = useLive(async () => (await api.get("/discover/places", { params: { lat: trip.destLat, lng: trip.destLng, radius: 8, categories: "hospital,pharmacy,police", limit: 6 } })).data, [trip.id, trip.destLat, trip.destLng], { enabled: hasPoint, interval: 0 });

  if (safety.loading && !safety.data) return <CardSkeleton lines={5} />;
  if (!safety.data) return <ErrorNote message={safety.error} onRetry={safety.refresh} />;
  const s = safety.data;
  const places = nearby.data?.places || [];
  const near = (cat) => places.filter((p) => p.category === cat).slice(0, 4);

  async function share() {
    const text = `I'm travelling to ${trip.destination}. Open SafeTrip for my plan, or ask me for the day plan. Emergency: ${s.numbers[0]?.number || "112"}.`;
    if (navigator.share) { try { await navigator.share({ title: "My trip", text }); return; } catch { /* cancelled */ } }
    try { await navigator.clipboard.writeText(text); toast.success("Message copied"); } catch { toast.error("Could not copy"); }
  }

  return (
    <div className="split">
      <section className="stack">
        <div className="card stack">
          <h3>Emergency numbers{s.country ? ` · ${s.country}` : ""}</h3>
          <ul className="emergency">
            {s.numbers.map((n) => <li key={n.label}><span>{n.label}</span><a className="btn btn-small" href={`tel:${n.number}`}>{n.number}</a></li>)}
          </ul>
          <p className="small muted">{s.verified ? "Numbers can change. Verify locally and save the main ones in your phone before you travel." : "We do not have a verified list for this country. 112 works in many places; confirm the local number before you travel."}</p>
        </div>
        <div className="card stack">
          <h3>Staying safe</h3>
          <ul className="tips">{s.tips.map((t) => <li key={t}>{t}</li>)}</ul>
          <button type="button" className="btn btn-outline btn-small" onClick={share}>Tell someone where I'm going</button>
        </div>
      </section>

      <section className="card stack">
        <h3>Near {trip.destination.split(",")[0]}</h3>
        {!hasPoint && <p className="muted">Choose the destination from the search results (Edit trip) to see hospitals and pharmacies on the map.</p>}
        {hasPoint && nearby.loading && !nearby.data && <p className="muted small">Looking for hospitals, pharmacies and police stations…</p>}
        {nearby.error && !nearby.data && <ErrorNote message={nearby.error} onRetry={nearby.refresh} />}
        {[["hospital", "Hospitals"], ["pharmacy", "Pharmacies"], ["police", "Police stations"]].map(([cat, title]) => near(cat).length > 0 && (
          <div key={cat}>
            <h4 className="group-title"><Icon name={iconFor(cat)} size={17} /> {title}</h4>
            <ul className="plain">
              {near(cat).map((p) => <li key={p.id} className="row between"><span>{p.name}<small className="muted block">{p.distanceKm} km from the centre{p.phone ? ` · ${p.phone}` : ""}</small></span><a className="small" href={mapsPlace(p.lat, p.lng, p.name)} target="_blank" rel="noreferrer noopener">Directions</a></li>)}
            </ul>
          </div>
        ))}
        {hasPoint && nearby.data && places.length === 0 && <p className="muted small">No mapped facilities found nearby. Ask your hotel for the closest hospital.</p>}
        <p className="small muted">Map data © OpenStreetMap contributors. Listings can be incomplete; do not rely on them in an emergency.</p>
      </section>
    </div>
  );
}

import { useMemo } from "react";
import api, { errorMessage } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import { useLive } from "../hooks/useLive.js";
import { iconFor } from "../lib/categories.js";
import { itineraryPayload, savedPayload } from "../lib/places.js";
import { datesBetween, formatDate, money } from "../utils.js";
import { useState } from "react";
import Icon from "./Icon.jsx";
import PlaceExplorer from "./PlaceExplorer.jsx";
import { EmptyState } from "./Ui.jsx";

function SavedIdeas({ trip, saved, onChanged }) {
  const toast = useToast();
  const dates = datesBetween(trip.startDate, trip.endDate);
  const [days, setDays] = useState({});
  if (!saved.length) return null;

  async function assign(p) {
    const day = days[p.id] || dates[0];
    try {
      await api.post(`/trips/${trip.id}/itinerary`, { day, title: p.name, lat: p.lat ?? undefined, lng: p.lng ?? undefined, category: p.category || "custom", costEstimate: p.costEstimate ?? undefined, address: p.address || undefined, placeRef: p.placeRef || undefined, durationMin: p.durationMin ?? undefined, notes: p.note || undefined });
      await api.delete(`/trips/${trip.id}/saved/${p.id}`);
      toast.success(`${p.name} added to ${formatDate(day, { day: "numeric", month: "short" })}`);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  async function drop(p) {
    try {
      await api.delete(`/trips/${trip.id}/saved/${p.id}`);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <section className="card stack">
      <h3>Saved ideas <span className="chip">{saved.length}</span></h3>
      <p className="small muted">Everyone in the group can save places here, then drop them into a day.</p>
      <ul className="plain">
        {saved.map((p) => (
          <li key={p.id} className="row between wrap">
            <span><Icon name={iconFor(p.category)} size={16} /> <strong>{p.name}</strong>{p.costEstimate ? <span className="muted small"> · {money(p.costEstimate)} pp</span> : null}</span>
            <span className="row">
              <select aria-label={`Day for ${p.name}`} value={days[p.id] || dates[0]} onChange={(e) => setDays((d) => ({ ...d, [p.id]: e.target.value }))}>
                {dates.map((d, i) => <option key={d} value={d}>Day {i + 1}</option>)}
              </select>
              <button type="button" className="btn btn-small" onClick={() => assign(p)}>Add to day</button>
              <button type="button" className="icon-btn danger" aria-label={`Remove ${p.name}`} onClick={() => drop(p)}><Icon name="x" size={16} /></button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function DiscoverTab({ trip }) {
  const toast = useToast();
  const itinerary = useLive(async () => (await api.get(`/trips/${trip.id}/itinerary`)).data.days, [trip.id], { interval: 15_000 });
  const saved = useLive(async () => (await api.get(`/trips/${trip.id}/saved`)).data.places, [trip.id], { interval: 15_000 });

  const itineraryRefs = useMemo(() => new Set((itinerary.data || []).flatMap((d) => d.items.map((i) => i.place_ref).filter(Boolean))), [itinerary.data]);
  const savedRefs = useMemo(() => new Set((saved.data || []).map((p) => p.placeRef).filter(Boolean)), [saved.data]);

  if (trip.destLat == null || trip.destLng == null) {
    return <EmptyState icon="pin" title="This trip has no map location yet">Edit the trip and choose the destination from the search results so we can find places nearby.</EmptyState>;
  }

  async function addToDay(place, day) {
    try {
      await api.post(`/trips/${trip.id}/itinerary`, itineraryPayload(place, day));
      toast.success(`${place.name} added to ${formatDate(day, { day: "numeric", month: "short" })}`);
      await Promise.all([itinerary.refresh(), saved.refresh()]);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  async function save(place) {
    try {
      await api.post(`/trips/${trip.id}/saved`, savedPayload(place));
      toast.success("Saved for the group");
      await saved.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <div className="stack">
      <SavedIdeas trip={trip} saved={saved.data || []} onChanged={() => { saved.refresh(); itinerary.refresh(); }} />
      <PlaceExplorer center={{ lat: trip.destLat, lng: trip.destLng }} trip={trip} itineraryRefs={itineraryRefs} savedRefs={savedRefs} onAddToDay={addToDay} onSave={save} />
    </div>
  );
}

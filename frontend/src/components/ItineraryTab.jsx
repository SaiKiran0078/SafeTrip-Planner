import { useMemo, useState } from "react";
import api, { errorMessage } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import { useLive } from "../hooks/useLive.js";
import { iconFor } from "../lib/categories.js";
import { copyText, datesBetween, duration, formatDate, mapsDirections, mapsPlace, money, todayStr } from "../utils.js";
import MapView from "./MapView.jsx";
import Icon from "./Icon.jsx";
import Modal from "./Modal.jsx";
import { CardSkeleton, EmptyState, ErrorNote, Synced } from "./Ui.jsx";

function EditStop({ trip, item, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({ title: item.title, startTime: item.start_time || "", notes: item.notes || "", durationMin: item.duration_min ?? "", cost: item.cost_estimate ?? "" });
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  async function submit(e) {
    e.preventDefault();
    try {
      await api.patch(`/trips/${trip.id}/itinerary/${item.id}`, {
        title: form.title,
        notes: form.notes,
        ...(form.startTime ? { startTime: form.startTime } : {}),
        ...(form.durationMin !== "" ? { durationMin: Number(form.durationMin) } : {}),
        ...(form.cost !== "" ? { costEstimate: Number(form.cost) } : {}),
      });
      toast.success("Stop updated");
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <Modal title="Edit stop" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label>Name<input required value={form.title} onChange={set("title")} /></label>
        <div className="row">
          <label className="grow">Start time<input type="time" value={form.startTime} onChange={set("startTime")} /></label>
          <label className="grow">Duration (min)<input type="number" min="0" max="1440" step="5" value={form.durationMin} onChange={set("durationMin")} /></label>
          <label className="grow">Cost per person<input type="number" min="0" step="10" value={form.cost} onChange={set("cost")} /></label>
        </div>
        <label>Notes<textarea rows={4} value={form.notes} onChange={set("notes")} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row"><button className="btn">Save</button><button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}

export default function ItineraryTab({ trip }) {
  const toast = useToast();
  const dates = useMemo(() => datesBetween(trip.startDate, trip.endDate), [trip.startDate, trip.endDate]);
  const [selected, setSelected] = useState(() => (dates.includes(todayStr()) ? todayStr() : dates[0]));
  const [form, setForm] = useState({ title: "", startTime: "", notes: "" });
  const [picked, setPicked] = useState(null);
  const [formError, setFormError] = useState("");
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);

  const itinerary = useLive(async () => (await api.get(`/trips/${trip.id}/itinerary`)).data.days, [trip.id], { interval: 15_000 });
  const day = itinerary.data?.find((d) => d.day === selected);
  const items = day?.items || [];
  const located = items.filter((i) => i.lat != null && i.lng != null);
  const signature = located.map((i) => `${i.id}:${i.lat},${i.lng}`).join("|");

  const route = useLive(async () => (await api.get(`/trips/${trip.id}/itinerary/route`, { params: { day: selected } })).data, [trip.id, selected, signature], { enabled: located.length > 1, interval: 0 });
  const routeData = located.length > 1 && route.data?.day === selected ? route.data : null; // ignore a previous day's route
  const legs = new Map();
  if (routeData) routeData.itemIds.forEach((id, n) => { if (routeData.legs[n]) legs.set(id, routeData.legs[n]); });

  const center = trip.destLat != null ? { lat: trip.destLat, lng: trip.destLng } : null;
  const markers = located.map((it, n) => ({ id: it.id, lat: it.lat, lng: it.lng, label: String(n + 1), title: it.title, subtitle: it.start_time ? `Starts ${it.start_time}` : undefined }));
  const dayCost = items.reduce((s, i) => s + (i.cost_estimate || 0), 0);

  async function run(fn, success) {
    setBusy(true);
    try {
      await fn();
      if (success) toast.success(success);
      await itinerary.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const saveOrder = (orderedIds) => api.put(`/trips/${trip.id}/itinerary/order`, { days: { [selected]: orderedIds } });
  const move = (index, delta) => {
    const ids = items.map((i) => i.id);
    const j = index + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    itinerary.mutate((days) => days.map((d) => (d.day === selected ? { ...d, items: ids.map((id) => d.items.find((i) => i.id === id)) } : d)));
    run(() => saveOrder(ids));
  };
  const sortByTime = () => run(() => saveOrder([...items].sort((a, b) => (a.start_time || "99:99").localeCompare(b.start_time || "99:99")).map((i) => i.id)), "Sorted by start time");
  const optimise = () => run(() => api.post(`/trips/${trip.id}/itinerary/optimise`, { day: selected }), "Route reordered to reduce driving");
  const remove = (it) => {
    itinerary.mutate((days) => days.map((d) => (d.day === selected ? { ...d, items: d.items.filter((i) => i.id !== it.id) } : d)));
    run(() => api.delete(`/trips/${trip.id}/itinerary/${it.id}`), `Removed ${it.title}`);
  };
  const moveToDay = (it, day2) => run(() => api.patch(`/trips/${trip.id}/itinerary/${it.id}`, { day: day2 }), `Moved to ${formatDate(day2, { day: "numeric", month: "short" })}`);

  async function add(e) {
    e.preventDefault();
    setFormError("");
    try {
      await api.post(`/trips/${trip.id}/itinerary`, { day: selected, title: form.title, notes: form.notes || undefined, startTime: form.startTime || undefined, lat: picked?.lat, lng: picked?.lng, category: "custom" });
      setForm({ title: "", startTime: "", notes: "" });
      setPicked(null);
      toast.success("Stop added");
      itinerary.refresh();
    } catch (err) {
      setFormError(errorMessage(err));
    }
  }

  if (itinerary.loading && !itinerary.data) return <CardSkeleton lines={5} />;
  const directions = mapsDirections(located);
  const countFor = (d) => itinerary.data?.find((x) => x.day === d)?.items.length || 0;

  return (
    <div className="split">
      <section className="stack">
        <div className="row between wrap">
          <div className="day-tabs" role="tablist" aria-label="Trip days">
            {dates.map((d, i) => (
              <button key={d} type="button" role="tab" aria-selected={d === selected} className={`chip-btn ${d === selected ? "active" : ""}`} onClick={() => { setSelected(d); setPicked(null); }}>
                Day {i + 1}<small>{formatDate(d, { day: "numeric", month: "short" })}{countFor(d) ? ` · ${countFor(d)}` : ""}</small>
              </button>
            ))}
          </div>
          <Synced at={itinerary.updatedAt} onRefresh={itinerary.refresh} />
        </div>
        <ErrorNote message={itinerary.error && !itinerary.data ? itinerary.error : ""} onRetry={itinerary.refresh} />

        {items.length > 0 && (
          <div className="day-summary">
            <span>{items.length} {items.length === 1 ? "stop" : "stops"}</span>
            {routeData && routeData.legs.length > 0 && <span>{Math.round(routeData.distanceKm)} km · {duration(routeData.durationMin)}{routeData.estimated ? " (estimate)" : " by road"}</span>}
            {dayCost > 0 && <span>≈ {money(dayCost)} per person</span>}
          </div>
        )}

        <div className="row wrap no-print">
          <button type="button" className="btn btn-small btn-outline" disabled={busy || items.length < 2} onClick={sortByTime}>Sort by time</button>
          <button type="button" className="btn btn-small btn-outline" disabled={busy || located.length < 3} onClick={optimise} title="Reorders mapped stops to cut driving; keeps the first stop">Optimise route</button>
          <button type="button" className="btn btn-small btn-ghost" disabled={!items.length} onClick={async () => {
            const text = [`${trip.title}: ${formatDate(selected, { weekday: "long", day: "numeric", month: "short" })}`, ...items.map((i) => `${i.start_time ? `${i.start_time} ` : ""}${i.title}`)].join("\n");
            if (await copyText(text)) toast.success("Day plan copied"); else toast.error("Could not copy");
          }}><Icon name="copy" size={16} /> Copy day</button>
          {directions && <a className="btn btn-small btn-outline" href={directions} target="_blank" rel="noreferrer noopener">Open route in Google Maps</a>}
        </div>

        {items.length === 0 ? (
          <EmptyState icon="calendar" title="Nothing planned for this day">Add a stop below, or use the Discover tab to find places and add them in one tap.</EmptyState>
        ) : (
          <ol className="timeline">
            {items.map((it, n) => {
              const leg = legs.get(it.id);
              const locatedIndex = located.findIndex((l) => l.id === it.id);
              return (
                <li key={it.id}>
                  <div className="stop">
                    <span className="stop-n" aria-hidden="true">{locatedIndex >= 0 ? locatedIndex + 1 : "·"}</span>
                    <div className="grow">
                      <strong>{it.start_time && <span className="time">{it.start_time}</span>}<Icon name={iconFor(it.category)} size={16} /> {it.title}</strong>
                      <p className="small muted">{[it.duration_min ? duration(it.duration_min) : null, it.cost_estimate ? `${money(it.cost_estimate)} pp` : null, it.address].filter(Boolean).join(" · ")}</p>
                      {it.notes && <p className="small stop-notes">{it.notes}</p>}
                      <div className="stop-actions no-print">
                        <button type="button" className="icon-btn" aria-label={`Move ${it.title} up`} disabled={n === 0 || busy} onClick={() => move(n, -1)}>↑</button>
                        <button type="button" className="icon-btn" aria-label={`Move ${it.title} down`} disabled={n === items.length - 1 || busy} onClick={() => move(n, 1)}>↓</button>
                        <button type="button" className="link small" onClick={() => setEditing(it)}>Edit</button>
                        {it.lat != null && <a className="small" href={mapsPlace(it.lat, it.lng, it.title)} target="_blank" rel="noreferrer noopener">Directions</a>}
                        <select aria-label={`Move ${it.title} to another day`} value="" onChange={(e) => e.target.value && moveToDay(it, e.target.value)}>
                          <option value="">Move to…</option>
                          {dates.filter((d) => d !== selected).map((d) => <option key={d} value={d}>Day {dates.indexOf(d) + 1}</option>)}
                        </select>
                        <button type="button" className="icon-btn danger" aria-label={`Delete ${it.title}`} onClick={() => remove(it)}><Icon name="trash" size={16} /></button>
                      </div>
                    </div>
                  </div>
                  {leg && locatedIndex < located.length - 1 && <div className="leg">{duration(leg.durationMin)} · {leg.distanceKm} km to the next stop</div>}
                </li>
              );
            })}
          </ol>
        )}

        <form className="card stack no-print" onSubmit={add}>
          <h3>Add a stop to Day {dates.indexOf(selected) + 1}</h3>
          <div className="row">
            <input className="grow" required placeholder="Baga Beach" aria-label="Stop name" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <input type="time" aria-label="Start time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
          </div>
          <input placeholder="Notes (optional)" aria-label="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <p className="muted small">{picked ? `Location picked (${picked.lat.toFixed(3)}, ${picked.lng.toFixed(3)})` : "Tip: click the map to attach a location, or use Discover to add real places."}</p>
          {formError && <p className="error" role="alert">{formError}</p>}
          <button className="btn">Add stop</button>
        </form>
      </section>

      <MapView markers={markers} route={routeData?.geometry} center={center} picked={picked} onPick={setPicked} fitKey={`${selected}|${located.length}`} className="map map-sticky" />
      {editing && <EditStop trip={trip} item={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); itinerary.refresh(); }} />}
    </div>
  );
}

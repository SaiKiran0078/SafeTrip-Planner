import { useState } from "react";
import api, { errorMessage } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import { placeLabel } from "../lib/places.js";
import DestinationPicker from "./DestinationPicker.jsx";
import Modal from "./Modal.jsx";

export default function EditTripModal({ trip, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({ title: trip.title, startDate: trip.startDate, endDate: trip.endDate, budget: trip.budget, travellers: trip.travellers, travelStyle: trip.travelStyle || "balanced" });
  const [place, setPlace] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.patch(`/trips/${trip.id}`, {
        title: form.title,
        startDate: form.startDate,
        endDate: form.endDate,
        budget: Number(form.budget) || 0,
        travellers: Number(form.travellers) || 1,
        travelStyle: form.travelStyle,
        ...(place ? { destination: placeLabel(place), destLat: place.lat, destLng: place.lng, countryCode: place.countryCode || undefined } : {}),
      });
      toast.success("Trip updated");
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Edit trip" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label>Trip name<input required minLength={2} value={form.title} onChange={set("title")} /></label>
        <div className="field">
          <span className="label">Destination</span>
          <DestinationPicker initial={trip.destination} onSelect={setPlace} id="edit-destination" />
          <small className="muted">Change it only if the destination really moved; map and weather follow it.</small>
        </div>
        <div className="row">
          <label className="grow">Start date<input type="date" required value={form.startDate} onChange={set("startDate")} /></label>
          <label className="grow">End date<input type="date" required min={form.startDate} value={form.endDate} onChange={set("endDate")} /></label>
        </div>
        <div className="row">
          <label className="grow">Budget ({trip.currency})<input type="number" min="0" step="100" value={form.budget} onChange={set("budget")} /></label>
          <label className="grow">Travellers<input type="number" min="1" max="100" value={form.travellers} onChange={set("travellers")} /></label>
          <label className="grow">Style
            <select value={form.travelStyle} onChange={set("travelStyle")}><option value="budget">Budget friendly</option><option value="balanced">Balanced</option><option value="comfort">Comfort</option></select>
          </label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row"><button className="btn" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button><button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}

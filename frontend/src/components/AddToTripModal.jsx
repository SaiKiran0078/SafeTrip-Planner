import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { errorMessage } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import { itineraryPayload, savedPayload } from "../lib/places.js";
import { datesBetween, daysUntil, formatDate } from "../utils.js";
import Modal from "./Modal.jsx";

/** Pick one of your trips and a day (or just save the idea) for a place found on the Explore page. */
export default function AddToTripModal({ place, onClose }) {
  const toast = useToast();
  const [trips, setTrips] = useState(null);
  const [tripId, setTripId] = useState("");
  const [day, setDay] = useState("idea");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get("/trips")
      .then((r) => {
        const open = r.data.trips.filter((t) => daysUntil(t.endDate) >= 0);
        setTrips(open);
        if (open[0]) setTripId(String(open[0].id));
      })
      .catch((e) => { setTrips([]); setError(errorMessage(e)); });
  }, []);

  const trip = trips?.find((t) => String(t.id) === tripId);
  const dates = trip ? datesBetween(trip.startDate, trip.endDate) : [];

  async function submit(e) {
    e.preventDefault();
    if (!trip) return;
    setBusy(true);
    setError("");
    try {
      if (day === "idea") await api.post(`/trips/${trip.id}/saved`, savedPayload(place));
      else await api.post(`/trips/${trip.id}/itinerary`, itineraryPayload(place, day));
      toast.success(day === "idea" ? `Saved to ${trip.title}` : `Added to ${trip.title}`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`Add ${place.name}`} onClose={onClose}>
      {!trips && <p className="muted">Loading your trips…</p>}
      {trips && !trips.length && (
        <div className="stack">
          <p className="muted">You have no upcoming trips yet. Create one, then add places to it.</p>
          <Link className="btn" to="/trips/new" onClick={onClose}>Create a trip</Link>
        </div>
      )}
      {trips?.length > 0 && (
        <form className="stack" onSubmit={submit}>
          <label>Trip
            <select value={tripId} onChange={(e) => { setTripId(e.target.value); setDay("idea"); }}>
              {trips.map((t) => <option key={t.id} value={t.id}>{t.title} ({formatDate(t.startDate, { day: "numeric", month: "short" })})</option>)}
            </select>
          </label>
          <label>Where should it go?
            <select value={day} onChange={(e) => setDay(e.target.value)}>
              <option value="idea">Saved ideas (decide the day later)</option>
              {dates.map((d, i) => <option key={d} value={d}>Day {i + 1}: {formatDate(d, { weekday: "short", day: "numeric", month: "short" })}</option>)}
            </select>
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn" disabled={busy}>{busy ? "Adding…" : day === "idea" ? "Save idea" : "Add to day plan"}</button>
        </form>
      )}
    </Modal>
  );
}

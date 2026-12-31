import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api, { errorMessage } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import { addDays, todayStr, tripLength } from "../utils.js";
import Modal from "./Modal.jsx";

const dayOffset = (from, to) => Math.round((new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / 86400000);
const defined = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== ""));

/** Copies a trip's settings and itinerary to new dates. Money, bookings, documents and members stay behind. */
export default function DuplicateTripModal({ trip, onClose }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [title, setTitle] = useState(`${trip.title} (copy)`.slice(0, 150));
  const [start, setStart] = useState(addDays(todayStr(), 30));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { data } = await api.get(`/trips/${trip.id}/summary`);
      const t = data.trip;
      const items = data.itinerary.flatMap((d) => d.items.map((i) => defined({
        day: addDays(start, dayOffset(t.startDate, d.day)), title: i.title, notes: i.notes, startTime: i.start_time, lat: i.lat, lng: i.lng,
        category: i.category, costEstimate: i.cost_estimate, address: i.address, placeRef: i.place_ref, durationMin: i.duration_min,
      })));
      const res = await api.post("/trips/from-plan", {
        ...defined({
          destination: t.destination, destLat: t.destLat, destLng: t.destLng, currency: t.currency, budget: t.budget, origin: t.origin,
          originLat: t.originLat, originLng: t.originLng, travellers: t.travellers, travelStyle: t.travelStyle, countryCode: t.countryCode,
        }),
        title, interests: t.interests, startDate: start, endDate: addDays(start, tripLength(t) - 1), items,
      });
      toast.success("Trip duplicated");
      onClose();
      navigate(`/trips/${res.data.trip.id}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Duplicate trip" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <p className="muted small">The destination, budget and day plan are copied. Expenses, bookings, documents and travellers are not.</p>
        <label>New trip name<input required minLength={2} maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label>New start date<input type="date" required min={todayStr()} value={start} onChange={(e) => setStart(e.target.value)} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row"><button className="btn" disabled={busy}>{busy ? "Copying…" : "Create copy"}</button><button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}

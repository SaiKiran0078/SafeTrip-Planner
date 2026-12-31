import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api, { errorMessage } from "../api/client.js";
import { itineraryPayload, placeLabel } from "../lib/places.js";
import { datesBetween } from "../utils.js";
import Modal from "./Modal.jsx";

const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

/** Turns a planned route and its stops into a trip with a first-day plan. */
export default function SaveRouteModal({ from, to, stops, onClose }) {
  const navigate = useNavigate();
  const short = (p) => p.name.split(",")[0];
  const [title, setTitle] = useState(`${short(from)} to ${short(to)}`.slice(0, 150));
  const [start, setStart] = useState(today());
  const [end, setEnd] = useState(today());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    if (datesBetween(start, end).length === 0) return setError("The last day must be on or after the first day.");
    setBusy(true);
    setError("");
    try {
      const items = [
        ...stops.map((s) => itineraryPayload(s, start)),
        { day: start, title: `Arrive at ${short(to)}`.slice(0, 150), lat: to.lat, lng: to.lng, category: "custom" },
      ];
      const { data } = await api.post("/trips/from-plan", {
        title, destination: placeLabel(to), destLat: to.lat, destLng: to.lng,
        origin: placeLabel(from), originLat: from.lat, originLng: from.lng,
        ...(to.countryCode && { countryCode: to.countryCode }),
        startDate: start, endDate: end, items,
      });
      navigate(`/trips/${data.trip.id}`);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal title="Save this route as a trip" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label>Trip name<input required minLength={2} maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label>First day<input type="date" required value={start} onChange={(e) => { setStart(e.target.value); if (end < e.target.value) setEnd(e.target.value); }} /></label>
        <label>Last day<input type="date" required min={start} value={end} onChange={(e) => setEnd(e.target.value)} /></label>
        <p className="small muted">{stops.length ? `Your ${stops.length} ${stops.length === 1 ? "stop goes" : "stops go"} on the first day, in road order.` : "You can add stops to the day plan afterwards."}</p>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? "Saving…" : "Create trip"}</button>
      </form>
    </Modal>
  );
}

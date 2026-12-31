import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { errorMessage } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import DestinationPicker from "../components/DestinationPicker.jsx";
import Icon from "../components/Icon.jsx";
import { PageHead } from "../components/Ui.jsx";
import { useDestinationPhoto } from "../hooks/useDestinationPhoto.js";
import { usePlanDefaults } from "../lib/local.js";
import { placeLabel } from "../lib/places.js";
import { formatDate, money, todayStr, tripLength } from "../utils.js";

export default function NewTrip() {
  const navigate = useNavigate();
  const toast = useToast();
  const [defaults] = usePlanDefaults();
  const [form, setForm] = useState({ title: "", destination: "", startDate: "", endDate: "", currency: "INR", budget: "", travellers: defaults.people, travelStyle: defaults.style });
  const [place, setPlace] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const photo = useDestinationPhoto(place?.name);
  const length = form.startDate && form.endDate >= form.startDate ? tripLength(form) : 0;

  function choose(r) {
    setPlace(r);
    setForm((f) => ({ ...f, destination: placeLabel(r), title: f.title || `Trip to ${r.name}` }));
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (!place && form.destination.length < 2) { setError("Search and choose a destination."); return; }
    setBusy(true);
    try {
      const res = await api.post("/trips", {
        title: form.title,
        destination: form.destination || placeLabel(place),
        destLat: place?.lat,
        destLng: place?.lng,
        countryCode: place?.countryCode,
        startDate: form.startDate,
        endDate: form.endDate,
        currency: form.currency,
        budget: Number(form.budget) || 0,
        travellers: Number(form.travellers) || 1,
        travelStyle: form.travelStyle,
      });
      toast.success("Trip created. Add your first stops from the Discover tab.");
      navigate(`/trips/${res.data.trip.id}?tab=discover`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack-lg">
      <PageHead eyebrow="Start from scratch" title="Plan a new trip">Want suggestions and a ready-made day plan instead? Try the <Link to="/plan">trip builder</Link>.</PageHead>
      <div className="form-layout">
      <form onSubmit={onSubmit} className="card stack">
        <div className="field">
          <span className="label">Destination</span>
          <DestinationPicker onSelect={choose} id="newtrip-destination" />
          {place && <p className="success small">{placeLabel(place)} located. Map, weather and suggestions are ready.</p>}
        </div>
        <label>Trip name
          <input required minLength={2} placeholder="Goa with friends" value={form.title} onChange={set("title")} />
        </label>
        <div className="row">
          <label className="grow">Start date
            <input type="date" required min={todayStr()} value={form.startDate} onChange={set("startDate")} />
          </label>
          <label className="grow">End date
            <input type="date" required min={form.startDate || todayStr()} value={form.endDate} onChange={set("endDate")} />
          </label>
        </div>
        <div className="row">
          <label className="grow">Travellers
            <input type="number" min="1" max="100" value={form.travellers} onChange={set("travellers")} />
          </label>
          <label className="grow">Travel style
            <select value={form.travelStyle} onChange={set("travelStyle")}>
              <option value="budget">Budget friendly</option>
              <option value="balanced">Balanced</option>
              <option value="comfort">Comfort</option>
            </select>
          </label>
        </div>
        <div className="row">
          <label className="grow">Currency
            <select value={form.currency} onChange={set("currency")}>
              {["INR", "USD", "EUR", "GBP", "AED", "THB", "JPY", "SGD"].map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="grow">Total budget
            <input type="number" min="0" step="100" placeholder="20000" value={form.budget} onChange={set("budget")} />
          </label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? "Creating…" : "Create trip"}</button>
      </form>
      <aside className="boarding" aria-label="Trip preview">
        <div className="boarding-photo" style={photo ? { backgroundImage: `url("${photo}")` } : undefined}><Icon name="pin" size={18} />{place?.name || "Your destination"}</div>
        <div className="boarding-body">
          <h2>{form.title || "Untitled journey"}</h2>
          <dl>
            <div><dt>Departs</dt><dd>{form.startDate ? formatDate(form.startDate) : "Choose a date"}</dd></div>
            <div><dt>Returns</dt><dd>{form.endDate ? formatDate(form.endDate) : "Choose a date"}</dd></div>
            <div><dt>Length</dt><dd>{length ? `${length} ${length === 1 ? "day" : "days"}` : "Not set"}</dd></div>
            <div><dt>Travellers</dt><dd>{form.travellers || 1}</dd></div>
            <div><dt>Budget</dt><dd>{Number(form.budget) ? money(Number(form.budget), form.currency) : "Open"}</dd></div>
            <div><dt>Per person, per day</dt><dd>{Number(form.budget) && length ? money(Math.round(form.budget / length / (form.travellers || 1)), form.currency) : "Not set"}</dd></div>
          </dl>
        </div>
      </aside>
      </div>
    </div>
  );
}

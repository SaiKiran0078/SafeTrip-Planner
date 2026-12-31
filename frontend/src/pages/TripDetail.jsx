import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import api, { errorMessage } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import { useLive } from "../hooks/useLive.js";
import { useDestinationPhoto } from "../hooks/useDestinationPhoto.js";
import { CardSkeleton, ErrorNote, Synced } from "../components/Ui.jsx";
import BoardTab from "../components/BoardTab.jsx";
import DuplicateTripModal from "../components/DuplicateTripModal.jsx";
import EditTripModal from "../components/EditTripModal.jsx";
import Icon from "../components/Icon.jsx";
import OverviewTab from "../components/OverviewTab.jsx";
import ItineraryTab from "../components/ItineraryTab.jsx";
import DiscoverTab from "../components/DiscoverTab.jsx";
import ExpensesTab from "../components/ExpensesTab.jsx";
import PackingTab from "../components/PackingTab.jsx";
import BookingsTab from "../components/BookingsTab.jsx";
import DocumentsTab from "../components/DocumentsTab.jsx";
import WeatherTab from "../components/WeatherTab.jsx";
import SafetyTab from "../components/SafetyTab.jsx";
import { downloadIcs, summaryEvents } from "../lib/ics.js";
import { usePins } from "../lib/local.js";
import { copyText, formatDate, initials, tripStatus, whatsappLink } from "../utils.js";

const TABS = [
  ["overview", "Overview", "grid", OverviewTab],
  ["itinerary", "Day plan", "route", ItineraryTab],
  ["discover", "Discover", "compass", DiscoverTab],
  ["board", "Board", "board", BoardTab],
  ["expenses", "Expenses", "wallet", ExpensesTab],
  ["packing", "Packing", "backpack", PackingTab],
  ["bookings", "Bookings", "ticket", BookingsTab],
  ["documents", "Documents", "file", DocumentsTab],
  ["weather", "Weather", "cloud", WeatherTab],
  ["safety", "Safety", "shield", SafetyTab],
];

/** Keyed by trip id so switching trips never shows the previous trip's data. */
export default function TripDetail() {
  const { id } = useParams();
  return <TripWorkspace key={id} id={id} />;
}

function TripWorkspace({ id }) {
  const navigate = useNavigate();
  const toast = useToast();
  const { pins, toggle } = usePins();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState(false);
  const [copying, setCopying] = useState(false);
  const active = TABS.find(([k]) => k === params.get("tab")) || TABS[0];
  const tab = active[0];
  const Panel = active[3];
  const setTab = (key) => setParams(key === "overview" ? {} : { tab: key }, { replace: false });

  const { data: detail, error, loading, refresh, updatedAt } = useLive(async () => (await api.get(`/trips/${id}`)).data, [id], { interval: 20_000 });
  const photo = useDestinationPhoto(detail?.trip.destination);

  if (loading && !detail) return <CardSkeleton lines={4} />;
  if (!detail) return <div className="card stack"><ErrorNote message={error || "Trip not found"} onRetry={refresh} /><Link to="/trips">Back to trips</Link></div>;

  const { trip, members, inviteCode, role } = detail;
  const status = tripStatus(trip);
  const pinned = pins.includes(trip.id);
  const inviteLink = `${window.location.origin}/trips?join=${inviteCode}`;
  const inviteText = `Join my trip "${trip.title}" on SafeTrip: ${inviteLink} (invite code ${inviteCode})`;

  async function copyLink() {
    const ok = await copyText(inviteLink);
    if (ok) toast.success("Invite link copied"); else toast.error("Could not copy. Share the code instead.");
  }

  async function resetCode() {
    if (!window.confirm("Make a new invite code? The old code and link will stop working.")) return;
    try {
      await api.post(`/trips/${trip.id}/invite-code`);
      toast.success("New invite code ready");
      window.location.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  async function copyCode() {
    const ok = await copyText(inviteCode);
    if (ok) toast.success("Invite code copied"); else toast.error("Could not copy. Select the code and copy it manually.");
  }

  async function exportCalendar() {
    try {
      const { data } = await api.get(`/trips/${trip.id}/summary`);
      const events = summaryEvents(data);
      if (!events.length) { toast.error("Add a stop or booking first, then export."); return; }
      downloadIcs(trip.title, events);
      toast.success("Calendar file downloaded");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  async function deleteTrip() {
    if (!window.confirm(`Delete "${trip.title}" for everyone? This cannot be undone.`)) return;
    try {
      await api.delete(`/trips/${trip.id}`);
      toast.success("Trip deleted");
      navigate("/trips");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <div className="trip-page">
      <header className="trip-hero" style={photo ? { "--photo": `url("${photo}")` } : undefined}>
        <div className="trip-hero-top">
          <span className={`status status-${status.key}`}>{status.label}</span>
          <Synced at={updatedAt} onRefresh={refresh} />
        </div>
        <h1>{trip.title}</h1>
        <p><Icon name="pin" size={16} /> {trip.destination}</p>
        <p><Icon name="calendar" size={16} /> {formatDate(trip.startDate)} to {formatDate(trip.endDate)} · {status.countdown}</p>
        <div className="avatars" aria-label={`Travellers: ${members.map((m) => m.name).join(", ")}`}>
          {members.slice(0, 6).map((m) => <span key={m.id} className="avatar avatar-sm" title={m.name}>{initials(m.name)}</span>)}
          {members.length > 6 && <span className="avatar avatar-sm">+{members.length - 6}</span>}
        </div>
      </header>

      <div className="action-bar no-print">
        {inviteCode && (
          <>
            <button type="button" className="btn btn-outline btn-small" onClick={copyCode} title="Copy the invite code"><Icon name="users" size={16} /> Invite code <code>{inviteCode}</code></button>
            <a className="btn btn-outline btn-small" href={whatsappLink(inviteText)} target="_blank" rel="noreferrer noopener"><Icon name="share" size={16} /> WhatsApp</a>
            <button type="button" className="btn btn-ghost btn-small" onClick={copyLink}><Icon name="link" size={16} /> Invite link</button>
            <button type="button" className="btn btn-ghost btn-small" onClick={resetCode}><Icon name="refresh" size={16} /> New code</button>
          </>
        )}
        <button type="button" className="btn btn-ghost btn-small" onClick={exportCalendar}><Icon name="calendar" size={16} /> Add to calendar</button>
        <Link className="btn btn-ghost btn-small" to={`/trips/${trip.id}/print`}><Icon name="print" size={16} /> Offline summary</Link>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => setCopying(true)}><Icon name="copy" size={16} /> Duplicate</button>
        <button type="button" className="btn btn-ghost btn-small" aria-pressed={pinned} onClick={() => toggle(trip.id)}><Icon name="star" size={16} filled={pinned} /> {pinned ? "Pinned" : "Pin"}</button>
        {role === "owner" && <button type="button" className="btn btn-ghost btn-small" onClick={() => setEditing(true)}><Icon name="edit" size={16} /> Edit trip</button>}
        {role === "owner" && <button type="button" className="btn btn-danger btn-small" onClick={deleteTrip}><Icon name="trash" size={16} /> Delete</button>}
      </div>

      <div className="tabs no-print" role="tablist" aria-label="Trip sections">
        {TABS.map(([key, label, icon]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "active" : ""} onClick={() => setTab(key)}><Icon name={icon} size={18} />{label}</button>
        ))}
      </div>

      <div key={`${trip.id}-${tab}`} role="tabpanel" className="tab-panel">
        <Panel trip={trip} members={members} role={role} onTripChange={refresh} goTo={setTab} />
      </div>

      {editing && <EditTripModal trip={trip} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); refresh(); }} />}
      {copying && <DuplicateTripModal trip={trip} onClose={() => setCopying(false)} />}
    </div>
  );
}

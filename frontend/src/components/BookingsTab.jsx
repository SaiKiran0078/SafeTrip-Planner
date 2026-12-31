import { useState } from "react";
import api, { errorMessage } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { useLive } from "../hooks/useLive.js";
import { formatDate, money, todayStr } from "../utils.js";
import Icon from "./Icon.jsx";
import Modal from "./Modal.jsx";
import { CardSkeleton, EmptyState, ErrorNote, Synced } from "./Ui.jsx";

const KINDS = { flight: ["arrow", "Flight"], train: ["ticket", "Train"], bus: ["ticket", "Bus"], stay: ["bed", "Stay"], activity: ["star", "Activity"], other: ["pin", "Other"] };

function BookingForm({ trip, booking, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({
    kind: booking?.kind || "train", title: booking?.title || "", provider: booking?.provider || "", reference: booking?.reference || "",
    fromPlace: booking?.fromPlace || "", toPlace: booking?.toPlace || "", startDate: booking?.startDate || trip.startDate, startTime: booking?.startTime || "",
    endDate: booking?.endDate || "", amount: booking?.amount ?? "", notes: booking?.notes || "", asExpense: false,
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const transport = ["flight", "train", "bus"].includes(form.kind);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = {
        kind: form.kind, title: form.title, provider: form.provider, reference: form.reference, fromPlace: form.fromPlace, toPlace: form.toPlace,
        ...(form.startDate ? { startDate: form.startDate } : {}), ...(form.startTime ? { startTime: form.startTime } : {}), ...(form.endDate ? { endDate: form.endDate } : {}),
        ...(form.amount !== "" ? { amount: Number(form.amount) } : {}), notes: form.notes,
      };
      if (booking) await api.patch(`/trips/${trip.id}/bookings/${booking.id}`, body);
      else {
        await api.post(`/trips/${trip.id}/bookings`, body);
        if (form.asExpense && form.amount !== "" && Number(form.amount) > 0) {
          const category = ["flight", "train", "bus"].includes(form.kind) ? "transport" : form.kind === "stay" ? "stay" : form.kind === "activity" ? "activities" : "other";
          await api.post(`/trips/${trip.id}/expenses`, { description: form.title, category, amount: Number(form.amount), spentOn: todayStr() });
        }
      }
      toast.success(booking ? "Booking updated" : "Booking saved");
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={booking ? "Edit booking" : "Add a booking"} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="row">
          <label className="grow">Type<select value={form.kind} onChange={set("kind")}>{Object.entries(KINDS).map(([k, [, l]]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="grow">Title<input required placeholder={transport ? "Hyderabad → Madgaon" : "Hotel name or activity"} value={form.title} onChange={set("title")} /></label>
        </div>
        {transport && <div className="row"><label className="grow">From<input value={form.fromPlace} onChange={set("fromPlace")} /></label><label className="grow">To<input value={form.toPlace} onChange={set("toPlace")} /></label></div>}
        <div className="row">
          <label className="grow">{form.kind === "stay" ? "Check-in" : "Date"}<input type="date" value={form.startDate} onChange={set("startDate")} /></label>
          <label className="grow">Time<input type="time" value={form.startTime} onChange={set("startTime")} /></label>
          <label className="grow">{form.kind === "stay" ? "Check-out" : "Ends (optional)"}<input type="date" min={form.startDate} value={form.endDate} onChange={set("endDate")} /></label>
        </div>
        <div className="row">
          <label className="grow">Provider<input placeholder="IRCTC, IndiGo, Airbnb…" value={form.provider} onChange={set("provider")} /></label>
          <label className="grow">Booking reference / PNR<input value={form.reference} onChange={set("reference")} /></label>
        </div>
        <label>Amount paid ({trip.currency})<input type="number" min="0" step="1" value={form.amount} onChange={set("amount")} /></label>
        {!booking && <label className="check"><input type="checkbox" checked={form.asExpense} onChange={(e) => setForm((f) => ({ ...f, asExpense: e.target.checked }))} /> Also record it as a shared expense I paid</label>}
        <label>Notes<textarea rows={3} value={form.notes} onChange={set("notes")} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row"><button className="btn" disabled={busy}>{busy ? "Saving…" : "Save booking"}</button><button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}

export default function BookingsTab({ trip, role }) {
  const { user } = useAuth();
  const toast = useToast();
  const live = useLive(async () => (await api.get(`/trips/${trip.id}/bookings`)).data.bookings, [trip.id], { interval: 20_000 });
  const [form, setForm] = useState(null); // null | "new" | booking

  async function remove(b) {
    if (!window.confirm(`Delete "${b.title}"?`)) return;
    live.mutate((all) => all.filter((x) => x.id !== b.id));
    try {
      await api.delete(`/trips/${trip.id}/bookings/${b.id}`);
      toast.success("Booking deleted");
    } catch (err) {
      toast.error(errorMessage(err));
    }
    live.refresh();
  }

  if (live.loading && !live.data) return <CardSkeleton lines={4} />;
  if (!live.data) return <ErrorNote message={live.error} onRetry={live.refresh} />;
  const bookings = live.data;
  const total = bookings.reduce((s, b) => s + (b.amount || 0), 0);

  return (
    <div className="stack">
      <div className="row between wrap">
        <div><h3>Bookings</h3><p className="muted small">Tickets, stays and activities in one place. {total > 0 && <>Total recorded: <strong>{money(total, trip.currency)}</strong>.</>}</p></div>
        <div className="row"><Synced at={live.updatedAt} onRefresh={live.refresh} /><button type="button" className="btn" onClick={() => setForm("new")}><Icon name="plus" size={18} /> Add booking</button></div>
      </div>
      {bookings.length === 0 && <EmptyState icon="ticket" title="No bookings saved yet">Save train PNRs, flight details and hotel confirmations so everyone can find them. Upload the actual tickets in Documents.</EmptyState>}
      <div className="grid-2">
        {bookings.map((b) => {
          const [icon, label] = KINDS[b.kind] || KINDS.other;
          return (
            <article key={b.id} className="card stack booking">
              <div className="row between"><span className="chip chip-neutral"><Icon name={icon} size={14} /> {label}</span><span className="muted small">{b.startDate ? formatDate(b.startDate) : "No date"}{b.startTime ? ` · ${b.startTime}` : ""}{b.endDate ? ` → ${formatDate(b.endDate)}` : ""}</span></div>
              <h4>{b.title}</h4>
              {(b.fromPlace || b.toPlace) && <p className="small">{b.fromPlace} → {b.toPlace}</p>}
              <p className="small muted">{[b.provider, b.reference && `Ref ${b.reference}`, b.amount != null && money(b.amount, trip.currency)].filter(Boolean).join(" · ")}</p>
              {b.notes && <p className="small">{b.notes}</p>}
              <div className="row">
                <button type="button" className="link small" onClick={() => setForm(b)}>Edit</button>
                {(role === "owner" || b.createdBy === user.id) && <button type="button" className="link small error" onClick={() => remove(b)}>Delete</button>}
              </div>
            </article>
          );
        })}
      </div>
      {form && <BookingForm trip={trip} booking={form === "new" ? null : form} onClose={() => setForm(null)} onSaved={() => { setForm(null); live.refresh(); }} />}
    </div>
  );
}

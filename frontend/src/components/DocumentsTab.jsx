import { useRef, useState } from "react";
import api, { errorMessage } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import Icon from "./Icon.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { useLive } from "../hooks/useLive.js";
import { CardSkeleton, EmptyState, ErrorNote, Synced } from "./Ui.jsx";

const kb = (b) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export default function DocumentsTab({ trip, role }) {
  const { user } = useAuth();
  const toast = useToast();
  const live = useLive(async () => (await api.get(`/trips/${trip.id}/documents`)).data.documents, [trip.id], { interval: 20_000 });
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef(null);

  async function upload(file) {
    if (!file) return;
    const body = new FormData();
    body.append("file", file);
    setBusy(true);
    try {
      await api.post(`/trips/${trip.id}/documents`, body);
      toast.success(`${file.name} uploaded`);
      await live.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  // Downloads need the auth header, so fetch as a blob instead of using a plain <a href>.
  async function download(doc) {
    try {
      const res = await api.get(`/trips/${trip.id}/documents/${doc.id}/download`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  async function remove(doc) {
    if (!window.confirm(`Delete ${doc.name}?`)) return;
    try {
      await api.delete(`/trips/${trip.id}/documents/${doc.id}`);
      toast.success("Document deleted");
      live.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  if (live.loading && !live.data) return <CardSkeleton lines={3} />;
  if (!live.data) return <ErrorNote message={live.error} onRetry={live.refresh} />;
  const docs = live.data;

  return (
    <div className="card stack narrow">
      <div className="row between wrap"><h3>Document vault</h3><Synced at={live.updatedAt} onRefresh={live.refresh} /></div>
      <p className="muted small">Store tickets, hotel bookings and IDs. PDF, PNG, JPEG or TXT up to 5 MB. Only trip members can open them.</p>
      <div
        className={`dropzone ${drag ? "drag" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files?.[0]); }}
      >
        <label className="btn btn-outline upload">
          {busy ? "Uploading…" : "Choose a file"}
          <input ref={input} type="file" accept=".pdf,.png,.jpg,.jpeg,.txt" onChange={(e) => upload(e.target.files?.[0])} hidden disabled={busy} />
        </label>
        <span className="muted small">or drop it here</span>
      </div>
      {docs.length === 0 && <EmptyState icon="file" title="No documents yet">Add e-tickets and booking confirmations so they are one tap away, even when your inbox is not.</EmptyState>}
      <ul className="plain">
        {docs.map((d) => (
          <li key={d.id} className="row between">
            <button type="button" className="link" onClick={() => download(d)}><Icon name="file" size={16} /> {d.name}</button>
            <span className="row">
              <span className="muted small">{kb(d.sizeBytes)}</span>
              {(role === "owner" || d.uploadedBy === user.id) && <button type="button" className="icon-btn danger" aria-label={`Delete ${d.name}`} onClick={() => remove(d)}><Icon name="trash" size={16} /></button>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

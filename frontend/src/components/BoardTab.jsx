import { useState } from "react";
import api, { errorMessage } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { useLive } from "../hooks/useLive.js";
import Icon from "./Icon.jsx";
import { CardSkeleton, EmptyState, ErrorNote, Synced } from "./Ui.jsx";

const when = (value) => {
  // SQLite returns "YYYY-MM-DD HH:MM:SS" in UTC; PostgreSQL returns ISO strings.
  const d = new Date(/[TZ]/.test(value) ? value : `${value.replace(" ", "T")}Z`);
  return Number.isNaN(d.valueOf()) ? "" : d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
};

export default function BoardTab({ trip, role }) {
  const { user } = useAuth();
  const toast = useToast();
  const base = `/trips/${trip.id}/board`;
  const live = useLive(async () => (await api.get(base)).data, [trip.id], { interval: 12_000 });
  const [note, setNote] = useState("");
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [busy, setBusy] = useState(false);

  async function run(request, onDone) {
    setBusy(true);
    try {
      await request();
      onDone?.();
      await live.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (live.loading && !live.data) return <CardSkeleton lines={4} />;
  if (!live.data) return <ErrorNote message={live.error} onRetry={live.refresh} />;
  const { notes, polls } = live.data;
  const mine = (id) => role === "owner" || id === user.id;

  return (
    <div className="split">
      <section className="stack">
        <form className="card stack" onSubmit={(e) => { e.preventDefault(); run(() => api.post(`${base}/notes`, { body: note }), () => setNote("")); }}>
          <div className="row between"><h3>Group notes</h3><Synced at={live.updatedAt} onRefresh={live.refresh} /></div>
          <textarea rows={3} required maxLength={1000} aria-label="New note" placeholder="Meeting point, reminders, things to ask the hotel…" value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn" disabled={busy || !note.trim()}>Post note</button>
        </form>
        {!notes.length && <EmptyState icon="board" title="No notes yet">Anything everyone should know goes here.</EmptyState>}
        {notes.map((n) => (
          <article key={n.id} className={`card note ${n.pinned ? "pinned" : ""}`}>
            <p className="pre">{n.body}</p>
            <div className="row between">
              <span className="muted small">{n.authorName} · {when(n.createdAt)}</span>
              <span className="row">
                <button type="button" className={`icon-btn ${n.pinned ? "on" : ""}`} aria-pressed={n.pinned} aria-label={n.pinned ? "Unpin note" : "Pin note"} title={n.pinned ? "Unpin" : "Pin"} onClick={() => run(() => api.patch(`${base}/notes/${n.id}`, { pinned: !n.pinned }))}><Icon name="star" size={16} filled={n.pinned} /></button>
                {mine(n.authorId) && <button type="button" className="icon-btn danger" aria-label="Delete note" onClick={() => window.confirm("Delete this note?") && run(() => api.delete(`${base}/notes/${n.id}`))}><Icon name="trash" size={16} /></button>}
              </span>
            </div>
          </article>
        ))}
      </section>

      <section className="stack">
        <form className="card stack" onSubmit={(e) => {
          e.preventDefault();
          run(() => api.post(`${base}/polls`, { question, options: options.map((o) => o.trim()).filter(Boolean) }), () => { setQuestion(""); setOptions(["", ""]); });
        }}>
          <h3>Ask the group</h3>
          <input required minLength={3} maxLength={200} aria-label="Question" placeholder="Where should we eat on the first night?" value={question} onChange={(e) => setQuestion(e.target.value)} />
          {options.map((o, i) => <input key={i} required={i < 2} maxLength={80} aria-label={`Option ${i + 1}`} placeholder={`Option ${i + 1}`} value={o} onChange={(e) => setOptions((cur) => cur.map((x, k) => (k === i ? e.target.value : x)))} />)}
          <div className="row">
            <button type="button" className="btn btn-ghost btn-small" disabled={options.length >= 6} onClick={() => setOptions((cur) => [...cur, ""])}><Icon name="plus" size={16} /> Add option</button>
            <button className="btn" disabled={busy}>Start poll</button>
          </div>
        </form>
        {polls.map((p) => (
          <article key={p.id} className="card stack poll">
            <div className="row between"><h4>{p.question}</h4>{p.closed && <span className="chip chip-neutral">Closed</span>}</div>
            {p.options.map((o, i) => {
              const share = p.totalVotes ? Math.round((o.voters.length / p.totalVotes) * 100) : 0;
              return (
                <button key={o.label} type="button" className={`vote ${p.myVote === i ? "mine" : ""}`} style={{ "--share": `${share}%` }} aria-pressed={p.myVote === i} disabled={p.closed || busy} title={o.voters.join(", ")} onClick={() => run(() => api.put(`${base}/polls/${p.id}/vote`, { option: p.myVote === i ? null : i }))}>
                  <span>{p.myVote === i && <Icon name="check" size={16} />}{o.label}</span><b>{o.voters.length} · {share}%</b>
                </button>
              );
            })}
            <div className="row between">
              <span className="muted small">{p.totalVotes} {p.totalVotes === 1 ? "vote" : "votes"}</span>
              {mine(p.createdBy) && (
                <span className="row">
                  <button type="button" className="link small" onClick={() => run(() => api.patch(`${base}/polls/${p.id}`, { closed: !p.closed }))}>{p.closed ? "Reopen" : "Close poll"}</button>
                  <button type="button" className="link small error" onClick={() => window.confirm("Delete this poll?") && run(() => api.delete(`${base}/polls/${p.id}`))}>Delete</button>
                </span>
              )}
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}

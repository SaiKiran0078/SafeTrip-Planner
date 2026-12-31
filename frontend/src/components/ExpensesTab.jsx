import { useMemo, useState } from "react";
import api, { errorMessage } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { useLive } from "../hooks/useLive.js";
import { downloadText, expensesCsv, settlementText } from "../lib/share.js";
import { copyText, formatDate, money, todayStr, whatsappLink } from "../utils.js";
import Icon from "./Icon.jsx";
import { CardSkeleton, EmptyState, ErrorNote, Progress, Synced } from "./Ui.jsx";

const CATEGORIES = ["transport", "stay", "food", "activities", "shopping", "other"];

export default function ExpensesTab({ trip, members, role }) {
  const { user } = useAuth();
  const toast = useToast();
  const live = useLive(async () => (await api.get(`/trips/${trip.id}/expenses`)).data, [trip.id], { interval: 12_000 });
  const data = live.data;
  const [form, setForm] = useState({ description: "", amount: "", category: "food", spentOn: todayStr(), paidBy: "" });
  const [excluded, setExcluded] = useState([]); // members left out of the split
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null); // id of the expense being corrected

  const splitAmong = members.map((m) => m.id).filter((id) => !excluded.includes(id));
  const toggle = (id) => setExcluded((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  async function add(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const url = `/trips/${trip.id}/expenses`;
      await api[editing ? "patch" : "post"](editing ? `${url}/${editing}` : url, {
        description: form.description,
        amount: Number(form.amount),
        category: form.category,
        spentOn: form.spentOn,
        paidBy: form.paidBy ? Number(form.paidBy) : user.id,
        splitAmong,
      });
      setForm((f) => ({ ...f, description: "", amount: "" }));
      toast.success(editing ? "Expense updated" : "Expense added");
      setEditing(null);
      await live.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function edit(x) {
    setEditing(x.id);
    setForm({ description: x.description, amount: String(x.amount), category: x.category, spentOn: x.spentOn, paidBy: x.paidBy === user.id ? "" : String(x.paidBy) });
    const among = x.splitAmong.map((s) => (typeof s === "object" ? s.userId : s));
    setExcluded(members.map((m) => m.id).filter((id) => !among.includes(id)));
    setError("");
    document.getElementById("expense-form")?.scrollIntoView({ block: "center" });
  }
  const cancelEdit = () => { setEditing(null); setExcluded([]); setError(""); setForm((f) => ({ ...f, description: "", amount: "" })); };

  async function remove(e) {
    if (editing === e.id) cancelEdit();
    live.mutate((d) => ({ ...d, expenses: d.expenses.filter((x) => x.id !== e.id) }));
    try {
      await api.delete(`/trips/${trip.id}/expenses/${e.id}`);
      toast.success("Expense removed");
    } catch (err) {
      toast.error(errorMessage(err));
    }
    live.refresh();
  }

  const maxCat = useMemo(() => (data ? Math.max(1, ...Object.values(data.byCategory)) : 1), [data]);
  const days = data ? new Set(data.expenses.map((e) => e.spentOn)).size : 0;

  if (live.loading && !data) return <CardSkeleton lines={5} />;
  if (!data) return <ErrorNote message={live.error} onRetry={live.refresh} />;
  const cur = data.currency;
  const over = data.budget > 0 && data.total > data.budget;

  async function copySettlement() {
    const ok = await copyText(settlementText(data, trip.title));
    if (ok) toast.success("Copied. Paste it into your group chat."); else toast.error("Could not copy");
  }

  return (
    <div className="split">
      <section className="stack">
        <div className="card stack">
          <div className="row between wrap">
            <div><span className="muted small">Spent</span><h2>{money(data.total, cur)}</h2></div>
            <div className="right"><span className="muted small">{over ? "Over budget by" : "Budget left"}</span><h2 className={over ? "error" : ""}>{money(Math.abs(data.remaining), cur)}</h2></div>
          </div>
          <Progress value={data.total} max={data.budget} danger={data.budget > 0 && data.total / data.budget > 0.9} label="Budget used" />
          <p className="muted small">of {money(data.budget, cur)} budget{days > 0 ? ` · about ${money(data.total / days, cur)} per spending day` : ""}</p>
          {over && <p className="notice notice-warn">You are over budget. Owners can raise it from Edit trip.</p>}
          <Synced at={live.updatedAt} onRefresh={live.refresh} />
        </div>

        <div className="card stack">
          <h3>Who owes whom</h3>
          {data.settlements.length === 0 ? <p className="muted">All settled up</p> : (
            <ul className="plain">{data.settlements.map((s, i) => <li key={i}><strong>{s.fromName}</strong> pays <strong>{s.toName}</strong> <span className="chip">{money(s.amount, cur)}</span></li>)}</ul>
          )}
          {data.settlements.length > 0 && (
            <div className="row wrap">
              <button type="button" className="btn btn-small btn-outline" onClick={copySettlement}>Copy for group chat</button>
              <a className="btn btn-small btn-outline" href={whatsappLink(settlementText(data, trip.title))} target="_blank" rel="noreferrer noopener">WhatsApp</a>
            </div>
          )}
          <details className="more"><summary>Each person's balance</summary>
            <ul className="plain small">{data.balances.map((b) => <li key={b.userId} className="row between"><span>{b.name}</span><span className={b.balance < 0 ? "error" : "success"}>{b.balance >= 0 ? "is owed " : "owes "}{money(Math.abs(b.balance), cur)}</span></li>)}</ul>
          </details>
        </div>

        <div className="card stack">
          <h3>Spending by category</h3>
          {Object.keys(data.byCategory).length === 0 && <p className="muted">No expenses yet.</p>}
          <ul className="plain">
            {Object.entries(data.byCategory).sort((a, b) => b[1] - a[1]).map(([c, v]) => (
              <li key={c}>
                <div className="row between small"><span className="cap">{c}</span><span>{money(v, cur)}</span></div>
                <div className="bar bar-thin"><div className="bar-fill" style={{ width: `${(v / maxCat) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="stack">
        <form id="expense-form" className="card stack" onSubmit={add}>
          <h3>{editing ? "Edit expense" : "Add expense"}</h3>
          <input required placeholder="Dinner at Fisherman's Wharf" aria-label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <div className="row">
            <input className="grow" required type="number" min="0.01" step="0.01" placeholder="Amount" aria-label="Amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            <select aria-label="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
          </div>
          <div className="row">
            <input className="grow" type="date" required aria-label="Date" value={form.spentOn} onChange={(e) => setForm({ ...form, spentOn: e.target.value })} />
            <select className="grow" aria-label="Paid by" value={form.paidBy} onChange={(e) => setForm({ ...form, paidBy: e.target.value })}>
              <option value="">Paid by me</option>
              {members.filter((m) => m.id !== user.id).map((m) => <option key={m.id} value={m.id}>Paid by {m.name}</option>)}
            </select>
          </div>
          <fieldset>
            <legend className="muted small">Split equally between</legend>
            <div className="row wrap">
              {members.map((m) => <label key={m.id} className="check"><input type="checkbox" checked={splitAmong.includes(m.id)} onChange={() => toggle(m.id)} /> {m.name}</label>)}
            </div>
          </fieldset>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row wrap">
            <button className="btn" disabled={busy || splitAmong.length === 0}>{busy ? "Saving…" : editing ? "Save changes" : "Add expense"}</button>
            {editing && <button type="button" className="btn btn-ghost" onClick={cancelEdit}>Cancel</button>}
          </div>
        </form>

        <div className="card stack">
          <div className="row between wrap">
            <h3>All expenses</h3>
            {data.expenses.length > 0 && <button type="button" className="btn btn-small btn-outline" onClick={() => downloadText(`${trip.title.replace(/[^\w]+/g, "-")}-expenses.csv`, expensesCsv(data))}>Download CSV</button>}
          </div>
          {data.expenses.length === 0 && <EmptyState icon="wallet" title="No expenses yet">Add the first one to see balances and who owes whom.</EmptyState>}
          <ul className="plain">
            {data.expenses.map((e) => (
              <li key={e.id} className="row between">
                <div>
                  <strong>{e.description}</strong>
                  <p className="muted small">{e.paidByName} paid · {e.category} · {formatDate(e.spentOn, { day: "numeric", month: "short" })} · split {e.splitAmong.length} {e.splitAmong.length === 1 ? "way" : "ways"}</p>
                </div>
                <div className="row">
                  <strong>{money(e.amount, cur)}</strong>
                  {(role === "owner" || e.paidBy === user.id) && <button type="button" className="icon-btn" aria-label={`Edit ${e.description}`} title="Edit" onClick={() => edit(e)}><Icon name="edit" size={16} /></button>}
                  {(role === "owner" || e.paidBy === user.id) && <button type="button" className="icon-btn danger" aria-label={`Delete ${e.description}`} onClick={() => remove(e)}><Icon name="trash" size={16} /></button>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

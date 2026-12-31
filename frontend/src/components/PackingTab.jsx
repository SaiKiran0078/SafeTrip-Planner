import { useMemo, useState } from "react";
import api, { errorMessage } from "../api/client.js";
import Icon from "./Icon.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { useLive } from "../hooks/useLive.js";
import { CardSkeleton, EmptyState, ErrorNote, Progress, Synced } from "./Ui.jsx";

const CATEGORY_LABEL = { documents: "Documents & money", electronics: "Electronics", health: "Health", toiletries: "Toiletries", clothing: "Clothing", comfort: "Comfort", general: "General" };
const CATEGORY_OPTIONS = Object.keys(CATEGORY_LABEL);

export default function PackingTab({ trip }) {
  const toast = useToast();
  const list = useLive(async () => (await api.get(`/trips/${trip.id}/packing`)).data.items, [trip.id], { interval: 12_000 });
  const sugg = useLive(async () => (await api.get(`/trips/${trip.id}/packing/suggestions`)).data, [trip.id, list.data?.length], { interval: 0 });
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState("general");
  const [busy, setBusy] = useState(false);

  const items = list.data || [];
  const done = items.filter((i) => i.checked).length;
  const groups = useMemo(() => {
    const map = new Map();
    items.forEach((i) => map.set(i.category, [...(map.get(i.category) || []), i]));
    return [...map.entries()].sort((a, b) => CATEGORY_OPTIONS.indexOf(a[0]) - CATEGORY_OPTIONS.indexOf(b[0]));
  }, [items]);

  async function add(text, cat = "general") {
    if (!text.trim()) return;
    try {
      await api.post(`/trips/${trip.id}/packing`, { label: text.trim(), category: cat });
      setLabel("");
      await list.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  async function addMany(chosen) {
    setBusy(true);
    try {
      const r = await api.post(`/trips/${trip.id}/packing/bulk`, { items: chosen.map(({ label: l, category: c }) => ({ label: l, category: c })) });
      toast.success(`${r.data.added} ${r.data.added === 1 ? "item" : "items"} added`);
      await Promise.all([list.refresh(), sugg.refresh()]);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  async function toggle(item) {
    list.mutate((all) => all.map((i) => (i.id === item.id ? { ...i, checked: !i.checked } : i)));
    try {
      await api.patch(`/trips/${trip.id}/packing/${item.id}`, { checked: !item.checked });
    } catch (err) {
      toast.error(errorMessage(err));
    }
    list.refresh();
  }
  async function remove(item) {
    list.mutate((all) => all.filter((i) => i.id !== item.id));
    try {
      await api.delete(`/trips/${trip.id}/packing/${item.id}`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
    list.refresh();
  }

  if (list.loading && !list.data) return <CardSkeleton lines={5} />;
  if (!list.data) return <ErrorNote message={list.error} onRetry={list.refresh} />;
  const suggestions = sugg.data?.suggestions || [];

  return (
    <div className="split">
      <section className="card stack">
        <div className="row between wrap"><h3>Packing checklist</h3><span className="chip">{done}/{items.length} packed</span></div>
        <Progress value={done} max={items.length} label="Packing progress" />
        <form className="row" onSubmit={(e) => { e.preventDefault(); add(label, category); }}>
          <input className="grow" placeholder="Add an item…" aria-label="New packing item" value={label} onChange={(e) => setLabel(e.target.value)} />
          <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORY_OPTIONS.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select>
          <button className="btn">Add</button>
        </form>
        <Synced at={list.updatedAt} onRefresh={list.refresh} />
        {items.length === 0 && <EmptyState icon="backpack" title="Your list is empty">Add the smart suggestions on the right to start, then tick items off as you pack. Everyone in the group sees changes straight away.</EmptyState>}
        {groups.map(([cat, group]) => (
          <div key={cat}>
            <h4 className="group-title">{CATEGORY_LABEL[cat] || cat}</h4>
            <ul className="plain">
              {group.map((i) => (
                <li key={i.id} className="row between">
                  <label className={`check ${i.checked ? "done" : ""}`}><input type="checkbox" checked={i.checked} onChange={() => toggle(i)} /> {i.label}</label>
                  <button type="button" className="icon-btn danger" aria-label={`Delete ${i.label}`} onClick={() => remove(i)}><Icon name="x" size={16} /></button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="card stack">
        <h3>Smart suggestions</h3>
        <p className="small muted">{sugg.data?.basedOnWeather ? "Based on your trip length, the weather for your dates and what you plan to do." : "Based on your trip length and plans. Weather was not available, so check the forecast too."}</p>
        {sugg.loading && !sugg.data && <p className="muted small">Working it out…</p>}
        {sugg.error && !sugg.data && <ErrorNote message={sugg.error} onRetry={sugg.refresh} />}
        {suggestions.length > 0 && <button type="button" className="btn btn-small" disabled={busy} onClick={() => addMany(suggestions)}>Add all {suggestions.length}</button>}
        {sugg.data && suggestions.length === 0 && <p className="muted">You already have everything we would suggest.</p>}
        <ul className="plain">
          {suggestions.map((s) => (
            <li key={s.label} className="row between">
              <span>{s.label}<small className="muted block">{s.reason}</small></span>
              <button type="button" className="btn btn-small btn-outline" disabled={busy} onClick={() => addMany([s])}>Add</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/client.js";
import Icon from "./Icon.jsx";

const PAGES = [
  ["Home", "/", "home"], ["My trips", "/trips", "suitcase"], ["Trip calendar", "/calendar", "calendar"], ["Build a trip with suggestions", "/plan", "wand"],
  ["Start a blank trip", "/trips/new", "plus"], ["Explore destinations", "/explore", "compass"], ["Map: places near anywhere", "/map", "pin"], ["Wishlist and compare", "/saved", "heart"],
  ["Directions", "/map?mode=route", "route"], ["Settings", "/settings", "settings"],
];

/** Ctrl+K menu: jump to any page or trip, or search a destination. The native dialog traps focus and handles Escape. */
export default function CommandPalette({ onClose }) {
  const ref = useRef(null);
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [trips, setTrips] = useState([]);

  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
    api.get("/trips").then((r) => setTrips(r.data.trips), () => {});
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = [
      ...PAGES.map(([label, to, icon]) => ({ label, icon, hint: "Page", to })),
      ...trips.map((t) => ({ label: t.title, icon: "suitcase", hint: t.destination.split(",")[0], to: `/trips/${t.id}` })),
    ].filter((r) => !q || `${r.label} ${r.hint}`.toLowerCase().includes(q));
    if (q.length >= 2) all.push({ label: `Explore “${query.trim()}”`, icon: "compass", hint: "Destination", to: `/explore?name=${encodeURIComponent(query.trim())}` });
    return all;
  }, [query, trips]);

  const choose = (r) => {
    if (!r) return;
    onClose();
    if (r.run) r.run(); else navigate(r.to);
  };
  function onKeyDown(e) {
    if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => (i + 1) % results.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => (i - 1 + results.length) % results.length); }
    else if (e.key === "Enter") { e.preventDefault(); choose(results[index]); }
  }

  return (
    <dialog ref={ref} className="palette" aria-label="Quick search" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="palette-box">
        <div className="palette-search">
          <Icon name="search" />
          <input autoFocus aria-label="Search" placeholder="Where to?" value={query} onChange={(e) => { setQuery(e.target.value); setIndex(0); }} onKeyDown={onKeyDown} />
          <kbd>Esc</kbd>
        </div>
        <ul>
          {results.map((r, i) => (
            <li key={`${r.label}-${r.to || ""}`}>
              <button type="button" className={i === index ? "active" : ""} onMouseEnter={() => setIndex(i)} onClick={() => choose(r)}>
                <Icon name={r.icon} size={18} /><span>{r.label}</span><small>{r.hint}</small>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
}

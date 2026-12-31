import { useEffect, useRef, useState } from "react";
import api, { errorMessage } from "../api/client.js";
import { useDebounced } from "../hooks/useDebounced.js";
import { placeLabel } from "../lib/places.js";
import Icon from "./Icon.jsx";

const SETTLED = new Set(["City", "Town", "Village", "State", "Country"]);
/** One short line under the name: where it is, plus what it is when that is not a town or city. */
const detail = (r) => [SETTLED.has(r.kind) ? (r.kind === "Village" ? "Village" : null) : r.kind, r.admin, r.country].filter((x) => x && x !== r.name).join(", ");

/** Type-ahead place search (towns, temples, sights, shops). Calls onSelect(place) with { name, kind, area, admin, country, countryCode, lat, lng }. `near` ranks places around that point first. */
export default function DestinationPicker({ initial = "", onSelect, placeholder = "Search a town, temple, beach or landmark…", autoFocus = false, label = "Destination", id = "destination", near }) {
  const [text, setText] = useState(initial);
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [index, setIndex] = useState(0);
  const justPicked = useRef(Boolean(initial));
  const debounced = useDebounced(text.trim(), 350);
  const seq = useRef(0);

  useEffect(() => {
    if (justPicked.current) { justPicked.current = false; return; }
    if (debounced.length < 3) { setResults([]); setError(""); return; }
    const mine = ++seq.current;
    setBusy(true);
    setError("");
    api.get("/geocode", { params: { q: debounced, ...(near && { lat: near.lat, lng: near.lng }) } })
      .then((r) => {
        if (mine !== seq.current) return;
        setResults(r.data.results || []);
        setIndex(0);
        setOpen(true);
        if (!r.data.results?.length) setError("No matching place found. Try another spelling or a nearby city.");
      })
      .catch((e) => { if (mine === seq.current) setError(errorMessage(e)); })
      .finally(() => { if (mine === seq.current) setBusy(false); });
  }, [debounced]);

  function pick(r) {
    justPicked.current = true;
    setText(placeLabel(r));
    setOpen(false);
    setResults([]);
    onSelect(r);
  }

  function onKeyDown(e) {
    if (!open || !results.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => (i + 1) % results.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => (i - 1 + results.length) % results.length); }
    else if (e.key === "Enter") { e.preventDefault(); pick(results[index]); }
    else if (e.key === "Escape") setOpen(false);
  }

  return (
    <div className="picker">
      <label htmlFor={id} className="sr-only">{label}</label>
      <div className="picker-field">
        <span aria-hidden="true">⌕</span>
        <input
          id={id}
          autoFocus={autoFocus}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          placeholder={placeholder}
          value={text}
          onChange={(e) => { setText(e.target.value); setOpen(true); }}
          onFocus={() => results.length && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
        />
        {busy && <span className="spinner" aria-label="Searching" />}
      </div>
      {open && results.length > 0 && (
        <ul className="picker-list" id={`${id}-list`} role="listbox">
          {results.map((r, i) => (
            <li key={`${r.lat},${r.lng},${i}`} role="option" aria-selected={i === index}>
              <button type="button" className={i === index ? "active" : ""} onMouseDown={(e) => { e.preventDefault(); pick(r); }} onMouseEnter={() => setIndex(i)}>
                <Icon name={SETTLED.has(r.kind) ? "pin" : "compass"} size={17} />
                <span><strong>{r.name}</strong><small>{detail(r)}</small></span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && !busy && <p className="small muted picker-note" role="status">{error}</p>}
    </div>
  );
}

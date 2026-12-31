import { Thumb } from "./Art.jsx";
import Icon from "./Icon.jsx";
import { labelFor } from "../lib/categories.js";
import { googleSearch } from "../lib/mapKinds.js";

/**
 * Compact results beside a map. Selecting a row opens its details (hours, phone, photo and so on) and centres the map.
 * `meta(place)` is the short distance text; `actions(place)` renders the page's own buttons.
 */
export default function PlaceList({ places, activeId, onSelect, meta, actions, checked, onCheck }) {
  return (
    <ul className="plain place-rows">
      {places.map((p) => {
        const open = p.id === activeId;
        return (
          <li key={p.id} id={`row-${p.id}`} className={open ? "open" : ""}>
            <div className="place-head">
            {onCheck && <input type="checkbox" aria-label={`Select ${p.name}`} checked={checked.some((c) => c.id === p.id)} onChange={() => onCheck(p)} />}
            <button type="button" className="place-row" aria-expanded={open} onClick={() => onSelect(open ? null : p)}>
              <Thumb category={p.category} image={p.image} wikipedia={p.wikipedia} />
              <span className="grow">
                <b>{p.name}</b>
                <small>{[meta?.(p), p.cuisine?.slice(0, 2).join(", ") || labelFor(p.category)].filter(Boolean).join(" · ")}</small>
              </span>
            </button>
            </div>
            {open && (
              <div className="place-more">
                {p.image && <img src={p.image} alt="" loading="lazy" referrerPolicy="no-referrer" />}
                {p.description && <p>{p.description}</p>}
                {p.address && <p><Icon name="pin" size={15} /> {p.address}</p>}
                {p.openingHours && <p><Icon name="clock" size={15} /> {p.openingHours}</p>}
                <p className="row wrap">
                  {p.phone && <a href={`tel:${p.phone.split(";")[0].replace(/[^+\d]/g, "")}`}>Call {p.phone.split(";")[0]}</a>}
                  {p.website && <a href={p.website} target="_blank" rel="noreferrer noopener">Website</a>}
                  {p.wikipediaUrl && <a href={p.wikipediaUrl} target="_blank" rel="noreferrer noopener">Wikipedia</a>}
                  <a href={googleSearch(p)} target="_blank" rel="noreferrer noopener">Open in Google Maps (photos, reviews)</a>
                </p>
              </div>
            )}
            <div className="row wrap place-actions">{actions?.(p)}</div>
          </li>
        );
      })}
    </ul>
  );
}

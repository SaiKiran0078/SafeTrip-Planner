import Icon from "./Icon.jsx";
import { Photo } from "./Art.jsx";
import { useState } from "react";
import api, { errorMessage } from "../api/client.js";
import { iconFor, labelFor } from "../lib/categories.js";
import { duration, mapsPlace, money } from "../utils.js";

const FOOD = ["restaurant", "cafe", "streetfood"];

/** One discovered place. `actions` is rendered at the bottom (add to day, save, ...). */
export default function PlaceCard({ place, actions, active = false, onHover }) {
  const [about, setAbout] = useState(null);
  const [aboutError, setAboutError] = useState("");
  const [loadingAbout, setLoadingAbout] = useState(false);
  const description = place.description || about?.extract;

  async function loadAbout() {
    setLoadingAbout(true);
    setAboutError("");
    try {
      const r = await api.get("/discover/info", { params: { wikipedia: place.wikipedia } });
      setAbout(r.data);
    } catch (err) {
      setAboutError(errorMessage(err));
    } finally {
      setLoadingAbout(false);
    }
  }

  const image = place.image || about?.image;
  const cost = place.costEstimate > 0 ? `${FOOD.includes(place.category) ? "About" : "Est."} ${money(place.costEstimate)}${place.category === "hotel" ? "" : " pp"}` : null;

  return (
    <article className={`place ${active ? "place-active" : ""}`} onMouseEnter={onHover ? () => onHover(place.id) : undefined} id={`place-${place.id}`}>
      {image ? <img className="place-img" src={image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <Photo query="" icon={iconFor(place.category)} className="place-img" size={34} />}
      <div className="place-body">
        <div className="place-title">
          <span className="place-emoji" aria-hidden="true"><Icon name={iconFor(place.category)} /></span>
          <div className="grow">
            <h3>{place.name}</h3>
            <p className="small muted">
              {place.label || labelFor(place.category)}
              {place.distanceKm != null && <> · {place.distanceKm} km from centre</>}
            </p>
          </div>
        </div>
        <div className="chips">
          {cost && <span className="chip">{cost}</span>}
          {place.durationMin > 0 && !FOOD.includes(place.category) && place.category !== "hotel" && <span className="chip chip-neutral">{duration(place.durationMin)}</span>}
          {place.cuisine?.map((c) => <span key={c} className="chip chip-neutral cap">{c}</span>)}
          {place.vegetarianFriendly && <span className="chip chip-green">Vegetarian friendly</span>}
          {place.fee === "no" && <span className="chip chip-green">Free entry</span>}
        </div>
        {place.address && <p className="small muted">{place.address}</p>}
        {place.openingHours && <p className="small muted">Hours: {place.openingHours}</p>}
        {description && <p className="small place-desc">{description}</p>}
        {aboutError && <p className="small error">{aboutError}</p>}
        <div className="place-links small">
          <a href={mapsPlace(place.lat, place.lng, place.name)} target="_blank" rel="noreferrer noopener">Directions</a>
          {place.website && <a href={place.website} target="_blank" rel="noreferrer noopener">Website</a>}
          {place.phone && <a href={`tel:${String(place.phone).replace(/[^+\d]/g, "")}`}>Call</a>}
          {place.wikipediaUrl && <a href={place.wikipediaUrl} target="_blank" rel="noreferrer noopener">Wikipedia</a>}
          {place.wikipedia && !description && <button type="button" className="link" onClick={loadAbout} disabled={loadingAbout}>{loadingAbout ? "Loading…" : "About this place"}</button>}
        </div>
        {actions && <div className="place-actions">{actions}</div>}
      </div>
    </article>
  );
}

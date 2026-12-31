import { useEffect, useState } from "react";
import api from "../../api/client.js";
import Icon from "../../components/Icon.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useWishlist } from "../../lib/local.js";

/** What you can do with a spot chosen on the map. */
export default function PointCard({ point, canStop, onClose, onTo, onFrom, onStop, onNearby }) {
  const [found, setFound] = useState(undefined);
  const { has, toggle } = useWishlist();
  const toast = useToast();
  useEffect(() => {
    api.get("/geocode/reverse", { params: point }).then((r) => setFound(r.data.place), () => setFound(null));
  }, [point]);

  const coords = `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`;
  const name = found?.name || "Dropped pin";
  const place = { name: found?.name || coords, admin: found?.admin, country: found?.country, ...point };
  const link = `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: `${point.lat},${point.lng}` })}`;

  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: name, url: link });
      else { await navigator.clipboard.writeText(link); toast.success("Location link copied"); }
    } catch { /* closed by the person */ }
  }

  return (
    <div className="point-card" role="dialog" aria-label="Selected point">
      <button type="button" className="icon-btn point-close" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
      <h2>{found === undefined ? "Looking up…" : name}</h2>
      <p className="small muted">{[found?.area, found?.admin].filter(Boolean).join(", ")}{found?.admin ? " · " : ""}{coords}</p>
      <div className="row wrap">
        <button type="button" className="btn btn-small" onClick={() => onTo(place)}><Icon name="route" size={15} /> Directions</button>
        <button type="button" className="btn btn-small btn-outline" onClick={() => onFrom(place)}>Start here</button>
        {canStop && <button type="button" className="btn btn-small btn-outline" onClick={() => onStop(place)}>Add stop</button>}
        <button type="button" className="btn btn-small btn-outline" onClick={() => onNearby(place)}>Nearby</button>
        <button type="button" className="btn btn-small btn-ghost" aria-pressed={has(place.name)} onClick={() => toggle(place)}><Icon name="heart" size={15} filled={has(place.name)} /> Save</button>
        <button type="button" className="btn btn-small btn-ghost" onClick={share}><Icon name="share" size={15} /> Share</button>
        <a className="btn btn-small btn-ghost" href={link} target="_blank" rel="noreferrer noopener">Google Maps</a>
      </div>
    </div>
  );
}

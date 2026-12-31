import { Link } from "react-router-dom";
import { useDestinationPhoto } from "../hooks/useDestinationPhoto.js";
import { exploreUrl, planUrl } from "../lib/destinations.js";
import { useWishlist } from "../lib/local.js";
import Icon from "./Icon.jsx";

export default function DestinationCard({ place, wishlist = true }) {
  const photo = useDestinationPhoto(`${place.name} ${place.admin || ""}`.trim());
  const { has, toggle } = useWishlist();
  const saved = has(place.name);
  return (
    <article className="dest-card">
      <Link to={exploreUrl(place)} className="dest-photo" style={photo ? { backgroundImage: `url("${photo}")` } : undefined} aria-label={`Explore ${place.name}`}>{!photo && <span className="photo scene"><Icon name="pin" size={30} /></span>}</Link>
      {wishlist && (
        <button type="button" className={`fav ${saved ? "on" : ""}`} aria-pressed={saved} aria-label={saved ? `Remove ${place.name} from wishlist` : `Add ${place.name} to wishlist`} onClick={() => toggle(place)}>
          <Icon name="heart" size={18} filled={saved} />
        </button>
      )}
      <div className="dest-info">
        <h3>{place.name}</h3>
        <p>{place.line || [place.admin, place.country].filter(Boolean).join(", ")}</p>
        <div className="row">
          <Link to={planUrl(place)} className="btn btn-small">Plan trip</Link>
          <Link to={exploreUrl(place)} className="btn btn-ghost btn-small">Explore <Icon name="arrow" size={16} /></Link>
        </div>
      </div>
    </article>
  );
}

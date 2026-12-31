import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchPhoto } from "../hooks/useDestinationPhoto.js";
import { DESTINATIONS, exploreUrl } from "../lib/destinations.js";
import MapView from "./MapView.jsx";

const SHOWN = ["Leh", "Jaipur", "Varanasi", "Darjeeling", "Goa", "Hampi", "Tirupati", "Munnar", "Udaipur"];
const PLACES = SHOWN.map((name) => DESTINATIONS.find((d) => d.name === name));
const ICON = { heritage: "museum", coast: "wave", mountains: "mountain", spiritual: "temple" };

/** The home page map: India with a round photograph at each popular destination. */
export default function PhotoMap() {
  const navigate = useNavigate();
  const [photos, setPhotos] = useState({});
  useEffect(() => {
    let alive = true;
    PLACES.forEach((d) => fetchPhoto(`${d.name} ${d.admin}`).then((url) => { if (alive && url) setPhotos((all) => ({ ...all, [d.name]: url })); }));
    return () => { alive = false; };
  }, []);
  return (
    <MapView
      className="map hero-map"
      preferred="satellite"
      fitKey="home"
      wheel={false}
      markers={PLACES.map((d) => ({ id: d.name, title: d.name, lat: d.lat, lng: d.lng, shape: "photo", image: photos[d.name], icon: ICON[d.mood] }))}
      onMarkerClick={(m) => navigate(exploreUrl(PLACES.find((d) => d.name === m.id)))}
    />
  );
}

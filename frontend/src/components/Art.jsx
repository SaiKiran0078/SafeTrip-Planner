import { useState } from "react";
import { useDestinationPhoto } from "../hooks/useDestinationPhoto.js";
import { iconFor } from "../lib/categories.js";
import Icon from "./Icon.jsx";

/** A representative Wikipedia article for each kind of place; its lead photograph illustrates the tile. */
const SUBJECTS = {
  sight: ["Amber Fort", "camera"], temple: ["Brihadisvara Temple", "temple"], food: ["Thali", "food"], cafe: ["Indian filter coffee", "cafe"],
  stay: ["Umaid Bhawan Palace", "bed"], fuel: ["Filling station", "fuel"], medical: ["All India Institute of Medical Sciences, New Delhi", "medical"],
  police: ["Police in India", "police"], adventure: ["Paragliding", "adventure"], trek: ["Triund", "mountain"], shop: ["Laad Bazaar", "bag"],
  museum: ["Indian Museum", "museum"], park: ["Lalbagh", "tree"], beach: ["Palolem Beach", "wave"], nightlife: ["Marine Drive, Mumbai", "music"], trip: ["Munnar", "suitcase"],
};
const ALIAS = { landmark: "sight", heritage: "sight", custom: "trip", hotel: "stay", hospital: "medical", pharmacy: "medical", restaurant: "food", streetfood: "food", meal: "food", shopping: "shop", mountains: "trek", coast: "beach", spiritual: "temple" };
const subjectFor = (kind) => SUBJECTS[ALIAS[kind] || kind] || SUBJECTS.sight;

/** A photograph that fills its box. Until it arrives, or if it cannot load, a calm panel with an icon shows. */
export function Photo({ query, icon = "pin", className = "", size = 26 }) {
  const url = useDestinationPhoto(query);
  const [failed, setFailed] = useState("");
  return (
    <span className={`photo ${className}`} aria-hidden="true">
      <Icon name={icon} size={size} />
      {url && failed !== url && <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(url)} />}
    </span>
  );
}

export function Scene({ kind, className = "" }) {
  const [query, icon] = subjectFor(kind);
  return <Photo query={query} icon={icon} className={`scene ${className}`} />;
}

/** Small square picture beside a result. Only a photo of that very place is used, otherwise its icon. */
export function Thumb({ category, image, wikipedia }) {
  const found = useDestinationPhoto(!image && wikipedia ? wikipedia.replace(/^[a-z-]+:/i, "") : "");
  const src = image || found;
  return (
    <span className="thumb photo" aria-hidden="true">
      <Icon name={iconFor(category)} size={20} />
      {src && <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" />}
    </span>
  );
}

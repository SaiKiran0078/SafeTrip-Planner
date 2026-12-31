import { useState, useSyncExternalStore } from "react";

// A free CARTO key (VITE_CARTO_KEY) gives a cleaner street map with English labels; without it OpenStreetMap tiles are used.
const CARTO_KEY = import.meta.env.VITE_CARTO_KEY;
const OSM = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";

export const BASEMAPS = {
  streets: CARTO_KEY
    ? { label: "Streets", url: `https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(CARTO_KEY)}`, attribution: `${OSM} &copy; <a href="https://carto.com/attributions">CARTO</a>` }
    : { label: "Streets", url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", attribution: OSM, className: "osm-soft" },
  terrain: { label: "Terrain", url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", maxNativeZoom: 17, attribution: `${OSM}, SRTM &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)` },
  satellite: { label: "Satellite", url: `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, labels: `${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`, maxNativeZoom: 18, attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics" },
};

const KEY = "safetrip_basemap";
const listeners = new Set();
let chosen = null;
try { const saved = localStorage.getItem(KEY); if (BASEMAPS[saved]) chosen = saved; } catch { /* private mode */ }
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };

/** `preferred` is used until the person picks a style; after that their choice applies to every map. */
export function useBasemap(preferred = "streets") {
  const saved = useSyncExternalStore(subscribe, () => chosen);
  const [first] = useState(preferred);
  const set = (key) => {
    chosen = key;
    try { localStorage.setItem(KEY, key); } catch { /* keep it in memory */ }
    listeners.forEach((l) => l());
  };
  return [saved || first, set];
}

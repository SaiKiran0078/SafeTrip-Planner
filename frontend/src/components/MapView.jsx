import { useEffect } from "react";
import { Circle, MapContainer, Marker, Polyline, Popup, ScaleControl, TileLayer, ZoomControl, Tooltip, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import Icon, { iconMarkup } from "./Icon.jsx";
import { BASEMAPS, useBasemap } from "../lib/basemaps.js";

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const icons = new Map();
const meIcon = L.divIcon({ className: "pin-wrap", html: '<span class="me-dot"></span>', iconSize: [22, 22], iconAnchor: [11, 11] });

function dropIcon(label, color) {
  const key = `drop|${label}|${color}`;
  if (!icons.has(key)) {
    icons.set(key, L.divIcon({ className: "pin-wrap", html: `<span class="drop" style="--pin:${escapeHtml(color)}"><i>${escapeHtml(label)}</i></span>`, iconSize: [34, 44], iconAnchor: [17, 42], popupAnchor: [0, -40], tooltipAnchor: [0, -30] }));
  }
  return icons.get(key);
}

function pinIcon(label, color, active, icon) {
  const key = `${label}|${color}|${active}|${icon}`;
  if (!icons.has(key)) {
    icons.set(key, L.divIcon({
      className: "pin-wrap",
      html: `<span class="pin${active ? " pin-active" : ""}" style="--pin:${escapeHtml(color)}"><i>${icon ? iconMarkup(icon) : escapeHtml(label)}</i></span>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
      popupAnchor: [0, -16],
      tooltipAnchor: [0, -14],
    }));
  }
  return icons.get(key);
}

function photoIcon(image, icon) {
  const key = `photo|${image}|${icon}`;
  if (!icons.has(key)) {
    const picture = image ? `<img src="${escapeHtml(image)}" alt="" referrerpolicy="no-referrer">` : "";
    icons.set(key, L.divIcon({ className: "pin-wrap", html: `<span class="photo-pin">${iconMarkup(icon || "pin", 20)}${picture}</span>`, iconSize: [52, 52], iconAnchor: [26, 26], popupAnchor: [0, -28], tooltipAnchor: [0, -26] }));
  }
  return icons.get(key);
}

/** Streets, terrain or satellite; the choice is remembered and shared by every map. */
function StylePicker({ basemap, onChange }) {
  return (
    <div className="map-styles" role="group" aria-label="Map style" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      {Object.entries(BASEMAPS).map(([key, b]) => <button key={key} type="button" aria-pressed={basemap === key} className={basemap === key ? "selected" : ""} onClick={() => onChange(key)}>{b.label}</button>)}
    </div>
  );
}

/** Right-click on a computer, long press on a phone. */
function ContextPick({ onContext }) {
  useMapEvents({ contextmenu: (e) => onContext({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function ClickToPick({ onPick }) {
  useMapEvents({ click: (e) => onPick?.({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

/** Centres on a chosen place and reports where the user drags the map to. */
function Camera({ focus, onMove, inset }) {
  const map = useMapEvents({ dragend: () => report() });
  function report() {
    const c = map.getCenter();
    onMove?.({ lat: c.lat, lng: c.lng });
  }
  useEffect(() => {
    if (!focus) return;
    const zoom = Math.max(map.getZoom(), focus.zoom || 14);
    // Aim left of the place so that it lands in the part of the map the panel does not cover.
    const aim = map.unproject(map.project([focus.lat, focus.lng], zoom).subtract([inset / 2, 0]), zoom);
    map.setView(aim, zoom, { animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.lat, focus?.lng]);
  return null;
}

/** Round "my location" button; centres on you, or asks for permission first. */
function LocateButton({ me, onLocate }) {
  const map = useMap();
  return (
    <div className="leaflet-top leaflet-right">
      <button
        type="button"
        className="leaflet-control locate-btn"
        aria-label="Show my location"
        title="My location"
        onClick={(e) => { e.stopPropagation(); if (me) map.setView([me.lat, me.lng], 15, { animate: false }); onLocate(); }}
      >
        <Icon name="target" size={20} />
      </button>
    </div>
  );
}

/** Re-fits only when `fitKey` changes, so background refreshes never make the map jump. */
function FitBounds({ points, fallback, fitKey, inset }) {
  const map = useMap();
  useEffect(() => {
    const fit = (list, maxZoom) => map.fitBounds(list, { paddingTopLeft: [inset + 50, 60], paddingBottomRight: [70, 40], maxZoom, animate: false });
    if (points.length > 1) fit(points, 15);
    else if (points.length === 1) fit(points, 14);
    else if (fallback) fit([fallback], 11);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);
  return null;
}

function KeepSize() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => map.invalidateSize()) : null;
    ro?.observe(el);
    const t = setTimeout(() => map.invalidateSize(), 120);
    return () => { ro?.disconnect(); clearTimeout(t); };
  }, [map]);
  return null;
}

/**
 * markers: [{ id, lat, lng, label, title, subtitle, color, active, href }]
 * route: [[lat,lng], ...] polyline (road geometry)
 */
export default function MapView({ markers = [], route, inset = 0, labels = false, wheel = true, alternatives = [], onPickAlternative, focus, onMove, me, onLocate, center, picked, onPick, onMarkerClick, fitKey = "static", className = "map", preferred = "streets", onContext }) {
  const located = markers.filter((m) => Number.isFinite(m.lat) && Number.isFinite(m.lng));
  // With a road on screen the view follows the road, not every pin beside it.
  const points = route?.length > 1 ? route : located.map((m) => [m.lat, m.lng]);
  const fallback = center ? [center.lat, center.lng] : [20.59, 78.96]; // India
  const [basemap, setBasemap] = useBasemap(preferred);
  const layer = BASEMAPS[basemap];

  return (
    <div className={`map-box ${className}`}>
    <MapContainer center={fallback} zoom={center ? 11 : 5} className="map-canvas" scrollWheelZoom={wheel} zoomControl={false} zoomSnap={0.5}>
      <TileLayer key={basemap} attribution={layer.attribution} url={layer.url} maxZoom={19} maxNativeZoom={layer.maxNativeZoom} className={layer.className || ""} />
      {layer.labels && <TileLayer key={`${basemap}-labels`} url={layer.labels} maxZoom={19} />}
      <ZoomControl position="bottomright" />
      <ScaleControl position="bottomright" imperial={false} />
      {onLocate && <LocateButton me={me} onLocate={onLocate} />}
      {me && me.accuracy > 60 && <Circle center={[me.lat, me.lng]} radius={me.accuracy} pathOptions={{ color: "#0f6e7c", weight: 1, fillOpacity: 0.08 }} />}
      {me && <Marker position={[me.lat, me.lng]} title="You are here" icon={meIcon} zIndexOffset={900}><Popup>You are here</Popup></Marker>}
      <KeepSize />
      <FitBounds points={points} fallback={center ? fallback : null} fitKey={`${fitKey}|${inset}`} inset={inset} />
      {onPick && <ClickToPick onPick={onPick} />}
      {onContext && <ContextPick onContext={onContext} />}
      <Camera focus={focus} onMove={onMove} inset={inset} />
      {alternatives.map((a) => <Polyline key={a.id} positions={a.line} pathOptions={{ color: "#93a5a6", weight: 6, opacity: 0.75 }} eventHandlers={{ click: () => onPickAlternative?.(a.id) }} />)}
      {route?.length > 1 && <Polyline positions={route} pathOptions={{ color: "#fff", weight: 10, opacity: 0.95 }} />}
      {route?.length > 1 && <Polyline positions={route} pathOptions={{ color: "#0f6e7c", weight: 5.5, opacity: 0.95 }} className="route-line" />}
      {located.map((m) => (
        <Marker
          key={m.id}
          position={[m.lat, m.lng]}
          title={m.title}
          alt={m.title}
          icon={m.shape === "photo" ? photoIcon(m.image, m.icon) : m.shape === "drop" ? dropIcon(m.label ?? "", m.color || "#2d4a55") : pinIcon(m.label ?? "•", m.color || "#2d4a55", m.active, m.icon)}
          zIndexOffset={m.active ? 1000 : 0}
          eventHandlers={onMarkerClick ? { click: () => onMarkerClick(m) } : undefined}
        >
          <Tooltip direction={labels ? m.side || "right" : "top"} permanent={labels} interactive={labels} className={labels ? "pin-label" : "pin-tip"}>{m.title}</Tooltip>
          <Popup>
            <strong>{m.title}</strong>
            {m.subtitle && <div className="small">{m.subtitle}</div>}
            <a className="small" href={m.href || `https://www.google.com/maps/search/?api=1&query=${m.lat},${m.lng}`} target="_blank" rel="noreferrer noopener">Open in Maps</a>
          </Popup>
        </Marker>
      ))}
      {picked && <Marker position={[picked.lat, picked.lng]} icon={pinIcon("＋", "#a94a33", true)}><Popup>Selected point</Popup></Marker>}
    </MapContainer>
    <StylePicker basemap={basemap} onChange={setBasemap} />
    </div>
  );
}

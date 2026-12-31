import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import Icon from "../components/Icon.jsx";
import MapView from "../components/MapView.jsx";
import Navigator from "./map/Navigator.jsx";
import PointCard from "./map/PointCard.jsx";
import { useLiveLocation } from "../hooks/useLiveLocation.js";
import { useMapPanel } from "../hooks/useMapPanel.js";
import { useNearby } from "./map/useNearby.jsx";
import { useRoutePlan } from "./map/useRoutePlan.jsx";

/** One map for both jobs: exploring what is around a place, and getting there. */
export default function MapPage() {
  const [params, setParams] = useSearchParams();
  const { me, problem, retry } = useLiveLocation();
  const panel = useMapPanel();
  const mode = params.get("mode") === "route" ? "route" : "explore";
  const setMode = (next) => setParams((current) => {
    const p = new URLSearchParams(current);
    if (next === "route") p.set("mode", "route");
    else p.delete("mode");
    return p;
  }, { replace: true });

  const route = useRoutePlan({
    me, problem, retry,
    onAround: (place) => { setParams({ lat: Number(place.lat).toFixed(5), lng: Number(place.lng).toFixed(5), name: place.name }, { replace: true }); },
  });
  const nearby = useNearby({
    me, problem, retry, route,
    active: mode === "explore",
    onDirections: (place) => { route.setDestination(place); setMode("route"); },
    onThrough: (last, stops) => { route.setDestination(last, stops); setMode("route"); },
  });
  const view = mode === "route" ? route : nearby;
  const [point, setPoint] = useState(null); // a spot tapped with right-click or a long press
  const [follow, setFollow] = useState(null);
  const driving = route.navigating;

  return (
    <div className="map-layout">
      <section className="map-panel stack" hidden={!panel.shown || Boolean(driving)} aria-label={mode === "route" ? "Directions" : "Search and results"}>
        <h1 className="sr-only">Map and directions</h1>
        <div className="pills panel-tabs mode-switch" role="tablist" aria-label="What to do">
          {[["explore", "Explore", "compass"], ["route", "Directions", "route"]].map(([k, label, icon]) => (
            <button key={k} type="button" role="tab" aria-selected={mode === k} className={mode === k ? "selected" : ""} onClick={() => setMode(k)}><Icon name={icon} size={17} /> {label}</button>
          ))}
        </div>
        {view.panel}
      </section>
      <div className="map-stage">
        {!driving && <button type="button" className={`panel-toggle ${panel.shown ? "" : "closed"}`} aria-expanded={panel.shown} onClick={panel.toggle}><Icon name="panel" size={16} /> {panel.shown ? "Hide panel" : "Show panel"}</button>}
        {!driving && mode === "explore" && nearby.overlay}
        <MapView className="map map-full" inset={driving ? 0 : panel.inset} me={me} onLocate={retry} {...view.map} {...(driving ? { focus: follow } : {})} onContext={(at) => setPoint(at)} picked={point} />
        {driving && <Navigator me={me} onFollow={setFollow} {...driving} />}
        {!driving && point && (
          <PointCard
            key={`${point.lat},${point.lng}`}
            point={point}
            canStop={route.ready}
            onClose={() => setPoint(null)}
            onTo={(p) => { route.setDestination(p); setMode("route"); setPoint(null); }}
            onFrom={(p) => { route.setStart(p); setMode("route"); setPoint(null); }}
            onStop={(p) => { route.stopAt(p); setMode("route"); setPoint(null); }}
            onNearby={(p) => { setParams({ lat: p.lat.toFixed(5), lng: p.lng.toFixed(5), name: p.name }, { replace: true }); setPoint(null); }}
          />
        )}
      </div>
    </div>
  );
}

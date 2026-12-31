import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "../../components/Icon.jsx";
import { locate, measure } from "../../lib/navigation.js";

const far = (k) => (k >= 1 ? `${k.toFixed(1)} km` : `${Math.max(0, Math.round((k * 1000) / 10) * 10)} m`);

/** Follows the person along the chosen road: next turn, what is left, spoken prompts and re-routing. */
export default function Navigator({ me, route, to, stop, reroute, onFollow }) {
  const [voice, setVoice] = useState(true);
  const along = useMemo(() => measure(route.line), [route.line]);
  const turns = useMemo(() => (route.steps || []).map((s) => ({ ...s, at: locate(route.line, along, s).along })), [route, along]);
  const spoken = useRef("");

  const here = me ? locate(route.line, along, me) : null;
  const total = along[along.length - 1] || 0;
  const left = here ? Math.max(0, total - here.along) : total;
  const next = here ? turns.find((s) => s.at > here.along + 0.015) || turns[turns.length - 1] : turns[0];
  const toNext = next && here ? Math.max(0, next.at - here.along) : 0;
  const minutes = total ? Math.round((route.min * left) / total) : 0;
  const arrived = here && left < 0.04;
  const off = here && here.away > Math.max(0.08, (me.accuracy || 0) / 1000);

  useEffect(() => {
    if (me) onFollow({ lat: me.lat, lng: me.lng, zoom: 17 });
  }, [me, onFollow]);

  useEffect(() => {
    if (off) reroute(here.along);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [off, me]);

  const say = arrived ? "You have arrived" : next ? `${toNext > 0.05 ? `In ${far(toNext)}, ` : ""}${next.text}` : "Follow the highlighted road";
  const sayKey = arrived ? "arrived" : `${next?.lat},${next?.lng},${toNext < 0.08 ? "now" : toNext < 0.5 ? "soon" : "later"}`;
  useEffect(() => {
    if (!voice || !window.speechSynthesis || spoken.current === sayKey) return;
    spoken.current = sayKey;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(say));
  }, [sayKey, say, voice]);

  // Keep the screen on while navigating, where the browser allows it.
  useEffect(() => {
    let lock;
    navigator.wakeLock?.request("screen").then((l) => { lock = l; }, () => {});
    return () => { lock?.release(); window.speechSynthesis?.cancel(); };
  }, []);

  return (
    <>
      <div className="nav-banner" role="status">
        <Icon name={arrived ? "pin" : /left/i.test(next?.text) ? "turnLeft" : /right/i.test(next?.text) ? "turnRight" : "straight"} size={34} />
        <div>
          <b>{arrived ? "You have arrived" : next ? far(toNext) : far(left)}</b>
          <span>{arrived ? to.name : next?.text || "Follow the highlighted road"}</span>
        </div>
      </div>
      <div className="nav-bar">
        <div><b>{minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`}</b><small>{far(left)} left · arrive {new Date(Date.now() + minutes * 60_000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</small></div>
        <button type="button" className="btn btn-small btn-outline" aria-pressed={voice} onClick={() => { setVoice((v) => !v); window.speechSynthesis?.cancel(); spoken.current = ""; }}><Icon name={voice ? "sound" : "mute"} size={16} /> Voice {voice ? "on" : "off"}</button>
        <button type="button" className="btn btn-small" onClick={stop}><Icon name="x" size={16} /> End</button>
      </div>
    </>
  );
}

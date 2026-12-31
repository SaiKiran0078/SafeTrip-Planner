import { km } from "./shortlist.js";

/** Running distance to every point of a route line [[lat,lng], ...]. */
export function measure(line) {
  const at = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1] + km({ lat: line[i - 1][0], lng: line[i - 1][1] }, { lat: line[i][0], lng: line[i][1] }));
  return at;
}

/** The closest spot on the line to `p`: how far along it is, and how far away. */
export function locate(line, at, p) {
  let best = { along: 0, away: Infinity };
  const squeeze = Math.cos((p.lat * Math.PI) / 180);
  for (let i = 1; i < line.length; i++) {
    const [aLat, aLng] = line[i - 1];
    const [bLat, bLng] = line[i];
    const dx = (bLng - aLng) * squeeze;
    const dy = bLat - aLat;
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((p.lng - aLng) * squeeze * dx + (p.lat - aLat) * dy) / len)) : 0;
    const away = km(p, { lat: aLat + (bLat - aLat) * t, lng: aLng + (bLng - aLng) * t });
    if (away < best.away) best = { away, along: at[i - 1] + (at[i] - at[i - 1]) * t };
  }
  return best;
}

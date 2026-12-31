const km = (a, b) => Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180)) * 111.32;
// For these, being close matters more than being well known.
const PRACTICAL = new Set(["fuel", "hospital", "pharmacy", "police"]);

/** Orders all results from most to least useful: types take turns, and near-identical neighbours go to the back. */
export function rankPlaces(places, { along = false, length = 0 } = {}) {
  const groups = new Map();
  for (const p of places) groups.set(p.category, [...(groups.get(p.category) || []), p]);
  const value = (p) => (PRACTICAL.has(p.category) ? -(along ? p.offKm : p.distanceKm ?? 0) : (p.score ?? 0) - (along ? p.offKm * 0.3 : 0));
  for (const list of groups.values()) list.sort((a, b) => value(b) - value(a));

  const gap = along ? Math.max(5, length / 12) : 0.7;
  const picked = [];
  const later = [];
  const names = new Set();
  const queues = [...groups.values()];
  for (let i = 0; queues.some((q) => q[i]); i++) {
    for (const queue of queues) {
      const p = queue[i];
      if (!p || names.has(p.name.toLowerCase())) continue;
      names.add(p.name.toLowerCase());
      const crowded = picked.some((o) => o.category === p.category && (along ? Math.abs(o.alongKm - p.alongKm) < gap : km(o, p) < gap));
      (crowded ? later : picked).push(p);
    }
  }
  return [...picked, ...later];
}

/** Distance along a line [[lat,lng], ...] to the point on it nearest to `p`. */
export function alongLine(line, p) {
  let total = 0;
  let best = Infinity;
  let at = 0;
  line.forEach(([lat, lng], i) => {
    if (i) total += km({ lat: line[i - 1][0], lng: line[i - 1][1] }, { lat, lng });
    const d = km(p, { lat, lng });
    if (d < best) { best = d; at = total; }
  });
  return Math.round(at * 10) / 10;
}

export { km };

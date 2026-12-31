import MapView from "./MapView.jsx";

const inr = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const point = (p) => `${p.lat},${p.lng}`;

/** Google Maps URL for a whole day: real roads, live time and distance, no API key needed. */
function dayRoute(stops) {
  const q = new URLSearchParams({ api: "1", origin: point(stops[0]), destination: point(stops.at(-1)) });
  if (stops.length > 2) q.set("waypoints", stops.slice(1, -1).slice(0, 9).map(point).join("|"));
  return `https://www.google.com/maps/dir/?${q}`;
}

export default function CostSheet({ preview, people, style }) {
  const { plan, options } = preview;
  if (!options) return null;
  const cost = (i) => (i.kind === "meal" ? options.mealPerPerson[style] : i.costEstimate || 0);
  return (
    <section className="card stack cost-sheet" aria-label="Detailed trip plan">
      <h2>Your plan, stop by stop</h2>
      {plan.days.map((d, n) => {
        const stops = d.items.filter((i) => i.lat != null && i.lng != null);
        return (
          <div key={n}>
            <h3>Day {n + 1}: {inr(d.items.reduce((s, i) => s + cost(i), 0) * people)} for stops and meals</h3>
            {stops.length > 0 && <MapView className="map wide-map no-print" fitKey={stops.map(point).join("|")} route={stops.map((s) => [s.lat, s.lng])} markers={stops.map((s, k) => ({ id: k, lat: s.lat, lng: s.lng, title: s.title, label: k + 1, color: "var(--primary)" }))} />}
            <div className="table-scroll">
              <table>
                <thead><tr><th>Stop</th><th>Per person</th><th>Group</th></tr></thead>
                <tbody>{d.items.map((i, k) => <tr key={k}><td>{i.name || i.title}</td><td>{inr(cost(i))}</td><td>{inr(cost(i) * people)}</td></tr>)}</tbody>
              </table>
            </div>
            {stops.length > 1 && <a href={dayRoute(stops)} target="_blank" rel="noreferrer noopener">Open day {n + 1} route in Google Maps</a>}
          </div>
        );
      })}
      <h3>Hotel cost by style</h3>
      <ul>{options.stays.map((s) => <li key={s.style}>{s.style}: {inr(s.perNight)} per night, {inr(s.total)} in total</li>)}</ul>
      {options.travel.length > 0 && <><h3>Getting there and back</h3><ul>{options.travel.map((t) => <li key={t.mode}>{t.mode}: {inr(t.total)}</li>)}</ul></>}
      <p className="small muted">All prices are estimates. Confirm fares and room rates before booking.</p>
      <button type="button" className="btn btn-outline no-print" onClick={() => window.print()}>Print or save as PDF</button>
    </section>
  );
}

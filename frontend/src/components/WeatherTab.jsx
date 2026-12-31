import api from "../api/client.js";
import { useLive } from "../hooks/useLive.js";
import { formatDate } from "../utils.js";
import { CardSkeleton, ErrorNote, Synced } from "./Ui.jsx";

const SOURCE = { forecast: "Forecast", "last-year": "Last year", recorded: "Recorded" };

export default function WeatherTab({ trip }) {
  const live = useLive(async () => (await api.get(`/trips/${trip.id}/weather`)).data, [trip.id, trip.startDate, trip.endDate, trip.destLat], { interval: 15 * 60_000 });
  const data = live.data;
  if (live.loading && !data) return <CardSkeleton lines={4} />;
  if (!data) return <ErrorNote message={live.error} onRetry={live.refresh} />;

  return (
    <div className="stack">
      <div className="row between wrap"><h3>Weather in {data.destination.split(",")[0]}</h3><Synced at={live.updatedAt} onRefresh={live.refresh} /></div>
      {data.note && <p className="notice">{data.note}</p>}
      <div className="grid weather-grid">
        {data.days.map((d) => (
          <div key={d.date} className="card center weather-card">
            <strong>{formatDate(d.date, { weekday: "short", day: "numeric", month: "short" })}</strong>
            <span className={`chip ${d.source === "forecast" ? "chip-green" : "chip-neutral"}`}>{SOURCE[d.source] || ""}</span>
            <p>{d.summary}</p>
            <p><strong>{Math.round(d.tempMax)}°</strong> / {Math.round(d.tempMin)}°C</p>
            {d.rainChance != null && <p className="muted small">Rain: {d.rainChance}%</p>}
            {d.precipitationMm != null && <p className="muted small">Rain: {d.precipitationMm} mm</p>}
            {(d.sunrise || d.uvIndex != null) && <p className="muted small">{d.sunrise ? `Sun ${d.sunrise} to ${d.sunset}` : ""}{d.uvIndex != null ? ` · UV ${d.uvIndex}` : ""}</p>}
          </div>
        ))}
      </div>
      <p className="small muted">Weather data: Open-Meteo. Forecasts change; check again close to your travel date.</p>
    </div>
  );
}

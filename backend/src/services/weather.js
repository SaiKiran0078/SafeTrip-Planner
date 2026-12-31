/**
 * Weather + geocoding via Open-Meteo (free, no API key).
 * - forecast: next 16 days
 * - archive: recorded weather, used for past trips and as "typical conditions" (same dates last year) for far-future trips
 * `fetchImpl` is injectable so tests never touch the network.
 */
import { createCache } from "./cache.js";
import { fetchJson } from "./http.js";

const WEATHER_CODES = {
  0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast",
  45: "Fog", 48: "Rime fog", 51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle",
  61: "Light rain", 63: "Rain", 65: "Heavy rain", 71: "Light snow", 73: "Snow", 75: "Heavy snow",
  80: "Rain showers", 81: "Rain showers", 82: "Violent showers", 95: "Thunderstorm",
  96: "Thunderstorm with hail", 99: "Thunderstorm with hail",
};

const TTL_MS = 30 * 60 * 1000;

/** "2026-12-01" -> "2025-12-01"; Feb 29 falls back to Feb 28. */
export function sameDayLastYear(dateStr, years = 1) {
  const [y, m, d] = dateStr.split("-").map(Number);
  let t = new Date(Date.UTC(y - years, m - 1, d));
  if (t.getUTCMonth() !== m - 1) t = new Date(Date.UTC(y - years, m - 1, d - 1));
  return t.toISOString().slice(0, 10);
}

export function createWeatherService({ fetchImpl = fetch } = {}) {
  const cache = createCache({ ttlMs: TTL_MS, max: 500 });
  const archiveCache = createCache({ ttlMs: 24 * 60 * 60 * 1000, max: 300 });
  const getJson = (url) => fetchJson(url, { fetchImpl });

  async function geocode(query) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=8&language=en`;
    const data = await getJson(url);
    return (data.results || []).map((r) => ({
      name: r.name,
      country: r.country,
      countryCode: r.country_code,
      admin: r.admin1,
      lat: r.latitude,
      lng: r.longitude,
      timezone: r.timezone,
      population: r.population,
    }));
  }

  async function forecast(lat, lng) {
    return cache.wrap(`${lat.toFixed(2)},${lng.toFixed(2)}`, async () => {
      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
        `&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max,wind_speed_10m_max` +
        `&timezone=auto&forecast_days=16`;
      const json = await getJson(url);
      const d = json.daily || { time: [] };
      return d.time.map((date, i) => ({
        date,
        summary: WEATHER_CODES[d.weathercode[i]] || "Unknown",
        tempMax: d.temperature_2m_max[i],
        tempMin: d.temperature_2m_min[i],
        rainChance: d.precipitation_probability_max[i],
        ...(d.sunrise?.[i] ? { sunrise: String(d.sunrise[i]).slice(11, 16) } : {}),
        ...(d.sunset?.[i] ? { sunset: String(d.sunset[i]).slice(11, 16) } : {}),
        ...(d.uv_index_max?.[i] != null ? { uvIndex: Math.round(d.uv_index_max[i]) } : {}),
        ...(d.wind_speed_10m_max?.[i] != null ? { windKmh: Math.round(d.wind_speed_10m_max[i]) } : {}),
      }));
    });
  }

  /**
   * Recorded weather for `dates` shifted back by `years` (0 = the dates themselves, for past trips).
   * Returns entries keyed to the ORIGINAL dates, with `source` "recorded" or "last-year".
   */
  async function archive(lat, lng, dates, years) {
    if (!dates.length) return [];
    const shifted = dates.map((d) => (years ? sameDayLastYear(d, years) : d));
    const sorted = [...shifted].sort();
    const start = sorted[0];
    const end = sorted[sorted.length - 1];
    const key = `${lat.toFixed(2)},${lng.toFixed(2)}|${start}|${end}`;
    const json = await archiveCache.wrap(key, () =>
      getJson(
        `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lng}&start_date=${start}&end_date=${end}` +
          `&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto`
      )
    );
    const d = json.daily || { time: [] };
    const index = new Map(d.time.map((t, i) => [t, i]));
    const out = [];
    dates.forEach((date, n) => {
      const i = index.get(shifted[n]);
      if (i === undefined || d.temperature_2m_max?.[i] == null) return;
      out.push({
        date,
        summary: WEATHER_CODES[d.weathercode?.[i]] || "Unknown",
        tempMax: d.temperature_2m_max[i],
        tempMin: d.temperature_2m_min[i],
        precipitationMm: d.precipitation_sum?.[i] ?? null,
        source: years ? "last-year" : "recorded",
      });
    });
    return out;
  }

  return { geocode, forecast, archive };
}

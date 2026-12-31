/** Rule-based packing suggestions from trip length, forecast, interests and destination country. */
const BASE = [
  ["Government photo ID (Aadhaar / passport)", "documents"],
  ["Booking confirmations (offline copies)", "documents"],
  ["Some cash and a backup payment card", "documents"],
  ["Phone charger and power bank", "electronics"],
  ["Earphones", "electronics"],
  ["Personal medicines", "health"],
  ["Basic first-aid kit", "health"],
  ["ORS sachets", "health"],
  ["Hand sanitiser", "health"],
  ["Toothbrush and toiletries", "toiletries"],
  ["Reusable water bottle", "comfort"],
  ["Comfortable walking shoes", "clothing"],
];

export function suggestPacking({ days = 3, forecast = [], interests = [], countryCode = "IN" }) {
  const out = [];
  const add = (label, category, reason) => out.push({ label, category, reason });
  for (const [label, category] of BASE) add(label, category, "Travel essential");

  const sets = Math.min(Math.max(days, 1), 7);
  add(`${sets} sets of everyday clothes${days > 7 ? " (plan to do laundry)" : ""}`, "clothing", `${days}-day trip`);

  const maxT = forecast.length ? Math.max(...forecast.map((d) => d.tempMax ?? -Infinity)) : null;
  const minT = forecast.length ? Math.min(...forecast.map((d) => d.tempMin ?? Infinity)) : null;
  const rain = forecast.length ? Math.max(...forecast.map((d) => d.rainChance ?? (d.precipitationMm >= 5 ? 60 : 0))) : 0;

  if (maxT !== null && Number.isFinite(maxT) && maxT >= 32) {
    add("Sunscreen (SPF 30+)", "health", `Highs near ${Math.round(maxT)}°C`);
    add("Sunglasses and a cap", "clothing", `Highs near ${Math.round(maxT)}°C`);
    add("Light cotton clothes", "clothing", `Highs near ${Math.round(maxT)}°C`);
  }
  if (minT !== null && Number.isFinite(minT) && minT <= 15) {
    add("Light jacket or sweater", "clothing", `Lows near ${Math.round(minT)}°C`);
    if (minT <= 8) {
      add("Warm layers and thermals", "clothing", `Lows near ${Math.round(minT)}°C`);
      add("Gloves and beanie", "clothing", `Lows near ${Math.round(minT)}°C`);
    }
  }
  if (rain >= 50) {
    add("Compact umbrella or raincoat", "clothing", `${rain}% rain chance on at least one day`);
    add("Waterproof pouch for phone and documents", "electronics", `${rain}% rain chance on at least one day`);
  }

  const has = (k) => interests.includes(k);
  if (has("temple")) {
    add("Modest clothes covering shoulders and knees", "clothing", "Visiting temples or places of worship");
    add("Easy slip-off footwear and spare socks", "clothing", "Shoes are removed at many temples");
  }
  if (has("beach")) {
    add("Swimwear and quick-dry towel", "clothing", "Beach or lake plans");
    add("Flip-flops", "clothing", "Beach or lake plans");
    add("Dry bag", "comfort", "Beach or lake plans");
  }
  if (has("trek") || has("adventure")) {
    add("Sturdy trekking or sports shoes", "clothing", "Adventure plans");
    add("Daypack", "comfort", "Adventure plans");
    add("Torch or headlamp", "electronics", "Adventure plans");
    add("Insect repellent", "health", "Adventure plans");
  }
  if (has("nightlife")) add("Photo ID for entry (carry the original)", "documents", "Nightlife plans");

  if (countryCode !== "IN") {
    add("Passport and visa copies", "documents", "International trip");
    add("Travel insurance details", "documents", "International trip");
    add("Power plug adapter", "electronics", "Different plug type abroad");
  }

  const seen = new Set();
  return out.filter((i) => (seen.has(i.label.toLowerCase()) ? false : seen.add(i.label.toLowerCase())));
}

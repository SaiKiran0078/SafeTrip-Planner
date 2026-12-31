/** The quick-search chips used on the map and route pages. `categories` are the server's search categories (max 4). */
export const MAP_KINDS = [
  { key: "see", label: "Places to visit", icon: "camera", art: "landmark", categories: ["landmark", "museum", "park", "beach"] },
  { key: "temple", label: "Temples", icon: "temple", art: "temple", categories: ["temple"] },
  { key: "food", label: "Food", icon: "food", art: "restaurant", categories: ["restaurant", "streetfood", "cafe"] },
  { key: "stay", label: "Stays", icon: "bed", art: "hotel", categories: ["hotel"] },
  { key: "fuel", label: "Fuel and EV", icon: "fuel", art: "fuel", categories: ["fuel"] },
  { key: "medical", label: "Medical", icon: "medical", art: "hospital", categories: ["hospital", "pharmacy"] },
  { key: "fun", label: "Adventure", icon: "adventure", art: "adventure", categories: ["adventure", "trek"] },
  { key: "shop", label: "Shopping", icon: "bag", art: "shopping", categories: ["shopping"] },
  { key: "police", label: "Police", icon: "police", art: "police", categories: ["police"] },
];

export const googleSearch = (p) => `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: `${p.name} ${p.lat},${p.lng}` })}`;

/** Google Maps directions; it accepts at most 9 stops in a link. */
export function googleDirections(from, to, stops = [], mode = "driving") {
  const point = (p) => `${p.lat},${p.lng}`;
  const params = new URLSearchParams({ api: "1", destination: point(to), travelmode: mode });
  if (from) params.set("origin", point(from));
  if (stops.length) params.set("waypoints", stops.slice(0, 9).map(point).join("|"));
  return `https://www.google.com/maps/dir/?${params}`;
}

export const directionsPath = (p) => `/map?${new URLSearchParams({ mode: "route", to: p.name, tlat: p.lat, tlng: p.lng })}`;

/** Pin colour by type, so the map can be read at a glance. */
const COLOURS = { landmark: "var(--primary)", museum: "var(--primary)", park: "#3b7250", beach: "#2b6585", temple: "#8f5c10", restaurant: "#a94a33", cafe: "#a94a33", streetfood: "#a94a33", hotel: "#6b5a85", fuel: "#4f6670", hospital: "#a8323e", pharmacy: "#a8323e", police: "#2d4a55" };
export const colourFor = (category) => COLOURS[category] || "var(--primary)";

/** Which chips are on after clicking `key`: several can be on, never none. */
export const toggleKind = (keys, key) => (keys.includes(key) ? (keys.length > 1 ? keys.filter((k) => k !== key) : keys) : [...keys, key]);

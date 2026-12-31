/** Mirrors backend/src/data/categories.js (labels and icons only). The server stays the source of truth for search. */
export const CATEGORIES = {
  landmark: { label: "Sights & viewpoints", icon: "camera", group: "see" },
  temple: { label: "Temples & worship", icon: "temple", group: "see" },
  museum: { label: "Museums & culture", icon: "museum", group: "see" },
  park: { label: "Parks & nature", icon: "tree", group: "see" },
  beach: { label: "Beaches & lakes", icon: "wave", group: "see" },
  restaurant: { label: "Restaurants", icon: "food", group: "eat" },
  cafe: { label: "Cafés & bakeries", icon: "cafe", group: "eat" },
  streetfood: { label: "Street food & sweets", icon: "bowl", group: "eat" },
  adventure: { label: "Adventure & games", icon: "adventure", group: "do" },
  trek: { label: "Treks & camping", icon: "mountain", group: "do" },
  nightlife: { label: "Nightlife", icon: "music", group: "do" },
  hotel: { label: "Hotels & stays", icon: "bed", group: "stay" },
  shopping: { label: "Markets & shopping", icon: "bag", group: "shop" },
  hospital: { label: "Hospitals", icon: "medical", group: "essentials" },
  pharmacy: { label: "Pharmacies", icon: "pill", group: "essentials" },
  police: { label: "Police stations", icon: "police", group: "essentials" },
  fuel: { label: "Fuel & EV charging", icon: "fuel", group: "essentials" },
  meal: { label: "Meal", icon: "food", group: "eat" },
  custom: { label: "Custom stop", icon: "pin", group: "see" },
};

export const GROUPS = [
  { key: "see", label: "Sights", icon: "camera" },
  { key: "eat", label: "Food & drink", icon: "food" },
  { key: "do", label: "Adventure & fun", icon: "adventure" },
  { key: "stay", label: "Stay", icon: "bed" },
  { key: "shop", label: "Shopping", icon: "bag" },
];

export const keysInGroup = (group) => Object.keys(CATEGORIES).filter((k) => CATEGORIES[k].group === group && !["meal", "custom"].includes(k));
export const iconFor = (category) => CATEGORIES[category]?.icon || "pin";
export const labelFor = (category) => CATEGORIES[category]?.label || "Place";

/** Interest chips used by the trip builder ("food" expands to the three food categories). */
export const INTERESTS = [
  { key: "landmark", icon: "camera", label: "Famous sights", categories: ["landmark"] },
  { key: "temple", icon: "temple", label: "Temples & heritage", categories: ["temple"] },
  { key: "museum", icon: "museum", label: "Museums & culture", categories: ["museum"] },
  { key: "park", icon: "tree", label: "Parks & nature", categories: ["park"] },
  { key: "beach", icon: "wave", label: "Beaches & lakes", categories: ["beach"] },
  { key: "food", icon: "food", label: "Local food", categories: ["restaurant", "streetfood", "cafe"] },
  { key: "adventure", icon: "adventure", label: "Adventure & games", categories: ["adventure"] },
  { key: "trek", icon: "mountain", label: "Treks & camping", categories: ["trek"] },
  { key: "nightlife", icon: "music", label: "Nightlife", categories: ["nightlife"] },
  { key: "shopping", icon: "bag", label: "Markets & shopping", categories: ["shopping"] },
];

/** Curated starting points. Coordinates are city centres, so planning can start without a lookup. */
export const DESTINATIONS = [
  { name: "Jaipur", admin: "Rajasthan", lat: 26.912, lng: 75.787, mood: "heritage", line: "Forts, bazaars and pink sandstone" },
  { name: "Udaipur", admin: "Rajasthan", lat: 24.585, lng: 73.712, mood: "heritage", line: "Lake palaces and slow sunsets" },
  { name: "Hampi", admin: "Karnataka", lat: 15.335, lng: 76.46, mood: "heritage", line: "Boulder valleys and stone temples" },
  { name: "Goa", admin: "Goa", lat: 15.3, lng: 74.124, mood: "coast", line: "Beaches, shacks and old churches" },
  { name: "Kochi", admin: "Kerala", lat: 9.931, lng: 76.267, mood: "coast", line: "Harbour lanes and backwaters" },
  { name: "Gokarna", admin: "Karnataka", lat: 14.55, lng: 74.318, mood: "coast", line: "Quiet coves and temple streets" },
  { name: "Manali", admin: "Himachal Pradesh", lat: 32.24, lng: 77.189, mood: "mountains", line: "Cedar forests and snow passes" },
  { name: "Darjeeling", admin: "West Bengal", lat: 27.041, lng: 88.263, mood: "mountains", line: "Tea slopes below Kangchenjunga" },
  { name: "Munnar", admin: "Kerala", lat: 10.089, lng: 77.06, mood: "mountains", line: "Misty tea country" },
  { name: "Leh", admin: "Ladakh", lat: 34.153, lng: 77.577, mood: "mountains", line: "High desert and monasteries" },
  { name: "Varanasi", admin: "Uttar Pradesh", lat: 25.318, lng: 82.974, mood: "spiritual", line: "Ghats and evening aarti" },
  { name: "Rishikesh", admin: "Uttarakhand", lat: 30.087, lng: 78.268, mood: "spiritual", line: "River, yoga and rafting" },
  { name: "Tirupati", admin: "Andhra Pradesh", lat: 13.629, lng: 79.419, mood: "spiritual", line: "Hill temple pilgrimage" },
].map((d) => ({ ...d, country: "India", countryCode: "IN" }));

export const MOODS = [["all", "Everything"], ["mountains", "Mountains"], ["coast", "Coast"], ["heritage", "Heritage"], ["spiritual", "Spiritual"]];

export const planUrl = (p, extra = {}) => `/plan?${new URLSearchParams({ name: p.name, admin: p.admin || "", country: p.country || "", cc: p.countryCode || p.cc || "", ...(p.lat != null ? { lat: p.lat, lng: p.lng } : {}), ...extra })}`;
export const exploreUrl = (p) => `/explore?${new URLSearchParams({ name: p.name, admin: p.admin || "", country: p.country || "", cc: p.countryCode || p.cc || "", ...(p.lat != null ? { lat: p.lat, lng: p.lng } : {}) })}`;

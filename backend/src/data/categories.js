/**
 * Discovery categories. `selectors` are Overpass filters, `test` classifies a returned
 * OSM element back into the same category. `bucket` says which budget line a visit hits
 * so food stops are never double-counted as "activities".
 */
const has = (tags, key, re) => (re ? re.test(tags[key] || "") : Boolean(tags[key]));
export const CATEGORIES = {
  landmark: {
    label: "Sights & viewpoints", emoji: "📸", group: "see", cost: 100, minutes: 75, bucket: "activities",
    selectors: [
      '["tourism"="attraction"]', '["tourism"="viewpoint"]', '["waterway"="dam"]["name"]', '["natural"="cave_entrance"]["name"]',
      '["historic"~"^(fort|castle|palace|monument|memorial|archaeological_site|ruins|monastery|city_gate|tomb)$"]',
    ],
    test: (t) => t.tourism === "attraction" || t.tourism === "viewpoint" || t.waterway === "dam" || t.natural === "cave_entrance" || has(t, "historic", /^(fort|castle|palace|monument|memorial|archaeological_site|ruins|monastery|city_gate|tomb)$/),
  },
  temple: {
    label: "Temples & worship", emoji: "🛕", group: "see", cost: 0, minutes: 45, bucket: "activities",
    // Well-known places of worship are fetched first; `more` adds the other named ones, ranked lower.
    selectors: ['["amenity"="place_of_worship"]["wikidata"]', '["amenity"="place_of_worship"]["wikipedia"]', '["historic"="temple"]'],
    more: ['["amenity"="place_of_worship"]'],
    test: (t) => t.amenity === "place_of_worship" || t.historic === "temple",
  },
  museum: {
    label: "Museums & culture", emoji: "🏛️", group: "see", cost: 120, minutes: 90, bucket: "activities",
    selectors: ['["tourism"~"^(museum|gallery)$"]', '["amenity"="arts_centre"]', '["amenity"="theatre"]["wikidata"]'],
    test: (t) => has(t, "tourism", /^(museum|gallery)$/) || t.amenity === "arts_centre" || t.amenity === "theatre",
  },
  park: {
    label: "Parks & nature", emoji: "🌳", group: "see", cost: 30, minutes: 60, bucket: "activities",
    selectors: ['["leisure"~"^(park|garden|nature_reserve)$"]', '["natural"="waterfall"]', '["boundary"="national_park"]'],
    test: (t) => has(t, "leisure", /^(park|garden|nature_reserve)$/) || t.natural === "waterfall" || t.boundary === "national_park",
  },
  beach: {
    label: "Beaches & lakes", emoji: "🏖️", group: "see", cost: 0, minutes: 90, bucket: "activities",
    selectors: ['["natural"="beach"]', '["natural"="water"]["water"~"^(lake|reservoir)$"]', '["leisure"="marina"]'],
    test: (t) => t.natural === "beach" || (t.natural === "water" && has(t, "water", /^(lake|reservoir)$/)) || t.leisure === "marina",
  },
  restaurant: {
    label: "Restaurants", emoji: "🍽️", group: "eat", cost: 450, minutes: 60, bucket: "food",
    selectors: ['["amenity"="restaurant"]["cuisine"]', '["amenity"="restaurant"]["website"]', '["amenity"="food_court"]'],
    more: ['["amenity"="restaurant"]'],
    test: (t) => t.amenity === "restaurant" || t.amenity === "food_court",
  },
  cafe: {
    label: "Cafés & bakeries", emoji: "☕", group: "eat", cost: 250, minutes: 45, bucket: "food",
    selectors: ['["amenity"="cafe"]', '["shop"="bakery"]'],
    test: (t) => t.amenity === "cafe" || t.shop === "bakery",
  },
  streetfood: {
    label: "Street food & sweets", emoji: "🥘", group: "eat", cost: 150, minutes: 30, bucket: "food",
    selectors: ['["amenity"="fast_food"]["name"]["cuisine"]', '["shop"~"^(confectionery|pastry)$"]', '["amenity"="ice_cream"]'],
    test: (t) => t.amenity === "fast_food" || t.amenity === "ice_cream" || has(t, "shop", /^(confectionery|pastry)$/),
  },
  adventure: {
    label: "Adventure & games", emoji: "🧗", group: "do", cost: 900, minutes: 150, bucket: "activities",
    selectors: [
      '["leisure"~"^(water_park|amusement_arcade|escape_game|miniature_golf|bowling_alley|trampoline_park|go_kart)$"]',
      '["tourism"~"^(theme_park|zoo|aquarium)$"]',
      '["sport"~"^(climbing|diving|surfing|kayak|canoe|paragliding|karting|archery|scuba_diving|rafting)$"]',
    ],
    test: (t) =>
      has(t, "leisure", /^(water_park|amusement_arcade|escape_game|miniature_golf|bowling_alley|trampoline_park|go_kart)$/) ||
      has(t, "tourism", /^(theme_park|zoo|aquarium)$/) ||
      has(t, "sport", /^(climbing|diving|surfing|kayak|canoe|paragliding|karting|archery|scuba_diving|rafting)$/),
  },
  trek: {
    label: "Treks & camping", emoji: "⛰️", group: "do", cost: 300, minutes: 180, bucket: "activities",
    selectors: ['["natural"="peak"]', '["tourism"~"^(camp_site|wilderness_hut|alpine_hut)$"]'],
    test: (t) => t.natural === "peak" || has(t, "tourism", /^(camp_site|wilderness_hut|alpine_hut)$/),
  },
  nightlife: {
    label: "Nightlife", emoji: "🎶", group: "do", cost: 1200, minutes: 120, bucket: "activities",
    selectors: ['["amenity"~"^(bar|pub|nightclub)$"]'],
    test: (t) => has(t, "amenity", /^(bar|pub|nightclub)$/),
  },
  hotel: {
    label: "Hotels & stays", emoji: "🛏️", group: "stay", cost: 0, minutes: 0, bucket: "none",
    selectors: ['["tourism"~"^(hotel|guest_house|hostel|motel|resort|apartment|chalet)$"]'],
    test: (t) => has(t, "tourism", /^(hotel|guest_house|hostel|motel|resort|apartment|chalet)$/),
  },
  shopping: {
    label: "Markets & shopping", emoji: "🛍️", group: "shop", cost: 0, minutes: 90, bucket: "none",
    selectors: ['["amenity"="marketplace"]', '["shop"~"^(mall|department_store)$"]', '["shop"~"^(craft|gift|art|antiques)$"]["wikidata"]'],
    // Named clothes, jewellery and sweet-gift shops fill out towns that have no mapped market.
    more: ['["shop"~"^(clothes|jewelry|boutique)$"]["name"]'],
    test: (t) => t.amenity === "marketplace" || has(t, "shop", /^(mall|department_store|craft|gift|art|antiques|clothes|jewelry|boutique)$/),
  },
  hospital: {
    label: "Hospitals", emoji: "🏥", group: "essentials", cost: 0, minutes: 0, bucket: "none",
    selectors: ['["amenity"="hospital"]', '["amenity"="clinic"]["emergency"="yes"]'],
    test: (t) => t.amenity === "hospital" || t.amenity === "clinic",
  },
  pharmacy: {
    label: "Pharmacies", emoji: "💊", group: "essentials", cost: 0, minutes: 0, bucket: "none",
    selectors: ['["amenity"="pharmacy"]'],
    test: (t) => t.amenity === "pharmacy",
  },
  police: {
    label: "Police stations", emoji: "🚓", group: "essentials", cost: 0, minutes: 0, bucket: "none",
    selectors: ['["amenity"="police"]'],
    test: (t) => t.amenity === "police",
  },
  fuel: {
    label: "Fuel & EV charging", emoji: "⛽", group: "essentials", cost: 0, minutes: 0, bucket: "none",
    selectors: ['["amenity"="fuel"]', '["amenity"="charging_station"]'],
    test: (t) => t.amenity === "fuel" || t.amenity === "charging_station",
  },
};

export const CATEGORY_KEYS = Object.keys(CATEGORIES);

export const GROUPS = [
  { key: "see", label: "Sights" },
  { key: "eat", label: "Food & drink" },
  { key: "do", label: "Adventure & fun" },
  { key: "stay", label: "Stay" },
  { key: "shop", label: "Shopping" },
  { key: "essentials", label: "Essentials" },
];

export const DEFAULT_CATEGORIES = ["landmark", "temple", "park", "restaurant", "streetfood", "adventure"];

/** Public, serialisable description for clients. */
export const categoryCatalog = () =>
  CATEGORY_KEYS.map((key) => {
    const { label, emoji, group, cost, minutes, bucket } = CATEGORIES[key];
    return { key, label, emoji, group, cost, minutes, bucket };
  });

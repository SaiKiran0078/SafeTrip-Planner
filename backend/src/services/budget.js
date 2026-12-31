/**
 * Planning-grade budget estimates (INR). These are heuristics calibrated for typical Indian trips,
 * NOT live quotes. Every figure is returned together with the assumptions behind it.
 */
export const STYLE_RATES = {
  budget: { stayPerRoom: 1300, foodPerPerson: 450, localPerVehicleDay: 350 },
  balanced: { stayPerRoom: 3000, foodPerPerson: 850, localPerVehicleDay: 700 },
  comfort: { stayPerRoom: 7000, foodPerPerson: 1800, localPerVehicleDay: 1500 },
};

export const TRANSPORT_MODES = ["none", "car", "train", "bus", "flight"];

const roundTo = (n, step = 1) => Math.round(n / step) * step;

export function intercityCost({ mode, distanceKm, people }) {
  if (!distanceKm || mode === "none") return { total: 0, note: "No inter-city travel included." };
  const round = distanceKm * 2;
  switch (mode) {
    case "car": {
      const cars = Math.ceil(people / 4);
      return { total: Math.round(round * 14 * cars), note: `Round trip ${Math.round(round)} km by hired car (about ₹14/km incl. fuel and tolls) × ${cars} ${cars === 1 ? "car" : "cars"}.` };
    }
    case "train":
      return { total: Math.round(round * 1.8 * people), note: `Round trip ${Math.round(round)} km by train (about ₹1.8/km per person, mixed classes).` };
    case "bus":
      return { total: Math.round(round * 1.6 * people), note: `Round trip ${Math.round(round)} km by bus (about ₹1.6/km per person).` };
    case "flight":
      return { total: Math.round(Math.max(3500, distanceKm * 5.5) * 2 * people), note: "Return flights (very rough, fares vary widely by date and demand)." };
    default:
      return { total: 0, note: "" };
  }
}

export function estimateBudget({ days, people, style = "balanced", activityCostPerPerson = 0, transportMode = "none", distanceKm = 0, countryCode = "IN" }) {
  const rates = STYLE_RATES[style] || STYLE_RATES.balanced;
  const nights = Math.max(0, days - 1);
  const rooms = Math.ceil(people / 2);
  const vehicles = Math.ceil(people / 4);

  const stay = roundTo(nights * rooms * rates.stayPerRoom, 10);
  const food = roundTo(days * people * rates.foodPerPerson, 10);
  const local = roundTo(days * vehicles * rates.localPerVehicleDay, 10);
  const activities = roundTo(activityCostPerPerson * people, 10);
  const inter = intercityCost({ mode: transportMode, distanceKm, people });
  const subtotal = stay + food + local + activities + inter.total;
  const buffer = roundTo(subtotal * 0.1, 10);
  const total = subtotal + buffer;

  const assumptions = [
    `Stay: ${nights} ${nights === 1 ? "night" : "nights"} × ${rooms} ${rooms === 1 ? "room" : "rooms"} (two guests per room) at about ₹${rates.stayPerRoom.toLocaleString("en-IN")} per room per night.`,
    `Food: about ₹${rates.foodPerPerson.toLocaleString("en-IN")} per person per day.`,
    `Local transport: about ₹${rates.localPerVehicleDay.toLocaleString("en-IN")} per day per cab (one cab per four travellers).`,
    "Activities: entry and activity fees for the stops you picked; meals and shopping are not counted here.",
    inter.note,
    "A 10% buffer is added for surprises.",
  ].filter(Boolean);

  return {
    currency: "INR",
    breakdown: { stay, food, local, activities, intercity: inter.total, buffer },
    total,
    perPerson: Math.ceil(total / Math.max(1, people)),
    suggestedBudget: roundTo(total, 500) || 500,
    confidence: countryCode === "IN" ? "medium" : "low",
    assumptions: countryCode === "IN" ? assumptions : [...assumptions, "These rates are calibrated for India and are only a rough guide for other countries."],
  };
}

/** Side-by-side costs: every way of getting there, and every stay style. */
export function compareOptions({ days, people, distanceKm = 0 }) {
  const nights = Math.max(0, days - 1);
  const rooms = Math.ceil(people / 2);
  return {
    travel: distanceKm ? TRANSPORT_MODES.filter((m) => m !== "none").map((mode) => ({ mode, total: intercityCost({ mode, distanceKm, people }).total })) : [],
    stays: Object.entries(STYLE_RATES).map(([style, r]) => ({ style, perNight: r.stayPerRoom * rooms, total: r.stayPerRoom * rooms * nights })),
    mealPerPerson: Object.fromEntries(Object.entries(STYLE_RATES).map(([style, r]) => [style, Math.round(r.foodPerPerson * 0.4)])),
  };
}

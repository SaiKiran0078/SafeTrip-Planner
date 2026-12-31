/**
 * Emergency numbers by ISO country code. Verify locally before relying on them in an emergency;
 * numbers change and this list is deliberately short. 112 works in many countries.
 */
export const EMERGENCY = {
  IN: { country: "India", numbers: [["All emergencies", "112"], ["Police", "100"], ["Fire", "101"], ["Ambulance", "102"], ["Medical emergency", "108"], ["Women helpline", "1091"], ["Tourist helpline", "1363"], ["Road accident emergency", "1073"], ["Child helpline", "1098"]] },
  US: { country: "United States", numbers: [["Police, fire, ambulance", "911"]] },
  GB: { country: "United Kingdom", numbers: [["Police, fire, ambulance", "999"], ["All emergencies", "112"]] },
  AE: { country: "United Arab Emirates", numbers: [["Police", "999"], ["Ambulance", "998"], ["Fire", "997"]] },
  TH: { country: "Thailand", numbers: [["Tourist police", "1155"], ["Police", "191"], ["Ambulance", "1669"]] },
  SG: { country: "Singapore", numbers: [["Police", "999"], ["Ambulance and fire", "995"]] },
  ID: { country: "Indonesia", numbers: [["All emergencies", "112"], ["Police", "110"], ["Ambulance", "118"]] },
  MY: { country: "Malaysia", numbers: [["Police, ambulance", "999"], ["Fire", "994"]] },
  JP: { country: "Japan", numbers: [["Police", "110"], ["Fire and ambulance", "119"]] },
  FR: { country: "France", numbers: [["All emergencies", "112"], ["Ambulance", "15"], ["Police", "17"], ["Fire", "18"]] },
  DE: { country: "Germany", numbers: [["All emergencies", "112"], ["Police", "110"]] },
  IT: { country: "Italy", numbers: [["All emergencies", "112"]] },
  ES: { country: "Spain", numbers: [["All emergencies", "112"]] },
  NP: { country: "Nepal", numbers: [["Police", "100"], ["Ambulance", "102"], ["Tourist police", "1144"]] },
  LK: { country: "Sri Lanka", numbers: [["Police", "119"], ["Ambulance", "1990"]] },
  MV: { country: "Maldives", numbers: [["Police", "119"], ["Ambulance", "102"]] },
  VN: { country: "Vietnam", numbers: [["Police", "113"], ["Fire", "114"], ["Ambulance", "115"]] },
  AU: { country: "Australia", numbers: [["Police, fire, ambulance", "000"]] },
};

export const GENERIC = { country: null, numbers: [["Emergency (works in many countries)", "112"]] };

const TIPS_IN = [
  "Share your live location and day plan with someone at home.",
  "Prefer prepaid taxis or app-based cabs from airports and stations; note the vehicle number before you get in.",
  "Avoid long highway drives late at night, especially in hills.",
  "Drink sealed bottled or filtered water; eat from busy stalls with high turnover.",
  "Agree auto and taxi fares before you start, or insist on the meter.",
  "Carry some cash for small towns, tolls and temples; ATMs can run out on weekends and festivals.",
  "Keep copies of ID and bookings offline. SafeTrip's offline summary works without internet after you open it once.",
  "Check local weather before hill, beach or river activities; monsoon roads can change fast.",
];
const TIPS_GENERIC = [
  "Share your day plan and live location with someone you trust.",
  "Keep digital and paper copies of your passport and bookings separately from the originals.",
  "Confirm travel insurance covers your activities.",
  "Save your embassy or consulate contact details before you travel.",
  "Use licensed taxis and keep valuables out of sight.",
];

export function emergencyFor(countryCode) {
  const code = String(countryCode || "").toUpperCase();
  const entry = EMERGENCY[code] || GENERIC;
  return {
    countryCode: EMERGENCY[code] ? code : null,
    country: entry.country,
    numbers: entry.numbers.map(([label, number]) => ({ label, number })),
    tips: code === "IN" ? TIPS_IN : TIPS_GENERIC,
    verified: Boolean(EMERGENCY[code]),
  };
}

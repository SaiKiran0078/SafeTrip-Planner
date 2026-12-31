# Changelog

## 3.7.0

- Drive, Cycle and Walk directions with turn-by-turn steps and arrival time; Transit opens in Google Maps.
- In-app navigation with spoken prompts and re-routing.
- Add a stop by search and change the order of stops.
- Right-click or long-press the map for directions, nearby places, save and share.
- Towns no longer appear as places to visit. Version number in the menu; update.bat for Windows.

## 3.6.0

- Real photographs and a Lucide icon set replace the drawn artwork.
- Famous places (temples, forts, hills, beaches, adventure, food streets, markets) on Home and Explore.
- Photo map on Home; Streets, Terrain and Satellite styles on every map; larger search boxes.
- Clear multi-choice sections; Google Maps links for places, selections and routes with stops.
- "Day plan" replaces "itinerary". Edit expenses. Invite links and new invite codes.
- Removing a member changes the invite code. Recent destinations are kept per account.
- Optional HTTPS setup; React Router 7 and Vite 7; map pins named for screen readers.

## 3.5.0

- Map and How to reach are one page with Explore and Directions views. Old /reach links still work.
- Add a found place to the current route, recent destinations, and a copyable route link.
- New logo.
- Original illustrations and line icons for every kind of place, replacing emoji.
- Four nature themes for the whole app: Coastal Morning, Forest Mist, Mountain Dawn and Lotus Pond.

## 3.4.0

- One theme across the whole app: Coastal Morning (sea teal, warm sand, coral).
- The light/dark switch and colour moods were removed.
- Wider, roomier panel on the Map and How to reach pages.

## 3.3.0

- Map and How to reach fill the screen, with a floating panel that can be hidden.
- Clearer pins and name labels on the maps.
- Short, city-first search suggestions.
- Change password (signs out other devices) and delete account.
- Help and Privacy pages.
- Pump houses, substations and similar works no longer appear as places to visit.
- Uploaded files are removed from disk when their trip is deleted.
- Database migration 005 runs automatically when the server starts.

## 3.2.0

- Live location: the map and directions start where you are.
- If the server cannot reach a road service, the browser asks it directly.
- Choose several place types at once, select several places and route through them.
- Shorter "top picks" lists with "Show more". Travel costs sit beside the route.
- New map style, pins and logo. Optional CARTO key for English map labels.

## 3.1.0

- New Map page: search anywhere, then see places to visit, temples, food, stays, fuel, medical help, shopping and police nearby.
- Place search finds temples, villages, sights and shops (Photon), not only towns.
- How to reach: road geometry with other roads, a backup routing server, places along the way, added stops, save as trip.
- Fuel price and mileage can be edited. CO2 estimates were removed.
- More restaurants and places of worship are listed.

## 3.0.0: Aurora redesign

**New**
- Entirely new interface: sidebar workspace, mobile dock, glass surfaces, animated route globe, three colour moods, dark mode.
- Four-step trip builder, trip readiness score, countdown dashboard, trip calendar, wishlist with weather comparison, settings.
- Group board with shared notes and polls (migration `004`, `/trips/:id/board`).
- Calendar (`.ics`) export, trip duplication, pinned trips, quick search, roadside stop finder, carbon estimates when comparing routes.

**Removed**
- The unused `JourneyPlanner` page, which called third-party services from the browser. Its stop finder and booking links now live in "How to reach" and go through the API.

## 2.0.0: Discovery, routing and live workspace

**New**
- Live destination discovery from OpenStreetMap (Overpass), Wikipedia and Wikivoyage: sights, temples, museums, parks, beaches, restaurants, cafés, street food, adventure, treks, nightlife, hotels, shopping and essentials, with photos, cost and distance.
- Explore page: destination guide, traveller tips, forecast and a filterable place map.
- Trip builder rewritten around a server-side planner: geographic day grouping, timed days, meal slots, road-time estimates, itemised INR budget with assumptions, and atomic `POST /trips/from-plan`.
- Per-trip Discover tab, shared Saved ideas, Bookings (with optional expense), Safety (emergency numbers, nearby hospitals), smart Packing suggestions, trip edit dialog, member management UI.
- Itinerary: reorder, move between days, edit, sort by time, optimise route, real road legs per day (OSRM), numbered map with route line.
- Weather: recorded weather for past trips and same-dates-last-year for far-future trips; sunrise, sunset, UV, wind.
- Self-refreshing data everywhere (`useLive`): instant after your own change, polled while visible, refreshed on focus and reconnect.
- Installable PWA with offline trip summary, weather and safety pages; dark mode; mobile bottom navigation.
- Expense CSV export and shareable settlement text.

**Changed**
- Complete visual redesign ("Passport" theme), boarding-pass trip cards, accessible controls, responsive layouts.
- Third-party data is fetched by the server with caching, de-duplication, timeouts, mirror fallback and a descriptive User-Agent.
- nginx: gzip, caching rules, CSP and security headers, forwarded client IPs; API trusts the proxy for rate limiting.
- Migration `003` adds trip preferences, richer itinerary columns, `saved_places` and `bookings`.

**Fixed**
- Dates use the local calendar day (no off-by-one before 05:30 IST).
- Trip date changes are blocked while itinerary stops would fall outside the new range.
- PATCH schemas no longer re-apply creation defaults.

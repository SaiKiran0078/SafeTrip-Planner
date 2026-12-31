# Architecture

SafeTrip is a React single-page app backed by an Express REST API and PostgreSQL, with a file volume for uploaded documents.

## Request flow

```mermaid
flowchart TB
  SPA["React PWA"] --> NG["nginx: static files, security headers, /api proxy"]
  NG --> MW["Helmet, CORS, rate limits, JWT, trip membership"]
  MW --> RT["Routes with Zod validation"]
  RT --> SV["Services"]
  SV --> DB[("PostgreSQL")]
  SV --> EXT["Overpass, Photon, OSRM, Open-Meteo, Wikimedia"]
  RT --> FS[("Uploads")]
```

The browser also loads map tiles, photos and fonts directly, and calls OSRM itself if the server cannot get a route.

## Layers

| Layer | Folder | Responsibility |
|---|---|---|
| Routes | `backend/src/routes` | Validate input, call logic, return JSON |
| Middleware | `backend/src/middleware` | Authentication, trip access, errors |
| Services | `backend/src/services` | Planner, budget, settlement, discovery, routing, weather |
| Database | `backend/src/db` | Knex connection and versioned migrations |

## Data model

```mermaid
erDiagram
  users ||--o{ trips : owns
  users ||--o{ trip_members : joins
  trips ||--o{ trip_members : has
  trips ||--o{ itinerary_items : has
  trips ||--o{ expenses : has
  expenses ||--o{ expense_splits : "divided into"
  trips ||--o{ packing_items : has
  trips ||--o{ documents : has
  trips ||--o{ saved_places : has
  trips ||--o{ bookings : has
  trips ||--o{ trip_notes : has
  trips ||--o{ trip_polls : has
  trip_polls ||--o{ trip_poll_votes : receives
```

## Design decisions

1. **Membership table.** `trip_members` gives each trip many users with clear roles.
2. **Integer money.** Amounts are stored in minor units, so shares always add up to the total.
3. **Debt simplification.** The largest debtor is matched with the largest creditor, giving at most *n − 1* payments.
4. **404 for non-members.** Trip IDs are not confirmed to outsiders.
5. **Injectable services.** `createApp()` accepts replacements for external providers, so tests run offline.
6. **Resilient providers.** External calls have timeouts, caching and fallbacks.
7. **Portable schema.** Migrations run on PostgreSQL and SQLite.

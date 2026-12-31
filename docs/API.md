# API reference

Base URL: `http://localhost:4000/api`, or `http://localhost:8080/api` with Docker.

Send `Authorization: Bearer <token>` with every request except register, login and `/discover/photo`.
Errors return `{ "error": "message" }`, with `details` for validation failures.

## Health

`GET /health` and `GET /ready` are served at the root, without `/api`.

## Auth

| Method | Path | Body |
|---|---|---|
| POST | `/auth/register` | `{ name, email, password }` |
| POST | `/auth/login` | `{ email, password }` |
| GET | `/auth/me` | |
| PUT | `/auth/password` | `{ currentPassword, newPassword }`; older tokens stop working |
| DELETE | `/auth/me` | `{ password }` |

```json
{ "token": "eyJ...", "user": { "id": 1, "name": "Asha Rao", "email": "asha@example.com" } }
```

## Trips

| Method | Path | Notes |
|---|---|---|
| GET | `/trips` | Your trips |
| POST | `/trips` | Create a trip |
| POST | `/trips/from-plan` | Create a trip and its stops in one transaction (`items`, max 250) |
| POST | `/trips/join` | `{ inviteCode }` |
| GET | `/trips/:id` | Details and members |
| PATCH | `/trips/:id` | Owner only |
| DELETE | `/trips/:id` | Owner only |
| POST | `/trips/:id/invite-code` | Owner only; issues a new code |
| POST | `/trips/:id/members` | Owner only; `{ email }` of a registered user |
| DELETE | `/trips/:id/members/:userId` | Owner removes a member, or a member leaves |
| GET | `/trips/:id/summary` | Whole trip in one response |

```json
{ "title": "Goa Getaway", "destination": "Goa, India", "destLat": 15.29, "destLng": 74.12,
  "startDate": "2027-02-01", "endDate": "2027-02-05", "currency": "INR", "budget": 20000 }
```

Optional: `origin`, `originLat`, `originLng`, `travellers`, `travelStyle`, `countryCode`, `interests`.

## Trip resources

All paths below start with `/trips/:id` and require membership.

### Day plan

| Method | Path | Notes |
|---|---|---|
| GET, POST | `/itinerary` | `{ day, title, startTime, notes, lat, lng, category, costEstimate, address, placeRef, durationMin }` |
| PATCH, DELETE | `/itinerary/:itemId` | |
| GET | `/itinerary/route?day=YYYY-MM-DD` | Road legs, distance and geometry |
| PUT | `/itinerary/order` | `{ days: { "2027-02-02": [itemId] } }` |
| POST | `/itinerary/optimise` | `{ day, keepFirst }` |

### Expenses

| Method | Path | Notes |
|---|---|---|
| GET, POST | `/expenses` | `{ description, category, amount, spentOn, paidBy, splitAmong }` |
| PATCH, DELETE | `/expenses/:expenseId` | Payer or owner |

Categories: `transport`, `stay`, `food`, `activities`, `shopping`, `other`. Responses include balances and settlements.

### Packing

| Method | Path | Notes |
|---|---|---|
| GET, POST | `/packing` | `{ label }` |
| GET | `/packing/suggestions` | |
| POST | `/packing/bulk` | `{ items: [{ label, category }] }`, up to 60 |
| PATCH, DELETE | `/packing/:itemId` | `{ checked }` |

### Documents

| Method | Path | Notes |
|---|---|---|
| GET, POST | `/documents` | Multipart field `file`; PDF, PNG, JPEG or TXT, 5 MB |
| GET | `/documents/:docId/download` | |
| DELETE | `/documents/:docId` | Uploader or owner |

### Bookings and saved places

| Method | Path | Notes |
|---|---|---|
| GET, POST | `/bookings` | `kind`: flight, train, bus, stay, activity, other |
| PATCH, DELETE | `/bookings/:id` | Creator or owner |
| GET, POST | `/saved` | `{ name, category, lat, lng, note }` |
| PATCH, DELETE | `/saved/:placeId` | |

### Board

| Method | Path | Body |
|---|---|---|
| GET | `/board` | |
| POST | `/board/notes` | `{ body }` |
| PATCH, DELETE | `/board/notes/:noteId` | `{ pinned, body }` |
| POST | `/board/polls` | `{ question, options }`, 2 to 6 options |
| PUT | `/board/polls/:pollId/vote` | `{ option }` |
| PATCH, DELETE | `/board/polls/:pollId` | `{ closed }` |

### Weather and safety

`GET /weather` returns daily conditions marked `forecast`, `last-year` or `recorded`.
`GET /safety` returns emergency numbers and tips.

## Search, discovery and planning

| Method | Path | Purpose |
|---|---|---|
| GET | `/geocode?q=` | Towns, sights and shops |
| GET | `/geocode/reverse` | Name of a map point |
| GET | `/discover/categories` | Category catalogue |
| GET | `/discover/places?lat&lng` | Nearby places |
| POST | `/discover/along-route` | Places beside a route |
| GET | `/discover/landmarks?lat&lng` | Notable places with photos |
| GET | `/discover/guide?name` | Destination guide |
| GET | `/discover/photo?q=` | Destination photo |
| GET | `/discover/info?wikipedia=` | Short place description |
| GET | `/discover/forecast?lat&lng` | 16-day forecast |
| POST | `/plan/preview` | Day plan and budget without saving |
| POST | `/route` | `{ points }`, 2 to 25 |

## Status codes

`200`, `201`, `204` success · `400` invalid input · `401` not logged in · `403` not allowed · `404` not found · `409` conflict · `415` unsupported file · `429` rate limited · `502` upstream failure.

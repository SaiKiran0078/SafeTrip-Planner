<div align="center">

<img src="assets/banner.svg" alt="SafeTrip" width="100%">

**A collaborative travel planner for discovering places, building day plans and managing a trip as a group.**

![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=111)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-installable-5A0FC8?logo=pwa&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green)

[Features](#-features) · [Screenshots](#-screenshots) · [Quick start](#-quick-start) · [Architecture](#-architecture) · [API](docs/API.md)

</div>

---

## ✨ Features

| | Area | What you can do |
|:-:|---|---|
| 🧭 | **Explore** | Search destinations, read Wikipedia and Wikivoyage guides, check the forecast and filter places by category |
| 🗺️ | **Map and directions** | Drive, cycle and walk routes with turn-by-turn steps, live location and nearby essentials |
| 🪄 | **Trip builder** | Turn chosen places into a timed, routed and budgeted day-by-day plan |
| 📍 | **Day plan** | Reorder stops, move them between days, optimise the route and open it in Google Maps |
| 💸 | **Expenses** | Split equally, see who pays whom and export to CSV |
| 🎒 | **Packing** | Shared checklist with suggestions based on the trip and weather |
| 🎫 | **Bookings** | Record trains, flights, stays and activities with reference numbers |
| 🗳️ | **Group board** | Shared notes and polls |
| 🔒 | **Documents** | Members-only storage for tickets and IDs (PDF, PNG, JPEG, TXT) |
| 🛟 | **Safety** | Emergency numbers by country, tips and nearby hospitals and police |
| 📅 | **Calendar and wishlist** | Month view, `.ics` export and saved destinations |
| 📱 | **Installable app** | Mobile layout, four themes and offline trip summaries |

## 📸 Screenshots

All screenshots show the app running with sample data.

### Dashboard
![Dashboard with trip countdown](docs/screenshots/dashboard.png)

### Trip overview
![Trip overview](docs/screenshots/trip-overview.png)

| 💸 Expenses and settlement | 🗳️ Group board |
|:-:|:-:|
| ![Expenses](docs/screenshots/expenses.png) | ![Group board](docs/screenshots/group-board.png) |
| 🎒 **Packing** | 🎫 **Bookings** |
| ![Packing](docs/screenshots/packing.png) | ![Bookings](docs/screenshots/bookings.png) |
| 🔒 **Documents** | 📅 **Calendar** |
| ![Documents](docs/screenshots/documents.png) | ![Calendar](docs/screenshots/calendar.png) |
| 🪄 **Trip builder** | 🎨 **Themes and settings** |
| ![Trip builder](docs/screenshots/trip-builder.png) | ![Themes](docs/screenshots/themes.png) |

### Day plan and mobile

<p align="center">
  <img src="docs/screenshots/day-plan.png" alt="Day plan with timed stops" width="44%">
  <img src="docs/screenshots/mobile-dashboard.png" alt="Mobile dashboard" width="24%">
  <img src="docs/screenshots/mobile-trip.png" alt="Mobile trip view" width="24%">
</p>

## 🧱 Tech stack

| Layer | Technology |
|---|---|
| 🎨 Frontend | React 18, Vite 7, React Router 7, Axios, Leaflet, Lucide icons, hand-written CSS |
| ⚙️ Backend | Node.js 22, Express 4, Zod 4, Knex |
| 🗄️ Database | PostgreSQL 16 (in-memory SQLite for tests) |
| 🔐 Security | bcrypt, JWT, Helmet, CORS allow-list, rate limiting, nginx security headers |
| 🚀 Delivery | Docker Compose, nginx, Caddy (HTTPS), GitHub Actions |

## 🏗️ Architecture

```mermaid
flowchart LR
  B["🌐 React PWA"] -->|/api| N["🚪 nginx"] --> A["⚙️ Express API"] --> D[("🗄️ PostgreSQL")]
  A --> U[("📁 Uploads")]
  A --> P["🛰️ Open data services"]
```

More detail, including the data model, is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## 🌍 Data sources

No API keys are required.

| Data | Source |
|---|---|
| Places and essentials | OpenStreetMap through Overpass |
| Search | Photon and Open-Meteo geocoding |
| Guides and photos | Wikipedia, Wikimedia Commons, Wikivoyage |
| Weather | Open-Meteo |
| Road routes | OSRM |
| Map tiles | OpenStreetMap, OpenTopoMap, Esri (optional CARTO key) |

## 🚀 Quick start

You need Docker Engine with Compose v2.

```bash
cp .env.example .env     # set POSTGRES_PASSWORD and JWT_SECRET (openssl rand -hex 32)
docker compose up --build
```

Open **http://localhost:8080**. Database migrations run automatically.

To update an existing installation, copy your `.env` into the new folder and run `docker compose up -d --build --force-recreate`, or double-click `scripts/update.bat` on Windows.

> [!WARNING]
> `docker compose down -v` permanently deletes the database and uploaded documents.

### 💻 Local development

Requires Node.js 22 (see `.nvmrc`).

```bash
# Database: any PostgreSQL 16 with a safetrip user and database
cd backend
cp .env.example .env
npm install
npm run migrate && npm run dev      # http://localhost:4000

# Web app, in a second terminal
cd frontend
npm install
npm run dev                         # http://localhost:5173
```

### 🔐 HTTPS

Browsers only allow live location and app installation on `localhost` or HTTPS. For a server with a domain name, follow the steps at the top of [`docker-compose.https.yml`](docker-compose.https.yml).

## ⚙️ Configuration

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Token signing key, 32 characters or more in production |
| `JWT_EXPIRES_IN` | Session length (default `7d`) |
| `CORS_ORIGIN` | Allowed browser origins, comma separated |
| `UPLOAD_DIR`, `MAX_UPLOAD_MB` | Document storage and size limit |
| `APP_USER_AGENT` | Identifies your deployment to Wikimedia and Overpass |
| `OVERPASS_URLS`, `PHOTON_URL`, `OSRM_URL`, `OSRM_FALLBACK_URL` | Data service endpoints |
| `TRUST_PROXY` | Number of reverse proxies in front of the API |

## ✅ Testing

```bash
cd backend && npm run check       # syntax check and 86 unit and API tests
cd frontend && npm run build      # production build
```

## 📂 Project structure

```text
safetrip/
├── .github/               CI workflow and templates
├── assets/                README banner
├── backend/
│   ├── src/
│   │   ├── config/        Environment settings
│   │   ├── data/          Place categories, emergency numbers
│   │   ├── db/            Knex connection and migrations
│   │   ├── middleware/    Authentication and error handling
│   │   ├── routes/        HTTP endpoints
│   │   ├── services/      Business logic and data providers
│   │   └── utils/         Shared helpers
│   └── tests/             Unit and API tests
├── frontend/
│   ├── public/            Icons, manifest, service worker
│   └── src/               api, components, context, hooks, lib, pages, styles
├── docs/                  API, architecture, screenshots
├── scripts/               Windows update script
└── docker-compose.yml
```

## 📌 Limitations

- Prices and budgets are estimates, calibrated for India. There are no live fares or in-app bookings.
- Open map data can be sparse in small towns.
- The default map, search and routing services are shared public servers. Use your own or a paid provider for heavy traffic.
- Expenses are split equally. Password reset by email is not available.
- Before a public launch, add the operator's contact details to the Privacy page and set up backups.

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## 📄 License

[MIT](LICENSE)

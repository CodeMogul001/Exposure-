
# EXPOSURE

**Crowd-positioning and risk intelligence for crypto and market traders.**

EXPOSURE turns live trader activity from the [Centaur Trading Intelligence API (v2)](https://api.centaur.io/v2) into a single dashboard. It shows where tracked traders are positioned, which assets and sectors are getting crowded, how exposure is shifting over time, and which risks matter most. An optional Gemini-powered layer explains each risk finding in plain language, grounded in the data on screen.

Live demo: https://exposure-weld.vercel.app/

---

## Table of contents

- [Features](#features)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Scripts](#scripts)
- [API reference](#api-reference)
- [Data modes and honesty rules](#data-modes-and-honesty-rules)
- [Deploying to Vercel](#deploying-to-vercel)
- [Troubleshooting](#troubleshooting)
- [Roadmap ideas](#roadmap-ideas)
- [Contributing](#contributing)

---

## Features

**Dashboard views**

| View | What it shows |
| --- | --- |
| **Overview** | Headline exposure metrics, top assets, top traders, sector breakdown and recent events for the selected timeframe |
| **Exposure Graph** | Force-directed network (d3-force) linking traders to the assets they hold, with drill-down into any trader |
| **Crowding Detector** | Assets where many traders are positioned the same way, with directional crowding alerts |
| **Exposure Shifts** | Timeline of opens, closes and reversals, filterable by asset or trader |
| **Risk Intelligence** | Findings across six categories, each with an optional AI explanation |
| **Traders** | Per-trader profiles: positions, win rate, average ROI, Sharpe ratio and trade counts |
| **Settings** | Connection status, last successful sync, cache TTL, rate-limit info and the demo-preview toggle |

**Platform features**

- **Timeframes:** 1H, 4H, 24H, 7D and 30D.
- **Global search** (`Cmd/Ctrl + K`) across assets, traders, sectors and events.
- **Detail inspector drawer:** a slide-over panel for any asset, trader, sector or event.
- **Auto-refresh every 30 seconds.** Polling pauses when the tab is hidden or the user has been idle for 5 minutes.
- **Manual "Retry Live Sync"** that clears the server cache and refetches.
- **Stale-data protection:** if a live sync fails, the last good snapshot is kept and clearly labelled `STALE`.
- **Explicit demo preview:** a synthetic dataset you opt into. It is never silently substituted for live data.

**Risk categories**

Concentration Risk, Directional Crowding, Shared Market Exposure, Trader Dependency, Position Reversal and Sector Exposure.

---

## How it works

```
Browser (React + Vite)
        │  fetch /api/*
        ▼
API layer
  ├─ Vercel serverless functions  (api/**/*.ts)   ← production
  └─ Express server               (server.ts)     ← local dev / self-hosting
        │  both call the same shared logic
        ▼
server/apiHandler.ts
  ├─ centaurService.ts     fetch, paginate, retry, cache (25s TTL)
  ├─ normalizer.ts         map raw Centaur payloads to internal types
  ├─ analyticsEngine.ts    build the ExposureSnapshot (metrics, crowding, risks)
  ├─ demoDataset.ts        synthetic data for explicit demo preview
  └─ geminiRiskService.ts  grounded AI risk explanations
```

1. The frontend requests `/api/exposure/overview?timeframe=24H&demo=0`.
2. The handler asks `centaurService` for a bundle: events, positions, open positions, feed, trader stats, plus the trader and asset catalogs.
3. The bundle is normalised and passed through the analytics engine to produce one `ExposureSnapshot`, which the UI renders.
4. Every snapshot carries an `apiStatus` object (mode, connection state, last updated, notice) that drives the status banners.

Because the Express server and the Vercel functions share `server/apiHandler.ts`, behaviour is identical in both environments.

---

## Tech stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, d3-force, lucide-react
- **Backend:** Node.js with Express (local), Vercel Serverless Functions (production)
- **AI:** Google Gemini via `@google/genai`
- **Data source:** Centaur Trading Intelligence API v2
- **Tooling:** tsx, esbuild, Bun lockfile (`bun.lock`), `tsc --noEmit` for type checking

---

## Project structure

```
.
├── api/                        Vercel serverless functions
│   ├── health.ts               GET  /api/health
│   ├── exposure/
│   │   ├── overview.ts         GET  /api/exposure/overview
│   │   ├── refresh.ts          POST /api/exposure/refresh
│   │   └── search.ts           GET  /api/exposure/search
│   └── risk/
│       └── explain.ts          POST /api/risk/explain
├── server/                     Shared backend logic
│   ├── apiHandler.ts           Request-level logic used by Express and Vercel
│   ├── centaurService.ts       Centaur API client (retry, pagination, cache)
│   ├── normalizer.ts           Raw payload → internal types
│   ├── analyticsEngine.ts      Snapshot, crowding and risk computation
│   ├── demoDataset.ts          Synthetic demo data
│   └── geminiRiskService.ts    Gemini risk explanations
├── src/
│   ├── App.tsx                 App shell, data loading, polling, banners
│   ├── components/             Sidebar, TopBar, search modal, inspector drawer
│   ├── views/                  Overview, Graph, Crowding, Shifts, Risk, Traders, Settings
│   ├── types/                  Shared TypeScript types (ExposureSnapshot, etc.)
│   └── utils/                  Formatters, fetchJsonWithRetry
├── server.ts                   Express server for local dev and self-hosting
├── vercel.json                 SPA rewrite that excludes /api
├── vite.config.ts
├── .env.example
└── package.json
```

---

## Getting started

### Prerequisites

- Node.js 20 or newer (or Bun)
- A Centaur API key, for live data
- A Gemini API key, for AI risk explanations (optional)

### Install and run

```bash
git clone https://github.com/CodeMogul001/Exposure-.git
cd Exposure-

# install dependencies
npm install        # or: bun install

# configure environment
cp .env.example .env
# then edit .env and add your keys

# start the dev server (Express + Vite middleware)
npm run dev
```

The app is served at **http://localhost:3000**. Set `PORT` to change it.

With no Centaur key configured, the dashboard shows an honest **Disconnected** state. Use **Preview Demo Dataset** in the banner or in Settings to explore the UI with synthetic data.

### Production build

```bash
npm run build      # outputs to dist/
NODE_ENV=production npm start
```

In production mode, `server.ts` serves `dist/` and falls back to `index.html` for client-side routes.

---

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `CENTAUR_API_KEY` | For live data | Sent as the `x-api-key` header, server-side only. Never exposed to the browser. |
| `CENTAUR_API_BASE_URL` | No | Defaults to `https://api.centaur.io/v2`. The value is normalised so it always ends in `/v2`. |
| `GEMINI_API_KEY` | For AI explanations | Used by `/api/risk/explain`. Without it, that endpoint returns 503. |
| `PORT` | No | Local server port. Defaults to `3000`. |
| `NODE_ENV` | No | Set to `production` to serve the built `dist/` instead of the Vite dev server. |
| `APP_URL` | No | Public URL of the deployment. Only used by hosted platforms. |

> **Security:** never commit real keys. `.env` is git-ignored, and `.env.example` should only ever contain placeholders. On Vercel, set variables in **Project → Settings → Environment Variables**.

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Express server with Vite middleware (hot reload) |
| `npm run build` | Production build of the frontend into `dist/` |
| `npm start` | Run `server.ts` (use with `NODE_ENV=production` after building) |
| `npm run preview` | Preview the Vite build without the API |
| `npm run lint` | Type-check with `tsc --noEmit` |
| `npm run clean` | Remove `dist/` and `server.js` |

---

## API reference

All endpoints return JSON. Errors use `{ "error": "message" }`.

### `GET /api/health`

Quick configuration check.

```json
{
  "ok": true,
  "centaurConfigured": true,
  "centaurBaseUrl": "https://api.centaur.io/v2",
  "geminiConfigured": true
}
```

### `GET /api/exposure/overview`

Returns the full `ExposureSnapshot`.

| Query param | Values | Default |
| --- | --- | --- |
| `timeframe` | `1H`, `4H`, `24H`, `7D`, `30D` | `24H` |
| `demo` | `1` or `0` | `0` |
| `refresh` | `1` or `0` | `0` |

### `POST /api/exposure/refresh`

Clears the server cache and rebuilds the snapshot.

```json
{ "timeframe": "24H", "demo": false }
```

### `GET /api/exposure/search`

Searches assets, traders, sectors and events (up to 8 assets, 8 traders, 6 sectors and 8 events).

| Query param | Description |
| --- | --- |
| `q` | Search text (case-insensitive) |
| `timeframe` | As above |
| `demo` | As above |

### `POST /api/risk/explain`

Generates a Gemini explanation grounded in the current snapshot.

```json
{
  "timeframe": "24H",
  "demo": false,
  "category": "Directional Crowding",
  "focusAsset": "BTC",
  "focusTrader": "example_handle",
  "findingId": "optional-id"
}
```

Responses: `200` with the explanation, `503` if the feed is disconnected or Gemini isn't configured, `500` on other errors.

---

## Data modes and honesty rules

EXPOSURE never shows fabricated numbers as if they were live. Every snapshot has an `apiStatus.mode`:

| Mode | Meaning | UI |
| --- | --- | --- |
| `live_centaur` | Fresh data from Centaur | Normal dashboard, `CONNECTED` |
| `stale_centaur` | The latest sync failed; the last good snapshot is shown | Amber **STALE DATA** banner with the last sync time |
| `disconnected` | No key configured, or the first sync failed with nothing cached | Red banner and empty data, with a retry button |
| `demo_preview` | Synthetic dataset, enabled explicitly by the user | Amber **DEMO PREVIEW** banner |

**Reliability details**

- 25-second server cache per timeframe, with in-flight request de-duplication.
- Retries with backoff for network errors and 5xx responses.
- `429` handling that respects `Retry-After` and enters a cooldown.
- Per-request timeout of 10 seconds.
- Trader and asset catalogs are cached for 10 minutes.
- On Vercel, caches live in each function instance's memory and are not shared between instances.

---

## Deploying to Vercel

1. Import the repo in Vercel. The framework preset should be **Vite** (build command `vite build`, output directory `dist`).
2. Add `CENTAUR_API_KEY` and `GEMINI_API_KEY` under **Settings → Environment Variables** for Production (and Preview if wanted).
3. Deploy. Files in `api/` are built automatically as serverless functions.
4. Verify by opening `/api/health`, which should return `{"ok": true, ...}`.

`vercel.json` rewrites every non-API path to `index.html` so client-side routing works, while leaving `/api/*` alone:

```json
{
  "rewrites": [{ "source": "/((?!api/).*)", "destination": "/index.html" }]
}
```

Environment variable changes only apply to new deployments, so redeploy after changing them.

---

## Troubleshooting

**"Unable to Load Exposure Snapshot: Unexpected non-JSON response from API (HTTP 404)"**
The API routes aren't being served. Check that the production deployment is built from the commit containing `api/` and `vercel.json`, that the **Functions** tab lists the `api/*` routes, and that `/api/health` returns JSON. If the build log shows TypeScript or import errors, check the `.ts` import extensions in `api/` and `server/`.

**Dashboard shows "Centaur Live Feed Disconnected"**
`CENTAUR_API_KEY` is missing, invalid or rate-limited. Check `/api/health`, confirm the key name and environment, and redeploy after changing it.

**"STALE DATA" banner**
The last sync failed and the dashboard is showing the previous good snapshot. Use **Retry Live Sync**, and check for auth or rate-limit errors in the banner text.

**AI explanations return 503**
Either `GEMINI_API_KEY` is missing or still set to the placeholder, or the feed is disconnected. Explanations are only generated from real, connected data.

**Port already in use locally**
Run with a different port: `PORT=3001 npm run dev`.

---

## Roadmap ideas

- Persistent cache (Redis or Vercel KV) so snapshots are shared across serverless instances
- Alerting (email, Telegram or Discord) on new crowding or reversal findings
- Historical snapshots and exposure-over-time charts
- Watchlists and saved views
- CSV and JSON export

---

## Contributing

1. Fork the repo and create a branch: `git checkout -b feature/your-change`
2. Run `npm run lint` before committing
3. Keep secrets out of commits and use `.env.example` placeholders
4. Open a pull request describing the change and how you tested it

---

## Disclaimer

EXPOSURE is an analytics tool for informational purposes only. It is not financial advice, and nothing it displays is a recommendation to buy or sell any asset. Data accuracy depends on the upstream Centaur API.
`````

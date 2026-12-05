# SolarIQ

SolarIQ is a physics-based solar energy forecasting web application. It provides a no-login interactive demo calculator (`/demo`), secure account authentication, a three-step installation setup wizard (`/onboarding`), an enterprise monitoring dashboard (`/dashboard`), forecast analytics (`/analytics`), rule-based planning insights (`/insights`), auditable forecast history (`/forecasts`), and account/installation settings (`/settings`).

> **Public Demo Release Note:** The public frontend deployment serves the landing page (`/`) and browser-only solar calculator (`/demo`) without backend connectivity. Account registration, login, and forecast persistence require deploying the Express + MySQL backend (`server/`).

## Architecture & Technology Stack

- **Frontend (`client/`)**: React 19, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Axios, Zod, Lucide React, and Recharts (lazy-loaded on authenticated routes).
- **Backend (`server/`)**: Express 5 (JavaScript ESM), Sequelize, MySQL (`mysql2`), JWT authentication (`jsonwebtoken`), `bcrypt` password hashing, Helmet, CORS, rate limiting, and OpenWeatherMap integration.
- **Deployment (`deployment/`)**: Backend-only production `Dockerfile`, `.dockerignore`, and `vercel.json` at the workspace root for same-origin `/api` reverse proxying and SPA routing.

## Key Features

- **Public Demo Calculator (`/demo`)**: Runs entirely in the browser with no backend, database, or weather API requests. Computes system capacity (`kWp`), daily irradiation (`kWh/m²`), daily/30-day energy (`kWh`), and avoided electricity cost (`INR`).
- **Authentication & Data Isolation**:
  - Short-lived access tokens (`15m` default) stored in JavaScript memory only.
  - Refresh tokens (`7d` default) signed with a distinct `JWT_REFRESH_SECRET` and unique `jti`, stored as SHA-256 hashes in MySQL, issued via `HttpOnly` `SameSite=Lax` cookies, and rotated atomically (compare-and-swap) on `/api/auth/refresh`.
  - **Single active session policy**: signing in or rotating a session replaces the user's stored `refresh_token_hash`, revoking prior refresh tokens. Changing your password requires your current password and revokes the stored refresh token.
  - Browser auth mutation routes (`register`, `login`, `refresh`, `logout`) enforce approved `Origin` headers (`CLIENT_ORIGIN`) and `application/json` content type.
  - All locations, panels, forecasts, and dashboard queries are scoped to the authenticated user's ID.
- **Physics Engine (`physics-poa-solar-day-v2`)**: Integrates clear-sky direct + diffuse plane-of-array (POA) irradiance over 24 hours in 15-minute local solar-time midpoints using latitude, declination, tilt, and azimuth, applies cloud attenuation once, applies a NOCT-based cell temperature factor (`gamma = -0.004/°C`), and scales nameplate `capacityKw` without double-counting module efficiency.
- **Weather & Date Semantics**:
  - Today's local date (resolved via the location's IANA timezone) uses the OpenWeatherMap current weather snapshot cached per location for `WEATHER_SNAPSHOT_TTL_MINUTES` (20 minutes default), invalidated immediately on coordinate/timezone updates.
  - Future dates within the OpenWeatherMap 5-day/3-hour forecast window (`/data/2.5/forecast`) use date-specific forecast slots grouped in the location's local timezone—current weather is never reused for future dates.
  - Past dates and dates beyond the 5-day provider window are rejected (`400`).
## Public Demo Release & Scope Limitations

- **Frontend-only public preview**: The public Vercel deployment runs with `VITE_PUBLIC_DEMO_MODE=true`. The landing page (`/`) and browser-only solar calculator (`/demo`) are fully active without backend connectivity; account sign-in, registration, and saved forecast persistence are temporarily disabled on the public preview until the Express API and MySQL backend are deployed.
- **No ML or physical telemetry**: SolarIQ does not use Python, Flask, trained machine learning models, or physical inverter/meter telemetry. Any optional 30-day simulated outlook shown on `/analytics` is deterministic and explicitly badged as simulated.

## Local Setup

1. Install Node.js 20+ (verified on Node v24.14.0) and MySQL 8+.
2. Copy `client/.env.example` to `client/.env` and `server/.env.example` to `server/.env`.
3. Create two separate MySQL schemas:
   - Development schema (e.g. `solariq`)
   - Isolated test schema ending in `_test` (e.g. `solariq_test`)
4. Configure `server/.env` with your MySQL credentials, distinct 32+ character `JWT_SECRET` and `JWT_REFRESH_SECRET` values, `WEATHER_API_KEY`, and `CLIENT_ORIGIN=http://localhost:5173`.
5. From `solar-forecasting/`, run:
   ```bash
   npm ci
   npm run db:migrate
   npm run dev
   ```

The client runs on `http://localhost:5173`; the API runs on `http://localhost:5000`. `GET /api/health` verifies API and MySQL connectivity.

## Quality & Testing Commands

- `npm run lint`: ESLint across client (`typescript-eslint`) and server.
- `npm run test`: Unit tests for server physics, weather caching, token utilities, DB isolation guard, and Express app security/CORS/CSRF middleware, plus client demo calculation and simulated analytics tests.
- `npm run build`: TypeScript project check (`tsc -b`) and Vite production build (`client/dist`).
- `npm run test:integration`: Isolated MySQL integration tests (requires `NODE_ENV=test` and `TEST_DB_HOST`, `TEST_DB_NAME` ending in `_test`, `TEST_DB_USER`, `TEST_DB_PASSWORD`; fails fast if unconfigured and never touches the development database).

## Deployment

See [deployment/README.md](deployment/README.md) for the Vercel (frontend + `/api` rewrite) + Railway/Docker (Express backend) + managed MySQL deployment instructions.

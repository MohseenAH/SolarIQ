# SolarIQ Deployment Guide

## Recommended Production Topology (First-Party `/api` Proxy)

1. **Frontend (Vercel)**
   - Root directory: workspace root (`solar-forecasting/`).
   - Install command: `npm ci`
   - Build command: `npm run build`
   - Output directory: `client/dist`
   - Environment variable: `VITE_API_BASE_URL=` (empty string so browser calls relative `/api/...` on the same origin).
   - Edit `vercel.json` before deploying: replace `https://REPLACE_WITH_API_ORIGIN` with your deployed Express API origin (keeping `/api/:path*` **before** the SPA `/(.*) -> /index.html` fallback).

2. **Backend API (Railway / Docker)**
   - Build context: workspace root (`solar-forecasting/`) using `deployment/Dockerfile`.
   - The image installs production dependencies (including `sequelize-cli`) via `npm ci --omit=dev --workspace=server --include-workspace-root`.
   - Start command: `node server/src/server.js` (listens on injected `PORT`).
   - Release / pre-start migration command (run once per release, not on every boot):
     `npm run db:migrate`
   - Healthcheck path: `/api/health` (returns HTTP `200` when MySQL is reachable and `503` if database connectivity fails).

3. **Required Server Environment Variables**
   - `NODE_ENV=production`
   - `PORT=5000` (or platform-injected port)
   - `TRUST_PROXY_HOPS=1` (or actual hop count between edge proxy and Express; never wildcard trust)
   - `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_DIALECT=mysql`
   - `DB_SSL=true` and `DB_SSL_REJECT_UNAUTHORIZED=true` when managed MySQL requires TLS
   - `JWT_SECRET` and `JWT_REFRESH_SECRET` (distinct random strings, each >= 32 characters)
   - `JWT_EXPIRES_IN=15m`, `JWT_REFRESH_EXPIRES_IN=7d`
   - `WEATHER_API_KEY` (OpenWeatherMap API key, server-only)
   - `WEATHER_SNAPSHOT_TTL_MINUTES=20`
   - `CLIENT_ORIGIN` (comma-separated exact allowed browser origins, e.g. `https://app.example.com`)

4. **Browser Cookie & CSRF Model**
   - When served behind the Vercel `/api` rewrite, refresh cookies are host-only, `HttpOnly`, `Secure`, `SameSite=Lax`, scoped to `/api/auth`, avoiding third-party cookie blocking.
   - Browser auth mutation routes (`register`, `login`, `refresh`, `logout`) enforce an approved `Origin` header matching `CLIENT_ORIGIN` and `Content-Type: application/json`.
   - All `/api` responses set `Cache-Control: no-store`.

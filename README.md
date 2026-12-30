# VINTORA

Global multi-market luxury commerce platform built with **React 19 + TypeScript + Vite + Tailwind CSS v4** (responsive desktop & mobile-first web application) and an **Express + Drizzle ORM + PostgreSQL** backend compatible with both persistent Node.js hosting (Cloud Run, Render, Railway, Docker) and **Vercel Serverless Functions** (`api/index.ts`).

> **Note on mobile:** There is no separate native `mobile/` codebase in this repository; VINTORA is shipped as a responsive web application tailored for desktop, tablet, and mobile viewports.

## Project Structure

```text
VINTORA/
├── api/
│   └── index.ts                  # Vercel Serverless Function entrypoint exporting Express app
├── public/
│   └── assets/bank-logos/        # 71 verified local official bank & payment SVG/PNG logos
├── scripts/
│   ├── verify-env.ts             # Env validation, placeholder, DB, Gemini & API checks
│   ├── verify-health.ts          # Health, auth guards, fail-closed webhooks & asset audit
│   ├── verify-auth-api.ts        # End-to-end registration/login/session/CSRF QA suite
│   ├── verify-bank-logos.ts      # Worldwide bank logo registry & file integrity audit
│   └── fetch-bank-logos.mjs      # Utility used to download authorized public bank marks
├── src/
│   ├── assets/                   # Product, editorial, Fresh & Food imagery
│   ├── components/               # UI views, cards, checkout, wallet, animations, wordmark
│   ├── data/                     # Bank logo asset manifest
│   ├── db/                       # Drizzle schema, PostgreSQL pool, queries & seeders
│   ├── lib/                      # Centralized env, apiClient, authCrypto, gemini, registries
│   ├── middleware/               # Auth middleware (cookie + Bearer + Firebase verification)
│   ├── routes/                   # auth, location, paymentExtensions, cards, superApp routers
│   ├── App.tsx                   # Main responsive storefront & dashboards
│   ├── index.css                 # Tailwind v4 design tokens & typography
│   └── types.ts                  # Shared TypeScript definitions
├── server.ts                     # Express API server (persistent HTTP + serverless export)
├── vercel.json                   # Vercel SPA + /api/* serverless routing configuration
├── Dockerfile                    # Multi-stage production container (non-root, healthcheck)
├── render.yaml                   # Render managed hosting blueprint
├── railway.json                  # Railway deployment & restart policy
├── .github/workflows/ci.yml      # GitHub Actions CI (lint, bank-logo audit, build)
├── .env.example                  # Safe placeholder template (no secrets)
└── package.json
```

## Quick Start (Local Development)

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure local environment**
   ```bash
   cp .env.example .env
   ```
   Fill in your PostgreSQL connection (`SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`) and `GEMINI_API_KEY`. Leave optional payment, shipping, and email keys blank until you activate those providers. Never commit `.env`.

3. **Run database schema & start dev server**
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   npm run dev
   ```
   The full-stack server runs on `http://localhost:3000`.

## Build & Verification Commands

```bash
npm run lint                       # TypeScript check (tsc --noEmit)
npm run build                      # Production Vite build into dist/
npm start                          # Start production server (persistent hosts)
npx tsx scripts/verify-env.ts      # Env, placeholder, DB, Gemini & API checks
npx tsx scripts/verify-health.ts   # Auth guards, webhooks, catalog & image integrity
npx tsx scripts/verify-auth-api.ts # Auth lifecycle & CSRF verification (cleans QA user)
npx tsx scripts/verify-bank-logos.ts
```

## Deploying to Vercel

1. Connect `https://github.com/Owais180406/Vintora.git` to Vercel (framework preset: **Vite**, output directory: `dist`).
2. `vercel.json` routes `/api/*` and `/.well-known/apple-developer-merchantid-domain-association` to `api/index.ts`.
3. Configure **Environment Variables** in Vercel (`Production`, `Preview`, `Development`):
   - **Required**: `GEMINI_API_KEY`, `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD` (use an **external TCP PostgreSQL host**, e.g. Neon, Supabase, Render, or Railway, with `PG_SSL=require` — AI Studio's Cloud SQL Unix socket path does not exist on Vercel).
   - **Recommended**: `APP_URL` (your live HTTPS domain, no trailing slash).
   - **Same-origin Vercel deploy**: Leave `VITE_API_BASE_URL` **blank**.
   - **Split-origin deploy** (Vercel frontend + Cloud Run / Render / Railway backend): Set `VITE_API_BASE_URL` to your HTTPS backend origin (no trailing `/api` or `/`) and set `ALLOWED_ORIGINS` on the backend to your exact frontend origin(s).
   - **Optional**: Payment, Google Pay, Apple Pay, crypto, email (`RESEND_API_KEY`, `EMAIL_FROM`), Firebase Admin, and Google Maps credentials.
4. For a **fresh empty PostgreSQL database** on Vercel, run the idempotent seeders once via CLI:
   ```bash
   npx tsx -e "import { ensureGlobalMarketsSeeded } from './src/db/seedGlobalMarkets.ts'; import { ensureSuperAppSeeded } from './src/db/seedSuperApp.ts'; ensureGlobalMarketsSeeded().then(ensureSuperAppSeeded).then(() => process.exit(0));"
   ```
5. Verify live probes:
   - `GET /api/health`
   - `GET /api/health/ready`
   - `GET /api/health/live`

## Persistent Container Hosting (Alternative)

To run a persistent Express server with zero serverless cold starts, use:
- **Cloud Run / Docker**: Build and deploy `Dockerfile` (exposes `PORT=3000`, native `/api/health/ready` healthcheck).
- **Render**: Deploy via `render.yaml`.
- **Railway**: Deploy via `railway.json` (auto-restart capped at 5 retries).

## Important Integration Notes

- **AI Assistant Routes**: VINTORA's Gemini-backed concierge routes are `POST /api/ai/assistant`, `GET/DELETE /api/ai/assistant/history`, and `POST /api/ai/seller-assist` (there is no `/api/chat` route).
- **Payment, Shipping & Email**: All optional providers fail closed safely when keys are unset. `DHL_API_KEY`, `TCS_API_KEY`, and `BITPAY_WEBHOOK_SECRET` are reserved configuration keys in `src/lib/env.ts` whose live carrier/webhook handlers are not yet wired.
- **Security**: Never commit `.env` files, private certificates, or live keys, and never place private secrets in `VITE_*` variables.

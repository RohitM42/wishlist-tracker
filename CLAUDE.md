# Wishlist Tracker — project memory

Personal price tracker for UK retailers. Paste a product URL; the app scrapes the price
every 6 hours, builds price history, and sends Telegram/Discord alerts on all-time lows,
target hits, big drops, and stock changes. Runs 100% on free tiers.

## Stack

- **Next.js 15** (App Router, TypeScript) — deployed on Vercel free tier
- **Drizzle ORM + @libsql/client** — Turso (free) in prod, local SQLite file (`./data/local.db`) in dev
- **Tailwind CSS v3** — dark "night ledger" theme (ink blues, mint accent, Fraunces/Schibsted Grotesk/Spline Sans Mono)
- **cheerio** for HTML parsing
- Scheduling: **GitHub Actions** every 6h (`.github/workflows/price-check.yml`) + Vercel daily cron backup (`vercel.json`)

## Key design decisions

- **No migration step**: tables are auto-created at runtime (`lib/db/index.ts` `dbReady()` runs
  `CREATE TABLE IF NOT EXISTS`). Call `await dbReady()` before any db use.
- **Data model**: `products` (the thing you want) → many `listings` (same product at different
  retailers, enables cross-seller comparison) → many `price_points` (history). Plus
  `notifications` (alert log) and `settings` (KV: learned telegram chat id, digest bookkeeping).
- **Scraping** (`lib/scrape/`): direct fetch with browser headers → ScraperAPI fallback (free
  ~1k credits/mo) when blocked. Amazon/Currys/Very are proxy-first. Parse order:
  site-specific (Amazon selectors) → JSON-LD schema.org Product → OG/meta tags → embedded-JSON regex.
- **Marketplaces blocked** by design (eBay, Temu, etc. — `lib/retailers.ts`). Unknown domains
  allowed but badged "unverified".
- **Auth**: single password (`APP_PASSWORD`), HMAC-ish session cookie via Web Crypto
  (`lib/auth.ts` + `middleware.ts`). Auth disabled when APP_PASSWORD unset (local dev).
  Public paths: /login, /api/auth/login, /api/cron, /api/telegram.
- **Alerts** (`lib/check.ts`): all-time low, target crossed downward, drop ≥ per-item %,
  back-in-stock/out-of-stock transitions, tracking broken (5 consecutive failures), Sunday
  weekly digest. One combined message per listing per check. Price points recorded on change
  or 20h heartbeat.
- **Telegram bot** (`/api/telegram` webhook): send a URL to track it, /list, /help. Learns the
  chat id from first message; ignores strangers once bound. Secured via
  `X-Telegram-Bot-Api-Secret-Token` header (TELEGRAM_WEBHOOK_SECRET).
- **Schema migrations**: new columns go in both the `CREATE TABLE` DDL *and* the
  `MIGRATIONS` array in `lib/db/index.ts` (ALTER TABLE, "duplicate column" errors swallowed).
- **Retailer discovery** (`lib/discover.ts` + `/api/products/[id]/discover`): Google
  Programmable Search (GOOGLE_CSE_KEY/GOOGLE_CSE_ID, free 100/day) finds the product at
  other *trusted* retailers; user confirms each candidate — never auto-added.
- **Known past low** (`products.known_low_price`): user-noted pre-tracking low; referenced
  in lowest_ever alert copy and shown as a stat box.

## Commands

- `npm run dev` — local dev (uses ./data/local.db, auth off if no APP_PASSWORD)
- `npm run build` — production build
- `npm run smoke:scrape [-- <url>]` — test the scraper against real pages, no server needed
- `npm run db:studio` — browse the database (optional; drizzle-kit)

## File map

- `lib/db/` schema + client · `lib/scrape/` fetch + parsers · `lib/check.ts` check engine
- `lib/notify/` telegram/discord senders · `lib/stats.ts` price stats/deal score (pure, client-safe)
- `lib/serialize.ts` API view models (ProductView/ListingView) · `lib/retailers.ts` trusted registry
- `app/api/*` REST routes · `app/page.tsx` dashboard · `app/product/[id]` detail+chart
- `app/alerts` alert history · `app/settings` config health · `components/` UI
- `SETUP.md` = user's step-by-step external setup · `IMPROVEMENTS.md` = extension log

## Progress log

- 2026-07-04: Initial one-shot build — full stack scaffolded, scraper (JSON-LD + Amazon +
  meta + fallbacks), check engine with 7 alert kinds, Telegram bot webhook, dashboard/detail/
  alerts/settings/login UI, custom SVG charts, exports, GH Actions cron, docs.
- 2026-07-04: Improvements round (all IMPROVEMENTS.md items implemented) — email alerts via
  Resend (`lib/notify/email.ts`), bulk URL add (paste many links in AddForm), chart range
  selector (30d/90d/1y/all), Telegram /best (deal-score ranking) + /check commands, failure
  backoff (10+ consecutive failures → retry once/day), purchased recap ("saved vs highest")
  on dashboard, email rows on settings/status. Verified: `tsc --noEmit` clean, E2E local test
  (John Lewis product tracked, cron check, CSV export), production build passes.
- 2026-07-05: User-requested round — (1) known past low: `known_low_price` column (first
  runtime ALTER TABLE migration), PATCH support, edit field + stat box, lowest_ever alerts
  compare against it; (2) retailer discovery: `lib/discover.ts` (Google CSE, trusted-registry
  filter, one candidate per retailer), GET `/api/products/[id]/discover`, find/track UI on
  product detail, settings health row, GOOGLE_CSE_* env vars documented in SETUP.md.

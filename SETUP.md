# SETUP.md — everything YOU need to do

The code is done. These are the only manual steps, all free, roughly in order.
Total time: ~20 minutes. Steps 1–4 get you live; 5–7 make it great.

---

## 1. Push the code to GitHub (needed for hosting + scheduled checks)

1. Create a new GitHub repository (private is fine).
2. In this folder:
   ```bash
   git init
   git add .
   git commit -m "Wishlist tracker"
   git branch -M main
   git remote add origin https://github.com/YOUR_USER/YOUR_REPO.git
   git push -u origin main
   ```

## 2. Create the database — Turso (free)

1. Go to https://turso.tech → sign up (GitHub login works).
2. Create a database (any name, pick a nearby region e.g. London).
3. Copy the **database URL** (starts with `libsql://`) → this is `TURSO_DATABASE_URL`.
4. Create an **auth token** for it → this is `TURSO_AUTH_TOKEN`.

No schema setup needed — the app creates its own tables on first run.

## 3. Create the Telegram bot (free)

1. In Telegram, message **@BotFather** → `/newbot` → pick a name and username.
2. Copy the **bot token** → this is `TELEGRAM_BOT_TOKEN`.
3. Make up a random string → this is `TELEGRAM_WEBHOOK_SECRET` (any gibberish).
4. (You'll connect the webhook in step 6, after deploying.)

## 4. Deploy to Vercel (free)

1. Go to https://vercel.com → sign up with GitHub → **Import** your repo.
2. Before/after the first deploy, add these **Environment Variables**
   (Project → Settings → Environment Variables), from `.env.example`:

   | Variable | Value |
   |---|---|
   | `APP_PASSWORD` | a password you choose (protects the UI) |
   | `APP_SECRET` | any long random string |
   | `CRON_SECRET` | any long random string (different one) |
   | `TURSO_DATABASE_URL` | from step 2 |
   | `TURSO_AUTH_TOKEN` | from step 2 |
   | `TELEGRAM_BOT_TOKEN` | from step 3 |
   | `TELEGRAM_WEBHOOK_SECRET` | from step 3 |
   | `SCRAPER_API_KEY` | from step 5 (can add later) |
   | `GOOGLE_CSE_KEY` + `GOOGLE_CSE_ID` | optional — see "Retailer discovery" below |

3. Redeploy after adding variables. Note your app URL, e.g. `https://something.vercel.app`.

## 5. ScraperAPI key (free tier — needed for Amazon)

Amazon (and a few others) block requests from cloud servers. A free ScraperAPI
account fixes this with ~1,000 requests/month (≈ 8 Amazon items checked 4×/day;
non-Amazon sites don't use credits at all).

1. Go to https://www.scraperapi.com → sign up free (no card for the free plan).
2. Copy your API key → set it as `SCRAPER_API_KEY` on Vercel → redeploy.

## 6. Connect the Telegram webhook (one command)

Run this in any terminal/browser (fill in the CAPS parts):

```
https://api.telegram.org/botYOUR_BOT_TOKEN/setWebhook?url=https://YOUR_APP.vercel.app/api/telegram&secret_token=YOUR_TELEGRAM_WEBHOOK_SECRET
```

Then **message your bot** anything (e.g. "hi"). It learns your chat id from that
first message — no need to find your id manually. Now you can also just send the
bot a product URL from your phone to start tracking it.

Verify: open your app → Settings → "Telegram alerts" should be green → hit
**Send test notification**.

## 7. Turn on the 6-hourly checks (GitHub Actions)

1. In your GitHub repo: **Settings → Secrets and variables → Actions → New repository secret**:
   - `APP_URL` = `https://YOUR_APP.vercel.app` (no trailing slash)
   - `CRON_SECRET` = same value as on Vercel
2. Go to the **Actions** tab → enable workflows if prompted.
3. Test it: Actions → "Scheduled price check" → **Run workflow**. It should go green.

Done. Vercel's built-in daily cron acts as a backup automatically.

---

## Optional extras

### Retailer discovery — "Find at other retailers" (free, 100 searches/day)
Lets the app search Google for the same product at other trusted UK retailers,
so you can add price comparisons with one click instead of hunting manually.

1. Go to https://programmablesearchengine.google.com → **Add** a new search engine.
   Turn ON **"Search the entire web"**. Copy the **Search engine ID** → `GOOGLE_CSE_ID`.
2. Go to https://developers.google.com/custom-search/v1/introduction → click
   **"Get a Key"** (creates a free Google Cloud key) → `GOOGLE_CSE_KEY`.
3. Set both on Vercel → redeploy. A "🔍 Find at other retailers" button appears
   on each product page.

### Discord alerts
Server Settings → Integrations → Webhooks → New Webhook → copy URL → set
`DISCORD_WEBHOOK_URL` on Vercel.

### Email alerts (Resend, free 100/day)
1. https://resend.com → sign up → create an API key.
2. Set `RESEND_API_KEY` and `ALERT_EMAIL_TO` (your email) on Vercel.
   Leave `ALERT_EMAIL_FROM` unset to use Resend's built-in sender (delivers only
   to the email address on your Resend account), or verify a domain to send anywhere.

---

## Local development (optional)

```bash
cp .env.example .env    # can leave everything blank for local play
npm install
npm run dev             # http://localhost:3000 — uses ./data/local.db, no password
npm run smoke:scrape    # test the scraper against real retailer pages
```

## Free-tier limits to be aware of

- **ScraperAPI**: ~1,000 credits/month. Only bot-walled sites (Amazon, Currys, Very) use
  credits. If you track many Amazon items, consider 12-hourly checks (edit the cron in
  `.github/workflows/price-check.yml`).
- **Turso free tier**: 500 DBs / 9GB storage — you will never hit this.
- **Vercel Hobby**: 100GB-hours functions/month — a personal tracker uses a tiny fraction.
- **GitHub Actions**: 2,000 min/month free (private repos) — each check run uses ~1 minute,
  4 runs/day ≈ 120 min/month. Public repos: unlimited.

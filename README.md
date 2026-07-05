# wishlist/tracker

A self-hosted, completely free price tracker for trusted UK retailers.
Paste a product URL → prices get checked every 6 hours → Telegram tells you the
moment it's worth buying.

Think CamelCamelCamel, but for Amazon **and** Argos, Currys, John Lewis, LEGO,
Smyths, Screwfix, and ~45 other trusted UK shops (plus any site that publishes
standard product metadata) — with cross-retailer comparison per item.

## Features

- **Track by URL** — from the web UI or by messaging your Telegram bot
- **Price history charts** — custom SVG step-charts, multi-retailer overlay, hover tooltips
- **Cross-seller comparison** — add the same item at several shops; best price is highlighted
- **Smart alerts** (Telegram + optional Discord):
  - 🏆 all-time low · 🎯 target price hit · 📉 drops over your % threshold
  - 📦 back in stock / out of stock · ⚠️ tracking broken · 🗞 Sunday weekly digest
- **Deal intelligence** — deal score (0–100 vs. history), 30-day trend, 90-day average context in every alert
- **Wishlist management** — tags, search, sort, notes, target prices, pause, archive, mark purchased
- **Exports** — one-click CSV and full JSON backup
- **Single-password protection**, marketplace junk (eBay/Temu) blocked by design

## Stack & cost

Next.js 15 on Vercel (free) · Turso SQLite (free) · GitHub Actions scheduling (free)
· Telegram Bot API (free) · ScraperAPI free tier for bot-walled sites like Amazon.
**Total: £0/month.**

## Get started

See **[SETUP.md](./SETUP.md)** — ~20 minutes of account setup, no code changes needed.

```bash
npm install
npm run dev   # local play: no accounts needed, uses a local SQLite file
```

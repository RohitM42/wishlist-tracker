# IMPROVEMENTS.md — extensions beyond the core build

Ideas that naturally extend the tracker. Status: ✅ = implemented in this build.

## Implemented

1. ✅ **Bulk add** — paste several URLs at once (one per line) in the add box; they're
   tracked one after another with per-URL success/failure feedback.
2. ✅ **Chart range selector** — 30d / 90d / 1y / all toggle on the product detail chart.
3. ✅ **More Telegram bot commands** — `/check` runs a full price check from your phone;
   `/best` ranks your wishlist by deal score so you know what to buy today.
4. ✅ **Email alerts (third channel, optional)** — via Resend's free tier (100/day).
   Set `RESEND_API_KEY` + `ALERT_EMAIL_TO` + `ALERT_EMAIL_FROM`; skipped when unset.
5. ✅ **Failure backoff** — listings that fail 10+ consecutive checks are only retried
   once a day instead of every run, protecting free scraper credits; a Telegram warning
   fires at 5 failures.
6. ✅ **Purchased savings recap** — the Purchased tab shows what you paid vs. the highest
   price seen, so the wishlist doubles as a "patience paid off" ledger.
7. ✅ **Deal-first dashboard sorting** — "Best deal score" and "Biggest recent drop"
   sort modes; all-time-low and target-hit badges on cards.
8. ✅ **Weekly Sunday digest**, cross-retailer comparison per item, CSV/JSON export,
   archive/pause/purchase states, tags + search, PWA manifest — all in the core build.
9. ✅ **Known past low** (user request) — per-item "lowest you've seen it before tracking"
   field. Since price history can only start at first track (retailers don't publish it),
   this seeds context: lowest-ever alerts now say whether the price beats or is still above
   your noted pre-tracking low.
10. ✅ **Retailer discovery** (user request) — "🔍 Find at other retailers" button on each
   product searches Google Programmable Search (free 100/day) restricted to the trusted
   registry, excludes retailers already tracked, and offers one-click "+ Track" per
   candidate. Human confirmation is kept deliberately — silent auto-matching risks
   tracking the wrong variant/bundle. Needs `GOOGLE_CSE_KEY` + `GOOGLE_CSE_ID` (SETUP.md).

## Deliberately not included (and why)

- **Fully automatic cross-site matching** ("silently start tracking the same item at X"):
  search results can't reliably distinguish colours/sizes/bundles/refurbs, and wrong-item
  price alerts are worse than none. The semi-automated discovery flow (item 10) reduces
  the work to one click while keeping a human check.
- **eBay/marketplace support**: excluded by design (unvetted third-party sellers).
- **Browser-rendered scraping (Playwright on server)**: doesn't fit in Vercel's free
  serverless limits; ScraperAPI's free tier covers the JS-rendered/bot-walled sites.
- **Multi-user accounts**: this is a personal tool; single password keeps it simple.
  NextAuth could be added later without schema changes (products would gain a userId).

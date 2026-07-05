"use client";

import { useEffect, useState } from "react";
import Shell from "@/components/Shell";

interface Status {
  telegram: { configured: boolean; chatIdKnown: boolean };
  discord: { configured: boolean };
  email: { configured: boolean };
  scraperApi: { configured: boolean };
  discovery: { configured: boolean };
  turso: { configured: boolean };
  cronSecret: { configured: boolean };
  auth: { enabled: boolean };
}

export default function SettingsPage() {
  const [status, setStatus] = useState<Status | null>(null);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    fetch("/api/status", { cache: "no-store" })
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => null);
  }, []);

  async function sendTest() {
    setTesting(true);
    setTestMsg(null);
    const res = await fetch("/api/test-alert", { method: "POST" });
    const data = await res.json();
    setTesting(false);
    setTestMsg(res.ok ? "Sent! Check Telegram/Discord." : data.error);
  }

  return (
    <Shell>
      <h1 className="animate-rise font-display text-3xl font-semibold italic tracking-tight text-ink-100">
        Settings & health
      </h1>
      <p className="mt-1 text-sm text-ink-400">
        Configuration lives in environment variables — see <code className="font-mono text-mint-400">SETUP.md</code> in
        the repo for step-by-step instructions.
      </p>

      {/* health checklist */}
      <section className="card mt-6 p-5">
        <h2 className="label">Configuration health</h2>
        {status === null ? (
          <div className="h-40 animate-pulse rounded-lg bg-ink-900/50" />
        ) : (
          <ul className="divide-y divide-ink-800">
            <HealthRow
              ok={status.telegram.configured && status.telegram.chatIdKnown}
              warn={status.telegram.configured && !status.telegram.chatIdKnown}
              title="Telegram alerts"
              okText="Bot connected and chat id known"
              warnText="Bot token set — now message your bot once so it learns your chat id"
              badText="Set TELEGRAM_BOT_TOKEN to get price alerts"
            />
            <HealthRow
              ok={status.discord.configured}
              title="Discord alerts (optional)"
              okText="Webhook configured"
              badText="Optional: set DISCORD_WEBHOOK_URL for a second channel"
              optional
            />
            <HealthRow
              ok={status.email.configured}
              title="Email alerts (optional)"
              okText="Resend configured"
              badText="Optional: set RESEND_API_KEY + ALERT_EMAIL_TO for email alerts"
              optional
            />
            <HealthRow
              ok={status.scraperApi.configured}
              title="ScraperAPI fallback"
              okText="Key set — Amazon & bot-walled sites will work"
              badText="Without SCRAPER_API_KEY, sites with strong bot protection (Amazon, Currys) may fail"
            />
            <HealthRow
              ok={status.discovery.configured}
              title="Retailer discovery (optional)"
              okText="Google search key set — 'Find at other retailers' works"
              badText="Optional: set GOOGLE_CSE_KEY + GOOGLE_CSE_ID to search trusted retailers for your items"
              optional
            />
            <HealthRow
              ok={status.turso.configured}
              title="Turso database"
              okText="Connected to Turso (persistent cloud DB)"
              badText="Using local SQLite file — fine for dev, required: Turso in production"
            />
            <HealthRow
              ok={status.cronSecret.configured}
              title="Cron secret"
              okText="Scheduled checks are protected"
              badText="Set CRON_SECRET so only your GitHub Action can trigger checks"
            />
            <HealthRow
              ok={status.auth.enabled}
              title="Password protection"
              okText="App is password-protected"
              badText="Set APP_PASSWORD — anyone with your URL can edit your wishlist right now"
            />
          </ul>
        )}
      </section>

      {/* actions */}
      <section className="card mt-5 p-5">
        <h2 className="label">Actions</h2>
        <div className="flex flex-wrap items-center gap-2.5">
          <button className="btn-primary" onClick={sendTest} disabled={testing}>
            {testing ? "sending…" : "Send test notification"}
          </button>
          <a className="btn-ghost" href="/api/export?format=csv">
            ⤓ Export CSV
          </a>
          <a className="btn-ghost" href="/api/export?format=json">
            ⤓ Export JSON backup
          </a>
        </div>
        {testMsg ? <p className="mt-3 text-sm text-amber2-400">{testMsg}</p> : null}
      </section>

      {/* how it works */}
      <section className="card mt-5 p-5 text-sm leading-relaxed text-ink-300">
        <h2 className="label">How checking works</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>A GitHub Action calls <code className="font-mono text-xs text-mint-400">/api/cron/check</code> every 6 hours (Vercel's daily cron is a backup).</li>
          <li>Each listing is fetched directly first; bot-walled sites fall back to your free ScraperAPI credits (~1,000/month ≈ 8 Amazon items at 4 checks/day).</li>
          <li>You get alerted on: all-time lows, target price hits, drops over your per-item threshold, stock changes, and broken tracking.</li>
          <li>A weekly digest lands every Sunday with the state of your whole wishlist.</li>
          <li>You can also message your Telegram bot a product URL to start tracking from your phone.</li>
        </ul>
      </section>
    </Shell>
  );
}

function HealthRow({
  ok,
  warn,
  title,
  okText,
  warnText,
  badText,
  optional,
}: {
  ok: boolean;
  warn?: boolean;
  title: string;
  okText: string;
  warnText?: string;
  badText: string;
  optional?: boolean;
}) {
  const icon = ok ? "●" : warn ? "◐" : "○";
  const color = ok ? "text-mint-400" : warn ? "text-amber2-400" : optional ? "text-ink-500" : "text-coral-400";
  return (
    <li className="flex items-start gap-3 py-3">
      <span className={`font-mono text-sm ${color}`}>{icon}</span>
      <div>
        <div className="text-sm font-medium text-ink-100">{title}</div>
        <div className="text-xs text-ink-400">{ok ? okText : warn ? warnText : badText}</div>
      </div>
    </li>
  );
}

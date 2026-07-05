"use client";

import { useState } from "react";

export default function AddForm({ onAdded }: { onAdded: () => void }) {
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [tags, setTags] = useState("");
  const [showMore, setShowMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim() || busy) return;
    setBusy(true);
    setError(null);
    setSuccess(null);

    // Bulk support: paste several URLs at once (even mashed together).
    const urls = url.match(/https?:\/\/[^\s"']+/gi) ?? [url.trim()];
    const common = {
      name: urls.length === 1 && name.trim() ? name.trim() : undefined,
      targetPrice: target ? parseFloat(target) : undefined,
      tags: tags ? tags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean) : undefined,
    };

    const added: string[] = [];
    const failed: string[] = [];
    try {
      for (const u of urls) {
        try {
          const res = await fetch("/api/products", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: u, ...common }),
          });
          const data = await res.json();
          if (res.ok) {
            added.push(data.product.name);
            onAdded();
          } else {
            failed.push(`${new URL(u).hostname.replace(/^www\./, "")}: ${data.error ?? "failed"}`);
          }
        } catch {
          failed.push(`${u.slice(0, 40)}: network error`);
        }
      }

      if (added.length) {
        setSuccess(
          added.length === 1 ? `Now tracking “${added[0]}”` : `Now tracking ${added.length} items`
        );
        setUrl("");
        setName("");
        setTarget("");
        setTags("");
        setShowMore(false);
        setTimeout(() => setSuccess(null), 6000);
      }
      if (failed.length) setError(failed.join(" · "));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card animate-rise p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          className="input flex-1 font-mono text-[13px]"
          placeholder="Paste a product URL (or several at once) — Amazon, Argos, Currys, John Lewis…"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          spellCheck={false}
          autoComplete="off"
        />
        <div className="flex gap-2">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setShowMore((s) => !s)}
            title="Optional details"
          >
            {showMore ? "−" : "+"} options
          </button>
          <button type="submit" className="btn-primary min-w-28" disabled={busy || !url.trim()}>
            {busy ? (
              <>
                <span className="inline-block h-2 w-2 animate-pulseDot rounded-full bg-ink-950" />
                fetching…
              </>
            ) : (
              "Track it"
            )}
          </button>
        </div>
      </div>

      {showMore ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label">Custom name</label>
            <input className="input" placeholder="(uses page title if blank)" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="label">Target price (£)</label>
            <input className="input font-mono" placeholder="e.g. 249.99" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
          </div>
          <div>
            <label className="label">Tags (comma separated)</label>
            <input className="input" placeholder="tech, gift ideas" value={tags} onChange={(e) => setTags(e.target.value)} />
          </div>
        </div>
      ) : null}

      {error ? <p className="mt-3 text-sm text-coral-400">{error}</p> : null}
      {success ? <p className="mt-3 text-sm text-mint-400">{success}</p> : null}
    </form>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    setBusy(false);
    if (res.ok) {
      router.push("/");
      router.refresh();
    } else {
      setError("That's not it — try again.");
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm animate-rise">
        <div className="mb-8 text-center">
          <div className="flex items-baseline justify-center gap-1">
            <span className="font-display text-4xl font-semibold italic tracking-tight text-ink-100">wishlist</span>
            <span className="font-mono text-lg text-mint-500">/tracker</span>
          </div>
          <p className="mt-3 text-sm text-ink-500">Prices watched. Patience rewarded.</p>
        </div>
        <form onSubmit={submit} className="card p-5">
          <label className="label">Password</label>
          <input
            className="input font-mono"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
            autoComplete="current-password"
          />
          {error ? <p className="mt-2 text-sm text-coral-400">{error}</p> : null}
          <button className="btn-primary mt-4 w-full" disabled={busy || !password}>
            {busy ? "…" : "Enter"}
          </button>
        </form>
      </div>
    </main>
  );
}

"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

const NAV = [
  { href: "/", label: "Ledger" },
  { href: "/alerts", label: "Alerts" },
  { href: "/settings", label: "Settings" },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [checking, setChecking] = useState(false);
  const [checkMsg, setCheckMsg] = useState<string | null>(null);

  async function checkAll() {
    setChecking(true);
    setCheckMsg(null);
    try {
      const res = await fetch("/api/check-all", { method: "POST" });
      const data = await res.json();
      setCheckMsg(
        res.ok ? `Checked ${data.checked} · ${data.failed ? `${data.failed} failed` : "all ok"}` : "Check failed"
      );
      router.refresh();
      window.dispatchEvent(new CustomEvent("wt:refresh"));
    } catch {
      setCheckMsg("Check failed");
    } finally {
      setChecking(false);
      setTimeout(() => setCheckMsg(null), 6000);
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-3 py-6 sm:py-8">
        <Link href="/" className="group flex items-baseline gap-1">
          <span className="font-display text-2xl font-semibold italic tracking-tight text-ink-100 transition-colors group-hover:text-mint-300">
            wishlist
          </span>
          <span className="font-mono text-sm text-mint-500">/tracker</span>
        </Link>

        <nav className="flex items-center gap-1">
          {NAV.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3 py-1.5 text-sm transition-colors ${
                  active ? "bg-ink-800 text-mint-300" : "text-ink-400 hover:text-ink-200"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {checkMsg ? <span className="font-mono text-xs text-ink-400">{checkMsg}</span> : null}
          <button className="btn-ghost text-xs" onClick={checkAll} disabled={checking}>
            {checking ? (
              <>
                <span className="inline-block h-2 w-2 animate-pulseDot rounded-full bg-mint-400" />
                checking…
              </>
            ) : (
              "↻ Check all now"
            )}
          </button>
          <button className="btn-ghost text-xs" onClick={logout} title="Log out">
            ⏻
          </button>
        </div>
      </header>
      {children}
    </div>
  );
}

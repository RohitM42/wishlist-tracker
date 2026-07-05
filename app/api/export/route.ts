import { NextRequest, NextResponse } from "next/server";
import { loadProducts, loadPricePointsForProduct } from "@/lib/serialize";

/** Export everything as JSON (full backup) or CSV (spreadsheet-friendly). */
export async function GET(req: NextRequest) {
  const format = req.nextUrl.searchParams.get("format") ?? "json";
  const productsAll = await loadProducts();

  if (format === "csv") {
    const header = [
      "product", "retailer", "url", "currency", "current_price", "lowest_price",
      "highest_price", "average_price", "deal_score", "availability", "target_price",
      "tags", "last_checked",
    ];
    const rows = productsAll.flatMap((p) =>
      p.listings.map((l) => [
        csv(p.name), csv(l.retailerName), csv(l.url), csv(l.currency),
        l.currentPrice ?? "", l.lowestPrice ?? "", l.highestPrice ?? "",
        l.stats.average ?? "", l.stats.dealScore ?? "", csv(l.availability ?? ""),
        p.targetPrice ?? "", csv(p.tags.join("|")), csv(l.lastCheckedAt ?? ""),
      ].join(","))
    );
    return new NextResponse([header.join(","), ...rows].join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="wishlist-${today()}.csv"`,
      },
    });
  }

  const full = [];
  for (const p of productsAll) {
    full.push({ ...p, priceHistory: await loadPricePointsForProduct(p.id) });
  }
  return new NextResponse(JSON.stringify({ exportedAt: new Date().toISOString(), products: full }, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="wishlist-${today()}.json"`,
    },
  });
}

function csv(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}
function today(): string {
  return new Date().toISOString().slice(0, 10);
}

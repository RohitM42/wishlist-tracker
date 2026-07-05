/**
 * Smoke test for the scraping engine against real retailer pages.
 * Run: npm run smoke:scrape [-- <url>]
 * No database or server needed.
 */
import { scrapeUrl } from "../lib/scrape";

const DEFAULT_URLS = [
  // JSON-LD-friendly UK retailers (no proxy needed)
  "https://www.argos.co.uk/product/9461199", // example Argos product
  "https://www.lego.com/en-gb/product/millennium-falcon-75375",
];

async function main() {
  const urls = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_URLS;
  let failures = 0;
  for (const url of urls) {
    process.stdout.write(`\n→ ${url}\n`);
    const started = Date.now();
    const result = await scrapeUrl(url);
    const took = Date.now() - started;
    if (result.ok) {
      console.log(`  ✓ [${result.retailer.name}] via ${result.strategy} in ${took}ms`);
      console.log(`    title: ${result.product.title}`);
      console.log(`    price: ${result.product.price} ${result.product.currency}`);
      console.log(`    stock: ${result.product.availability}`);
      console.log(`    image: ${result.product.imageUrl?.slice(0, 90) ?? "none"}`);
    } else {
      failures++;
      console.log(`  ✗ [${result.retailer.name}] ${result.status}: ${result.error} (${took}ms)`);
    }
  }
  console.log(`\n${failures === 0 ? "All good." : `${failures} failure(s).`}`);
  process.exit(failures === 0 ? 0 : 1);
}

main();

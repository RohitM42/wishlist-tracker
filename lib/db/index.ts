import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

/**
 * Database client.
 * - Production: Turso (set TURSO_DATABASE_URL + TURSO_AUTH_TOKEN)
 * - Local dev:  plain SQLite file at ./data/local.db (zero setup)
 *
 * Tables are created automatically on first use, so there is no migration
 * step to run — deploy and go.
 */

const globalForDb = globalThis as unknown as {
  __libsqlClient?: Client;
  __schemaReady?: Promise<void>;
};

function makeClient(): Client {
  const url = process.env.TURSO_DATABASE_URL;
  if (url) {
    return createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  }
  // Local file fallback for development.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require("fs") as typeof import("fs");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const path = require("path") as typeof import("path");
  const dir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return createClient({ url: `file:${path.join(dir, "local.db")}` });
}

const client = globalForDb.__libsqlClient ?? makeClient();
globalForDb.__libsqlClient = client;

const DDL = [
  `CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    note TEXT,
    tags TEXT NOT NULL DEFAULT '[]',
    target_price REAL,
    known_low_price REAL,
    drop_alert_percent REAL NOT NULL DEFAULT 10,
    archived INTEGER NOT NULL DEFAULT 0,
    paused INTEGER NOT NULL DEFAULT 0,
    purchased INTEGER NOT NULL DEFAULT 0,
    purchased_price REAL,
    purchased_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS listings (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    retailer_id TEXT NOT NULL,
    retailer_name TEXT NOT NULL,
    title TEXT,
    image_url TEXT,
    currency TEXT NOT NULL DEFAULT 'GBP',
    current_price REAL,
    previous_price REAL,
    lowest_price REAL,
    lowest_price_at INTEGER,
    highest_price REAL,
    availability TEXT,
    last_checked_at INTEGER,
    last_status TEXT,
    last_error TEXT,
    consecutive_failures INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS price_points (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    price REAL NOT NULL,
    availability TEXT,
    checked_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id TEXT,
    listing_id TEXT,
    kind TEXT NOT NULL,
    message TEXT NOT NULL,
    price REAL,
    channel TEXT NOT NULL DEFAULT 'telegram',
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_listings_product ON listings(product_id)`,
  `CREATE INDEX IF NOT EXISTS idx_price_points_listing ON price_points(listing_id, checked_at)`,
  `CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at)`,
];

/** Columns added after the initial release — applied to pre-existing databases. */
const MIGRATIONS = [`ALTER TABLE products ADD COLUMN known_low_price REAL`];

async function ensureSchemaOnce(): Promise<void> {
  for (const stmt of DDL) {
    await client.execute(stmt);
  }
  for (const stmt of MIGRATIONS) {
    try {
      await client.execute(stmt);
    } catch (err) {
      // "duplicate column name" means the column already exists — fine.
      if (!String(err).includes("duplicate column")) throw err;
    }
  }
}

export function dbReady(): Promise<void> {
  if (!globalForDb.__schemaReady) {
    globalForDb.__schemaReady = ensureSchemaOnce().catch((err) => {
      globalForDb.__schemaReady = undefined;
      throw err;
    });
  }
  return globalForDb.__schemaReady;
}

export const db = drizzle(client, { schema });
export * from "./schema";

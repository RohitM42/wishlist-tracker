import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

/**
 * A "product" is the thing you want to buy. It can have multiple listings
 * (the same product at different retailers) which are compared against
 * each other to find the best current price.
 */
export const products = sqliteTable("products", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  note: text("note"),
  tags: text("tags").notNull().default("[]"), // JSON string array
  targetPrice: real("target_price"), // notify when any listing <= this
  knownLowPrice: real("known_low_price"), // user-noted historic low from before tracking began
  dropAlertPercent: real("drop_alert_percent").notNull().default(10),
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  paused: integer("paused", { mode: "boolean" }).notNull().default(false),
  purchased: integer("purchased", { mode: "boolean" }).notNull().default(false),
  purchasedPrice: real("purchased_price"),
  purchasedAt: integer("purchased_at", { mode: "timestamp" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

/** One tracked URL at one retailer. */
export const listings = sqliteTable("listings", {
  id: text("id").primaryKey(),
  productId: text("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  retailerId: text("retailer_id").notNull(),
  retailerName: text("retailer_name").notNull(),
  title: text("title"),
  imageUrl: text("image_url"),
  currency: text("currency").notNull().default("GBP"),
  currentPrice: real("current_price"),
  previousPrice: real("previous_price"),
  lowestPrice: real("lowest_price"),
  lowestPriceAt: integer("lowest_price_at", { mode: "timestamp" }),
  highestPrice: real("highest_price"),
  availability: text("availability"), // in_stock | out_of_stock | unknown
  lastCheckedAt: integer("last_checked_at", { mode: "timestamp" }),
  lastStatus: text("last_status"), // ok | blocked | parse_failed | http_error | fetch_failed
  lastError: text("last_error"),
  consecutiveFailures: integer("consecutive_failures").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

/** Every observed price, forever. Powers charts + stats. */
export const pricePoints = sqliteTable("price_points", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  listingId: text("listing_id")
    .notNull()
    .references(() => listings.id, { onDelete: "cascade" }),
  price: real("price").notNull(),
  availability: text("availability"),
  checkedAt: integer("checked_at", { mode: "timestamp" }).notNull(),
});

/** Log of every alert sent, shown in the UI and used for dedupe. */
export const notifications = sqliteTable("notifications", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  productId: text("product_id"),
  listingId: text("listing_id"),
  kind: text("kind").notNull(), // lowest_ever | target_hit | big_drop | back_in_stock | out_of_stock | digest | tracking_broken
  message: text("message").notNull(),
  price: real("price"),
  channel: text("channel").notNull().default("telegram"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

/** Simple key-value store (learned telegram chat id, digest bookkeeping, prefs). */
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export type Product = typeof products.$inferSelect;
export type Listing = typeof listings.$inferSelect;
export type PricePoint = typeof pricePoints.$inferSelect;
export type Notification = typeof notifications.$inferSelect;

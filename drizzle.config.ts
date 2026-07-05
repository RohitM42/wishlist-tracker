import type { Config } from "drizzle-kit";

// Optional: only needed if you want to use `drizzle-kit push/studio`.
// The app itself creates its own tables at runtime.
export default {
  schema: "./lib/db/schema.ts",
  dialect: "turso",
  dbCredentials: {
    url: process.env.TURSO_DATABASE_URL ?? "file:./data/local.db",
    authToken: process.env.TURSO_AUTH_TOKEN,
  },
} satisfies Config;

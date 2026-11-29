import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { env } from "@/lib/env";

/**
 * postgres.js singleton for the Aiven Postgres service, wrapped in a Drizzle
 * query builder. Options are pinned as planned: small pool, `prepare: false`
 * (transaction-safe with postgres.js), and TLS on (`ssl: 'require'` — never
 * `rejectUnauthorized: false`). The `globalThis` cache keeps hot-reload dev
 * servers from exhausting connections.
 */
const globalForDb = globalThis as unknown as {
  meowPg?: ReturnType<typeof postgres>;
  meowDrizzle?: ReturnType<typeof drizzle>;
};

const pg = globalForDb.meowPg ?? postgres(env.DATABASE_URL, {
  max: 3,
  idle_timeout: 20,
  prepare: false,
  ssl: "require",
});

if (process.env.NODE_ENV !== "production") {
  globalForDb.meowPg = pg;
}

export const sql = pg;
export const db = globalForDb.meowDrizzle ?? drizzle(pg);

if (process.env.NODE_ENV !== "production") {
  globalForDb.meowDrizzle = db;
}

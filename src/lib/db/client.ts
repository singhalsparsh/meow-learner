import postgres from "postgres";
import { env } from "@/lib/env";

/**
 * postgres.js singleton for the Aiven Postgres service. Options are pinned as
 * planned: small pool, `prepare: false` (transaction-safe with postgres.js),
 * and TLS on (`ssl: 'require'` — never `rejectUnauthorized: false`). The
 * `globalThis` cache keeps hot-reload dev servers from exhausting connections.
 */
const globalForSql = globalThis as unknown as {
  meowPg?: ReturnType<typeof postgres>;
};

export const sql =
  globalForSql.meowPg ??
  postgres(env.DATABASE_URL, {
    max: 3,
    idle_timeout: 20,
    prepare: false,
    ssl: "require",
  });

if (process.env.NODE_ENV !== "production") {
  globalForSql.meowPg = sql;
}

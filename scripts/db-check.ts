/**
 * Connectivity check vs Aiven — "db:check before schema".
 *
 * Runs as a standalone script (tsx) so it must NOT import anything that pulls
 * in `server-only` (e.g. src/lib/env) — and it never prints the connection
 * string. It reads `.env.local` directly, connects with postgres.js using the
 * same options as src/lib/db/client.ts, and fails loudly if anything is wrong.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import postgres from "postgres";

const root = process.cwd();

function loadLocalEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  try {
    const raw = readFileSync(resolve(root, ".env.local"), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      env[trimmed.slice(0, eq)] = trimmed.slice(eq + 1);
    }
  } catch {
    // Absent .env.local → fine, used keys just won't be set.
  }
  return env;
}

async function main(): Promise<void> {
  const env = loadLocalEnv();
  const url = env.DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) {
    console.error("[db:check] DATABASE_URL is not set (check .env.local)");
    process.exit(1);
  }

  const sql = postgres(url, {
    max: 1,
    idle_timeout: 20,
    prepare: false,
    ssl: "require",
    connect_timeout: 15,
  });

  try {
    const rows = await sql`select version() as version`;
    const version: string = rows[0]?.version ?? "unknown";
    console.log("[db:check] connected — PostgreSQL", version.split(" ").slice(0, 3).join(" "));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[db:check] connection failed:", message);
    process.exit(1);
  } finally {
    await sql.end();
  }
}

void main();

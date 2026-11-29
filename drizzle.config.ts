import { defineConfig } from "drizzle-kit";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * drizzle-kit config. Like scripts/db-check.ts, we load DATABASE_URL from
 * `.env.local` directly rather than importing src/lib/env (server-only).
 */
function loadLocalEnv(): void {
  try {
    const raw = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq);
      if (!(key in process.env)) {
        process.env[key] = trimmed.slice(eq + 1);
      }
    }
  } catch {
    // No .env.local (e.g. CI generate-only) → rely on the process env.
  }
}

loadLocalEnv();

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
});

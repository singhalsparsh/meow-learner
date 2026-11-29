import { defineConfig, devices } from "@playwright/test";

/**
 * E2E config. The webServer boots Next with MEOW_E2E_MODE=true so the proxy's
 * opt-in e2e bypass is active; the test sends `x-meow-e2e: 1` to use the real
 * /learn/two-sum page without a Clerk session (B5.4 substitute — Clerk testing
 * tokens are not provisionable in this repo).
 */
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3100",
    extraHTTPHeaders: { "x-meow-e2e": "1" },
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    // Phase 2B runs the E2E suite against the production build (compiled
    // workers, real chunk assets) rather than the dev server.
    command: "pnpm exec next start -p 3100",
    url: "http://127.0.0.1:3100/learn/two-sum",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      MEOW_E2E_MODE: "true",
    },
  },
});

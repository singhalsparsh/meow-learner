import { expect, test, type Route } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * B6 e2e (Phase 2B): the judge is fully client-side. Canonical solutions must
 * pass all 6 tests (Submit) in C++ and C on the production build. Python is
 * disabled in this build (see docs/runtime-numbers.md).
 */
const question = JSON.parse(
  readFileSync(resolve(process.cwd(), "content/questions/two-sum.json"), "utf8"),
) as { solution: { code: { c: string; cpp: string } } };

test.setTimeout(300_000);

// The CI/sandbox has no outbound network; serve the upstream toolchain from
// gitignored fixtures (spike/verification/clang-fixtures) so the suite is
// deterministic. In production the same URLs come from jsDelivr directly.
const CLANG_FIXTURES = resolve(process.cwd(), "spike/verification/clang-fixtures/assets");
function clangFixtureRoute(route: Route) {
  const url = route.request().url();
  const marker = "/assets/";
  const idx = url.indexOf(marker);
  const rel = idx >= 0 ? url.slice(idx + marker.length) : url.split("/").pop() ?? "";
  const fixture = join(CLANG_FIXTURES, rel);
  return route.fulfill({ path: fixture });
}

test("two-sum Submit passes 6/6 in C++ and C", async ({ page }) => {
  await page.route("**://cdn.jsdelivr.net/npm/@live-codes/clang-wasm@0.3.0/assets/**", clangFixtureRoute);
  await page.route("**://unpkg.com/@live-codes/clang-wasm@0.3.0/assets/**", clangFixtureRoute);
  await page.goto("/learn/two-sum", { waitUntil: "domcontentloaded" });

  const editor = page.locator(".cm-content").first();
  await expect(editor).toBeVisible({ timeout: 60_000 });

  // C++.
  await page.getByRole("group", { name: "Language" }).getByRole("button", { name: "C++" }).click();
  await editor.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(question.solution.code.cpp);
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(page.getByText("6/6 passed")).toBeVisible({ timeout: 240_000 });

  // C.
  await page
    .getByRole("group", { name: "Language" })
    .locator("button")
    .filter({ hasText: /^C$/ })
    .click();
  await expect(editor).toBeVisible({ timeout: 60_000 });
  await editor.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(question.solution.code.c);
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(page.getByText("6/6 passed")).toBeVisible({ timeout: 120_000 });

  // Hidden tests must not leak input/ids into the DOM.
  const body = await page.locator("body").innerText();
  expect(body).not.toContain("t3");
  expect(body).not.toContain("t4");
  expect(body).not.toContain("-3 4 3 90 -1");

  // B5: two completed runs were recorded locally.
  await expect(page.locator("[data-tests-card]")).toHaveText(/Attempts on this device: 2/);
});

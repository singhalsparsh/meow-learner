import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * B6 e2e: the judge is fully client-side. Canonical solutions must pass all
 * 6 tests (Submit) in Python and C++. No backend is touched; the E2E auth
 * bypass header is injected by the Playwright config.
 */
const question = JSON.parse(
  readFileSync(resolve(process.cwd(), "content/questions/two-sum.json"), "utf8"),
) as { solution: { code: { python: string; cpp: string } } };

test.setTimeout(300_000);

test("two-sum Submit passes 6/6 in Python and C++", async ({ page }) => {
  await page.goto("/learn/two-sum", { waitUntil: "networkidle" });

  const editor = page.locator(".cm-content").first();
  await expect(editor).toBeVisible({ timeout: 60_000 });

  // Python.
  await editor.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(question.solution.code.python);
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(page.getByText("6/6 passed")).toBeVisible({ timeout: 120_000 });

  // Switch to C++ (the editor keeps per-language drafts; the starter is replaced).
  await page.getByLabel("Language").selectOption("cpp");
  await expect(editor).toBeVisible({ timeout: 60_000 });
  await editor.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(question.solution.code.cpp);
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(page.getByText("6/6 passed")).toBeVisible({ timeout: 240_000 });

  // Hidden tests must not leak input/ids into the DOM.
  const body = await page.locator("body").innerText();
  expect(body).not.toContain("t3");
  expect(body).not.toContain("t4");
  expect(body).not.toContain("-3 4 3 90 -1");

  // B5: two completed runs were recorded locally.
  await expect(page.locator("[data-tests-card]")).toHaveText(/Attempts on this device: 2/);
});

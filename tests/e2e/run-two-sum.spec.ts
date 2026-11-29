import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * B5.4 e2e: open /learn/two-sum (via the dev-only auth bypass), type the
 * canonical Python solution, press Run, assert 6/6 passed. The judge runs
 * fully in-browser (Pyodide in a worker), so no backend is touched.
 */
const question = JSON.parse(
  readFileSync(resolve(process.cwd(), "content/questions/two-sum.json"), "utf8"),
) as { solution: { code: { python: string } } };

test("two-sum python passes 6/6 on Run", async ({ page }) => {
  await page.goto("/learn/two-sum", { waitUntil: "networkidle" });

  // The editor is lazy-loaded; wait for CodeMirror content.
  const editor = page.locator(".cm-content").first();
  await expect(editor).toBeVisible({ timeout: 60_000 });

  // Replace placeholder content with the canonical solution.
  await editor.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(question.solution.code.python);

  await page.getByRole("button", { name: "Run", exact: true }).click();

  // Python worker warm-up + 6 tests: allow generous time.
  await expect(page.getByText("6/6 passed")).toBeVisible({ timeout: 90_000 });

  // Hidden tests must not leak inputs/expected into the DOM.
  const body = await page.locator("body").innerText();
  expect(body).not.toContain("t3");
  expect(body).not.toContain("t4");
  expect(body).not.toContain("-3 4 3 90 -1");
});

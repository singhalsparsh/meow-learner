import { expect, test } from "@playwright/test";

test.setTimeout(120_000);

test("static tutor runs a full lesson flow", async ({ page }) => {
  await page.goto("/learn/two-sum", { waitUntil: "domcontentloaded" });
  const editor = page.locator(".cm-content").first();
  await expect(editor).toBeVisible({ timeout: 60_000 });

  const tutor = page.locator("[data-tutor]");
  await expect(tutor).toBeVisible();
  const card = tutor.locator("[data-tutor-card]");

  // welcome
  await expect(card).toContainText("Ready when you are");

  // hint 1
  await tutor.locator("[data-tutor-next-hint]").click();
  await expect(card).toContainText("brute force");

  // hint 2
  await tutor.locator("[data-tutor-next-hint]").click();
  await expect(card).toContainText("partner");

  // reveal requires explicit confirm
  await tutor.locator("[data-tutor-reveal]").click();
  await expect(tutor.locator("[data-tutor-reveal]")).toContainText("Confirm reveal");
  await tutor.locator("[data-tutor-reveal]").click();
  await expect(card).toContainText("#include");

  // end lesson
  await tutor.locator("[data-tutor-end]").click();
  await expect(card).toContainText("Great session");
});

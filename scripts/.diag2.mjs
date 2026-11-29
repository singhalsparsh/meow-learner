import { chromium } from "@playwright/test";

const HELLO = `#include <iostream>
using namespace std;
int main() {
    cout << "Hello";
}
`;

const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const page = await browser.newPage({
  viewport: { width: 1280, height: 800 },
  extraHTTPHeaders: { "x-meow-e2e": "1" },
});
const logs = [];
page.on("console", (m) => {
  if (m.text().includes("[judge")) logs.push(`${m.type()}: ${m.text()}`);
});
await page.goto("http://127.0.0.1:3001/learn/two-sum", { waitUntil: "networkidle" });

const editor = page.locator(".cm-content").first();
await editor.waitFor({ state: "visible", timeout: 60000 });
const before = await page.evaluate(() => performance.getEntriesByType("resource").map((e) => e.name));

await page.getByLabel("Language").selectOption("cpp");
await page.waitForTimeout(1200);
await editor.click();
await page.keyboard.press("ControlOrMeta+A");
await page.keyboard.insertText(HELLO);
await page.getByRole("button", { name: "Submit", exact: true }).click();
await page.waitForTimeout(12000);

const after = await page.evaluate(() =>
  performance.getEntriesByType("resource").map((e) => ({ name: e.name, initiatorType: e.initiatorType, transferSize: e.transferSize })),
);
const newly = after.filter((e) => !before.includes(e.name));
const chunkNew = newly.filter((e) => e.name.includes("/_next/static/chunks/") && e.name.endsWith(".js"));
console.log(JSON.stringify({
  judgeLogs: logs,
  newChunks: chunkNew.map((e) => ({ name: e.name.split("/").pop(), initiatorType: e.initiatorType, transferSize: e.transferSize })),
  bodyHasRunning: (await page.locator("body").innerText()).includes("Running…"),
}, null, 2));
await browser.close();

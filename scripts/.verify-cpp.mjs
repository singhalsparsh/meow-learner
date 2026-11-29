import { chromium } from "@playwright/test";

const HELLO = `#include <iostream>
using namespace std;
int main() {
    cout << "Hello";
}
`;

const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({
  viewport: { width: 1280, height: 800 },
  extraHTTPHeaders: { "x-meow-e2e": "1" },
});
const consoleErrors = [];
page.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});
await page.goto("http://127.0.0.1:3001/learn/two-sum", { waitUntil: "networkidle" });

const editor = page.locator(".cm-content").first();
await editor.waitFor({ state: "visible", timeout: 60000 });

const before = await page.evaluate(() => performance.getEntriesByType("resource").map((e) => e.name));

await page.getByLabel("Language").selectOption("cpp");
await editor.waitFor({ state: "visible", timeout: 60000 });
await editor.click();
await page.keyboard.press("ControlOrMeta+A");
await page.keyboard.insertText(HELLO);
await page.getByRole("button", { name: "Submit", exact: true }).click();
await page.getByText("2/2 passed").waitFor({ state: "visible", timeout: 180000 });

const after = await page.evaluate(() =>
  performance.getEntriesByType("resource").map((e) => ({ name: e.name, transferSize: e.transferSize })),
);
const newly = after.filter((e) => !before.includes(e.name));
const workerChunks = newly.filter((e) => e.name.includes("/_next/static/chunks/") && e.name.endsWith(".js"));
const clangAssets = newly.filter((e) => e.name.includes("/clang/"));

console.log(JSON.stringify({
  workerChunks: workerChunks.map((e) => ({ name: e.name.split("/").pop(), transferSize: e.transferSize })),
  clangAssets: clangAssets.map((e) => ({ name: e.name.split("/").pop(), transferSize: e.transferSize })),
  consoleWorkerErrors: consoleErrors.filter((t) => t.includes("worker") || t.includes("MIME") || t.includes("Failed to load module")),
  bodyHasWorkerError: (await page.locator("body").innerText()).includes("worker error"),
}, null, 2));

await browser.close();

import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";

const q = JSON.parse(readFileSync("content/questions/two-sum.json", "utf8"));
const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({
  viewport: { width: 1280, height: 800 },
  extraHTTPHeaders: { "x-meow-e2e": "1" },
});
page.on("console", (m) => {
  if (m.type() === "error") console.log("[console.error]", m.text());
});
await page.goto("http://127.0.0.1:3001/learn/two-sum", { waitUntil: "networkidle" });

const editor = page.locator(".cm-content").first();
await editor.waitFor({ state: "visible", timeout: 60000 });

const before = await page.evaluate(() => performance.getEntriesByType("resource").map((e) => e.name));

await editor.click();
await page.keyboard.press("ControlOrMeta+A");
await page.keyboard.insertText(q.solution.code.python);
await page.getByRole("button", { name: "Submit", exact: true }).click();
await page.getByText("6/6 passed").waitFor({ state: "visible", timeout: 180000 });

const after = await page.evaluate(() =>
  performance.getEntriesByType("resource").map((e) => ({ name: e.name, transferSize: e.transferSize })),
);
const newly = after.filter((e) => !before.includes(e.name));
const workerChunks = newly.filter((e) => e.name.includes("/_next/static/chunks/") && e.name.endsWith(".js"));
const pyAssets = newly.filter((e) => e.name.includes("/pyodide/"));
const totalWorker = workerChunks.reduce((s, e) => s + (e.transferSize || 0), 0);
const totalPy = pyAssets.reduce((s, e) => s + (e.transferSize || 0), 0);

const body = await page.locator("body").innerText();
const attemptsText = await page.locator("[data-tests-card]").innerText();

console.log(JSON.stringify({
  workerChunks: workerChunks.map((e) => ({ name: e.name.split("/").pop(), transferSize: e.transferSize })),
  pyAssets: pyAssets.map((e) => ({ name: e.name.split("/").pop(), transferSize: e.transferSize })),
  workerChunksGzipKB: Math.round(totalWorker / 1024),
  pyAssetsGzipKB: Math.round(totalPy / 1024),
  hiddenLeak: body.includes("t3") || body.includes("-3 4 3 90 -1"),
  attemptsText: attemptsText.replace(/\s+/g, " ").trim(),
}, null, 2));

await browser.close();

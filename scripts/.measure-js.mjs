import { chromium } from "@playwright/test";

const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto("http://127.0.0.1:3000/learn/two-sum", { waitUntil: "networkidle" });
const entries = await page.evaluate(() =>
  performance
    .getEntriesByType("resource")
    .filter((e) => e.name.includes("/_next/static/chunks/") && e.name.endsWith(".js"))
    .map((e) => ({ name: e.name.split("/").pop(), transferSize: e.transferSize }))
    .sort((a, b) => a.transferSize - b.transferSize),
);
const total = entries.reduce((s, e) => s + (e.transferSize || 0), 0);
console.log(JSON.stringify({ entries, totalGzipKB: Math.round(total / 1024) }, null, 2));
await browser.close();

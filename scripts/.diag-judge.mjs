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
const consoleJudge = [];
page.on("console", (m) => {
  const text = m.text();
  if (m.type() === "error") consoleErrors.push(text.slice(0, 300));
  if (text.includes("[judge")) consoleJudge.push(`${m.type()}: ${text}`);
});

console.log("goto");
await page.goto("http://127.0.0.1:3001/learn/two-sum", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);

console.log("wait editor");
const editor = page.locator(".cm-content").first();
try {
  await editor.waitFor({ state: "visible", timeout: 90000 });
  console.log("editor visible");
} catch {
  console.log("EDITOR NOT VISIBLE; body snippet:", (await page.locator("body").innerText()).slice(0, 400));
  await browser.close();
  process.exit(1);
}

await page.getByLabel("Language").selectOption("cpp");
await page.waitForTimeout(1500);
await editor.click();
await page.keyboard.press("ControlOrMeta+A");
await page.keyboard.insertText(HELLO);
console.log("click submit");
await page.getByRole("button", { name: "Submit", exact: true }).click();

let body = "";
for (let i = 0; i < 46; i++) {
  await page.waitForTimeout(1500);
  body = await page.locator("body").innerText();
  if (body.includes("passed") || body.includes("needs the function") || body.includes("64 KB") || body.includes("TLE") || body.includes("WA")) break;
}
console.log("consoleJudge:", JSON.stringify(consoleJudge, null, 2));
console.log("consoleErrors:", JSON.stringify(consoleErrors.slice(0, 4)));
console.log("BODY:");
console.log(body.slice(0, 1200));
await page.screenshot({ path: "spike/diag.png" });
await browser.close();

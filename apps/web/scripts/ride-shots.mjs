#!/usr/bin/env node
/**
 * Screenshots of the ride view (V01): the cab, the follow camera and the Explore view (halo) of the first vehicle of a world.
 *
 * Needs a running `next dev` on port 3001 and the API.
 *   node apps/web/scripts/ride-shots.mjs "http://localhost:3001/play/demo?template=00000000-0000-7000-8000-000000000002" /tmp/ride/nemo 22 cab,chase,explore
 * Modes: `cab` (ride), `chase` (follow camera), or any camera mode (`explore`, `walk`). `playSeconds` of music play first.
 */
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
const [url, prefix, playArg, modes] = process.argv.slice(2);
const executablePath = process.env.MW_CHROMIUM ?? join(homedir(), ".cache/ms-playwright/chromium-1248/chrome-linux64/chrome");
const browser = await chromium.launch({ executablePath, args: ["--use-angle=vulkan", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-gpu", "--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on("console", (m) => { if (/error|shader|WebGL/i.test(m.text())) console.log("console:", m.text().slice(0, 300)); });
await page.goto(url, { waitUntil: "load" });
await page.waitForTimeout(12000);
const click = (names) => page.evaluate((names) => { const b = [...document.querySelectorAll("button")].find((x) => names.some((n) => x.textContent.trim().includes(n))); b?.click(); }, names);
await click(["Skip", "Passer"]);
await page.waitForTimeout(1000);
await click(["Play", "Lecture"]);
await page.waitForTimeout(Number(playArg) * 1000);
await click(["Pause"]);
for (const mode of modes.split(",")) {
  await page.evaluate((mode) => {
    const nav = globalThis.__mwNav;
    nav.setChase(false);
    if (mode === "cab") nav.setMode("ride");
    else if (mode === "chase") nav.setChase(true);
    else nav.setMode(mode);
  }, mode);
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${prefix}-${mode}.png`, timeout: 120000 });
  console.log("shot", mode);
}
await browser.close();

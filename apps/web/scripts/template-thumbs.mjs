#!/usr/bin/env node
/**
 * Renders one square screenshot of the 3D world of each store template (Explore view, no interface), the source of the
 * template thumbnails. Needs `next dev` (default http://localhost:3001) and the API running.
 *
 *   node apps/web/scripts/template-thumbs.mjs <out-dir> [playSeconds] [only-slug,…]
 *   then: uv run python apps/api/scripts/make_template_thumbnails.py <out-dir>   (crops, resizes, writes WebP)
 *
 * The song lasts ~57 s and the world resets after it: `playSeconds` stays under ~45. Env: `MW_BASE` (site URL),
 * `MW_ANGLE` (vulkan | gl | swiftshader), `SIZE` (viewport side, default 1000), `SETTLE` (ms after switching view).
 */
import { homedir } from "node:os";
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

/** slug (featured file stem; `neon-nocturne` is the built-in default) → store id (null = no `?template=`). */
const TEMPLATES = {
  "neon-nocturne": null,
  "kiroween-pumpkin-night": "00000000-0000-7000-8000-000000000001",
  "nemo-reef": "00000000-0000-7000-8000-000000000002",
  "aurora-night": "00000000-0000-7000-8000-000000000003",
  "living-city": "00000000-0000-7000-8000-000000000004",
  "abyssal-currents": "00000000-0000-7000-8000-000000000005",
  "enchanted-realm": "00000000-0000-7000-8000-000000000006",
  "haunted-hollow": "00000000-0000-7000-8000-000000000007",
  "rustic-village": "00000000-0000-7000-8000-000000000008",
  "new-york-skyline": "00000000-0000-7000-8000-000000000009",
  "meadow-hamlet": "00000000-0000-7000-8000-00000000000a",
  "walled-districts": "00000000-0000-7000-8000-00000000000b",
  "hill-citadel": "00000000-0000-7000-8000-00000000000c",
  "star-bastion": "00000000-0000-7000-8000-00000000000d",
  "lake-isle": "00000000-0000-7000-8000-00000000000e",
};

const [outDir, playArg, onlyArg] = process.argv.slice(2);
if (!outDir) {
  console.error("usage: template-thumbs.mjs <out-dir> [playSeconds] [slug,slug]");
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });
const base = process.env.MW_BASE ?? "http://localhost:3001";
const playSeconds = Number(playArg ?? 30);
const only = onlyArg ? new Set(onlyArg.split(",")) : null;
const size = Number(process.env.SIZE ?? 1000);
const executablePath =
  process.env.MW_CHROMIUM ?? join(homedir(), ".cache/ms-playwright/chromium-1248/chrome-linux64/chrome");

const browser = await chromium.launch({
  executablePath,
  args: [
    `--use-angle=${process.env.MW_ANGLE ?? "vulkan"}`,
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    "--enable-gpu",
    "--no-sandbox",
  ],
});

for (const [slug, storeId] of Object.entries(TEMPLATES)) {
  if (only && !only.has(slug)) continue;
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const url = `${base}/play/demo${storeId ? `?template=${storeId}` : ""}`;
  const click = (names) =>
    page.evaluate((names) => {
      // Text buttons by their text, icon buttons (the transport play / pause) by their accessible name.
      const b = [...document.querySelectorAll("button")].find((x) => names.some((n) => x.textContent.trim().includes(n) || x.getAttribute("aria-label") === n));
      b?.click();
    }, names);
  try {
    await page.goto(url, { waitUntil: "load", timeout: 120000 });
    await page.waitForTimeout(12000);
    await click(["Skip", "Passer"]);
    await page.waitForTimeout(800);
    await click(["Play", "Lecture"]);
    await page.waitForTimeout(playSeconds * 1000);
    await click(["Pause"]);
    await click(["Explore", "Explorer"]);
    await page.waitForTimeout(1500);
    // View preset (overview, staff, city, top, horizon): MW_PRESET is the English or French label.
    await click(["View", "Vue"]);
    await page.waitForTimeout(600);
    await click((process.env.MW_PRESET ?? "Overview,Vue d'ensemble").split(","));
    await page.waitForTimeout(Number(process.env.SETTLE ?? 4000));
    // Hide everything that is not the canvas (or holds it): the thumbnail shows the world only.
    await page.addStyleTag({ content: "*:not(canvas):not(:has(canvas)){visibility:hidden !important}" });
    await page.waitForTimeout(500);
    const file = join(outDir, `${slug}.png`);
    await page.screenshot({ path: file, timeout: 120000 });
    console.log("shot", file);
  } catch (error) {
    console.log("FAILED", slug, String(error).slice(0, 200));
  }
  await page.close();
}
await browser.close();

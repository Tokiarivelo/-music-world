#!/usr/bin/env node
/**
 * Screenshots of the world in the Walk view, at eye height, from poses you choose: the check every authored model,
 * material or template change must pass (skill `blender-3d-models` § In-app look).
 *
 * Needs a running `next dev` (port 3001 or `pnpm -C apps/web exec next dev -p 3125`) and the API.
 *   MW_ANGLE=vulkan node apps/web/scripts/walk-shots.mjs <url> <out-prefix> [playSeconds] [posesJson]
 *   e.g. node apps/web/scripts/walk-shots.mjs "http://localhost:3001/play/demo?template=<store id>" /tmp/mw/w 25 \
 *        '[{"x":-14,"z":-35,"yaw":0.3,"pitch":0.3},{"x":10,"z":-20,"yaw":2.4,"pitch":0.3}]'
 *
 * Poses are walk poses in world metres (the anchor centre is (0, -35)); yaw 0 looks toward -z, pitch is radians above
 * the horizon. `MW_ANGLE=vulkan` (or `gl`) uses the real GPU: about 30 s per run instead of minutes with swiftshader, and
 * the image matches what the user sees. Env: `W`, `H` (viewport, default 960x540), `SETTLE` (ms after each pose).
 * The song lasts ~57 s and the world resets after it: keep `playSeconds` + poses under ~50 s.
 */
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const [url, prefix, playArg, posesArg] = process.argv.slice(2);
if (!url || !prefix) {
  console.error("usage: walk-shots.mjs <url> <out-prefix> [playSeconds] [posesJson]");
  process.exit(2);
}
const playSeconds = Number(playArg ?? 25);
const poses = JSON.parse(posesArg ?? '[{"yaw":0,"pitch":0.3}]');
const angle = process.env.MW_ANGLE ?? "vulkan";
const executablePath =
  process.env.MW_CHROMIUM ?? join(homedir(), ".cache/ms-playwright/chromium-1248/chrome-linux64/chrome");

const browser = await chromium.launch({
  executablePath,
  args: [`--use-angle=${angle}`, "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-gpu", "--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: Number(process.env.W ?? 960), height: Number(process.env.H ?? 540) } });
page.on("console", (m) => {
  if (/error|shader|WebGL/i.test(m.text())) console.log("console:", m.text().slice(0, 600));
});
await page.goto(url, { waitUntil: "load" });
await page.waitForTimeout(12000);
// Buttons by visible text, in English or French (the tour and the player bar); a DOM click works under overlays.
const click = (names) =>
  page.evaluate((names) => {
    const b = [...document.querySelectorAll("button")].find((x) => names.some((n) => x.textContent.trim().includes(n)));
    b?.click();
  }, names);
await click(["Skip", "Passer"]);
await page.waitForTimeout(1000);
await click(["Play", "Lecture"]);
await page.waitForTimeout(playSeconds * 1000);
await click(["Pause"]);
console.log(
  "renderer:",
  await page.evaluate(() => {
    const gl = document.querySelector("canvas")?.getContext("webgl2");
    const e = gl?.getExtension("WEBGL_debug_renderer_info");
    return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : "?";
  }),
);
let i = 0;
for (const p of poses) {
  // Development hook `__mwNav` (navigation controller): sets the walker pose directly.
  await page.evaluate((p) => {
    const nav = globalThis.__mwNav;
    const cur = nav.walkPose ?? { x: 0, z: -35 };
    nav.walkPoseValue = { x: p.x ?? cur.x, z: p.z ?? cur.z, yaw: p.yaw ?? 0, pitch: p.pitch ?? 0 };
    nav.walkDirty = true;
  }, p);
  await page.waitForTimeout(Number(process.env.SETTLE ?? 4000));
  const file = `${prefix}-${i++}.png`;
  await page.screenshot({ path: file, timeout: 120000 });
  console.log("shot", file);
}
await browser.close();

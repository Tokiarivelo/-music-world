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
  if (process.env.MW_PICK) {
    // Lists what lies straight ahead of the camera (mesh name and distance), to find what blocks a view.
    console.log("ahead:", JSON.stringify(await page.evaluate(() => {
      // No three import in the page: list the instanced meshes with an instance within 3 m ahead of the camera.
      const w = globalThis.__mwWorld;
      const c = w.camera;
      c.updateMatrixWorld();
      const e = c.matrixWorld.elements;
      const fx = -e[8], fz = -e[10];
      const out = [];
      w.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.updateWorldMatrix(true, false);
        const m = o.matrixWorld.elements;
        const n = o.isInstancedMesh ? o.count : 1;
        for (let k = 0; k < Math.min(n, 400); k++) {
          let x = 0, y = 0, z = 0;
          if (o.isInstancedMesh) { const a = o.instanceMatrix.array; x = a[k * 16 + 12]; y = a[k * 16 + 13]; z = a[k * 16 + 14]; }
          const wx = m[0] * x + m[4] * y + m[8] * z + m[12], wy = m[1] * x + m[5] * y + m[9] * z + m[13], wz = m[2] * x + m[6] * y + m[10] * z + m[14];
          const dx = wx - e[12], dz = wz - e[14];
          const ahead = dx * fx + dz * fz, d = Math.hypot(dx, dz);
          if (d < 4 && ahead > -1) out.push([o.name, k, +d.toFixed(2), +(wy - e[13]).toFixed(2)]);
        }
      });
      return out.slice(0, 30);
    })));
  }
  await page.screenshot({ path: `${prefix}-${mode}.png`, timeout: 120000 });
  console.log("shot", mode);
}
await browser.close();

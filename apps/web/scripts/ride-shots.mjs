#!/usr/bin/env node
/**
 * Screenshots of the ride view (V01): the cab, the follow camera and the Explore view (halo) of the first vehicle of a world.
 *
 * Needs a running `next dev` on port 3001 and the API.
 *   node apps/web/scripts/ride-shots.mjs "http://localhost:3001/play/demo?template=00000000-0000-7000-8000-000000000002" /tmp/ride/nemo 22 cab,chase,explore
 * `MW_TEMPLATE_ID=<from>:<to>` renames the template in the API responses (this page only), so another tour vehicle or rail
 * can be seen without a new template (the tour is chosen from a hash of the id): e.g. `nemo-reef:nemo-reef-3` (submarine,
 * beads rail), `aurora-night:aurora-night-8` (airship, beads rail).
 * `MW_FRAMES=<n>` also takes n shots 120 ms apart while the song plays, to judge flicker in motion.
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
if (process.env.MW_TEMPLATE_ID) {
  const [from, to] = process.env.MW_TEMPLATE_ID.split(":");
  await page.route(/templates/, async (route) => {
    const res = await route.fetch();
    const type = res.headers()["content-type"] ?? "";
    if (!type.includes("json")) return route.fulfill({ response: res });
    const body = (await res.text()).replace(new RegExp(`"id"\\s*:\\s*"${from}"`, "g"), `"id":"${to}"`);
    return route.fulfill({ response: res, body });
  });
}
await page.goto(url, { waitUntil: "load" });
await page.waitForTimeout(12000);
// Buttons by visible text or by aria-label (the transport buttons are icons), in English or French.
const click = (names) =>
  page.evaluate((names) => {
    const label = (x) => `${x.textContent.trim()} ${x.getAttribute("aria-label") ?? ""}`;
    const b = [...document.querySelectorAll("button")].find((x) => names.some((n) => label(x).includes(n)));
    b?.click();
    return b ? label(b) : null;
  }, names);
await click(["Skip", "Passer"]);
await page.waitForTimeout(1000);
console.log("play:", await click(["Play", "Lecture"]));
await page.waitForTimeout(Number(playArg) * 1000);
await click(["Pause"]);
for (const mode of modes.split(",")) {
  if (mode.startsWith("route=")) {
    // route=<button text>: picks a route by its button (e.g. route=Téléphérique, route=Voiture), then the next modes ride it
    console.log("route:", await click([mode.slice(6)]));
    await page.waitForTimeout(800);
    continue;
  }
  if (mode.startsWith("look=")) {
    // look=<yaw degrees>[,<pitch degrees>] is written look=90:-10 here: turns the passenger's head (the ride keeps going)
    const [yaw, pitch = "0"] = mode.slice(5).split(":");
    await page.evaluate(([y, p]) => globalThis.__mwNav.setRideLook((y * Math.PI) / 180, (p * Math.PI) / 180), [Number(yaw), Number(pitch)]);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${prefix}-look${yaw}.png`, timeout: 120000 });
    console.log("shot look", yaw);
    continue;
  }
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
          if (d < 4 && ahead > -1) {
            // height of the instance's geometry in world metres (bounding box times the instance and parent scale)
            o.geometry.computeBoundingBox?.();
            const bb = o.geometry.boundingBox;
            const a = o.isInstancedMesh ? o.instanceMatrix.array : null;
            const sy = (a ? Math.hypot(a[k * 16 + 4], a[k * 16 + 5], a[k * 16 + 6]) : 1) * Math.hypot(m[4], m[5], m[6]);
            out.push([o.name, k, +d.toFixed(2), +(wy - e[13]).toFixed(2), bb ? +((bb.max.y - bb.min.y) * sy).toFixed(2) : null]);
          }
        }
      });
      // the eye in the local space of the first pod (model units after the fit), to see where it sits in the model
      const pods = w.scene.getObjectByName("tour:pods");
      if (pods) {
        const a = pods.instanceMatrix.array;
        const M = pods.matrixWorld.clone ? pods.matrixWorld.clone() : null;
        if (M) {
          const I = M.clone().multiply(M.clone().fromArray(a.slice(0, 16))).invert();
          const v = c.position.clone().applyMatrix4(c.parent ? c.parent.matrixWorld : M.identity()).applyMatrix4(I);
          pods.geometry.computeBoundingBox();
          out.push(["eye-in-pod", +v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3), JSON.stringify(pods.geometry.boundingBox)]);
        }
      }
      return out.slice(0, 30);
    })));
  }
  await page.screenshot({ path: `${prefix}-${mode}.png`, timeout: 120000 });
  console.log("shot", mode);
  const frames = Number(process.env.MW_FRAMES ?? 0);
  if (frames > 0) {
    await click(["Play", "Lecture"]);
    for (let f = 0; f < frames; f++) {
      await page.screenshot({ path: `${prefix}-${mode}-f${String(f).padStart(2, "0")}.png`, timeout: 120000 });
      await page.waitForTimeout(120);
    }
    await click(["Pause"]);
    console.log("frames", mode, frames);
  }
}
await browser.close();

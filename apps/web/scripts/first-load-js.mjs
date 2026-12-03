#!/usr/bin/env node
/**
 * First-load JavaScript of library pages (ui-redesign U11): gzip size of the scripts fetched before the `load` event,
 * and how much of it is three.js (must be 0: the 3D code is lazy). Needs a production server:
 *   pnpm -C apps/web exec next build && pnpm -C apps/web exec next start -p 3002
 *   node apps/web/scripts/first-load-js.mjs        (env MW_BASE, default http://localhost:3002)
 */
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { gzipSync } from "node:zlib";
const base = process.env.MW_BASE ?? "http://localhost:3002";
const b = await chromium.launch({
  executablePath: join(
    homedir(),
    ".cache/ms-playwright/chromium-1248/chrome-linux64/chrome",
  ),
  args: ["--no-sandbox"],
});
for (const path of ["/", "/templates"]) {
  const ctx = await b.newContext();
  const p = await ctx.newPage();
  const before = new Set();
  let loaded = false;
  p.on("request", (r) => {
    if (r.resourceType() === "script" && !loaded) before.add(r.url());
  });
  p.on("load", () => {
    loaded = true;
  });
  await p.goto(base + path, { waitUntil: "load" });
  let gz = 0,
    three = 0;
  const big = [];
  for (const u of before) {
    const body = await (await p.request.get(u)).body();
    const g = gzipSync(body).length;
    gz += g;
    const t =
      body.toString().includes("WEBGL_multi_draw") ||
      body.toString().includes('"BufferGeometry"');
    if (t) three += g;
    big.push(Math.round(g / 1024));
  }
  big.sort((a, b2) => b2 - a);
  console.log(
    path,
    "first load gzip KB",
    Math.round(gz / 1024),
    "three.js",
    Math.round(three / 1024),
    "largest",
    big.slice(0, 6).join(","),
  );
  await ctx.close();
}
await b.close();

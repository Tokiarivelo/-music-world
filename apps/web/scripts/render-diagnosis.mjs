#!/usr/bin/env node
/**
 * Render diagnosis (15-render-quality task 0.1): screenshots of the Explore view on a phone and on desktop, plus the
 * renderer facts that explain them (pixel ratio, tone mapping, lights, fog, materials, mean luminance).
 *
 * Needs a running `next dev` (the `window.__mwWorld` hook exists only in development):
 *   make dev-web
 *   node apps/web/scripts/render-diagnosis.mjs [baseUrl] [--shots=docs/screenshots/render] [--path=/play/demo]
 *     [--tag=demo] [--at=0.6]
 *
 * `MW_ANGLE=vulkan` renders on the GPU; SwiftShader (default) works everywhere but is slow.
 * Phone profiles override `navigator.hardwareConcurrency` and `navigator.deviceMemory` the way a real phone reports them
 * (Chrome rounds memory down to a power of two and caps it at 8).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const base = args.find((a) => !a.startsWith('--')) ?? 'http://localhost:3000';
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const shots = opt('shots', 'docs/screenshots/render');
const path = opt('path', '/play/demo');
const tag = opt('tag', 'demo');
const at = Number(opt('at', '0.6')); // share of the song to seek to before the shot
const executablePath =
  process.env.MW_CHROMIUM ?? join(homedir(), '.cache/ms-playwright/chromium-1248/chrome-linux64/chrome');
const angle = process.env.MW_ANGLE ?? 'swiftshader';

const PROFILES = [
  { id: 'desktop', viewport: { width: 1440, height: 900 }, dpr: 1, mobile: false, cores: 12, memory: 8 },
  { id: 'phone-mid', viewport: { width: 390, height: 844 }, dpr: 3, mobile: true, cores: 8, memory: 4 },
  { id: 'phone-high', viewport: { width: 390, height: 844 }, dpr: 3, mobile: true, cores: 8, memory: 8 },
];

const browser = await chromium.launch({
  executablePath,
  args: [`--use-angle=${angle}`, '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
await mkdir(shots, { recursive: true });
const report = {};

for (const p of PROFILES) {
  const ctx = await browser.newContext({
    locale: 'en-US',
    viewport: p.viewport,
    deviceScaleFactor: p.dpr,
    isMobile: p.mobile,
    hasTouch: p.mobile,
  });
  await ctx.addInitScript(([cores, memory]) => {
    Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => cores });
    Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => memory });
  }, [p.cores, p.memory]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  await page.goto(base + path, { waitUntil: 'load' });
  await page.waitForFunction(() => globalThis.__mwWorld, null, { timeout: 120_000 });
  await page.waitForTimeout(6000);
  for (const n of ['Skip', 'Hide this hint']) await page.getByRole('button', { name: n }).dispatchEvent('click', {}, { timeout: 1500 }).catch(() => {});
  await page.getByRole('button', { name: 'Explore' }).dispatchEvent('click', {}, { timeout: 3000 }).catch(() => errors.push('no Explore button'));
  // Seek to a point where the world is built (worldStateAt is pure: a seek shows the same world as playing there).
  const seek = await page.getByRole('slider', { name: 'Song position' }).first().boundingBox({ timeout: 3000 }).catch(() => null);
  if (seek) await page.mouse.click(seek.x + seek.width * at, seek.y + seek.height / 2);
  else errors.push('no seek slider');
  await page.waitForTimeout(8000);
  const png = await page.screenshot();
  await writeFile(join(shots, `before-${tag}-${p.id}.png`), png);

  const facts = await page.evaluate(async (b64) => {
    const w = globalThis.__mwWorld;
    const r = w.renderer;
    const canvas = r.domElement;
    const gl = r.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const lights = [];
    const materials = {};
    let toneMappedOff = 0;
    w.scene.traverse((o) => {
      if (o.isLight) lights.push({ type: o.type, intensity: +o.intensity.toFixed(3), color: o.color.getHexString(), castShadow: o.castShadow });
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      if (o.visible) for (const m of ms) {
        materials[m.type] = (materials[m.type] ?? 0) + 1;
        if (m.toneMapped === false) toneMappedOff++;
      }
    });
    const fog = w.scene.fog;
    const bg = w.scene.background;
    // Mean luminance and dark share of the screenshot (sRGB, Rec. 709 weights).
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c2 = new OffscreenCanvas(img.width, img.height).getContext('2d');
    c2.drawImage(img, 0, 0);
    const px = c2.getImageData(0, 0, img.width, img.height).data;
    let sum = 0, dark = 0, n = 0;
    for (let i = 0; i < px.length; i += 16) {
      const y = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      sum += y; n++;
      if (y < 25) dark++;
    }
    return {
      gpu: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'masked',
      devicePixelRatio: globalThis.devicePixelRatio,
      rendererPixelRatio: r.getPixelRatio(),
      drawingBuffer: `${canvas.width}x${canvas.height}`,
      css: `${canvas.clientWidth}x${canvas.clientHeight}`,
      hardwareConcurrency: navigator.hardwareConcurrency,
      deviceMemory: navigator.deviceMemory,
      toneMapping: r.toneMapping,
      toneMappingExposure: r.toneMappingExposure,
      outputColorSpace: r.outputColorSpace,
      shadowMap: r.shadowMap.enabled,
      environment: !!w.scene.environment,
      background: bg ? (bg.isColor ? `#${bg.getHexString()}` : bg.type ?? 'texture') : null,
      fog: fog ? { type: fog.type, color: `#${fog.color.getHexString()}`, near: fog.near, far: fog.far, density: fog.density } : null,
      cameraFar: w.camera.far,
      lights,
      materials,
      toneMappedOff,
      drawCalls: r.info.render.calls,
      triangles: r.info.render.triangles,
      meanLuminance: +(sum / n).toFixed(1),
      darkShare: +(dark / n).toFixed(3),
    };
  }, png.toString('base64'));
  facts.songTime = await page.getByRole('slider', { name: 'Song position' }).first().getAttribute('aria-valuetext').catch(() => null);
  facts.errors = errors;
  report[p.id] = facts;
  console.log(p.id, JSON.stringify(facts));
  await ctx.close();
}
await writeFile(join(shots, `diagnosis-${tag}.json`), JSON.stringify({ angle, path, report }, null, 2) + '\n');
await browser.close();

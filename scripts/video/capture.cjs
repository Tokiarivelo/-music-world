// Demo video capture (docs/video-scenario.md). Drives the local production build (proxy on :3000) in a headed,
// fullscreen Chrome on the real screen and records one clip per scene with ffmpeg (x11grab + PulseAudio monitor).
//   node scripts/video/capture.cjs [--only s1,s3]
// Output: video/raw/<scene>.mkv. Do not touch the mouse or keyboard while it runs.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');

const req = createRequire(
  process.env.PLAYWRIGHT_FROM || path.join(process.env.HOME, 'Documents/Projects/mitsinjo-grid/apps/web/package.json')
);
const { chromium } = req('@playwright/test');

const ROOT = path.resolve(__dirname, '../..');
const RAW = path.join(ROOT, 'video/raw');
const BASE = process.env.VIDEO_BASE_URL || 'http://localhost:3000';
const LIVING_CITY = '00000000-0000-7000-8000-000000000004';
const CATALOG = [
  ['s6a', '/play/01a2427d-498e-7a8f-a58c-d97b0b82ee6f?template=00000000-0000-7000-8000-000000000009'],
  ['s6b', '/play/demo?template=00000000-0000-7000-8000-000000000004'],
  ['s6c', '/play/01a2429d-1d93-7e6c-b177-a78081891774?template=00000000-0000-7000-8000-00000000000d'],
];
const MONITOR = process.env.PULSE_MONITOR || 'alsa_output.pci-0000_00_1b.0.analog-stereo.monitor';
const argv = process.argv.slice(2);
const ONLY = argv.includes('--only') ? argv[argv.indexOf('--only') + 1].split(',') : [];
fs.mkdirSync(RAW, { recursive: true });

// Tap the app sound: every connection to an AudioContext's destination is mirrored to a MediaStream recorder.
const AUDIO_TAP_JS = `(() => {
  const orig = AudioNode.prototype.connect;
  const taps = new WeakMap();
  const tapOf = (ctx) => { let t = taps.get(ctx); if (!t) { t = ctx.createMediaStreamDestination(); taps.set(ctx, t); (window.__taps ||= []).push(t);
    if (!window.__rec) { window.__chunks = []; window.__rec = new MediaRecorder(t.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 256000 });
      window.__rec.ondataavailable = (e) => window.__chunks.push(e.data); window.__rec.start(250); window.__recT0 = performance.now(); } } return t; };
  AudioNode.prototype.connect = function (dest, ...rest) {
    const r = orig.call(this, dest, ...rest);
    if (dest && dest instanceof AudioDestinationNode) orig.call(this, tapOf(dest.context));
    return r;
  };
  window.__recStart = () => { window.__mark = performance.now(); return true; };
  window.__recStop = () => new Promise((res) => { if (!window.__rec) return res(''); window.__rec.onstop = async () => {
    const b = new Blob(window.__chunks, { type: 'audio/webm' }); const buf = new Uint8Array(await b.arrayBuffer());
    let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    const out = JSON.stringify({ b64: btoa(s), offset: (window.__recT0 - window.__mark) / 1000 });
    const t = window.__taps[0]; window.__chunks = []; window.__rec = new MediaRecorder(t.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 256000 });
    window.__rec.ondataavailable = (e) => window.__chunks.push(e.data); window.__rec.start(250); window.__recT0 = performance.now();
    res(out); }; window.__rec.stop(); });
})();`;
const CURSOR_JS = `(() => { const add = () => { if (window.__vcur) return;
  const s = document.createElement('style');
  s.textContent = 'nextjs-portal{display:none!important} ::-webkit-scrollbar{display:none} #__vcur{position:fixed;left:0;top:0;width:40px;height:40px;pointer-events:none;z-index:2147483647;transition:transform 90ms ease-out;transform-origin:4px 3px;filter:drop-shadow(0 3px 6px rgba(0,0,0,.55))}';
  document.head.appendChild(s);
  const c = document.createElement('div'); c.id='__vcur';
  c.innerHTML = '<svg viewBox="0 0 24 24" width="40" height="40"><path d="M4 3l15 8.5-6.6 1.6 3.9 6.9-2.6 1.5-3.9-6.9L5 19.6z" fill="#fff" stroke="#0b1220" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  document.body.appendChild(c); window.__vcur = c;
  addEventListener('mousemove', e => { c.style.left = e.clientX+'px'; c.style.top = e.clientY+'px'; }, true);
  addEventListener('mousedown', () => { c.style.transform='scale(.85)'; }, true);
  addEventListener('mouseup', () => { c.style.transform='scale(1)'; }, true);
}; if (document.body) add(); else addEventListener('DOMContentLoaded', add); })();`;

// Frames come from the page itself (CDP screencast, independent of the windows on screen); sound from the
// PulseAudio monitor. stopRec turns the timestamped JPEGs into a constant 30 fps clip muxed with the sound.
async function startRec(page, id) {
  const dir = path.join(RAW, id);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', async (f) => {
    const file = path.join(dir, `${String(frames.length).padStart(5, '0')}.jpg`);
    fs.writeFileSync(file, Buffer.from(f.data, 'base64'));
    frames.push({ file, ts: f.metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  const wav = path.join(dir, 'audio.webm');
  const t0 = Date.now() / 1000;
  const ff = { page, t0 };
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  return { cdp, ff, frames, dir, wav, id, t0, page, markT: t0 };
}
async function stopRec(rec) {
  await rec.cdp.send('Page.stopScreencast').catch(() => {});
  const t1 = Date.now() / 1000;
  const b64 = await rec.page.evaluate(() => window.__recStop && window.__recStop()).catch(() => '');
  const got = b64 ? JSON.parse(b64) : null;
  const hasAudio = !!got;
  if (hasAudio) fs.writeFileSync(rec.wav, Buffer.from(got.b64, 'base64'));
  // offset > 0: the sound started after the picture; < 0: the sound started before (skip it).
  const aOff = hasAudio ? got.offset + (rec.markT - rec.t0) : 0;
  const fr = rec.frames;
  if (!fr.length) return console.log('  ! no frames');
  const lines = [];
  // First frame held from the start of the recording, so picture and sound share t0.
  const starts = fr.map((f) => f.ts);
  starts[0] = Math.min(starts[0], rec.t0);
  for (let i = 0; i < fr.length; i++) {
    const end = i + 1 < fr.length ? starts[i + 1] : t1;
    lines.push(`file '${fr[i].file}'`, `duration ${Math.max(0.001, end - starts[i]).toFixed(4)}`);
  }
  lines.push(`file '${fr[fr.length - 1].file}'`);
  fs.writeFileSync(path.join(rec.dir, 'frames.txt'), lines.join('\n'));
  await new Promise((r) =>
    spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(rec.dir, 'frames.txt'),
      ...(hasAudio ? (aOff >= 0 ? ['-itsoffset', aOff.toFixed(3), '-i', rec.wav] : ['-ss', (-aOff).toFixed(3), '-i', rec.wav]) : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']),
      '-af', 'aresample=async=1:first_pts=0', '-shortest',
      '-vf', 'fps=30,scale=1920:1080,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-c:a', 'pcm_s16le',
      path.join(RAW, `${rec.id}.mkv`)], { stdio: 'inherit' }).on('close', r)
  );
  console.log(`  ${rec.id}: audio ${hasAudio}, ${fr.length} frames, ${(t1 - rec.t0).toFixed(1)} s`);
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=vulkan', '--enable-features=Vulkan',
      '--force-device-scale-factor=1', '--lang=en-US',
      '--autoplay-policy=no-user-gesture-required', '--disable-features=Translate,TranslateUI', '--disable-infobars'],
  });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: 'en-US' });
  await ctx.addInitScript(CURSOR_JS);
  await ctx.addInitScript(AUDIO_TAP_JS);
  const page = await ctx.newPage();
  const wait = (ms) => page.waitForTimeout(ms);
  const btn = (name) => page.getByRole('button', { name, exact: true }).first();
  // Glide the cursor on a slight arc, then click (motion-design § 3).
  let cur = { x: 960, y: 540 };
  async function glide(x, y, ms = 550) {
    const steps = Math.round(ms / 16);
    const sx = cur.x, sy = cur.y, bend = Math.hypot(x - sx, y - sy) * 0.12;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      const ox = -(y - sy) / (Math.hypot(x - sx, y - sy) || 1) * bend * Math.sin(Math.PI * e);
      const oy = (x - sx) / (Math.hypot(x - sx, y - sy) || 1) * bend * Math.sin(Math.PI * e);
      await page.mouse.move(sx + (x - sx) * e + ox, sy + (y - sy) * e + oy);
      await wait(16);
    }
    cur = { x, y };
  }
  async function press(locator, hold = 900) {
    try {
      const b = await locator.boundingBox({ timeout: 1500 }).catch(() => null);
      if (b) await glide(b.x + b.width / 2, b.y + b.height / 2);
      await locator.dispatchEvent('click', {}, { timeout: 3000 });
    } catch (e) {
      console.log('  ! skip', String(e).slice(0, 100));
    }
    await wait(hold);
  }
  async function openWorld(url, warmMs = 9000) {
    await page.goto(BASE + url, { waitUntil: 'load' });
    if (curRec) curRec.markT = Date.now() / 1000;
    await page.evaluate(() => window.__recStart()).catch(() => {});
    await wait(warmMs);
    for (const n of ['Skip', 'Hide this hint']) await btn(n).dispatchEvent('click', {}, { timeout: 1500 }).catch(() => {});
  }
  // Explore view, zoomed in towards the city (motion-design: one focal point, slow push-in).
  async function explore(zoom = 10) {
    await btn('Explore').dispatchEvent('click').catch(() => {});
    await wait(800);
    await page.mouse.move(960, 560);
    for (let i = 0; i < zoom; i++) { await page.mouse.wheel(0, -120); await wait(90); }
  }
  // Slow orbit: a long, eased drag across the canvas while the song plays.
  async function orbit(ms, dx = 420) {
    await page.mouse.move(700, 600);
    await page.mouse.down();
    const steps = Math.round(ms / 120);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      await page.mouse.move(700 + dx * e, 600 - 30 * Math.sin(Math.PI * t), { steps: 4 });
      await wait(60);
    }
    await page.mouse.up();
  }
  let curRec = null;
  async function shot(id, fn) {
    if (ONLY.length && !ONLY.includes(id)) return;
    console.log('▶', id);
    const rec = await startRec(page, id);
    curRec = rec;
    await page.evaluate(() => window.__recStart && window.__recStart()).catch(() => {});
    await wait(300);
    await fn();
    await stopRec(rec);
  }

  // Main demo: Everybody Loves My Baby in Living City (scenario § 1).
  const MAIN = `/play/01a24292-41e2-7929-9e4d-45b07227b642?template=${LIVING_CITY}`;
  // Warm up: compile shaders and load every world once.
  if (!ONLY.length || ONLY.some((s) => ['s1', 's3'].includes(s))) await openWorld(MAIN, 12000);

  // Scene 1: hook, Living City builds itself from the first bar, Explore view, slow orbit.
  await shot('s1', async () => {
    await openWorld(MAIN, 7000);
    await explore(10);
    await btn('Play').dispatchEvent('click');
    await orbit(9000, 380);
    await orbit(9000, 380);
  });

  // Scene 2: upload page (the deployed flow shown on the local build), library.
  await shot('s2', async () => {
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await wait(3000);
    await press(page.getByRole('link', { name: 'Add song' }).or(page.getByRole('button', { name: 'Add song' })).first(), 2500);
    const input = page.locator('input[type=file]').first();
    await input.setInputFiles(path.join(ROOT, 'apps/web/public/demo/neon-nocturne.mp3')).catch((e) => console.log('  ! file', String(e).slice(0, 80)));
    await wait(16000);
  });

  // Scenes 3, 4, 5, 7: one continuous take on the main demo song in Living City.
  await shot('s3', async () => {
    await openWorld(MAIN, 7000);
    await explore(10);
    await btn('Play').dispatchEvent('click');
    await wait(3000);
    await press(btn('Open the side panel'), 1200);
    await press(page.getByRole('tab', { name: 'World', exact: true }).or(btn('World')).first(), 1500);
    const ctl = (re) => page.getByRole('switch', { name: re }).or(page.getByRole('checkbox', { name: re })).or(page.getByRole('button', { name: re })).or(page.getByText(re)).first();
    const voice = (await ctl(/^vocals$/i).count()) ? ctl(/^vocals$/i) : null;
    const drums = ctl(/^drums$/i);
    console.log('  layers', !!voice, JSON.stringify(await page.$$eval('button,[role=switch],[role=checkbox]', (bs) => bs.filter((x) => x.offsetParent).map((x) => (x.getAttribute('aria-label') || x.textContent.trim()).slice(0, 24)))));
    if (voice) {
      await press(voice, 3500);
      await press(voice, 2500);
      await press(drums, 3000);
      await press(drums, 1500);
    } else await orbit(6000, 300);
    await press(btn('Close the side panel'), 800);
  });
  await shot('s4', async () => {
    await press(btn('View'), 900);
    for (const w of ['Rain', 'Storm', 'Sunset', 'Night', 'Clear']) await press(btn(w), 2400);
    await press(btn('View'), 300);
    if (await btn('Rain').isVisible().catch(() => false)) await page.mouse.click(1500, 300);
    await wait(600);
  });
  await shot('s5', async () => {
    await press(btn('Pause'), 700);
    await press(btn('Play with the notes'), 1500);
    for (const [x, y] of [[620, 640], [820, 600], [1040, 560], [1260, 520]]) {
      await glide(x, y, 450);
      await page.mouse.down(); await page.mouse.up();
      await wait(700);
    }
    await press(btn('Play with the notes'), 500);
    await press(btn('Play'), 1500);
  });
  // Scene 7: Explore, then the rides (car, metro, cable car), Walk, back to Explore.
  await shot('s7', async () => {
    await press(btn('Explore'), 600);
    await orbit(2500, 250);
    await press(btn('Ride'), 800);
    await press(btn('Car 1'), 3500);
    await press(btn('Line A 1'), 3500);
    await press(btn('Cable car 1'), 3500);
    await press(btn('Walk'), 3000);
    await press(btn('Explore'), 600);
    await explore(9);
    await wait(1500);
  });

  // Scene 6: the other songs, each in its assigned world, overview only (no parameter change).
  for (const [id, url] of CATALOG)
    await shot(id, async () => {
      await openWorld(url, 9000);
      await btn('Play').dispatchEvent('click');
      await wait(1200);
      await explore(10);
      await wait(800);
      await btn('Explore').dispatchEvent('click').catch(() => {});
      await orbit(8000, 360);
    });

  // Scene 9: community store and editor.
  await shot('s9', async () => {
    await page.goto(BASE + '/templates', { waitUntil: 'load' });
    await wait(2500);
    await page.mouse.wheel(0, 500); await wait(2000);
    await page.mouse.wheel(0, -500); await wait(1500);
    await page.goto(BASE + '/editor', { waitUntil: 'load' });
    await wait(7000);
  });

  // Scene 10: the real .kiro workspace output of kiro-scene.sh, shown as a terminal.
  const kiroHtml = (txt, title) => `<html><body style="margin:0;background:#0d1020;color:#d7dcf5;font:30px/1.35 'DejaVu Sans Mono',monospace;padding:60px 90px;overflow:hidden">
    <div style="color:#8b93c9;margin-bottom:24px">$ ${title}</div><pre style="margin:0;white-space:pre-wrap">${txt.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\[x\]/g, '<span style="color:#5ee6a8">[x]</span>')}</pre></body></html>`;
  await shot('s10', async () => {
    for (const [v, ms] of [['tree', 3500], ['tasks', 5000], ['log', 4000], ['skills', 2200], ['hooks', 2200], ['handoff', 2500]]) {
      const txt = fs.readFileSync(path.join(ROOT, 'video/kiro', `${v}.txt`), 'utf8');
      await page.setContent(kiroHtml(txt, `scripts/video/kiro-scene.sh ${v}`));
      await wait(ms);
    }
  });

  await browser.close();
  console.log('done');
})();

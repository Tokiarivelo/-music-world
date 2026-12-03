#!/usr/bin/env node
/**
 * Keyboard paths (ui-redesign U11): every main workflow done with Tab, Enter, Space and Esc only, no pointer.
 * Needs `next dev` (default :3001). Run it from `apps/web`.  node apps/web/scripts/keyboard-check.mjs
 * Exit code 1 when a step cannot be reached. Env: `MW_BASE`.
 */
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const base = process.env.MW_BASE ?? "http://localhost:3001";
const MAX_TABS = 80;
const browser = await chromium.launch({
  executablePath: join(homedir(), ".cache/ms-playwright/chromium-1248/chrome-linux64/chrome"),
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await context.addCookies([{ name: "mw_locale", value: "en", url: base }]);
const page = await context.newPage();
let failures = 0;

/** Accessible-ish name of the focused element: aria-label, else its text. */
const focusedName = () =>
  page.evaluate(() => {
    const el = document.activeElement;
    return el ? (el.getAttribute("aria-label") ?? el.textContent ?? "").trim() : "";
  });

/** Presses Tab until the focused element's name matches, then returns true; false after MAX_TABS. */
async function tabTo(pattern) {
  for (let i = 0; i < MAX_TABS; i++) {
    await page.keyboard.press("Tab");
    if (pattern.test(await focusedName())) return true;
  }
  return false;
}

async function step(label, run) {
  try {
    const ok = await run();
    console.log(`${ok ? "ok  " : "FAIL"} ${label}`);
    if (!ok) failures++;
  } catch (error) {
    failures++;
    console.log(`FAIL ${label}: ${String(error).split("\n")[0]}`);
  }
}

// 1. Add a song: the drawer opens from the top bar and closes with Esc.
await page.goto(`${base}/`, { waitUntil: "load" });
await page.waitForTimeout(1500);
await step("library: Tab to Add song, Enter opens the drawer", async () => {
  if (!(await tabTo(/^Add song$/))) return false;
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  return (await page.getByRole("dialog", { name: "Add a song" }).count()) === 1;
});
await step("drawer: focus inside, Esc closes it", async () => {
  const inside = await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  return inside && (await page.getByRole("dialog", { name: "Add a song" }).count()) === 0;
});

// 2. Play: open the demo and start it with Space.
await step("library: Tab to Play the demo, Enter opens the player", async () => {
  if (!(await tabTo(/^Play the demo$/))) return false;
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/play\/demo/, { timeout: 60000 });
  return true;
});
await page.getByRole("button", { name: "Play", exact: true }).first().waitFor({ timeout: 90000 });
const skip = page.getByRole("button", { name: "Skip" });
if (await skip.count()) {
  await skip.focus();
  await page.keyboard.press("Enter");
}
await step("player: Space plays", async () => {
  await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
  await page.keyboard.press("Space");
  await page.waitForTimeout(800);
  return (await page.getByRole("button", { name: "Pause", exact: true }).count()) > 0;
});

// 3. Change the world: side panel, World tab, Change the world.
await step("player: Tab to the side panel button, Enter, arrows to the World tab", async () => {
  if (!(await tabTo(/^Open the side panel$/))) return false;
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  if (!(await tabTo(/^Up next$/))) return false;
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  return (await focusedName()) === "World";
});
await step("player: Tab to Change the world, Enter opens the picker", async () => {
  if (!(await tabTo(/^Change the world$/))) return false;
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  return (await page.getByRole("dialog").count()) > 0;
});
await step("player: ? opens the shortcut sheet", async () => {
  await page.keyboard.press("Escape");
  await page.keyboard.press("Shift+?");
  await page.waitForTimeout(300);
  const open = (await page.getByRole("dialog", { name: "Keyboard shortcuts" }).count()) === 1;
  await page.keyboard.press("Escape");
  return open;
});

// 4. Apply a store template: Tab to a world tile, Enter selects it, the inspector offers it for the current song.
await page.goto(`${base}/templates`, { waitUntil: "load" });
await page.waitForTimeout(2500);
await step("store: Tab to a world tile, Enter selects it", async () => {
  if (!(await tabTo(/^Living City/))) return false;
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  return page.evaluate(() => document.activeElement?.getAttribute("aria-pressed") === "true");
});
await step("store: Tab reaches Apply to the current song", async () => tabTo(/^Apply to /));

await browser.close();
if (failures > 0) {
  console.error(`${failures} keyboard step(s) failed`);
  process.exit(1);
}

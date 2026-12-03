#!/usr/bin/env node
/**
 * Screenshots of pages in every theme and three widths (design-system checklist). Needs `next dev` (default :3001).
 *   node apps/web/scripts/ui-check.mjs <out-dir> [paths=/] [themes=neon,kiro,studio] [widths=375,768,1280]
 * `paths` is a comma list (`/,/templates,/play/demo`) or `all` for every workspace. Env `MW_LOCALE` (default `en`).
 * Run it from `apps/web` (module resolution). Env: `MW_BASE`.
 */
import { homedir } from "node:os";
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const WORKSPACES = [
  "/",
  "/templates",
  "/upload",
  "/sign-in",
  "/moderation",
  "/play/demo",
  "/editor",
  "/maps",
];
const [
  outDir,
  pathsArg = "/",
  themesArg = "neon,kiro,studio",
  widthsArg = "375,768,1280",
] = process.argv.slice(2);
if (!outDir) {
  console.error("usage: ui-check.mjs <out-dir> [path] [themes] [widths]");
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });
const base = process.env.MW_BASE ?? "http://localhost:3001";
const browser = await chromium.launch({
  executablePath: join(
    homedir(),
    ".cache/ms-playwright/chromium-1248/chrome-linux64/chrome",
  ),
  args: ["--no-sandbox"],
});
const paths = pathsArg === "all" ? WORKSPACES : pathsArg.split(",");
const locale = process.env.MW_LOCALE ?? "en";
let problems = 0;
for (const path of paths) {
  for (const theme of themesArg.split(",")) {
    for (const width of widthsArg.split(",").map(Number)) {
      const context = await browser.newContext({
        viewport: { width, height: Math.round(width * 0.62) + 300 },
      });
      await context.addCookies([
        { name: "mw_theme", value: theme, url: base },
        { name: "mw_locale", value: locale, url: base },
      ]);
      const page = await context.newPage();
      await page.goto(`${base}${path}`, { waitUntil: "load" });
      await page.waitForTimeout(1500);
      const file = join(
        outDir,
        `${path.replace(/\W+/g, "_") || "home"}-${theme}-${width}.png`,
      );
      await page.screenshot({ path: file });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      if (overflow) problems++;
      console.log(file, overflow ? "HORIZONTAL SCROLL" : "ok");
      await context.close();
    }
  }
}
await browser.close();
if (problems > 0) {
  console.error(`${problems} screenshot(s) with a horizontal scroll`);
  process.exit(1);
}

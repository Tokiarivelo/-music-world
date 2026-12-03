#!/usr/bin/env node
/**
 * Accessibility pass (ui-redesign U11): runs axe-core on each workspace in every theme and prints the violations.
 * Needs `next dev` (default :3001). Run it from `apps/web` (module resolution).
 *   node apps/web/scripts/a11y-check.mjs [paths=all] [themes=neon,kiro,studio]
 * Exit code 1 when a serious or critical violation is found. Env: `MW_BASE`, `MW_LOCALE` (default `en`).
 */
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const require = createRequire(import.meta.url);
const AXE = require.resolve("axe-core/axe.min.js");
const WORKSPACES = ["/", "/templates", "/upload", "/sign-in", "/moderation", "/play/demo", "/editor", "/maps"];
const [pathsArg = "all", themesArg = "neon,kiro,studio"] = process.argv.slice(2);
const paths = pathsArg === "all" ? WORKSPACES : pathsArg.split(",");
const base = process.env.MW_BASE ?? "http://localhost:3001";
const locale = process.env.MW_LOCALE ?? "en";

const browser = await chromium.launch({
  executablePath: join(homedir(), ".cache/ms-playwright/chromium-1248/chrome-linux64/chrome"),
  args: ["--no-sandbox"],
});
let blocking = 0;
for (const theme of themesArg.split(",")) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addCookies([
    { name: "mw_theme", value: theme, url: base },
    { name: "mw_locale", value: locale, url: base },
  ]);
  const page = await context.newPage();
  for (const path of paths) {
    await page.goto(`${base}${path}`, { waitUntil: "load", timeout: 120000 });
    await page.waitForTimeout(2500);
    await page.addScriptTag({ path: AXE });
    const result = await page.evaluate(async () => {
      // The 3D canvas is a single labelled image; the dev overlay of Next.js is not part of the app.
      const r = await window.axe.run(document, { exclude: [["nextjs-portal"]], resultTypes: ["violations"] });
      return r.violations.map((v) => ({ id: v.id, impact: v.impact, count: v.nodes.length, target: v.nodes[0]?.target.join(" ") }));
    });
    const serious = result.filter((v) => v.impact === "serious" || v.impact === "critical");
    blocking += serious.length;
    console.log(`${theme} ${path}: ${result.length === 0 ? "no violation" : ""}`);
    for (const v of result) console.log(`  ${v.impact} ${v.id} ×${v.count} (${v.target})`);
  }
  await context.close();
}
await browser.close();
if (blocking > 0) {
  console.error(`${blocking} serious or critical violation(s)`);
  process.exit(1);
}

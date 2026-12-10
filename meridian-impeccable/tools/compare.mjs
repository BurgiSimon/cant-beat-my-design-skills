#!/usr/bin/env node
/**
 * Sets the footer against the shot: photographs the page at 1440 × 808 scrolled to the very bottom (the footer fills
 * the screen there, as in the shot), under reduced motion so the engraving is printed once with the train mid-way,
 * and writes the photograph, the shot scaled to the same size, a 50% blend and a difference image.
 *
 *   node build.mjs --serve &
 *   node meridian/tools/compare.mjs [--out dir] [--motion]   (--motion: let the train run for --wait ms instead)
 *
 * Needs Playwright, and Python with Pillow for the blend.
 */
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const argv = process.argv.slice(2);
const opt = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : d;
};
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(opt("out", "."));
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  ({ chromium } = require("/opt/node22/lib/node_modules/playwright"));
}
const motion = argv.includes("--motion");
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 808 }, deviceScaleFactor: 1, reducedMotion: motion ? "no-preference" : "reduce" });
await ctx.addInitScript(() => sessionStorage.setItem("meridian:seen", "1"));
const page = await ctx.newPage();
const logs = [];
page.on("console", (m) => m.type() === "error" && logs.push(m.text()));
page.on("pageerror", (e) => logs.push(e.message));
await page.goto(opt("url", "http://localhost:4321/meridian/"), { waitUntil: "networkidle" });
await page.evaluate(async () => {
  await document.fonts.ready;
  const y = document.documentElement.scrollHeight;
  if (window.__lenis) window.__lenis.scrollTo(y, { immediate: true });
  window.scrollTo(0, y);
});
await page.waitForTimeout(+opt("wait", 1200));
const mine = path.join(out, "compare-page.png");
await page.screenshot({ path: mine });
await browser.close();
if (logs.length) console.log(logs.join("\n"));
execFileSync(
  "python3",
  [
    "-I",
    "-c",
    `
import sys
from PIL import Image, ImageChops
a = Image.open(sys.argv[1]).convert("RGB")
b = Image.open(sys.argv[2]).convert("RGB").resize(a.size, Image.LANCZOS)
b.save(sys.argv[3] + "/compare-shot.png")
Image.blend(a, b, 0.5).save(sys.argv[3] + "/compare-blend.png")
ImageChops.difference(a, b).save(sys.argv[3] + "/compare-diff.png")
`,
    mine,
    path.join(here, "shot.png"),
    out,
  ],
  { stdio: "inherit" },
);
console.log(`→ ${out}/compare-{page,shot,blend,diff}.png`);

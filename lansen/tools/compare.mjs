#!/usr/bin/env node
/**
 * Photographs the Lansen hero at the shot's size and sets it against the shot.
 *
 *   node build.mjs --serve &            (the site on http://localhost:4321)
 *   node lansen/tools/compare.mjs [out-dir] [--url http://localhost:4321/lansen/]
 *
 * Writes into out-dir (default: lansen/tools/compare/):
 *   page.png      the hero at 1440 × 832 (reduced motion: the painting drawn once, mist gone)
 *   shot.png      the shot, scaled to 1440 × 832
 *   blend.png     the two at 50%: anything doubled is out of place
 *   diff.png      the difference, brightened
 * and prints the mean difference over the whole frame and over the type alone.
 * Needs Playwright (preinstalled here) and Python with Pillow for the blend.
 */
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { promises as fs } from "node:fs";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const urlI = args.indexOf("--url");
const url = urlI >= 0 ? args[urlI + 1] : "http://localhost:4321/lansen/?reduced";
const out = path.resolve(args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--url") || path.join(HERE, "compare"));
await fs.mkdir(out, { recursive: true });

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  ({ chromium } = require("/opt/node22/lib/node_modules/playwright"));
}
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 832 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
await page.goto(url, { waitUntil: "networkidle" });
await page.waitForFunction(() => document.documentElement.classList.contains("is-ready"), null, { timeout: 15000 });
await page.waitForTimeout(800);
await page.screenshot({ path: path.join(out, "page.png") });
await browser.close();

execFileSync("python3", ["-c", `
import sys
from PIL import Image, ImageChops
import numpy as np
out = sys.argv[1]
shot = Image.open(sys.argv[2]).convert("RGB").resize((1440, 832), Image.LANCZOS)
shot.save(out + "/shot.png")
page = Image.open(out + "/page.png").convert("RGB")
Image.blend(shot, page, 0.5).save(out + "/blend.png")
d = np.asarray(ImageChops.difference(shot, page)).astype(float)
Image.fromarray(np.clip(d * 3, 0, 255).astype(np.uint8)).save(out + "/diff.png")
print("mean difference, frame: %.2f" % d.mean())
print("mean difference, type (500..940 x 160..440): %.2f" % d[160:440, 500:940].mean())
print("mean difference, header (0..80): %.2f" % d[0:80].mean())
`, out, path.join(HERE, "shot.webp")], { stdio: "inherit" });
console.log(`→ ${path.relative(process.cwd(), out)}/`);

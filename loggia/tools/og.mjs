#!/usr/bin/env node
/**
 * Renders loggia/assets/img/og.jpg (1200 × 630), the picture a shared link shows: the entrance as it stands, live
 * (The Threshold in Klein blue, the moon on the title's i, the wall label), with the wordmark but without the header's
 * plan, guide and buttons, and without the entrance's two buttons. It is drawn at 1600 × 840 and scaled down, so the
 * title has the room the wide layout gives it.
 *
 *   node build.mjs --serve &        (serves http://localhost:4321)
 *   node loggia/tools/og.mjs [--url http://localhost:4321/loggia/]
 *
 * Needs Playwright with Chromium (a software renderer will do) and ImageMagick's `convert` for the scaling.
 */
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  ({ chromium } = require("/opt/node22/lib/node_modules/playwright"));
}

const argv = process.argv.slice(2);
const i = argv.indexOf("--url");
const base = i >= 0 ? argv[i + 1] : "http://localhost:4321/loggia/";
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../assets/img/og.jpg");
const raw = path.join(tmpdir(), `loggia-og-${process.pid}.png`);

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 840 }, deviceScaleFactor: 1 });
await ctx.route("**/__livereload", (r) => r.abort());
await ctx.addInitScript(() => sessionStorage.setItem("loggia:seen", "1")); // no preloader
const page = await ctx.newPage();
await page.goto(base, { waitUntil: "networkidle" });
await page.waitForFunction(() => document.documentElement.classList.contains("is-ready"), null, { timeout: 60000 });
await page.waitForTimeout(6000); // the portal settles on its first view and the petals are in the air
await page.addStyleTag({
  content: ".skip, .cursor, .focus-marks, .toast, .header__nav, .header__guide, .header__end, .header__btn, .entrance .btn { visibility: hidden !important; }",
});
await page.mouse.move(800, 420); // the pointer at rest in the middle: the planes hang square
await page.waitForTimeout(1500);
await page.screenshot({ path: raw });
await browser.close();
execFileSync("convert", [raw, "-filter", "Lanczos", "-resize", "1200x630", "-strip", "-quality", "84", "-sampling-factor", "4:2:0", out]);
console.log(`→ ${path.relative(process.cwd(), out)}`);

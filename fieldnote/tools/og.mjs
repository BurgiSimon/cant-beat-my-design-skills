#!/usr/bin/env node
/**
 * Renders fieldnote/assets/img/og.jpg (1200 × 630), the picture a shared link shows: the cover as it stands, live
 * (the steel word in the meadow, the masthead, the cover lines and the issue's tapes), without the header's links
 * and the cover's buttons.
 *
 *   node build.mjs --serve &        (serves http://localhost:4321)
 *   node fieldnote/tools/og.mjs [--url http://localhost:4321/fieldnote/]
 *
 * Needs Playwright with Chromium; a software renderer will do (it draws the full field, slowly).
 */
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require("/opt/node22/lib/node_modules/playwright")); }

const argv = process.argv.slice(2);
const i = argv.indexOf("--url");
const base = i >= 0 ? argv[i + 1] : "http://localhost:4321/fieldnote/";
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../assets/img/og.jpg");

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 } });
await ctx.addInitScript(() => sessionStorage.setItem("fieldnote:seen", "1"));   // no intro
const page = await ctx.newPage();
await page.goto(`${base}${base.includes("?") ? "&" : "?"}q=high`, { waitUntil: "networkidle" });
await page.waitForFunction(() => document.querySelector(".cover")?.classList.contains("is-drawn"), null, { timeout: 120000 });
await page.addStyleTag({ content: ".header__nav, .header__end, .header__progress, .cover__acts, .cover__inside, .cursor, .grain { visibility: hidden !important; }" });
await page.waitForTimeout(7000);   // the wind settles into its rhythm and the depth of field finds the word
await page.screenshot({ path: out, type: "jpeg", quality: 82 });
console.log(`→ ${path.relative(process.cwd(), out)}`);
await browser.close();

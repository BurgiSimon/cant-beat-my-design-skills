#!/usr/bin/env node
/**
 * Photographs the Loggia page, for checking work. Prints the page's console errors and warnings.
 *
 *   node build.mjs --serve &        (serves http://localhost:4321; rebuilds on change)
 *   node loggia/tools/shoot.mjs --out /path/shot.png [options]
 *
 * Options:
 *   --w 1440 --h 900       viewport (default 1440 × 900)
 *   --mobile               390 × 844 at 3x, touch (overrides --w/--h)
 *   --at "#pricing"        scroll so this element's top is at the top of the screen (or --y 2400)
 *   --wait 1500            ms to wait after scrolling (animations, reveals)
 *   --full                 the whole page instead of the screen
 *   --el "#pricing"        only this element (scrolled to, waited for 2500 ms unless --wait says otherwise, and
 *                          shot without the fixed header, cursor and toasts)
 *   --reduced              prefers-reduced-motion (everything resting, nothing animates)
 *   --dpr 1                device scale factor (default 1)
 *   --hover "selector"     hover this before shooting
 *   --click "selector"     click this before shooting
 *   --url http://...       default http://localhost:4321/loggia/
 *   --q low|high|auto      the scenes' tier (default low: the 1280-wide layers, which a software renderer draws in
 *                          time; pass --q high for the 2048-wide ones)
 * A second visit in the same tab skips the preloader; this tool always marks the visit as a repeat unless --intro is
 * given.
 */
import { createRequire } from "node:module";

const argv = process.argv.slice(2);
const opt = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : d;
};
const flag = (n) => argv.includes(`--${n}`);
const require = createRequire(import.meta.url);
let chromium, devices;
try {
  ({ chromium, devices } = require("playwright"));
} catch {
  ({ chromium, devices } = require("/opt/node22/lib/node_modules/playwright"));
}

const q = opt("q", "low");
const base = opt("url", "http://localhost:4321/loggia/");
const url = q === "auto" ? base : base + (base.includes("?") ? "&" : "?") + `q=${q}`;
const out = opt("out", "loggia-shot.png");
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctxOpts = flag("mobile")
  ? { ...devices["iPhone 13"], reducedMotion: flag("reduced") ? "reduce" : "no-preference" }
  : {
      viewport: { width: +opt("w", 1440), height: +opt("h", 900) },
      deviceScaleFactor: +opt("dpr", 1),
      reducedMotion: flag("reduced") ? "reduce" : "no-preference",
    };
const ctx = await browser.newContext(ctxOpts);
// the dev server reloads open pages whenever any file changes: block that, so a photograph is not cut short
await ctx.route("**/__livereload", (r) => r.abort());
if (!flag("intro")) await ctx.addInitScript(() => sessionStorage.setItem("loggia:seen", "1"));
const page = await ctx.newPage();
const logs = [];
page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && !m.text().includes("GL Driver Message") && !(m.location()?.url || "").includes("__livereload") && logs.push(`${m.type()}: ${m.text()}`));
page.on("pageerror", (e) => logs.push(`pageerror: ${e.message}`));
// a load that lands while the dev server rebuilds gets a 503: wait and try again
for (let i = 0; i < 10; i++) {
  const res = await page.goto(url, { waitUntil: "networkidle" });
  if (res && res.status() !== 503) break;
  await page.waitForTimeout(1000);
}
await page.waitForFunction(() => document.documentElement.classList.contains("is-ready"), null, { timeout: 15000 }).catch(() => logs.push("note: is-ready never set"));
await page.waitForTimeout(600);

const at = opt("at");
const y = opt("y");
if (at || y) {
  // step down in increments so scroll-driven things (pins, scrubs, reveals) see every stage on the way
  const target = at
    ? await page.evaluate((s) => {
        const el = document.querySelector(s);
        return el ? el.getBoundingClientRect().top + scrollY : null;
      }, at)
    : +y;
  if (target == null) logs.push(`note: ${at} not found`);
  else {
    const steps = 12;
    for (let i = 1; i <= steps; i++) {
      await page.evaluate((v) => {
        if (window.__lenis) window.__lenis.scrollTo(v, { immediate: true });
        window.scrollTo(0, v);
      }, (target * i) / steps);
      await page.waitForTimeout(60);
    }
  }
}
if (opt("hover")) await page.hover(opt("hover")).catch((e) => logs.push(`hover: ${e.message}`));
if (opt("click")) await page.click(opt("click")).catch((e) => logs.push(`click: ${e.message}`));
const el = opt("el");
// an element shot scrolls it into view itself, past lazy images and stages that wake on arrival: give those longer
if (el) await page.locator(el).scrollIntoViewIfNeeded().catch(() => {});
await page.waitForTimeout(+opt("wait", el ? 2500 : 1200));

if (el) {
  // the fixed chrome is not part of the element: keep it out of the picture
  await page.addStyleTag({ content: ".header, .skip, .cursor, .focus-marks, .toast { visibility: hidden !important; }" });
  await page.waitForTimeout(60);
  await (await page.$(el))?.screenshot({ path: out });
}
else await page.screenshot({ path: out, fullPage: flag("full") });
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
if (overflow > 0) logs.push(`horizontal overflow: ${overflow}px`);
console.log(logs.length ? logs.join("\n") : "no console errors");
console.log(`→ ${out}`);
await browser.close();

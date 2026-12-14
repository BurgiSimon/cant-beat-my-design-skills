#!/usr/bin/env node
/**
 * Photographs the Wend page, for checking work. Prints the page's console errors and warnings, and any horizontal
 * overflow.
 *
 *   (the dev server serves http://localhost:4321/wend/ and rebuilds on change)
 *   node wend/tools/shoot.mjs --out /path/shot.png [options]      (without --out: <os tmpdir>/wend-shot.png, never the repo)
 *
 * Where:
 *   --at rome:f1330        a section and a state name, a section and p ("rome:0.5"), or "#rome" (its arrival: the end of its seam). Jumps there
 *                          with no ballast (the spring is snapped), then waits for window.__wend.settled().
 *   --y 2400               a scroll position instead
 *   --series "rome:0,rome:0.055,rome:0.11"   many positions in one browser; %s in --out is replaced by each position
 *                          (":" → "-"), e.g. --out /tmp/obscura-%s.png
 *   --back                 approach each position from p + 0.08 (from below: the spring glides back up to it)
 *   --el "#rome"           only this element's box (the fixed header, the PA and the debug panel are hidden)
 *   --full                 the whole page
 * The page:
 *   --w 1440 --h 900       viewport (default 1440 × 900); --dpr 1 (default 1)
 *   --mobile               390 × 844, DPR 3, touch (an iPhone 13); --w, --h and --dpr still apply (e.g. --w 360 --h 740)
 *   --calm                 prefers-reduced-motion → calm → the poster book
 *   --poster               ?poster: the poster book without calm
 *   --q full|lite          the quality tier (default full: never measured, so a software renderer stays live)
 *   --tier s|l             the texture tier (default s: the 1280 frames, which a software renderer draws in time)
 *   --holes                ?holes: every plane's holes painted #FF00FF on a #FF00FF clear (any magenta = a hole)
 *   --debug                ?sky=debug: the leg, p, s, V, fps, tier, GPU estimate and the layout boxes
 *   --board                show the departure board (by default the visit is marked as boarded)
 *   --url http://…         default http://localhost:4321/wend/
 * Then:
 *   --hover "sel"          hover this before shooting
 *   --click "sel"          click this before shooting
 *   --wait 400             ms to wait after settling (default 300; 600 in the poster book; 2500 with --el)
 *   --notext               make all text transparent (for contrast: shoot the background alone)
 *   --boxes /path/b.json   write every visible text element's box and computed colour (CSS px; scale by "dpr"),
 *                          for tools/contrast.py: { dpr, viewport: { width, height }, boxes: [{ x, y, w, h,
 *                          color: "rgba(r, g, b, a)" (a: its opacity, ancestors' included), size, weight, text,
 *                          selector }] }. Text visually hidden by a clip (inset(50%), rect(0 0 0 0)) is skipped; an
 *                          element that paints its own background (a slip) has its text box trimmed to its own box.
 */
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const argv = process.argv.slice(2);
const opt = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 && argv[i + 1] != null && !argv[i + 1].startsWith("--") ? argv[i + 1] : d;
};
const flag = (n) => argv.includes(`--${n}`);
const require = createRequire(import.meta.url);
let chromium, devices;
try {
  ({ chromium, devices } = require("playwright"));
} catch {
  ({ chromium, devices } = require("/opt/node22/lib/node_modules/playwright"));
}

const base = opt("url", "http://localhost:4321/wend/");
const params = new URLSearchParams();
params.set("q", opt("q", "full"));
params.set("tier", opt("tier", "s"));
if (flag("holes")) params.set("holes", "");
if (flag("debug")) params.set("sky", "debug");
if (flag("poster")) params.set("poster", "");
const series = opt("series") ? opt("series").split(",").map((s) => s.trim()).filter(Boolean) : null;
const positions = series || (opt("at") ? [opt("at")] : [null]);
// the first position goes in the URL, so the page starts there (and loads that leg first)
if (positions[0] && !flag("back")) params.set("at", positions[0].replace(/^#/, ""));
const url = base + (base.includes("?") ? "&" : "?") + params.toString().replace(/=(?=&|$)/g, "");
const out = opt("out", join(tmpdir(), "wend-shot.png")); // never the repo: pass --out into your scratch folder
const calm = flag("calm");
const poster = calm || flag("poster");

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctxOpts = flag("mobile")
  ? {
      ...devices["iPhone 13"],
      viewport: { width: +opt("w", 390), height: +opt("h", 844) }, screen: { width: +opt("w", 390), height: +opt("h", 844) },
      deviceScaleFactor: +opt("dpr", 3), reducedMotion: calm ? "reduce" : "no-preference",
    }
  : {
      viewport: { width: +opt("w", 1440), height: +opt("h", 900) },
      deviceScaleFactor: +opt("dpr", 1),
      reducedMotion: calm ? "reduce" : "no-preference",
    };
const ctx = await browser.newContext(ctxOpts);
// the dev server reloads open pages whenever any file changes: block that, so a photograph is not cut short
await ctx.route("**/__livereload", (r) => r.abort());
if (!flag("board")) await ctx.addInitScript(() => { try { sessionStorage.setItem("wend:boarded", "1"); } catch {} });
const page = await ctx.newPage();
const logs = [];
const quiet = (t) => t.includes("GL Driver Message") || t.includes("GPU stall due to ReadPixels") || t.includes("__livereload");
page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && !quiet(m.text()) && !(m.location()?.url || "").includes("__livereload") && logs.push(`${m.type()}: ${m.text()}`));
page.on("pageerror", (e) => logs.push(`pageerror: ${e.message}`));
page.on("requestfailed", (r) => !r.url().includes("__livereload") && logs.push(`requestfailed: ${r.url()} (${r.failure()?.errorText})`));
page.on("response", (r) => r.status() >= 400 && r.status() !== 503 && !r.url().includes("__livereload") && logs.push(`${r.status()}: ${r.url()}`));

// a load that lands while the dev server rebuilds gets a 503 (or its 404 page): wait and try again
for (let i = 0; i < 15; i++) {
  const res = await page.goto(url, { waitUntil: "load" }).catch(() => null);
  if (res && res.status() < 400 && (await page.waitForFunction(() => window.__wend, null, { timeout: 20000 }).then(() => true, () => false))) break;
  if (i === 14) logs.push("note: window.__wend never appeared");
  logs.length = 0;
  await page.waitForTimeout(1000);
}
const settle = () => page.evaluate(() => window.__wend?.settled()).catch((e) => logs.push(`settled: ${e.message}`));
await settle();

// the poster book's pictures are lazy: walk the page once so a full or element shot has them all
if (poster && (flag("full") || opt("el"))) {
  await page.evaluate(async () => {
    const H = document.documentElement.scrollHeight;
    for (let y = 0; y < H; y += innerHeight * 0.8) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
    scrollTo(0, 0);
    // loaded is not enough: a big capture can drop pictures that are not decoded yet
    await Promise.all([...document.images].map((i) => Promise.race([i.decode().catch(() => {}), new Promise((r) => setTimeout(r, 8000))])));
  });
}
const shots = [];
for (const at of positions) {
  if (at && (flag("back") || at !== positions[0] || poster)) {
    await page.evaluate(async ({ at, back }) => {
      const W = window.__wend, J = W.journey;
      const r = J.resolve(at);
      if (!r) { console.warn(`[shoot] no such position: ${at}`); return; }
      if (back && W.core.mode !== "poster") {
        // start 0.08 further on (in J), snapped; then let the spring glide back to the position
        const s = J.sec(r.id);
        const y = J.yFor(r.id, r.p) + (0.08 / s.P) * s.len;
        let t = J.sections[0];
        for (const q of J.sections) if (q.top <= y + 0.5) t = q;
        J.go(t.id, Math.min(t.P, ((y - t.top) / t.len) * t.P), { snap: true });
        await new Promise((res) => setTimeout(res, 120));
        await W.settled();
        J.go(r.id, r.p, { snap: false });
      } else J.go(r.id, r.p, { snap: true });
    }, { at, back: flag("back") });
    await settle();
  } else if (!at && opt("y")) {
    await page.evaluate((y) => { window.__wend?.core.lenis?.scrollTo(y, { immediate: true, force: true }); scrollTo(0, y); }, +opt("y"));
    await page.waitForTimeout(200);
    await settle();
  }
  if (opt("hover")) await page.hover(opt("hover")).catch((e) => logs.push(`hover: ${e.message}`));
  if (opt("click")) await page.click(opt("click")).catch((e) => logs.push(`click: ${e.message}`));
  const el = opt("el");
  if (el) await page.locator(el).first().scrollIntoViewIfNeeded().catch(() => {});
  await page.waitForTimeout(+opt("wait", el ? 2500 : poster ? 600 : 300));
  if (el || opt("hover") || opt("click")) await settle();

  if (opt("boxes")) {
    const boxes = await page.evaluate(() => {
      const vw = innerWidth, vh = innerHeight;
      // an element's box is the union of its own text nodes (not its children's: they get their own boxes)
      const byEl = new Map();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const sel = (e) => (e.id ? `#${e.id}` : e.tagName.toLowerCase() + (e.classList.length ? "." + [...e.classList].join(".") : ""));
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.nodeValue.trim()) continue;
        const e = n.parentElement;
        if (!e) continue;
        let b = byEl.get(e);
        if (b === null) continue;
        if (!b) {
          const cs = getComputedStyle(e);
          let op = 1;
          for (let a = e; a; a = a.parentElement) { op *= parseFloat(getComputedStyle(a).opacity); if (op < 0.05) break; }
          const hiddenByClip = (el) => { for (let a = el; a && a !== document.body; a = a.parentElement) { const c = getComputedStyle(a); if (/inset\(50%\)|rect\(0(px)? 0(px)? 0(px)? 0(px)?\)/.test(c.clipPath + " " + c.clip)) return true; } return false; };
          if (cs.visibility !== "visible" || cs.display === "none" || op < 0.05 || e.closest(".sr-only, dialog:not([open]), .skydebug, .sky") || hiddenByClip(e)) { byEl.set(e, null); continue; }
          // what an ancestor clips (overflow, or a visually hidden 1 px box) does not show
          let cx0 = 0, cy0 = 0, cx1 = vw, cy1 = vh;
          for (let a = e; a && a !== document.body; a = a.parentElement) {
            const c = getComputedStyle(a);
            if (c.overflowX === "visible" && c.overflowY === "visible" && c.clipPath === "none") continue;
            const r = a.getBoundingClientRect();
            cx0 = Math.max(cx0, r.left); cy0 = Math.max(cy0, r.top); cx1 = Math.min(cx1, r.right); cy1 = Math.min(cy1, r.bottom);
          }
          // a text element on its own slip (a background of its own): the slip is what is behind its letters, so its
          // text box is trimmed to the element's box (tight display type's content area overhangs the slip)
          const bg = cs.backgroundColor.match(/[\d.]+/g);
          if ((bg && bg.length === 4 && parseFloat(bg[3]) > 0.5) || (bg && bg.length === 3) || cs.backgroundImage !== "none") {
            const r = e.getBoundingClientRect();
            cx0 = Math.max(cx0, r.left); cy0 = Math.max(cy0, r.top); cx1 = Math.min(cx1, r.right); cy1 = Math.min(cy1, r.bottom);
          }
          b = { e, cs, op, clip: [cx0, cy0, cx1, cy1], x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, text: "" };
          byEl.set(e, b);
        }
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) {
          if (r.width <= 1 || r.height <= 1) continue;
          const x0 = Math.max(r.left, b.clip[0]), y0 = Math.max(r.top, b.clip[1]), x1 = Math.min(r.right, b.clip[2]), y1 = Math.min(r.bottom, b.clip[3]);
          if (x1 - x0 < 2 || y1 - y0 < 2) continue;
          b.x0 = Math.min(b.x0, x0); b.y0 = Math.min(b.y0, y0); b.x1 = Math.max(b.x1, x1); b.y1 = Math.max(b.y1, y1);
        }
        b.text += n.nodeValue;
      }
      const out = [];
      for (const b of byEl.values()) {
        if (!b || !(b.x1 - b.x0 >= 2 && b.y1 - b.y0 >= 2)) continue;
        const m = b.cs.color.match(/[\d.]+/g).map(Number);
        out.push({
          x: +b.x0.toFixed(1), y: +b.y0.toFixed(1), w: +(b.x1 - b.x0).toFixed(1), h: +(b.y1 - b.y0).toFixed(1),
          color: `rgba(${m[0]}, ${m[1]}, ${m[2]}, ${+((m[3] ?? 1) * b.op).toFixed(3)})`, size: parseFloat(b.cs.fontSize), weight: +b.cs.fontWeight || 400,
          text: b.text.trim().replace(/\s+/g, " ").slice(0, 60), selector: sel(b.e),
        });
      }
      return { dpr: devicePixelRatio, viewport: { width: vw, height: vh }, boxes: out };
    });
    const file = series ? opt("boxes").replace("%s", at.replace(/[:#]/g, "-")) : opt("boxes");
    writeFileSync(file, JSON.stringify(boxes, null, 1));
    logs.push(`note: ${boxes.boxes.length} text boxes → ${file}`);
  }
  if (flag("notext")) {
    await page.addStyleTag({ content: "*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; text-decoration-color: transparent !important; caret-color: transparent !important; } svg text { fill: transparent !important; }" });
    await page.waitForTimeout(60);
  }
  const file = series ? out.replace("%s", (at || "y").replace(/[:#]/g, "-").replace(/^-/, "")) : out;
  if (el) {
    await page.addStyleTag({ content: ".hdr, .skip, .patoast, .skydebug, .cut { visibility: hidden !important; }" });
    await page.waitForTimeout(60);
    const h = await page.$(el);
    if (h) await h.screenshot({ path: file });
    else logs.push(`note: ${el} not found`);
  } else await page.screenshot({ path: file, fullPage: flag("full") });
  const st = await page.evaluate(() => { const s = window.__wend?.state; return s ? `${s.id} p ${s.p.toFixed(3)}${s.seam ? ` · ${s.seam} s ${s.s.toFixed(3)}` : ""} · ${s.time != null ? Math.floor(s.time / 60) + ":" + String(Math.floor(s.time % 60)).padStart(2, "0") : ""}` : "?"; }).catch(() => "?");
  shots.push(`→ ${file}  (${st})`);
}
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
if (overflow > 0) logs.push(`horizontal overflow: ${overflow}px`);
const mode = await page.evaluate(() => [...document.documentElement.classList].filter((c) => ["poster", "calm", "is-live", "is-poster", "board"].includes(c)).join(" "));
console.log(logs.length ? logs.join("\n") : "no console errors");
console.log(`mode: ${mode}`);
console.log(shots.join("\n"));
await browser.close();

#!/usr/bin/env node
// Screenshots of the page through the test hook (SPEC 9).
//
//   node tools/shoot.mjs [--url http://localhost:4420/] [--at comb:0.5 | --y 1200] [--w 1440 --h 900 --dpr 1]
//                        [--mobile] [--calm] [--nogl] [--nojs] [--hover sel] [--click sel] [--wait ms]
//                        [--series] [--intro] [--out file.png | dir/]
//
// --series shoots every section at p 0.35 (or the intro at 0.5 s steps with --intro) into --out (a directory).
// Console errors, page errors and horizontal overflow are reported; the exit code is 1 if any were seen.
// Software WebGL is slow: keep viewports modest and waits generous.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const args = process.argv.slice(2);
const opt = { url: process.env.TG_URL || "http://localhost:4420/", w: 1440, h: 900, dpr: 1, wait: 1200, out: "shot.png" };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  const next = () => args[++i];
  if (a === "--url") opt.url = next();
  else if (a === "--at") opt.at = next();
  else if (a === "--y") opt.y = +next();
  else if (a === "--w") opt.w = +next();
  else if (a === "--h") opt.h = +next();
  else if (a === "--dpr") opt.dpr = +next();
  else if (a === "--mobile") opt.mobile = true;
  else if (a === "--calm") opt.calm = true;
  else if (a === "--nogl") opt.nogl = true;
  else if (a === "--nojs") opt.nojs = true;
  else if (a === "--hover") opt.hover = next();
  else if (a === "--click") opt.click = next();
  else if (a === "--wait") opt.wait = +next();
  else if (a === "--series") opt.series = true;
  else if (a === "--intro") opt.intro = true;
  else if (a === "--out") opt.out = next();
  else if (a === "--full") opt.full = true;
  else {
    console.error(`unknown flag ${a}`);
    process.exit(2);
  }
}
if (opt.mobile && !args.includes("--w")) {
  opt.w = 390;
  opt.h = 844;
}

const q = new URLSearchParams();
if (opt.calm) q.set("calm", "");
if (opt.nogl) q.set("nogl", "");
if (!opt.intro) q.set("nointro", "");
// software GL is slow: keep the FPS ladder from stepping the bath down mid-shoot
q.set("ladder", "0");
const url = `${opt.url}${opt.url.includes("?") ? "&" : "?"}${q.toString().replace(/=(&|$)/g, "$1")}`;

const browser = await chromium.launch({ args: ["--ignore-gpu-blocklist", "--enable-webgl", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext({
  viewport: { width: opt.w, height: opt.h },
  deviceScaleFactor: opt.dpr,
  isMobile: !!opt.mobile,
  hasTouch: !!opt.mobile,
  javaScriptEnabled: !opt.nojs,
  reducedMotion: opt.calm ? "reduce" : "no-preference",
});
const page = await ctx.newPage();
const problems = [];
page.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning") problems.push(`${m.type()}: ${m.text()}`);
});
page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));

const t0 = Date.now();
await page.goto(url, { waitUntil: "load" });
const ready = async () => {
  if (opt.nojs) return;
  await page.waitForFunction(() => window.__tg && window.__tg.ready, null, { timeout: 30000 });
  if (!opt.intro) await page.evaluate(() => window.__tg.ready);
  // ?nointro resolves before the engine is up: wait for the bath (or its fallback) so no shot shows the null bath
  await page.waitForFunction(() => /gl-live|no-gl/.test(document.documentElement.className), null, { timeout: 30000 }).catch(() => problems.push("the bath was not live after 30 s"));
};
const go = async (at) => {
  if (opt.nojs) {
    const [id, p] = at.split(":");
    await page.evaluate(([id, p]) => {
      const el = document.getElementById(id);
      if (el) scrollTo({ top: el.offsetTop + (+p || 0) * el.offsetHeight, behavior: "instant" });
    }, [id, p]);
    return;
  }
  const [id, p] = at.split(":");
  await page.evaluate(([id, p]) => window.__tg.goto(id, +p || 0), [id, p]);
};
const shoot = async (file) => {
  mkdirSync(dirname(file), { recursive: true });
  await page.screenshot({ path: file, fullPage: !!opt.full });
  console.log(`✓ ${file}`);
};
const overflow = () => page.evaluate(() => Math.max(document.documentElement.scrollWidth, innerWidth) - document.documentElement.clientWidth);

if (opt.series && opt.intro) {
  // the intro, every half second
  for (let s = 0; s <= 16; s++) {
    await page.waitForTimeout(Math.max(0, t0 + s * 500 - Date.now()));
    await shoot(join(opt.out, `intro-${String(s * 500).padStart(4, "0")}.png`));
  }
} else {
  await ready();
  if (opt.series) {
    const ids = opt.nojs ? ["cover", "bath", "throw", "comb", "hand", "pull", "edge", "order", "night"] : await page.evaluate(() => window.__tg.store.sections.map((s) => s.id));
    for (const id of ids) {
      await go(`${id}:${id === "cover" || id === "order" || id === "night" ? 0 : 0.35}`);
      if (!opt.nojs) await page.evaluate(() => window.__tg.settled());
      await page.waitForTimeout(opt.wait);
      await shoot(join(opt.out, `${id}.png`));
    }
  } else {
    if (opt.at) await go(opt.at);
    else if (opt.y != null) {
      if (opt.nojs) await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), opt.y);
      else await page.evaluate((y) => window.__tg.scrollTo(y), opt.y);
    }
    if (opt.hover) await page.hover(opt.hover);
    if (opt.click) await page.click(opt.click);
    if (!opt.nojs) await page.evaluate(() => window.__tg.settled());
    await page.waitForTimeout(opt.wait);
    await shoot(opt.out.endsWith("/") ? join(opt.out, "shot.png") : opt.out);
  }
}
const ox = await overflow();
if (ox > 0) problems.push(`horizontal overflow: ${ox}px`);
await browser.close();
if (problems.length) {
  console.log(problems.map((p) => `  ! ${p}`).join("\n"));
  process.exit(1);
}

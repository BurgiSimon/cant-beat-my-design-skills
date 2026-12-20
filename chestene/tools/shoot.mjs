#!/usr/bin/env node
// Screenshots of the hero at a few screen sizes and in every season, plus the whole world at 1:1 for each season,
// for checking the picture.
//
//   node chestene/tools/shoot.mjs [out-dir] [viewport …]
//
// Serves chestene/ itself (no build needed). Viewports are WIDTHxHEIGHT[@DPR][:season], e.g. 1440x900 or
// 390x844@3:winter; by default a laptop, a desktop, an ultrawide, a short laptop, a tablet and two phones in the
// default season, and the laptop in all four seasons. Needs Playwright with Chromium.
import http from "node:http";
import path from "node:path";
import { promises as fs } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.resolve(process.argv[2] || path.join(ROOT, "tools", "out"));
const SEASONS = ["spring", "summer", "autumn", "winter"];
const DEFAULT = [
  "1440x900",
  "1920x1080",
  "2560x1080",
  "1366x768",
  "768x1024@2",
  "390x844@3",
  "360x640@3",
  ...SEASONS.map((s) => `1440x900:${s}`),
];
const VIEWS = (process.argv.slice(3).length ? process.argv.slice(3) : DEFAULT).map((v) => {
  const [spec, season] = v.split(":");
  const [size, dpr] = spec.split("@");
  const [width, height] = size.split("x").map(Number);
  return { width, height, dpr: Number(dpr) || 1, season, name: v.replace("@", "_").replace(":", "-") };
});

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png" };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  let file = path.join(ROOT, decodeURIComponent(url.pathname));
  if (url.pathname.endsWith("/")) file = path.join(file, "index.html");
  try {
    const body = await fs.readFile(file);
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, ok));
const base = `http://localhost:${server.address().port}/`;

await fs.mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const worlds = new Set();
try {
  for (const v of VIEWS) {
    const page = await browser.newPage({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("requestfailed", (r) => errors.push(`failed: ${r.url()}`));
    page.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()}: ${r.url()}`));
    await page.goto(base + (v.season ? `?season=${v.season}` : ""), { waitUntil: "networkidle" });
    await page.waitForFunction(() => document.documentElement.classList.contains("is-drawn"), null, { timeout: 15000 }).catch(() => {});
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT, `hero-${v.name}.png`) });
    const info = await page.evaluate(() => ({ view: document.querySelector("[data-scene]")?.dataset.view, ms: window.__chestene?.paintMs, season: window.__chestene?.season }));
    console.log(`hero ${v.name}: ${info.season}, view ${info.view}, painted in ${info.ms} ms${errors.length ? `\n  errors: ${errors.join("\n  ")}` : ""}`);
    // the whole world at 1:1, once per season
    if (info.season && !worlds.has(info.season)) {
      const data = await page.evaluate(() => window.__chestene?.world());
      if (data) await fs.writeFile(path.join(OUT, `world-${info.season}.png`), Buffer.from(data.split(",")[1], "base64"));
      worlds.add(info.season);
    }
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}

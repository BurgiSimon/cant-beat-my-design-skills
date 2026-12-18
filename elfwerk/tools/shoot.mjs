#!/usr/bin/env node
// Screenshots of the hero and the night footer at a few screen sizes, plus the whole world at 1:1 by day and by night,
// for checking the picture.
//
//   node elfwerk/tools/shoot.mjs [out-dir] [viewport …]
//
// Serves elfwerk/ itself (no build needed). Viewports are WIDTHxHEIGHT[@DPR]; by default a laptop, a desktop,
// an ultrawide and a phone. Needs Playwright with Chromium.
import http from "node:http";
import path from "node:path";
import { promises as fs } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.resolve(process.argv[2] || path.join(ROOT, "tools", "out"));
const VIEWS = (process.argv.slice(3).length ? process.argv.slice(3) : ["1440x900", "1920x1080", "2560x1080", "390x844@3"]).map((v) => {
  const [size, dpr] = v.split("@");
  const [width, height] = size.split("x").map(Number);
  return { width, height, dpr: Number(dpr) || 1, name: v.replace("@", "_") };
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
try {
  for (const v of VIEWS) {
    const page = await browser.newPage({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto(base, { waitUntil: "networkidle" });
    await page.waitForFunction(() => document.documentElement.classList.contains("is-drawn"), null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT, `hero-${v.name}.png`) });
    const view = await page.evaluate(() => document.querySelector("[data-scene]")?.dataset.view);
    console.log(`hero ${v.name}: view ${view}${errors.length ? `\n  errors: ${errors.join("\n  ")}` : ""}`);
    if (v === VIEWS[0]) {
      // the whole world at 1:1, by day and by night, at the moment the stills show
      for (const [name, call] of [["world", "world"], ["world-night", "night"]]) {
        const data = await page.evaluate((call) => window.__elfwerk?.[call](), call);
        if (data) await fs.writeFile(path.join(OUT, `${name}.png`), Buffer.from(data.split(",")[1], "base64"));
      }
    }
    // and the footer, by night
    await page.evaluate(() => window.__elfwerk?.night());
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT, `night-${v.name}.png`) });
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}

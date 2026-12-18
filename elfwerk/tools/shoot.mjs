#!/usr/bin/env node
// Screenshots for checking the picture: at a few screen sizes, the hero by day and by night (the dark theme) and the
// footer; at the first size also the German page's hero; and the whole world at 1:1 by day, by night and at the
// footer's hour.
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

/** Open a page at a viewport in a colour scheme (the page follows it, as nothing was chosen yet), drawn and settled. */
async function open(v, scheme, url = base) {
  const context = await browser.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr, colorScheme: scheme });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.documentElement.classList.contains("is-drawn"), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(200);
  return { page, errors, close: () => context.close() };
}

await fs.mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
try {
  for (const v of VIEWS) {
    for (const scheme of ["light", "dark"]) {
      const { page, errors, close } = await open(v, scheme);
      const name = scheme === "light" ? "hero" : "hero-dark";
      await page.screenshot({ path: path.join(OUT, `${name}-${v.name}.png`) });
      const view = await page.evaluate(() => document.querySelector("[data-scene='hero']")?.dataset.view);
      console.log(`${name} ${v.name}: view ${view}${errors.length ? `\n  errors: ${errors.join("\n  ")}` : ""}`);
      if (scheme === "light") {
        if (v === VIEWS[0]) {
          // the whole world at 1:1, by day, by night and as the footer shows it, at the moments the stills show
          for (const [file, call] of [["world", "world"], ["world-night", "night"], ["world-footer", "footer"]]) {
            const data = await page.evaluate((call) => window.__elfwerk?.[call](), call);
            if (data) await fs.writeFile(path.join(OUT, `${file}.png`), Buffer.from(data.split(",")[1], "base64"));
          }
        }
        // and the footer
        await page.evaluate(() => window.__elfwerk?.footer());
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(250);
        await page.screenshot({ path: path.join(OUT, `footer-${v.name}.png`) });
      }
      await close();
    }
    if (v === VIEWS[0]) {
      const { page, errors, close } = await open(v, "light", `${base}de/`);
      await page.screenshot({ path: path.join(OUT, `hero-de-${v.name}.png`) });
      if (errors.length) console.log(`hero-de ${v.name}: errors: ${errors.join("\n  ")}`);
      await close();
    }
  }
} finally {
  await browser.close();
  server.close();
}

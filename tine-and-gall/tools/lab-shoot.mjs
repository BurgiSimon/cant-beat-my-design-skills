#!/usr/bin/env node
/**
 * Screenshots of the bath lab (tools/lab.html) from the command line, for tuning and for the record.
 *
 *   node tine-and-gall/tools/lab-shoot.mjs --q "plate=3&T=mid" --w 1200 --h 750 --out /tmp/pl3.png
 *   node tine-and-gall/tools/lab-shoot.mjs --batch shots.json        [{ "q": "...", "w": 1200, "h": 750, "out": "..." }, ...]
 *
 * A scene's captures (window.__lab.captures, PNG data URLs) are written beside the shot as <out>-cap<n>.png.
 * Options: --q (lab query, see tools/lab.js; shoot=1 is added), --w/--h (viewport, CSS px; default 1200x750), --dpr (1),
 * --out (png), --port (use a running static server on this port instead of the built-in one), --timeout (ms, 180000).
 * Without --port it serves tine-and-gall/ itself on a free port. Page console errors and warnings are printed; the
 * exit code is 1 if any shot failed or logged an error.
 * WebGL runs in SwiftShader (software): a shot takes seconds. Never runs `playwright install`.
 */
import { createRequire } from "node:module";
import http from "node:http";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require("/opt/node-tools/node_modules/playwright")); }

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".txt": "text/plain" };

async function serve() {
  const server = http.createServer(async (req, res) => {
    try {
      const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
      const file = path.join(SITE, url);
      if (!file.startsWith(SITE)) throw new Error("outside");
      const data = await fs.readFile(file);
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
      res.end(data);
    } catch { res.writeHead(404); res.end("not found"); }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { server, port: server.address().port };
}

const shots = args.includes("--batch")
  ? JSON.parse(await fs.readFile(opt("batch"), "utf8"))
  : [{ q: opt("q", "plate=0"), w: +opt("w", 1200), h: +opt("h", 750), dpr: +opt("dpr", 1), out: opt("out", "lab.png") }];

const own = opt("port") ? null : await serve();
const port = opt("port") || own.port;
const browser = await chromium.launch({ args: ["--ignore-gpu-blocklist", "--enable-webgl", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
let failed = false;
for (const s of shots) {
  const ctx = await browser.newContext({ viewport: { width: s.w || 1200, height: s.h || 750 }, deviceScaleFactor: s.dpr || 1 });
  const page = await ctx.newPage();
  const logs = [];
  // SwiftShader's software compositor reads every WebGL frame back (any bare WebGL2 page logs this): not ours
  const ENV = /GPU stall due to ReadPixels/;
  page.on("console", (m) => { if ((m.type() === "error" || m.type() === "warning") && !ENV.test(m.text())) logs.push(`${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => logs.push(`pageerror: ${e.message}`));
  const t0 = Date.now();
  try {
    await page.goto(`http://127.0.0.1:${port}/tools/lab.html?shoot=1&${s.q || ""}`, { waitUntil: "load", timeout: 180000 });
    await page.waitForFunction(() => !!(window.__lab && window.__lab.done), null, { timeout: 180000 });
    await page.evaluate(() => window.__lab.done);
    await page.waitForTimeout(s.wait ?? 150);
    await fs.mkdir(path.dirname(path.resolve(s.out)), { recursive: true });
    await page.screenshot({ path: s.out });
    // captures a scene made (bath.capture), saved beside the shot as <out>-cap<n>.png
    const caps = await page.evaluate(() => window.__lab.captures || []);
    for (let i = 0; i < caps.length; i++) await fs.writeFile(s.out.replace(/\.png$/, "") + `-cap${i}.png`, Buffer.from(caps[i].split(",")[1], "base64"));
    console.log(`ok   ${s.out}  (${((Date.now() - t0) / 1000).toFixed(1)} s)  ${s.q}`);
  } catch (e) {
    failed = true;
    console.log(`FAIL ${s.out}: ${e.message.split("\n")[0]}`);
  }
  if (logs.length) { failed = failed || logs.some((l) => !l.startsWith("warning")); for (const l of logs) console.log(`     ${l}`); }
  await ctx.close();
}
await browser.close();
own?.server.close();
process.exit(failed ? 1 : 0);

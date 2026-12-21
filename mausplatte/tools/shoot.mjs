// Takes screenshots of the page as the build would serve it, for looking at. Needs Playwright with its Chromium.
//
//   node mausplatte/tools/shoot.mjs "name|1440x900[@2]|query|option|option…" …
//
// Options: path=de/  wait=ms  full  to=css (scrolls there)  click=css  eval=js  dark  reduce  touch
// Pictures go to mausplatte/tools/out/ (not in git). Everything the page logs as an error is printed.

import http from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const SITE = dirname(dirname(fileURLToPath(import.meta.url))), OUT = process.env.OUT || join(SITE, "tools", "out");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".gz": "application/gzip" };

export const serve = async (root = SITE) => {
  const server = http.createServer((q, r) => {
    const p = normalize(decodeURIComponent(new URL(q.url, "http://x").pathname)), file = join(root, p.endsWith("/") ? `${p}index.html` : p);
    try {
      let body = readFileSync(file);
      if (extname(file) === ".html") body = body.toString().replaceAll("{{SITE_URL}}", "").replaceAll("{{VERSION}}", "0").replaceAll("{{YEAR}}", "2026").replaceAll("{{BASE}}", "/");
      r.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
      r.end(body);
    } catch {
      r.writeHead(404).end();
    }
  });
  await new Promise((ok) => server.listen(0, ok));
  return { url: `http://localhost:${server.address().port}/`, close: () => server.close() };
};
export const chromium = () => {
  const require = createRequire(import.meta.url);
  for (const at of ["playwright", "/opt/node22/lib/node_modules/playwright"]) try { return require(at).chromium; } catch {}
  throw new Error("Playwright is not installed");
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(OUT, { recursive: true });
  const site = await serve(), browser = await chromium().launch();
  await Promise.all(
    process.argv.slice(2).map(async (job) => {
      const [name, size, query = "", ...opts] = job.split("|"), [wh, dpr = "1"] = size.split("@"), [width, height] = wh.split("x").map(Number);
      const o = Object.fromEntries(opts.filter(Boolean).map((v) => (v.includes("=") ? [v.slice(0, v.indexOf("=")), v.slice(v.indexOf("=") + 1)] : [v, true])));
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: +dpr, colorScheme: o.dark ? "dark" : "light", reducedMotion: o.reduce ? "reduce" : "no-preference", hasTouch: !!o.touch });
      page.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log(name, m.type(), m.text()));
      page.on("pageerror", (e) => console.log(name, "page error", e.message));
      await page.goto(`${site.url}${o.path || ""}?debug&${query}`);
      await page.waitForFunction(() => window.app?.stage.ready, null, { timeout: 40000 }).catch(() => console.log(name, "the picture did not get ready"));
      if (o.to) await page.evaluate((s) => document.querySelector(s).scrollIntoView({ behavior: "instant", block: "start" }), o.to);
      if (o.click) for (const s of o.click.split(" >> ")) await page.click(s);
      if (o.eval) { const v = await page.evaluate(o.eval); if (v !== undefined) console.log(name, JSON.stringify(v)); }
      await page.waitForTimeout(+(o.wait || 1500));
      if (o.full) await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 2) (scrollTo({ top: y, behavior: "instant" }), await new Promise((r) => setTimeout(r, 120))); scrollTo({ top: 0, behavior: "instant" }); await new Promise((r) => setTimeout(r, 300)); });
      await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: !!o.full });
      await page.close();
    })
  );
  await browser.close();
  site.close();
}

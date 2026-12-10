#!/usr/bin/env node
/**
 * Renders the picker's pictures into picker/assets:
 *   stills/<site>-wide.jpg  1600×1000, for a screen held sideways
 *   stills/<site>-tall.jpg   900×1600, for a screen held upright
 *   og.jpg                  1200×630, the picker itself, for link previews
 *
 *   node picker/tools/stills.mjs                    every site's stills, then og.jpg
 *   node picker/tools/stills.mjs vizen unorouter    only the named sites' stills (og.jpg is always rendered)
 *
 * A still is the site's hero art with no type on it: the card sets its own name over it. Mist's is its own hero,
 * built and photographed with the header and the copy hidden; Nelson's is cut from its hero picture around the eye;
 * AsterPay's is its hero's light, rings and phones, the tall one cut from a wide render around the phones; Vizen's
 * is its rider alone, as its WebGL draws him (software WebGL will do, slowly), the tall one cut round him too;
 * UnoRouter's is its mark of coloured cells on the dot grid, in the shot's own colours; OFFFORM's is its hero's two
 * photographs, rules and ring, the tall one cut from a wide render around the sprinter; OQURO's is its 3D garden (the
 * stone ring, the vault, the mound) on the water, without its giant word, the tall one cut likewise; Crestora's is
 * its night (the road of light, the car, its dust) with the type taken off, the tall one cut from a wider render
 * round the car; Lansen's is its painted meadow with the type painted out; Meridian's is its footer's engraved
 * viaduct, train and steam as they rest, without the type, cut from wider renders round the engine; Meridian,
 * refined's is its departures board at rest, alone; Meridian, compared's is the compare page split down the middle
 * (the original's globe, the refined page's plain paper), its copy taken off.
 * Needs Playwright with Chromium (npm i -g playwright && npx playwright install chromium); the site itself does not.
 */
import { promises as fs } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ASSETS = path.join(ROOT, "picker", "assets");
const { chromium } = createRequire(import.meta.url)("playwright");

const WIDE = { width: 1600, height: 1000 };
const TALL = { width: 900, height: 1600 };
const QUALITY = 80;

// A fresh build, served over http (fonts and module scripts do not load from file://).
const out = await fs.mkdtemp(path.join(os.tmpdir(), "picker-stills-"));
execFileSync(process.execPath, [path.join(ROOT, "build.mjs"), "--out", out], { stdio: "inherit" });
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml" };
const server = http.createServer(async (req, res) => {
  let file = path.join(out, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (file.endsWith(path.sep)) file = path.join(file, "index.html");
  let body;
  try { body = await fs.readFile(file); } catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" }).end(body);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const site = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const only = process.argv.slice(2);
const shoot = async (viewport, file, go) => {
  const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
  const clip = await go(page, viewport); // a site may photograph a larger page and say which part to keep
  await page.screenshot({ path: path.join(ASSETS, file), type: "jpeg", quality: QUALITY, ...(clip && { clip }) });
  await page.close();
  console.log(`  ${file}`);
};

// Mist: its hero as the page opens, with the header and the copy taken off it.
const mist = async (page) => {
  await page.goto(`${site}/mist/`, { waitUntil: "load" });
  await page.addStyleTag({ content: ".skip-link, .site-header, .hero__content { visibility: hidden !important; } *, *::before, *::after { animation: none !important; transition: none !important; }" });
  await page.evaluate(() => Promise.all([...document.images].filter((i) => i.closest(".hero")).map((i) => i.decode())));
};

// Nelson: its hero picture, cut around the eye in the torn paper.
const hero = `data:image/jpeg;base64,${(await fs.readFile(path.join(ROOT, "nelson-crm", "assets", "hero.jpg"))).toString("base64")}`;
const nelson = async (page) => {
  await page.setContent(`<body style="margin:0;height:100vh;background:url(${hero}) 49% 50% / cover no-repeat"></body>`);
  await page.evaluate(() => new Promise((ok) => { const i = new Image(); i.onload = ok; i.src = getComputedStyle(document.body).backgroundImage.slice(5, -2); }));
};

// AsterPay: its hero (the light is WebGL, drawn once under reduced motion) with the header, the copy and the floating
// figures taken off. Held upright, the composition is wider than it is tall, so the tall still is cut from a wide
// render, around the phones.
const asterpay = async (page, viewport) => {
  const tall = viewport.height > viewport.width;
  if (tall) await page.setViewportSize({ width: 2560, height: 1600 });
  await page.goto(`${site}/asterpay/`, { waitUntil: "load" });
  // the phones sit a little lower than on the page, so the card's name falls on their frames, not their figures
  await page.addStyleTag({ content: ".skip, .nav, .hero__content, .ticks, .tape { visibility: hidden !important; } .phones { transform: translateY(15%); }" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  return tall ? { x: 1280 - 450, y: 0, width: 900, height: 1600 } : undefined;
};

// UnoRouter: its hero's art alone, centred and larger, on the dot grid (under reduced motion it is the shot's frame).
const unorouter = async (page, viewport) => {
  const tall = viewport.height > viewport.width;
  await page.goto(`${site}/unorouter/`, { waitUntil: "load" });
  await page.addStyleTag({ content: `.skip, .nav, .hero__copy, .art__hint { display: none !important; }
    .hero { min-height: 100vh !important; padding: 0 !important; } .hero__inner { grid-template-columns: 1fr !important; }
    .hero__art { justify-self: center !important; margin: ${tall ? "-22vh" : "-8vh"} 0 0 !important; width: ${tall ? "74vw" : "42vw"} !important; }` });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
};

// Vizen: its rider alone, the hero's WebGL with the page taken off it. Held upright, cut from a wide render round him.
const vizen = async (page, viewport) => {
  const tall = viewport.height > viewport.width;
  if (tall) await page.setViewportSize({ width: 2560, height: 1600 });
  await page.goto(`${site}/vizen/`, { waitUntil: "load" });
  await page.waitForFunction(() => document.documentElement.classList.contains("has-gl"), null, { timeout: 240000 });
  await page.addStyleTag({ content: ".nav, main, footer, .cursor, .loader { visibility: hidden !important; }" });
  await page.waitForTimeout(3000);
  if (!tall) return undefined;
  const u = Math.min(2560 / 1440, 1600 / 960);
  const cx = 1280 + (732 - 720) * u + 60;   // a little behind the helmet, so the name sits on the shoulders
  return { x: Math.round(cx - 450), y: 0, width: 900, height: 1600 };
};

// OFFFORM: its hero (both photographs, the rules and the ring) with the header and every word taken off. Held
// upright, the tall still is cut from a wider, larger render around the sprinter.
const offform = async (page, viewport) => {
  const tall = viewport.height > viewport.width;
  if (tall) await page.setViewportSize({ width: 3168, height: 1600 });
  await page.goto(`${site}/offform/`, { waitUntil: "load" });
  await page.addStyleTag({ content: ".skip, .announce, .head, .hero__tag, .hero__intro, .hero__num, .hero__meta, .hero__title, .hero__aside, .grain, .cursor { display: none !important; }" +
    (tall ? ":root { --u: 2.2px !important; }" : "") });
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].filter((i) => i.closest(".hero")).map((i) => i.decode())]));
  await page.waitForTimeout(600);
  return tall ? { x: 640 - 450, y: 0, width: 900, height: 1600 } : undefined;
};

await fs.mkdir(path.join(ASSETS, "stills"), { recursive: true });
console.log("stills:");
// OQURO: its hero under reduced motion (the 3D garden drawn once), with the header, the word, the copy and the threat
// card taken off. Held upright it is cut from a wide render, around the ring.
const oquro = async (page, viewport) => {
  const tall = viewport.height > viewport.width;
  if (tall) await page.setViewportSize({ width: 2200, height: 1600 });
  await page.goto(`${site}/oquro/`, { waitUntil: "load" });
  await page.addStyleTag({ content: ".skip, .nav, .hero__word, .hero__copy, .widget--threat { visibility: hidden !important; } .hero { height: 100vh !important; }" });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => dispatchEvent(new Event("resize")));
  await page.waitForFunction(() => document.querySelector(".hero")?.classList.contains("has-gl"), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  return tall ? { x: 1103 - 450, y: 0, width: 900, height: 1600 } : undefined;
};

// Crestora: its footer's night as it rests (?still), the type hidden. The home page above the footer is taken out
// before the first paint, so the night lays out as it would alone on the screen. Held upright, it is cut from a wider
// render, round the car (2000 × 1600 is still wide enough for the picture layout, 6:5).
const crestora = async (page, viewport) => {
  const tall = viewport.height > viewport.width;
  if (tall) await page.setViewportSize({ width: 2000, height: 1600 });
  // the footer alone, its night filling the frame (as the footer stood when it was the whole page)
  const css = "body > :not(.footer), .footer::before { display: none !important; } .footer { height: 100svh !important; } .stage > :not(.road), .hint { visibility: hidden !important; }";
  await page.addInitScript((css) => document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = css; document.head.append(s); }), css);
  await page.goto(`${site}/crestora/?still`, { waitUntil: "load" });
  await page.waitForFunction(() => document.documentElement.classList.contains("is-drawn"), null, { timeout: 60000 });
  await page.waitForTimeout(300);
  return tall ? { x: 618, y: 0, width: 900, height: 1600 } : undefined;
};

// Lansen: its painted meadow with the type painted out (the picture its WebGL hero draws), the foot of the river and
// the irises in the wide still, the river's bend in the tall one.
const meadow = `data:image/webp;base64,${(await fs.readFile(path.join(ROOT, "lansen", "assets", "img", "meadow.webp"))).toString("base64")}`;
const lansen = async (page, viewport) => {
  const tall = viewport.height > viewport.width;
  await page.setContent(`<body style="margin:0;height:100vh;background:url(${meadow}) ${tall ? "46% 50%" : "50% 78%"} / cover no-repeat"></body>`);
  await page.evaluate(() => new Promise((ok) => { const i = new Image(); i.onload = ok; i.src = getComputedStyle(document.body).backgroundImage.slice(5, -2); }));
};

// Meridian: its footer's engraving at rest (the viaduct, the train and its steam), the type and the rest of the page
// taken off, the scene filling the screen's height. The resting train stands right of centre, so both stills are cut
// from wider renders: the wide one round the train, the tall one round the engine and its plume.
const meridian = async (page, viewport) => {
  const tall = viewport.height > viewport.width;
  const W = tall ? 2800 : 2400;
  await page.setViewportSize({ width: W, height: viewport.height });
  const css = "body > :not(.footer), .footer__top { display: none !important; } .footer { border: 0 !important; } .footer__scene { height: 100vh !important; }";
  await page.addInitScript((css) => document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = css; document.head.append(s); }), css);
  await page.goto(`${site}/meridian/`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => document.querySelector(".footer")?.classList.contains("is-live"), null, { timeout: 20000 });
  await page.waitForTimeout(400);
  return tall ? { x: W / 2 + 447, y: 0, width: 900, height: 1600 } : { x: W / 2 - 680, y: 0, width: 1600, height: 1000 };
};

// Meridian, refined: its departures board at rest, alone on the board's own brown, scaled to fill the screen (the
// tall still takes the board's narrow layout, time and destination).
const meridianRefined = async (page, viewport) => {
  const tall = viewport.height > viewport.width;
  await page.goto(`${site}/meridian-refined/`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({
    content: `.skip, .header, .hero__inner, .hero__caption, main > :not(.hero), .footer, .board__hold { display: none !important; }
      html, body { background: var(--board) !important; overflow: hidden !important; }
      body { min-height: 100vh; display: grid !important; place-items: center; }
      main, .hero { padding: 0 !important; margin: 0 !important; }
      .hero__stage { margin: 0 !important; padding: 0 !important; max-width: none !important; width: ${tall ? 600 : 1180}px !important; zoom: ${tall ? 1.45 : 1.3}; }
      .board { border-radius: 0 !important; box-shadow: none !important; }`,
  });
  await page.waitForTimeout(400);
};

// Meridian, compared: the compare page with its divider in the middle, the original's hero on the left (its globe) and
// the refined one's on the right, the headline and copy taken off both, its bar and its strip of tags too.
const meridianCompare = async (page) => {
  await page.goto(`${site}/meridian-refined/compare/`, { waitUntil: "load" });
  await page.addStyleTag({ content: ".bar, .tags { display: none !important; } .stage { inset: 0 !important; height: 100vh !important; } .frames { --tags-h: 0px; }" });
  for (const id of ["before", "after"]) {
    const frame = await (await page.$(`#${id}`)).contentFrame();
    await frame.waitForFunction(() => document.documentElement.classList.contains("is-ready"), null, { timeout: 20000 });
    await frame.evaluate(() => document.fonts.ready);
    await frame.addStyleTag({ content: ".skip, .header, .hero__inner > *, .hero__caption, .hero__ticker, .hero__foot, main > :not(.hero), .footer { visibility: hidden !important; }" });
  }
  await page.waitForTimeout(1500);
};

// Meridian, impeccable: its engraved station canopy and the departures board hung from it, the board held at rest
// (its own pause, kept for the session) so no card is caught mid-turn, the headline, copy and header taken off.
const meridianImpeccable = async (page) => {
  await page.addInitScript(() => sessionStorage.setItem("meridian:board-held", "1"));
  await page.goto(`${site}/meridian-impeccable/`, { waitUntil: "load" });
  await page.waitForFunction(() => document.documentElement.classList.contains("is-ready"), null, { timeout: 20000 });
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: ".skip, .header, .hero__inner, .hero__caption, main > :not(.hero), .footer, .board__hold { display: none !important; } html, body { overflow: hidden !important; }" });
  await page.waitForTimeout(1500);
};

// Meridian, compared again: the same framing for the Impeccable pass, the original's hero on the left (its globe) and
// the Impeccable one's on the right (its engraved canopy), the headline and copy taken off both, the bar and tags too.
const meridianImpeccableCompare = async (page) => {
  await page.addInitScript(() => sessionStorage.setItem("meridian:board-held", "1"));
  await page.goto(`${site}/meridian-impeccable/compare/`, { waitUntil: "load" });
  await page.addStyleTag({ content: ".bar, .tags { display: none !important; } .stage { inset: 0 !important; height: 100vh !important; } .frames { --tags-h: 0px; }" });
  for (const id of ["before", "after"]) {
    const frame = await (await page.$(`#${id}`)).contentFrame();
    await frame.waitForFunction(() => document.documentElement.classList.contains("is-ready"), null, { timeout: 20000 });
    await frame.evaluate(() => document.fonts.ready);
    await frame.addStyleTag({ content: ".skip, .header, .hero__inner > *, .hero__caption, .hero__ticker, .hero__foot, main > :not(.hero), .footer { visibility: hidden !important; }" });
  }
  await page.waitForTimeout(1500);
};

for (const [name, go] of Object.entries({ mist, nelson, asterpay, vizen, unorouter, offform, oquro, crestora, lansen, meridian, "meridian-refined": meridianRefined, "meridian-compare": meridianCompare, "meridian-impeccable": meridianImpeccable, "meridian-impeccable-compare": meridianImpeccableCompare })) {
  if (only.length && !only.includes(name)) continue;
  await shoot(WIDE, `stills/${name}-wide.jpg`, go);
  await shoot(TALL, `stills/${name}-tall.jpg`, go);
}

// The picker, now with its stills, as a link preview shows it.
await fs.cp(path.join(ASSETS, "stills"), path.join(out, "assets", "stills"), { recursive: true });
await shoot({ width: 1200, height: 630 }, "og.jpg", async (page) => {
  await page.goto(`${site}/`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
});

await browser.close();
server.close();
await fs.rm(out, { recursive: true, force: true });

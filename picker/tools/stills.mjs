#!/usr/bin/env node
/**
 * Renders the picker's pictures into picker/assets:
 *   stills/<site>-wide.jpg  1600×1000, for a screen held sideways
 *   stills/<site>-tall.jpg   900×1600, for a screen held upright
 *   og.jpg                  1200×630, the picker itself, for link previews
 *
 *   node picker/tools/stills.mjs                    every site's stills, then og.jpg
 *   node picker/tools/stills.mjs oquro unorouter    only the named sites' stills (og.jpg is always rendered)
 *
 * Elfwerk has a second pair, elfwerk-night-wide.jpg and -tall.jpg: the same view by night, for its trace and for
 * screens in dark mode. Naming elfwerk makes all four; to be run again when its town, its colours or its light change.
 *
 * A still is the site's hero art with no type on it: the card sets its own name over it. Mist's is its own hero,
 * built and photographed with the header and the copy hidden; Nelson's is cut from its hero picture around the eye;
 * AsterPay's is its hero's light, rings and phones, the tall one cut from a wide render around the phones;
 * UnoRouter's is its mark of coloured cells on the dot grid, in the shot's own colours; OFFFORM's is its hero's two
 * photographs, rules and ring, the tall one cut from a wide render around the sprinter; OQURO's is its 3D garden (the
 * stone ring, the vault, the mound) on the water, without its giant word, the tall one cut likewise; Crestora's is
 * its night (the road of light, the car, its dust) with the type taken off, the tall one cut from a wider render
 * round the car; Lansen's is its painted meadow with the type painted out; Meridian's is its footer's engraved
 * viaduct, train and steam as they rest, without the type, cut from wider renders round the engine (its one card
 * opens all three versions of the page); Fieldnote's is its cover's meadow without the steel word, the poster its
 * cover shows until the WebGL field is drawn; Loggia's is its first work, The Threshold, flattened from its planes.
 * Shortwave’s is Desert Drift, the broadcast tower against the setting sun. Elfwerk's is its town from a place over
 * the Aare that was looked for with the card in mind, by day and by night, drawn by the site's own renderer and kept
 * at a higher quality than the rest so its pixels stay hard-edged. Chestene's is its hero by day in autumn, the village
 * from above the Rain without the bar, the copy or the almanac, cut from larger renders round the church, the pitch and
 * the hill of houses, and kept as sharp. Mausplatte's is its hero on a winter morning, the sun on the Matterhorn's east
 * face and the barn on its stone plates in front, framed for the still and kept as sharp.
 * The Skiclub's is its hero's mountain in the first light, without the type, the board or the fog they stand on;
 * «Dört!»'s is the photo on its first screen, without the type.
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
// Pixel art needs less compression to keep its edges: at 80 the JPEG smears Elfwerk's red roofs into the cream
// stone beside them, at 90 they stay as sharp as the site draws them.
const SHARP = { elfwerk: 90, "elfwerk-night": 90, chestene: 90, mausplatte: 90 };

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
const shoot = async (viewport, file, go, quality = QUALITY) => {
  const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
  const clip = await go(page, viewport); // a site may photograph a larger page and say which part to keep
  await page.screenshot({ path: path.join(ASSETS, file), type: "jpeg", quality, ...(clip && { clip }) });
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

// Fieldnote: its cover's meadow without the steel word: the posters the cover shows until its WebGL field is drawn,
// the sun to the left of the wide one and the flowers in the foot of the tall one.
const fieldnote = async (page, viewport) => {
  const tall = viewport.height > viewport.width;
  const still = `data:image/jpeg;base64,${(await fs.readFile(path.join(ROOT, "fieldnote", "assets", "img", tall ? "meadow-tall.jpg" : "meadow-wide.jpg"))).toString("base64")}`;
  await page.setContent(`<body style="margin:0;height:100vh;background:url(${still}) 50% 50% / cover no-repeat"></body>`);
  await page.evaluate(() => new Promise((ok) => { const i = new Image(); i.onload = ok; i.src = getComputedStyle(document.body).backgroundImage.slice(5, -2); }));
};

// Loggia: its first work, The Threshold, flattened from its four planes (the still its entrance shows before the planes
// are hung): the staircase climbing to the arch under the moon, the tall one cut round the arch and the top of the stair.
const loggia = async (page, viewport) => {
  const tall = viewport.height > viewport.width;
  const still = `data:image/webp;base64,${(await fs.readFile(path.join(ROOT, "loggia", "assets", "scenes", "arch-still-l.webp"))).toString("base64")}`;
  await page.setContent(`<body style="margin:0;height:100vh;background:url(${still}) ${tall ? "91% 50%" : "50% 50%"} / cover no-repeat #0a2fb4"></body>`);
  await page.evaluate(() => new Promise((ok) => { const i = new Image(); i.onload = ok; i.src = getComputedStyle(document.body).backgroundImage.slice(5, -2); }));
};

// Shortwave: centre the tall crop on Desert Drift’s broadcast tower, keeping the sun in the frame.
const shortwave = async (page) => {
  await page.setContent(`<body style="margin:0"><img src="${site}/shortwave/assets/desert.webp"
    style="width:100vw;height:100vh;object-fit:cover;object-position:87% center"></body>`);
  await page.locator("img").evaluate((image) => image.decode());
};

// Elfwerk: its town, drawn once by the renderer the site flies with (picture.still() in elfwerk/js/picture/index.js),
// with no page round it, so there is no sign, no plate and no word to take off. The drone hangs over the Aare, a little
// off the site's first view: St. Ursen stands against the open sky, the Palais Besenval and the quay under it, and there
// is sky for the card's subtitle and still water for its name. A picture pixel is 4 px of the wide still and 5 of the
// tall one, so every one is a clean square; the picker's trace for Elfwerk counts in these same pixels. The night is
// the same view to the pixel, for the trace lays the one over the other. t is the moment, in the picture's own seconds:
// one at which no cloud lies under the subtitle or behind the tower and the rowing boat is under the Palais.
const TOWN = { eye: [-46, -119, 33], at: [24, 70, -4] };
const FRAME = {
  wide: { layout: "wide", w: 400, h: 250, t: 3197, stop: { ...TOWN, fov: 45, shift: [0, 0.118] }, calm: [[0, 214, 400, 250]] },
  tall: { layout: "tall", w: 180, h: 320, t: 3463, stop: { ...TOWN, fov: 52, shift: [-0.05, 0.03] }, calm: [[0, 262, 180, 320]] },
};
const elfwerk = (hour) => async (page, viewport) => {
  const still = { ...FRAME[viewport.height > viewport.width ? "tall" : "wide"], hour };
  await page.goto(`${site}/404.html?q=3`);   // any page of the site will do, for the import; q=3 is the finest picture
  await page.setContent(`<body style="margin:0"><canvas width="${still.w}" height="${still.h}" style="display:block;width:100vw;image-rendering:pixelated"></canvas></body>`);
  await page.evaluate(async (still) => {
    const { createPicture, fetchTown } = await import("/elfwerk/js/picture/index.js");
    const picture = await createPicture({ canvas: document.createElement("canvas"), town: fetchTown() });
    document.querySelector("canvas").getContext("2d").putImageData(picture.still(still), 0, 0);
    picture.free();
  }, still);
};

// Chestene: its hero by day in autumn (the season it was drawn in; the site otherwise follows the calendar), the bar,
// the copy and the almanac taken off. Its framing magnifies the picture by whole screen pixels, so both stills come
// from larger renders (4 and 5 to one) and are cut from them on whole pixels of the picture: round the church, the
// pitch and the hill of houses on the Rain with its barn, the wide one on whole 8 px blocks. WIN is the cut in the
// picture's own pixels (left, top, width, height); the picker's trace for Chestene knows it as its STILL, so a cut
// that moves has to be told to it there.
const chestene = async (page, viewport) => {
  const tall = viewport.height > viewport.width;
  const WIN = tall ? [500, 226, 180, 320] : [400, 232, 400, 250];
  const SCALE = tall ? 5 : 4;
  await page.setViewportSize(tall ? { width: 1440, height: 2560 } : { width: 2400, height: 1500 });
  await page.addInitScript(() => { try { localStorage.setItem("chestene-theme", "light"); } catch {} });
  await page.goto(`${site}/chestene/?season=autumn`, { waitUntil: "load" });
  await page.waitForFunction(() => document.documentElement.classList.contains("is-drawn"), null, { timeout: 20000 });
  await page.addStyleTag({ content: ".skip, .bar, .hero__copy, .almanac, [class^='scene-'], main > section:not(.hero) { visibility: hidden !important; } .hero::after, .hero__view::after { display: none !important; }" });
  await page.evaluate(() => document.fonts.ready);
  const { view, left, top } = await page.evaluate(() => {
    const c = document.querySelector(".hero__scene");
    const b = c.getBoundingClientRect();
    return { view: c.dataset.view.split(",").map(Number), left: b.left, top: b.top };
  });
  const [vx, vy, cols, rows, scale] = view;
  if (scale !== SCALE || WIN[0] < vx || WIN[1] < vy || WIN[0] + WIN[2] > vx + cols || WIN[1] + WIN[3] > vy + rows) {
    throw new Error(`chestene: the hero framed ${view} here, not round ${WIN} at ${SCALE} to one`);
  }
  return { x: left + (WIN[0] - vx) * scale, y: top + (WIN[1] - vy) * scale, width: WIN[2] * scale, height: WIN[3] * scale };
};

// Mausplatte: its hero on a winter morning, when the first sun lies on the east face, without the bar, the words or the
// desk. ?debug hands over the page's app, so the picture is framed for the still itself, three pixels to one.
const mausplatte = async (page, viewport) => {
  const tall = viewport.height > viewport.width;
  await page.goto(`${site}/mausplatte/?season=winter&at=08:20&theme=light&debug`, { waitUntil: "load" });
  await page.waitForFunction(() => window.app?.stage.ready, null, { timeout: 40000 });
  await page.addStyleTag({ content: ".skip, .bar, .hero__text, .desk, .tags { visibility: hidden !important; } .hero { height: 100vh !important; min-height: 0 !important; }" });
  await page.waitForTimeout(300);
  await page.evaluate(([w, h, head]) => window.app.stage.fit(w, h, 0, head, 3), [viewport.width, viewport.height, tall ? 300 : 0]);
  await page.waitForTimeout(1200);
};

// The Skiclub: its 3D mountain at first light (under reduced motion the sun is up and the picture is drawn once), the
// bar, the type, the board and the fog they stand on taken off.
const skiclub = async (page) => {
  await page.goto(`${site}/skiclub/`, { waitUntil: "load" });
  await page.addStyleTag({ content: "header, .rail, .hero__title, .hero__scribble, .hero__foot { display: none !important; } .hero { min-height: 100vh !important; padding: 0 !important; }" });
  await page.evaluate(() => dispatchEvent(new Event("resize")));
  await page.waitForFunction(() => document.querySelector(".hero")?.classList.contains("is-ready"), null, { timeout: 40000 });
  await page.waitForTimeout(2500);
};

// Skiclub «Dört!»: its first screen without the type. Upright it is the photo with its sky drawn on upwards, as on the
// phone; on its side the photo fills the picture.
const skiclubDoert = async (page, { width, height }) => {
  await page.goto(`${site}/skiclub-doert/`, { waitUntil: "load" });
  const upright = height > width;
  await page.addStyleTag({
    content: `.hero__top, .hero__text, .hero__shout, .nav { display: none !important; }
      .hero { position: relative; display: block !important; height: 100vh !important; max-height: none !important; background: linear-gradient(#2f5279, #446a95 38%) !important; }
      .hero__photo { position: absolute !important; inset: ${upright ? "auto 0 -40px" : "0"} !important; height: ${upright ? "133.34vw" : "auto"} !important; margin: 0 !important; clip-path: none !important; }
      .hero__photo .rimg { position: absolute !important; inset: 0; height: 100% !important; background: none; ${upright ? "-webkit-mask-image: linear-gradient(transparent 14%, #000 42%) !important; mask-image: linear-gradient(transparent 14%, #000 42%) !important;" : ""} }
      .hero__photo img { height: 100% !important; object-position: 50% 56% !important; }`,
  });
  await page.waitForFunction(() => document.querySelector(".hero__photo img").complete);
  await page.waitForTimeout(600);
};

for (const [name, go] of Object.entries({ mist, nelson, asterpay, unorouter, offform, oquro, crestora, lansen, meridian, fieldnote, loggia, shortwave, elfwerk: elfwerk("day"), "elfwerk-night": elfwerk("night"), chestene, mausplatte, skiclub, "skiclub-doert": skiclubDoert })) {
  if (only.length && !only.includes(name.replace("-night", ""))) continue;
  await shoot(WIDE, `stills/${name}-wide.jpg`, go, SHARP[name]);
  await shoot(TALL, `stills/${name}-tall.jpg`, go, SHARP[name]);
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

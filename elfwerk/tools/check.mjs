// Checks the built site: its files, its arithmetic and the page itself in a browser. One line a check, exit code 1 if one of them fails.
//
//   node build.mjs
//   node elfwerk/tools/check.mjs dist                 everything, about a quarter of an hour without a graphics chip
//   node elfwerk/tools/check.mjs dist files clock     some of its parts, each takes about a minute
//
// Parts: files, flight (the drone's path and its brake), sharp (pixels, colours, the ends of the river's bands), quiet (no error anywhere),
// clock (steps a second, scrolling), words-day-wide-en to words-night-phone-de (contrast), sizes (six widths, large type), still (reduced
// motion, the way back), without (no WebGL2, no script, a lost context), free (nothing lies over words or over the signs in the picture),
// hands (flying, fountains, landing), page (form, theme, language). "words" is all twelve of them.
//
// Needs Playwright with its Chromium, one browser at a time. Where a part is about behaviour and not about the picture, the browser is told
// to draw nothing (BLIND): a machine without a graphics chip takes half a second a picture, and then nothing runs at its own speed.

import http from "node:http";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, normalize, relative } from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { loadTown } from "../js/town/data.js";
import { heightField } from "../js/town/worker.js";
import { STOPS, axesOf, viewAt } from "../js/picture/camera.js";
import { palette } from "../js/picture/ramps.js";
import * as drones from "../js/flight/drone.js";

const SITE = dirname(dirname(fileURLToPath(import.meta.url))), [ROOT, ...asked] = process.argv.slice(2);
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png", ".gz": "application/gzip" };
const PAGES = { en: "/elfwerk/", de: "/elfwerk/de/" };
const WIDE = { w: 1440, h: 900 }, MIDDLE = { w: 1024, h: 768 }, PHONE = { w: 390, h: 844, touch: true };

if (!ROOT || !existsSync(join(ROOT, "elfwerk/index.html"))) {
  console.error("Which build? node build.mjs && node elfwerk/tools/check.mjs dist");
  process.exit(2);
}

let failed = 0;
const say = (name, good, detail = "") => {
  if (!good) failed++;
  console.log(`${good ? "ok  " : "FAIL"} ${name}${detail ? `  (${detail})` : ""}`);
};
const some = (list, n = 6) => list.slice(0, n).join("; ") + (list.length > n ? `; and ${list.length - n} more` : "");
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

// ---------------------------------------------------------------- the browser

const server = http.createServer((ask, answer) => {
  let path = normalize(decodeURIComponent(new URL(ask.url, "http://x").pathname));
  if (path.endsWith("/")) path += "index.html";
  try {
    const body = readFileSync(join(ROOT, path));
    answer.writeHead(200, { "Content-Type": TYPES[extname(path)] ?? "application/octet-stream", "Cache-Control": "no-store" }).end(body);
  } catch {
    answer.writeHead(404).end();
  }
});
let browser = null, base = "", eye = null;

const NO_WEBGL2 = `{ const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return kind === "webgl2" ? null : get.call(this, kind, ...more); }; }`;
const BLIND = `for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) WebGL2RenderingContext.prototype[name] = () => {};
  window.shown = 0;
  { const bind = WebGL2RenderingContext.prototype.bindFramebuffer;
    WebGL2RenderingContext.prototype.bindFramebuffer = function (at, to) { if (!to) window.shown++; bind.call(this, at, to); }; }`;

/** A page of the site. notes: errors and warnings, answers that are none, requests to other hosts. */
async function open({ lang = "en", query = "q=1", hash = "", w, h, dpr = 1, touch = false, dark = false, reduced = false, js = true, font = 16, init = "", keep = null, first = "live" }) {
  const context = keep ?? await browser.newContext({
    viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch, colorScheme: dark ? "dark" : "light",
    reducedMotion: reduced ? "reduce" : "no-preference", javaScriptEnabled: js,
  });
  const page = await context.newPage(), notes = [];
  page.setDefaultTimeout(60000);
  page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/GPU stall/.test(m.text())) notes.push(m.text()); });
  page.on("pageerror", (e) => notes.push(e.message));
  page.on("response", (r) => { if (r.status() >= 400) notes.push(`${r.status()} ${r.url()}`); });
  page.on("request", (r) => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) notes.push(`asks ${r.url()}`); });
  if (init) await page.addInitScript(init);
  if (font !== 16) await (await context.newCDPSession(page)).send("Page.setFontSizes", { fontSizes: { standard: font, fixed: Math.round(font * 13 / 16) } }); // as somebody sets it in the browser, so it holds from the first line on
  await page.goto(`${base}${PAGES[lang]}?${query}${hash}`);
  if (js && first) await page.waitForFunction((want) => document.documentElement.dataset.picture === want, first);
  await page.evaluate(() => document.fonts.ready);
  const frames = (n = 3) => page.evaluate((n) => new Promise((ok) => { const next = () => (n-- ? requestAnimationFrame(next) : ok()); next(); }), n);
  const go = async (stop) => { // like a click in the list of stops
    await page.evaluate((stop) => { history.replaceState(null, "", " "); location.hash = document.querySelector(`#stops [data-to="${stop}"]`).hash; }, stop);
    await frames(4);
  };
  return { page, context, notes, frames, go, close: () => context.close() };
}

/** Looks at a screenshot in a page of its own, where a canvas can unpack it: look(png, fn, data) runs fn({ data, width, height }, data) there. */
async function look(png, fn, data) {
  eye ??= await (await browser.newContext()).newPage();
  return eye.evaluate(async ({ file, code, data }) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${file}`)).blob());
    const paper = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
    paper.drawImage(bitmap, 0, 0);
    return (0, eval)(`(${code})`)(paper.getImageData(0, 0, bitmap.width, bitmap.height), data);
  }, { file: png.toString("base64"), code: fn.toString(), data });
}
/** A style sheet put on top, also where the page may run no script. */
const dress = (page, css) => page.evaluate((css) => { document.head.append(Object.assign(document.createElement("style"), { textContent: css })); }, css);
const ONLY_PICTURE = "body > * { visibility: hidden !important; } .view, .view canvas { visibility: visible !important; }";

// ---------------------------------------------------------------- the parts

const PARTS = {
  async files() {
    const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
    const files = walk(join(ROOT, "elfwerk")), size = (test) => files.filter((f) => test.test(f)).reduce((sum, f) => sum + statSync(f).size, 0) / 1000;
    const packed = files.filter((f) => f.endsWith(".js")).reduce((sum, f) => sum + gzipSync(readFileSync(f)).length, 0) / 1000;
    say("the town is at most 900 KB", size(/solothurn\.bin\.gz$/) <= 900, `${size(/solothurn\.bin\.gz$/).toFixed(0)} KB`);
    say("the fonts are at most 80 KB", size(/\.woff2?$/) <= 80, `${size(/\.woff2?$/).toFixed(0)} KB`);
    say("the scripts are at most 160 KB on the way", packed <= 160, `${packed.toFixed(0)} KB packed, ${size(/\.js$/).toFixed(0)} KB unpacked`);

    const bad = [], known = /^https?:\/\/(www\.w3\.org\/2000\/svg|so\.ch\/|www\.gsk\.ch\/|www\.solothurn-city\.ch\/|localhost|x\b)|\.example\b/;
    for (const file of walk(SITE)) {
      const name = relative(SITE, file), text = /\.(js|css|html|svg|md|txt)$/.test(name) ? readFileSync(file, "utf8") : "";
      if (name.startsWith("tools") || name.startsWith(join("assets", "fonts"))) continue; // the licences name their makers
      if (/\bTODO\b|\bFIXME\b|\/tmp\/|scratchpad|debugger|console\.log/.test(text)) bad.push(`${name}: a leftover`);
      for (const [address] of text.matchAll(/https?:\/\/[^\s"'`)>]+/g)) if (!known.test(address)) bad.push(`${name}: ${address}`);
    }
    say("no leftovers and no foreign addresses", !bad.length, some(bad));

    // both pages, tag by tag
    const read = async (lang) => {
      const { page, close } = await open({ ...WIDE, lang, js: false });
      const out = await page.evaluate(() => {
        const texts = [], tags = [], all = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
        for (let n; (n = all.nextNode()); ) {
          if (n.nodeType === 1) tags.push(n.tagName);
          else if (n.data.trim() && !n.parentElement.closest("script")) texts.push({ text: n.data.trim().replace(/\s+/g, " "), in: n.parentElement.closest("[id]")?.id, lang: n.parentElement.closest("[lang]").lang });
          if (n.nodeType === 1) for (const a of ["aria-label", "alt", "title", "placeholder", "content"]) if (n.hasAttribute(a)) texts.push({ text: n.getAttribute(a), in: a, lang: n.closest("[lang]").lang });
        }
        const flat = (v, path = "") => (v && typeof v === "object" ? Object.entries(v).flatMap(([k, w]) => flat(w, `${path}.${k}`)) : [[path, String(v)]]);
        return { texts, tags: tags.join(" "), ids: [...document.querySelectorAll("[id]")].map((e) => e.id).join(" "), sections: document.querySelectorAll("section, article").length, words: flat(JSON.parse(document.getElementById("words").textContent)) };
      });
      await close();
      return out;
    };
    const en = await read("en"), de = await read("de"), same = [];
    say("both languages have the same elements, ids and sections", en.tags === de.tags && en.ids === de.ids && en.sections === de.sections, `${en.sections} sections`);
    say("both languages have the same number of texts", en.texts.length === de.texts.length && en.words.map(([k]) => k).join() === de.words.map(([k]) => k).join(), `${en.texts.length} on the page, ${en.words.length} for the script`);
    en.texts.forEach(({ text, lang }, i) => { if (text === de.texts[i]?.text && lang === "en" && de.texts[i].lang.startsWith("de") && /[a-z]{3,} [a-z]{2,}/.test(text)) same.push(text); });
    en.words.forEach(([, text], i) => { if (text === de.words[i]?.[1] && /[a-z]{3,} [a-z]{2,}/.test(text)) same.push(text); });
    say("no sentence is the same in both", !same.length, some(same));
    const german = [...de.texts.filter(({ lang }) => lang.startsWith("de")).map(({ text }) => text), ...de.words.map(([, text]) => text)];
    const wrong = german.filter((text) => /[ß"']/.test(text)), licence = /Geodaten: Bundesamt für Landestopografie swisstopo; Bundesamt für Statistik \(GWR\); Amtliche Vermessung, Kanton Solothurn/;
    say("Swiss spelling and drawn quotation marks", !wrong.length, some(wrong));
    say("the source of the map is named on both", [en, de].every(({ texts }) => texts.some(({ text }) => licence.test(text))));
  },

  async flight() {
    const town = await loadTown(join(SITE, "assets/solothurn.bin.gz"));
    town.heights = heightField(town);
    const top = drones.field(town), frames = { wide: { width: 1440, height: 900, layout: "wide" }, tall: { width: 390, height: 844, layout: "tall" } };
    for (const [layout, frame] of Object.entries(frames)) {
      let least = [1e9];
      for (let s = 1; s <= 11; s += 0.005) {
        const { eye: [x, y, z] } = viewAt(s, frame);
        let high = 0;
        for (let v = -6; v <= 6; v++) for (let u = -6; u <= 6; u++) if (u * u + v * v <= 36) high = Math.max(high, top(x + u, y + v));
        if (z - high < least[0]) least = [z - high, s];
      }
      say(`the way from stop to stop keeps 6 m from everything, ${layout}`, least[0] >= 6, `${least[0].toFixed(1)} m at ${least[1].toFixed(2)}`);

      const view = viewAt(9, frame), { right, up, forward } = axesOf(view), dot = (a, p) => a.reduce((sum, v, i) => sum + v * (p[i] - view.eye[i]), 0);
      const out = town.fountains.filter(({ x, y, z }) => {
        const p = [x, y, z], px = dot(right, p) / dot(forward, p) / view.T / (frame.width / frame.height) - view.shift[0], py = dot(up, p) / dot(forward, p) / view.T - view.shift[1];
        return layout === "wide" ? px > 1 || px < 2 * view.shift[0] * -1 - 1 || Math.abs(py) > 1 : Math.abs(px) > 1 || py > 1 || py < 0.1;
      });
      say(`all fountains are in the open part of the picture at stop 9, ${layout}`, town.fountains.length === 11 && !out.length, out.map(({ name }) => name).join(", "));
    }

    const start = drones.hover([-80, -100, 120], 0, 0), idle = { ahead: 0, side: 0, up: 0, turn: 0, fast: false, look: [0, 0] };
    const moves = [(input) => drones.step(start, input, 0.5, top), (input) => drones.hop(start, input, top)]; // the usual way, and with reduced motion
    const went = { ahead: (d) => d.eye[1] - start.eye[1], side: (d) => d.eye[0] - start.eye[0], up: (d) => d.eye[2] - start.eye[2], turn: (d) => drones.round(0, d.bearing) };
    const lame = Object.keys(went).flatMap((name) => [1, -1].filter((way) => moves.some((move) => went[name](move({ ...idle, [name]: way })) * way < 1)).map((way) => `${name} ${way}`));
    say("every order moves the drone its way, there and back", !lame.length, some(lame));

    let seed = 11, tries = 0, near = 1e9, low = 1e9, out = 0, n = 0;
    const chance = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32, one = () => Math.round(chance() * 2 - 1);
    for (let run = 0; run < 20; run++) {
      const x = -300 + chance() * 400, y = -200 + chance() * 400;
      let drone = drones.hover([x, y, drones.floorAt(x, y, top) + chance() * 8], chance() * 360, 0);
      for (let i = 0; i < 100; i++, n++) {
        const input = { ahead: chance() < 0.7 ? 1 : one(), side: chance() < 0.4 ? one() : 0, up: chance() < 0.5 ? -1 : one(), turn: one(), fast: chance() < 0.4, look: [0, 0] };
        for (let hold = 1 + Math.floor(chance() * 12); hold; hold--) {
          drone = drones.step(drone, input, 0.05, top);
          tries += drone.tried;
          const [x, y, z] = drone.eye, [vx, vy] = drone.speed, v = Math.hypot(vx, vy), way = v > 0.01 ? [vx / v, vy / v] : [Math.sin(drone.bearing * Math.PI / 180), Math.cos(drone.bearing * Math.PI / 180)];
          low = Math.min(low, z - top(x, y));
          for (let d = 0; d < near && d < 6; d += 0.05) if (top(x + way[0] * d, y + way[1] * d) > z - drones.BELLY) near = d;
          if (x < drones.BOUNDS.x[0] || x > drones.BOUNDS.x[1] || y < drones.BOUNDS.y[0] || y > drones.BOUNDS.y[1] || z > drones.CEILING) out++;
        }
      }
    }
    say(`${n} random orders: the drone stays 3.9 m from every wall`, near >= 3.9, `${near.toFixed(2)} m, ${tries} tries, no crash`);
    say("and 4 m over everything, inside the model", low >= 3.95 && !out, `${low.toFixed(2)} m`);
  },

  async sharp() {
    const { data } = palette(), colours = [];
    for (let i = 0; i < data.length; i += 4) colours.push(data[i] | data[i + 1] << 8 | data[i + 2] << 16);
    for (const [w, h, dpr, more] of [[1440, 900, 1, "shot=1"], [1024, 768, 1, "shot=1&hour=night"], [1920, 1080, 1, "shot=9"], [1440, 900, 2, "shot=11"], [1280, 720, 1.5, "shot=4.5"], [390, 844, 3, "shot=11"]]) {
      const { page, close } = await open({ w, h, dpr, touch: w < 640, query: `q=1&${more}` });
      const at = await page.evaluate(() => { // the live picture is the last canvas; one with a still may stand before it
        const c = document.querySelector(".view canvas:last-of-type"), r = c.getBoundingClientRect(), px = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--px"));
        return { w: c.width, h: c.height, css: [r.width * devicePixelRatio, r.height * devicePixelRatio, r.left, r.top], k: Math.round(px * devicePixelRatio) };
      });
      await dress(page, ONLY_PICTURE);
      const seen = await look(await page.screenshot(), ({ data, width, height }, { k, colours }) => {
        const pixels = new Uint32Array(data.buffer), known = new Set(colours), strange = new Map();
        let mixed = 0;
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
          const p = pixels[y * width + x];
          if (p !== pixels[(y - y % k) * width + x - x % k]) mixed++;
          if (!known.has(p & 0xffffff)) strange.set(p, (strange.get(p) ?? 0) + 1);
        }
        return { mixed, strange: strange.size, often: [...strange.values()].reduce((a, b) => a + b, 0) / pixels.length };
      }, { k: at.k, colours });
      const whole = !(at.w % at.k) && !(at.h % at.k) && Math.abs(at.css[0] - at.w) < 0.01 && Math.abs(at.css[1] - at.h) < 0.01 && !at.css[2] && !at.css[3];
      say(`${w}x${h} at ${dpr}: whole pixels of ${at.k}, colours of the palette`, whole && !seen.mixed && !seen.strange, `canvas ${at.w}x${at.h}, ${seen.mixed} mixed, ${seen.strange} strange colours`);
      await close();
    }
    // The river is one drawing a band. In these windows a band may end between two pixels of the screen, and still nothing shines through:
    // behind the drawings all is pink here, and every end of a band is looked at in the middle of the window.
    for (const [w, h, dpr] of [[1280, 720, 1.5], [1536, 864, 1.25], [360, 640, 3]]) {
      const { page, frames, close } = await open({ w, h, dpr, touch: w < 640, init: BLIND }), gaps = [];
      await dress(page, "html, body { background: #f0f !important; } body * { visibility: hidden !important; } [data-river], [data-river] > .river__svg, [data-river] > .river__svg * { visibility: visible !important; }");
      const ends = await page.evaluate(() => document.querySelectorAll("[data-river]").length - 1);
      for (let i = 1; i <= ends; i++) {
        const at = await page.evaluate((i) => { const top = () => document.querySelectorAll("[data-river]")[i].getBoundingClientRect().top; scrollTo({ top: Math.round(scrollY + top() - innerHeight / 2), behavior: "instant" }); return top() * devicePixelRatio; }, i);
        await frames(3);
        const n = await look(await page.screenshot(), ({ data, width }, at) => {
          const pink = (x, y) => { const i = (y * width + x) * 4; return data[i] === 255 && !data[i + 1] && data[i + 2] === 255; }, y = Math.round(at);
          let n = 0;
          for (let x = 0; x < width; x++) if (!pink(x, y - 5) && !pink(x, y + 4) && [-4, -3, -2, -1, 0, 1, 2, 3].some((d) => pink(x, y + d))) n++;
          return n;
        }, at);
        if (n) gaps.push(`${i}: ${n} px`);
      }
      say(`${w}x${h} at ${dpr}: nothing shines through between two bands of the river`, ends > 10 && !gaps.length, `${ends} ends${gaps.length ? `; ${some(gaps)}` : ""}`);
      await close();
    }
  },

  async quiet() {
    for (const lang of ["en", "de"]) for (const dark of [false, true]) {
      const { page, notes, go, close } = await open({ ...MIDDLE, lang, dark, reduced: true });
      const reached = [];
      for (let stop = 1; stop <= 11; stop++) {
        await go(stop);
        reached.push(await page.evaluate(() => +document.documentElement.dataset.stop));
      }
      const error = await page.evaluate(() => document.querySelector(".view canvas:last-of-type").getContext("webgl2").getError());
      say(`eleven stops without an error, ${lang}, ${dark ? "dark" : "light"}`, !notes.length && !error && reached.every((s, i) => s === i + 1), some([...notes, ...(error ? [`WebGL error ${error}`] : []), ...(reached.every((s, i) => s === i + 1) ? [] : [`stops ${reached.join(" ")}`])]));
      await close();
    }
  },

  async clock() {
    const watch = `${BLIND}
      window.pushed = [];
      for (const name of ["scrollTo", "scrollBy", "scroll"]) { const was = window[name]; window[name] = (...a) => { window.pushed.push(name); return was.apply(window, a); }; }
      for (const name of ["scrollIntoView", "scrollTo", "scrollBy", "scroll"]) { const was = Element.prototype[name]; Element.prototype[name] = function (...a) { window.pushed.push(name); return was.apply(this, a); }; }`;
    const { page, notes, frames, close } = await open({ ...WIDE, init: watch });
    const rate = async (seconds = 2) => { const a = await page.evaluate(() => [window.shown, performance.now()]); await wait(seconds * 1000); const b = await page.evaluate(() => [window.shown, performance.now()]); return (b[0] - a[0]) / (b[1] - a[1]) * 1000; };
    const to = async (y) => { await page.mouse.wheel(0, y - await page.evaluate(() => scrollY)); await frames(3); };
    await wait(1500);
    const hover = await rate();
    say("15 pictures a second while the drone hovers", Math.abs(hover - 15) <= 1, hover.toFixed(1));
    await page.mouse.move(700, 450);
    await page.evaluate(() => { const go = () => { scrollBy(0, 5); if (window.flying) requestAnimationFrame(go); }; window.flying = true; go(); });
    await wait(1200);
    const flying = await rate();
    await page.evaluate(() => { window.flying = false; });
    say("20 while it flies", Math.abs(flying - 20) <= 1, flying.toFixed(1));

    await page.evaluate(() => { window.pushed.length = 0; });
    const blocks = await page.evaluate(async () => {
      const { docks, stopAt, follow } = await import(new URL("js/stops.js", document.querySelector('script[type="module"][src]').src.replace(/js\/main\.js.*/, "")));
      const list = [];
      for (const el of document.querySelectorAll("main [data-stop], footer[data-stop]")) (list[el.dataset.stop - 1] ??= []).push((el.matches(".hero, .stop") ? el.querySelector(".hero__text, .text") : el).getBoundingClientRect());
      const at = docks(list.map((r) => ({ top: r[0].top + scrollY, bottom: r.at(-1).bottom + scrollY })), innerHeight, document.documentElement.dataset.layout), end = document.documentElement.scrollHeight - innerHeight;
      const out = { jump: 0, least: 1e9, most: 0, back: 0, quick: 0 };
      for (let y = 0, last = 1; y <= end; y++) { const s = stopAt(y, at); out.jump = Math.max(out.jump, Math.abs(s - last)); out.back = Math.max(out.back, last - s); out.least = Math.min(out.least, s); out.most = Math.max(out.most, s); last = s; }
      for (let i = 0, d = { s: 1, v: 0 }; i <= 400; i++) { const was = d.s; d = follow(d, stopAt(end * Math.min(1, i / 200), at), 0.05); out.quick = Math.max(out.quick, Math.abs(d.s - was)); out.least = Math.min(out.least, d.s); out.most = Math.max(out.most, d.s); }
      return out;
    });
    say("the way along the page has no gap and stays between 1 and 11", blocks.jump < 0.02 && blocks.back <= 0 && blocks.least === 1 && blocks.most === 11 && blocks.quick < 0.05, `largest step ${blocks.jump.toFixed(3)} a pixel, ${blocks.quick.toFixed(3)} a picture`);
    const end = await page.evaluate(() => { scrollTo(0, 0); window.pushed.length = 0; return document.documentElement.scrollHeight - innerHeight; });
    for (let i = 1, y = 0; i <= 200; i++) {
      const next = Math.round(end * i / 200);
      await page.mouse.wheel(0, next - y);
      y = next;
    }
    // the browser takes its time with so many: wait until the page has stood still for half a second, but not for ever
    const place = () => page.evaluate(() => scrollY);
    let at = await place();
    for (let calm = 0, tries = 0; calm < 5 && tries < 300; tries++) {
      await wait(100);
      const now = await place();
      calm = now === at ? calm + 1 : 0;
      at = now;
    }
    say("two hundred turns of the wheel all arrive", Math.abs(at - end) <= 1, `${(at - end).toFixed(1)} px off`);
    await wait(2000);
    const later = await place(), pushed = await page.evaluate(() => window.pushed);
    say("the page never scrolls by itself", later === at && !pushed.length, `${(later - at).toFixed(1)} px later${pushed.length ? `, ${some(pushed)}` : ""}`);

    for (const [name, line] of [["the people", '#people").getBoundingClientRect().top'], ["the form", '#contact").getBoundingClientRect().bottom - innerHeight']]) {
      await to(Math.ceil(await page.evaluate(`scrollY + document.querySelector("${line}`)));
      await wait(1500);
      const n = await rate(1.5);
      say(`no picture behind ${name}`, n === 0, n.toFixed(1));
    }
    await to(0);
    await wait(3000);
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => window.away }); window.away = true; document.dispatchEvent(new Event("visibilitychange")); });
    await wait(300);
    const hidden = await rate(1);
    await page.evaluate(() => { window.away = false; document.dispatchEvent(new Event("visibilitychange")); });
    await wait(300);
    const again = await rate(1);
    say("none in a tab that nobody sees, and on again after it", hidden === 0 && again > 10, `${hidden.toFixed(1)}, then ${again.toFixed(1)}`);
    await page.click(".hud [data-pause]");
    await wait(600);
    const paused = await rate(1);
    say("none while it is paused", paused === 0, paused.toFixed(1));
    say("nothing to complain about", !notes.length, some(notes));
    await close();
  },

  async sizes() {
    for (const lang of ["en", "de"]) {
      const wide = [], small = [], cut = [];
      for (const w of [320, 390, 768, 1024, 1440, 2560]) for (const large of [false, true]) {
        const { page, close, frames } = await open({ w, h: w < 640 ? 780 : 900, touch: w < 640, lang, font: large ? 32 : 16, init: NO_WEBGL2, first: "still" });
        await frames(3);
        const found = await page.evaluate((large) => {
          const out = { wide: document.documentElement.scrollWidth - innerWidth, small: [], cut: [] }, name = (e) => `${e.className || e.tagName} "${(e.getAttribute("aria-label") || e.textContent).trim().slice(0, 24)}"`;
          if (!large) for (const e of document.querySelectorAll("a, button, summary, select, input, textarea, label:has(input)")) {
            const r = e.getBoundingClientRect(), inside = e.matches("p a, td a, dd a, li p a, .sources a, small a") || !!e.closest(".sources, .end__links, dd"), least = inside ? 24 : 44;
            if (!r.width || e.matches(".unseen, .unseen *, .skip") || e.matches("label input")) continue;
            if (r.height < least - 0.5 || r.width < least - 0.5) out.small.push(`${name(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
          }
          const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange();
          for (let n; (n = walk.nextNode()); ) {
            const e = n.parentElement;
            if (!n.data.trim() || !e.checkVisibility({ visibilityProperty: true }) || e.closest(".unseen, .skip, dialog, .signs, option, script")) continue;
            range.selectNodeContents(n);
            for (const r of range.getClientRects()) {
              if (r.width < 2) continue;
              if (r.left < -1 || r.right > innerWidth + 1) { out.cut.push(name(e)); break; }
              const box = e.closest("button, .btn, .plate, .sign, .rule, .compass a"), b = box?.getBoundingClientRect();
              if (b && (r.right > b.right + 1 || r.left < b.left - 1 || r.bottom > b.bottom + 2)) { out.cut.push(name(e)); break; }
            }
          }
          return out;
        }, large);
        const at = `${w}${large ? " at 200 %" : ""}`;
        if (found.wide > 0) wide.push(`${at}: ${found.wide} px`);
        small.push(...found.small.map((n) => `${at}: ${n}`));
        cut.push(...found.cut.map((n) => `${at}: ${n}`));
        await close();
      }
      say(`no scrolling to the side from 320 to 2560, ${lang}`, !wide.length, some(wide));
      say(`no text is cut, also at 200 %, ${lang}`, !cut.length, some(cut));
      say(`every control is large enough, ${lang}`, !small.length, some(small));
    }
  },

  async still() {
    for (const size of [MIDDLE, PHONE]) {
      const { page, go, close } = await open({ ...size, reduced: true }), moved = [];
      for (let stop = 1; stop <= 11; stop++) {
        await go(stop);
        await page.waitForTimeout(500);
        const a = await page.screenshot();
        await page.waitForTimeout(2000);
        if (!a.equals(await page.screenshot())) moved.push(stop);
      }
      say(`with reduced motion nothing moves, ${size.w}x${size.h}`, !moved.length, moved.length ? `stops ${moved.join(", ")}` : "");
      if (size === MIDDLE) {
        // a browser that keeps the page for the way back tells it so; the page gives the graphics chip away, and gets it again
        await go(4);
        await wait(2500);
        const before = await page.screenshot();
        const turn = (name) => page.evaluate((name) => { dispatchEvent(new PageTransitionEvent(name, { persisted: true })); }, name);
        await turn("pagehide");
        await wait(500);
        await turn("pageshow");
        await wait(6000);
        say("and back from another page the picture is as it was", before.equals(await page.screenshot()));
      }
      await close();
    }
  },

  async without() {
    const read = () => [...document.querySelectorAll("main :is(h1, h2, h3, p, li, dt, dd, label, summary), footer :is(h2, p, a)")]
      .filter((e) => !e.closest("[data-fly], .cue, dialog, [data-sent], .rule__story, [role=status]") && !/-error$/.test(e.id)).map((e) => [e.textContent.trim().replace(/\s+/g, " "), e.checkVisibility({ visibilityProperty: true })]).filter(([t]) => t);
    const buttons = () => [...document.querySelectorAll("button, [data-fly]")].filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.closest("dialog")).map((e) => e.className || e.textContent.trim());
    const full = await open({ ...WIDE, init: BLIND }), all = (await full.page.evaluate(read)).filter(([, seen]) => seen).map(([t]) => t);
    await full.close();
    for (const [name, how, first] of [["no WebGL2", { init: NO_WEBGL2 }, "still"], ["no script", { js: false }, null]]) {
      const { page, notes, close } = await open({ ...WIDE, ...how, first });
      const seen = new Set((await page.evaluate(read)).filter(([, seen]) => seen).map(([t]) => t)), missing = all.filter((t) => !seen.has(t));
      say(`${name}: all the text is there`, !missing.length, missing.length ? some(missing.map((t) => t.slice(0, 50))) : `${all.length} pieces`);
      const left = await page.evaluate(buttons), dead = left.filter((b) => (how.js === false ? !/btn/.test(b) : /pause|fly|controls/i.test(b)));
      say(`${name}: no button that does nothing`, !dead.length, dead.join(", "));
      await dress(page, ONLY_PICTURE);
      const drawn = await look(await page.screenshot(), ({ data }) => new Set(new Uint32Array(data.buffer)).size);
      say(`${name}: there is a picture`, drawn > 60 && !notes.length, `${drawn} colours${notes.length ? `; ${some(notes)}` : ""}`);
      await close();
    }
    const { page, close } = await open({ ...WIDE, init: `${BLIND} { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (...a) { const gl = get.apply(this, a); if (this.isConnected && a[0] === "webgl2") window.chip = gl.getExtension("WEBGL_lose_context"); return gl; }; }` });
    const now = () => page.evaluate(() => [document.documentElement.dataset.picture, !!document.querySelector(".hud [data-pause]:not([hidden])")].join(" "));
    const turn = async (what) => { await page.evaluate((what) => window.chip[what](), what); await wait(what === "loseContext" ? 800 : 6000); return now(); };
    const story = [await now(), await turn("loseContext"), await turn("restoreContext"), await turn("loseContext"), await turn("restoreContext")];
    say("a lost graphics chip: stills, the live picture again, and after the second time stills for good", story.join("|") === "live true|still false|live true|still false|still false", story.join(", "));
    await close();
  },

  async free() {
    for (const lang of ["en", "de"]) {
      // The dial and the pause button against every line of text and every control, all the way down the page. Upright the panels slide over
      // the button, so there it is about the words that stand right on a picture, the first and the last ones.
      for (const size of [WIDE, MIDDLE, PHONE]) {
        const { page, close } = await open({ ...size, lang, init: BLIND });
        const met = await page.evaluate(async (which) => {
          const range = document.createRange(), met = new Set(), next = () => new Promise(requestAnimationFrame), lines = [];
          for (const root of document.querySelectorAll(which)) {
            const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            for (let n; (n = walk.nextNode()); ) if (n.data.trim() && n.parentElement.checkVisibility()) lines.push([n.data.trim().slice(0, 24), () => (range.selectNodeContents(n), [...range.getClientRects()])]);
            for (const e of root.querySelectorAll("a, button, summary, input, select, textarea, .plate, .scene")) if (e.checkVisibility()) lines.push([e.className || e.tagName, () => [e.getBoundingClientRect()]]);
          }
          for (let y = 0; y < document.documentElement.scrollHeight - innerHeight; y += 40) {
            scrollTo(0, y);
            await next();
            const own = [...document.querySelectorAll(".hud > *")].filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => e.getBoundingClientRect());
            for (const [name, boxes] of lines) for (const r of boxes()) if (own.some((o) => r.left < o.right && r.right > o.left && r.top < o.bottom && r.bottom > o.top)) met.add(name);
          }
          return [...met];
        }, size === PHONE ? ".hero, .end" : "main, footer");
        say(`the dial and the pause button never lie over words, ${lang}, ${size.w}x${size.h}`, !met.length, `${met.length}${met.length ? `: ${some(met)}` : ""}`);
        await close();
      }
      // Upright, where a link leads: all signs of the stop come when the drone does, and nothing lies over them, the pause button neither.
      const { page, go, close } = await open({ ...PHONE, lang, init: BLIND }), gone = [];
      const expected = { 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1, 9: 10, 11: 1 };
      const stand = () => page.evaluate(() => {
        const pause = document.querySelector("[data-pause]").getBoundingClientRect();
        const clear = (r) => r.left >= 0 && r.right <= innerWidth && (r.right <= pause.left || r.left >= pause.right || r.bottom <= pause.top || r.top >= pause.bottom);
        return [...document.querySelectorAll(".sign")].filter((e) => !e.hidden && clear(e.getBoundingClientRect())).length;
      });
      for (const [stop, all] of Object.entries(expected)) {
        await go(+stop);
        let n = 0;
        for (let i = 0; i < 40 && (n = await stand()) !== all; i++) await wait(250);
        if (n !== all) gone.push(`stop ${stop}: ${n} of ${all}`);
      }
      say(`upright every sign stands free, ${lang}`, !gone.length, some(gone));
      await close();
    }
  },

  async hands() {
    const { page, notes, go, close } = await open({ ...WIDE, init: BLIND });
    await go(4);
    await wait(2500);
    const before = await page.evaluate(() => { const b = document.querySelector("button[data-fly]:not([hidden]):not(.hero *)"), all = [...document.querySelectorAll('[data-stop="4"] button[data-fly]')]; (all[0] ?? b).focus({ preventScroll: true }); return scrollY; });
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector("#flight").open);
    await wait(500);
    const tally = () => page.evaluate(() => [...JSON.parse(localStorage.getItem("elfwerk-fountains") ?? "[]")].length);
    await page.keyboard.down("KeyW");
    await wait(4000);
    await page.keyboard.up("KeyW");
    for (let i = 1; i <= 11; i++) {
      const had = await tally();
      await page.keyboard.press("KeyF");
      await page.waitForFunction((had) => JSON.parse(localStorage.getItem("elfwerk-fountains") ?? "[]").length > had, had, { timeout: 15000 }).catch(() => {});
      await wait(300);
    }
    const n = await tally();
    await wait(9000);
    const words = await page.evaluate(() => document.querySelector("#flight").innerText);
    say("eleven times F finds eleven fountains", n === 11 && /Eleven of eleven\./.test(words), `${n}`);
    await page.click("[data-land]");
    await page.waitForFunction(() => !document.querySelector("#flight").open);
    await wait(400);
    const after = await page.evaluate(() => ({ y: scrollY, back: document.activeElement.closest('[data-stop="4"]') !== null && document.activeElement.matches("button[data-fly]") }));
    say("landing leads back to the same line and the same button", after.y === before && after.back, `${before}, ${after.y}`);
    say("nothing to complain about", !notes.length, some(notes));

    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.picture === "live");
    await page.evaluate(() => { scrollTo(0, 0); document.querySelector(".hero [data-fly]").click(); });
    await wait(1500);
    const kept = await page.evaluate(() => document.querySelectorAll("[data-dial] .d-gold").length);
    const forgot = await page.evaluate(() => { document.querySelector("[data-forget]").click(); return [localStorage.getItem("elfwerk-fountains"), document.querySelectorAll("[data-dial] .d-gold").length]; });
    say("they are kept until somebody forgets them", kept === 11 && !forgot[1] && [null, "[]"].includes(forgot[0]), `${kept} marks, then ${forgot[1]}`);
    await close();
  },

  async page() {
    for (const lang of ["en", "de"]) {
      const { page, notes, go, frames, close } = await open({ ...WIDE, lang, init: BLIND }), sent = [];
      page.on("request", (r) => sent.push(r.url()));
      await go(10);
      const submit = () => page.evaluate(() => document.querySelector("[data-form]").requestSubmit());
      const state = () => page.evaluate(() => ({ errors: [...document.querySelectorAll('[data-form] [id$="-error"]')].filter((e) => !e.hidden && e.textContent.trim()).length, focus: document.activeElement.name, thanks: !document.querySelector("[data-sent]").hidden && document.querySelector("[data-sent]").innerText }));
      const asks = sent.length;
      await submit();
      const empty = await state();
      say(`an empty form: three messages, the first field has the focus, ${lang}`, empty.errors === 3 && empty.focus === "name" && !empty.thanks, `${empty.errors} messages, ${empty.focus}`);
      for (const [name, value] of [["name", "Anna Muster"], ["email", "anna@muster.example"], ["message", "Eleven"]]) await page.fill(`[data-form] [name="${name}"]`, value);
      await submit();
      const full = await state();
      say(`a full one: thanks by name, and nothing is sent, ${lang}`, /Anna Muster/.test(full.thanks) && sent.length === asks, `${sent.length - asks} requests`);

      await page.click("[data-theme-toggle]");
      await wait(900);
      await go(9);
      await frames(3);
      const link = await page.evaluate(() => [...document.querySelectorAll(".lang a")].find((a) => !a.hasAttribute("aria-current")).href);
      await page.goto(link);
      await page.waitForFunction(() => document.documentElement.dataset.picture === "live");
      await wait(500);
      const there = await page.evaluate(() => [document.documentElement.lang.slice(0, 2), document.documentElement.dataset.theme, document.documentElement.dataset.stop].join(" "));
      await page.reload();
      await page.waitForFunction(() => document.documentElement.dataset.picture === "live");
      const again = await page.evaluate(() => [document.documentElement.lang.slice(0, 2), document.documentElement.dataset.theme].join(" ")), want = `${lang === "en" ? "de" : "en"} dark`;
      say(`the other language opens at the same section, in the chosen light, ${lang}`, there === `${want} 9` && again === want, `${there}, after a reload ${again}`);
      say(`nothing to complain about, ${lang}`, !notes.length, some(notes));
      await close();
    }
  },
};

for (const [hour, dark] of [["day", false], ["night", true]]) for (const [name, size] of [["wide", WIDE], ["middle", MIDDLE], ["phone", PHONE]]) for (const lang of ["en", "de"]) {
  PARTS[`words-${hour}-${name}-${lang}`] = () => contrast(size, dark, lang);
}

/** Every line of text against every pixel behind its letters, in a picture of the page without them. The signs over the town are left out:
    they carry their own plate and move with the picture. */
async function contrast(size, dark, lang) {
  const lines = () => {
    const out = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange(), pen = document.createElement("canvas").getContext("2d");
    const over = [...document.querySelectorAll(".bar > *, .hud > *")].map((e) => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width);
    for (let n; (n = walk.nextNode()); ) {
      const e = n.parentElement;
      if (!n.data.trim() || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || e.closest("dialog, script, option, .unseen, .skip, .signs")) continue;
      const style = getComputedStyle(e), size = parseFloat(style.fontSize);
      if (/, 0\)$/.test(style.color)) continue; // a number whose copy is counting
      pen.font = style.font;
      const ink = pen.measureText(n.data), above = ink.fontBoundingBoxAscent - ink.actualBoundingBoxAscent, below = ink.fontBoundingBoxDescent - ink.actualBoundingBoxDescent;
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        const box = [Math.max(0, r.left), Math.max(0, r.top + above), Math.min(innerWidth, r.right), Math.min(innerHeight, r.bottom - below)];
        if (box[2] - box[0] < 2 || box[3] - box[1] < 2) continue;
        if (over.some(([el, o]) => !el.contains(e) && box[0] < o.right && box[2] > o.left && box[1] < o.bottom && box[3] > o.top)) continue;
        out.push({ text: n.data.trim().slice(0, 30), color: style.color, need: size >= 24 ? 3 : 4.5, box });
      }
    }
    return out;
  };
  const measure = ({ data, width }, lines) => {
    const part = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), light = (r, g, b) => 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b), out = [];
    for (const { text, color, need, box: [l, t, r, b] } of lines) {
      const [cr, cg, cb, a = 1] = color.match(/[\d.]+/g).map(Number), seen = new Set();
      let least = 99;
      for (let y = Math.floor(t); y < Math.ceil(b); y++) for (let x = Math.floor(l); x < Math.ceil(r); x++) {
        const i = (y * width + x) * 4, key = data[i] << 16 | data[i + 1] << 8 | data[i + 2];
        if (i >= data.length || seen.has(key)) continue;
        seen.add(key);
        const back = light(data[i], data[i + 1], data[i + 2]), front = light(...[cr, cg, cb].map((c, k) => c * a + data[i + k] * (1 - a)));
        least = Math.min(least, (Math.max(back, front) + 0.05) / (Math.min(back, front) + 0.05));
      }
      if (least < need) out.push([text, least]);
    }
    return out;
  };
  const { page, go, close } = await open({ ...size, lang, dark }), weak = new Map();
  let n = 0;
  const once = async (where) => {
    const list = await page.evaluate(lines);
    await dress(page, "*, *::before, *::after { color: transparent !important; text-decoration-color: transparent !important; transition: none !important; }");
    const shot = await page.screenshot({ scale: "css" });
    await page.evaluate(() => document.head.lastElementChild.remove());
    n += list.length;
    for (const [text, value] of await look(shot, measure, list)) weak.set(`${where} "${text}"`, Math.min(value, weak.get(`${where} "${text}"`) ?? 99));
  };
  for (let i = 0; i < 10; i++) await once("hero"); // each takes about a second, so the water has moved on
  for (let stop = 2; stop <= 10; stop++) { await go(stop); await once(`stop ${stop}`); }
  await go(11);
  await wait(2500);
  for (let i = 0; i < 3; i++) await once("end");
  await page.evaluate(() => scrollTo(0, 1e6));
  await wait(2500);
  for (let i = 0; i < 3; i++) await once("foot");
  say(`every line can be read, ${lang}, ${size.w}x${size.h}, ${dark ? "dark" : "light"}`, !weak.size, `${n} lines${weak.size ? `; ${some([...weak].map(([k, v]) => `${k} ${v.toFixed(2)}`))}` : ""}`);
  await close();
}

// ---------------------------------------------------------------- all of it

const all = Object.keys(PARTS), none = asked.find((want) => !all.some((name) => name.startsWith(want)));
if (none) { console.error(`No part "${none}". There are ${all.join(", ")}.`); process.exit(2); }
await new Promise((ok) => server.listen(0, ok));
base = `http://localhost:${server.address().port}`;
const { chromium } = createRequire(import.meta.url)("playwright");
browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const name of all.filter((name) => !asked.length || asked.some((want) => name.startsWith(want)))) {
  const from = Date.now();
  console.log(`\n${name}`);
  try { await PARTS[name](); } catch (error) { say(`${name} came to an end`, false, error.message.split("\n")[0]); }
  console.log(`     ${((Date.now() - from) / 1000).toFixed(0)} s`);
}
await browser.close();
server.close();
console.log(failed ? `\n${failed} failed` : "\nall good");
process.exitCode = failed ? 1 : 0;

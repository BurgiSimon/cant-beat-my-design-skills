// Makes the finished pictures the page shows until the live one is there, and where there can be none: every stop by day and by
// night, wide and tall, with the page's own renderer. And assets/share.png, for links to the page. Needs Playwright with its Chromium.
//
//   node elfwerk/tools/stills.mjs                  all of them
//   node elfwerk/tools/stills.mjs wide-01 share    those whose names begin like this
//
// To be run again whenever the town, a camera, a front or a colour has changed. The pictures are PNG with a palette, one byte or half a
// byte a pixel; the tool stops when one is too heavy.

import http from "node:http";
import zlib from "node:zlib";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { MASTER, STOPS, stillWater } from "../js/picture/camera.js";

const SITE = dirname(dirname(fileURLToPath(import.meta.url))), OUT = join(SITE, "assets", "stills");
const TYPES = { ".js": "text/javascript", ".gz": "application/gzip" };
const HEAVY = { wide: 90, tall: 45, share: 120 }; // kilobytes

// ---------------------------------------------------------------- PNG

const TABLE = Int32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = (bytes) => { let c = -1; for (const b of bytes) c = TABLE[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(name, data) {
  const body = Buffer.concat([Buffer.from(name), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length);
  body.copy(out, 4);
  out.writeUInt32BE(crc(body), body.length + 4);
  return out;
}
/** rgba: w x h pixels, each drawn as a square of k. */
function png(rgba, w, h, k = 1) {
  const pixels = new Uint32Array(rgba.buffer, rgba.byteOffset, w * h), often = new Map();
  for (const p of pixels) often.set(p, (often.get(p) ?? 0) + 1);
  // A picture may have a few colours more than fit: those of single pixels give way to the nearest one
  const all = [...often].sort((a, b) => b[1] - a[1]).map(([p]) => p), colours = all.slice(0, 256), number = new Map(colours.map((p, i) => [p, i]));
  const off = (p, q) => [0, 8, 16].reduce((sum, bit) => sum + ((p >> bit & 255) - (q >> bit & 255)) ** 2, 0);
  for (const p of all.slice(256)) number.set(p, number.get(colours.reduce((a, b) => (off(p, b) < off(p, a) ? b : a))));
  const row = (y) => { const line = Buffer.alloc(1 + w * k); for (let x = 0; x < w * k; x++) line[1 + x] = number.get(pixels[(y / k | 0) * w + (x / k | 0)]); return line; };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w * k);
  head.writeUInt32BE(h * k, 4);
  head.set([8, 3, 0, 0, 0], 8);
  const raw = Buffer.concat(Array.from({ length: h * k }, (_, y) => row(y)));
  // which way of packing suits a picture best is not to be known, so all are tried
  const packed = [zlib.constants.Z_DEFAULT_STRATEGY, zlib.constants.Z_FILTERED, zlib.constants.Z_RLE].map((strategy) => zlib.deflateSync(raw, { level: 9, memLevel: 9, strategy })).sort((a, b) => a.length - b.length)[0];
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("PLTE", Buffer.from(colours.flatMap((p) => [p & 255, p >> 8 & 255, p >> 16 & 255]))),
    chunk("IDAT", packed), chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- the pictures

const LEDE = [190, 76]; // pixels: the room beside the headline of a wide window in which the words under it stand, in every size and both languages
const jobs = [];
for (const layout of ["wide", "tall"]) {
  const { w, h, below } = MASTER[layout];
  STOPS.forEach((_, i) => {
    const stop = i + 1, no = String(stop).padStart(2, "0"), calm = stop === 1 || stop === 11 ? [stillWater({ layout, cols: w, rows: h }, stop)] : [];
    if (layout === "wide" && stop === 1) {
      const [, top, right] = calm[0];
      calm.push([right, top, right + LEDE[0], top + LEDE[1]]);
    }
    for (const hour of stop === 11 ? ["day"] : ["day", "night"]) jobs.push({ name: `${layout}-${no}${stop === 11 ? "" : `-${hour}`}`, kind: layout, still: { stop, hour, layout, w, h, below, calm } });
  });
}
jobs.push({ name: "share", kind: "share", k: 3, still: { stop: { ...STOPS[0], fov: 42, shift: [0, 0.12] }, w: 400, h: 210 } });

const wanted = process.argv.slice(2), todo = jobs.filter(({ name }) => !wanted.length || wanted.some((w) => name.startsWith(w)));
const PAGE = `<!doctype html><link rel="icon" href="data:,"><canvas></canvas><script type="module">
  import { createPicture, fetchTown } from "/js/picture/index.js";
  const picture = await createPicture({ canvas: document.querySelector("canvas"), town: fetchTown() });
  window.draw = (job) => { const { data } = picture.still(job); let s = ""; for (let i = 0; i < data.length; i += 32768) s += String.fromCharCode(...data.subarray(i, i + 32768)); return btoa(s); };
</script>`;

const server = http.createServer((ask, answer) => {
  const path = normalize(decodeURIComponent(new URL(ask.url, "http://x").pathname));
  try {
    const body = path === "/" ? PAGE : readFileSync(join(SITE, path));
    answer.writeHead(200, { "Content-Type": TYPES[extname(path)] ?? "text/html" }).end(body);
  } catch {
    answer.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, ok));

const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
let heavy = 0;
try {
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.error(error));
  await page.goto(`http://localhost:${server.address().port}/?q=3`);
  await page.waitForFunction(() => window.draw, null, { timeout: 60000 });
  mkdirSync(OUT, { recursive: true });
  for (const { name, kind, k, still } of todo) {
    const rgba = Buffer.from(await page.evaluate((job) => window.draw(job), still), "base64"), file = png(rgba, still.w, still.h, k), size = file.length / 1000;
    writeFileSync(kind === "share" ? join(SITE, "assets", "share.png") : join(OUT, `${name}.png`), file);
    if (size > HEAVY[kind]) heavy++;
    console.log(`${name.padEnd(14)} ${size.toFixed(1).padStart(6)} KB${size > HEAVY[kind] ? `  more than ${HEAVY[kind]}` : ""}`);
  }
} finally {
  await browser.close();
  server.close();
}
if (heavy) process.exitCode = 1;

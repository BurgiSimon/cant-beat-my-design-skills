import { H, PASTURE, RAIN_TREES, SPOT, W, inPoly, pathW, pathX, roadY } from "./scene/geometry.js";
import { SEASONS } from "./scene/season.js";

// The hero shows a window of the world, magnified by a whole number of device pixels so every pixel of the picture
// is a crisp square. Landscape screens keep the church right of the middle, the words on the meadow below the
// village, a good band of sky over the Jura and the almanac on a quiet patch of the Rain; tall screens centre the
// church and give the sky to the headline. ?season=spring, summer, autumn or winter picks the day; anything else is
// late September.
//
// The world is painted in a worker (js/paint.worker.js), so the page is never held up: the words and a gradient of
// the season's sky show at once and the picture follows. Where a module worker can't start, it is painted here.

const canvas = document.querySelector("[data-scene]");
const hero = canvas.closest(".hero");
const asked = new URLSearchParams(window.location.search).get("season");
const season = asked && asked !== "default" && SEASONS[asked] ? asked : "autumn";
document.documentElement.dataset.season = season;

const FOCUS = 592; // the church's front
const SUMMIT = { x: 520, y: 266 }; // the Roggenflue
const VILLAGE_FRONT = 472; // the meadow begins below the front row of farms
const ANCHOR = { x: 790, y: 606 }; // the almanac's corner: the quiet meadow right of and below the chestnut
const MEADOW_TOP = 476; // the almanac stays below the village
const PORTRAIT_LEFT = 460; // on a tall screen the window starts no farther right: the Chestene barn stays whole
// The sky over the Roggenflue: always at least this many rows and clear of the bar; and, where a smaller magnification
// can give it, this share of the screen too
const MIN_SKY = 30;
const SKY_SHARE = 0.15;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rel = (el) => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const h = hero.getBoundingClientRect();
  return { left: r.left - h.left, right: r.right - h.left, top: r.top - h.top, bottom: r.bottom - h.top, width: r.width, height: r.height };
};
/** The right edge of an element's words, not of its box (a headline's block is wider or narrower than its lines). */
const inkRight = (el) => {
  if (!el || !el.offsetParent) return 0;
  const range = document.createRange();
  range.selectNodeContents(el);
  return range.getBoundingClientRect().right - hero.getBoundingClientRect().left;
};

// ── Where the almanac must not stand, on a coarse map of the world (one cell per 2 × 2 pixels) with running sums, so
// testing a box is four lookups. Hard: the chestnut, the path and its fence, the pole and its wire, the road, the
// pasture, the farm at the right edge, the village. Soft (better avoided): the Rain's orchard trees, the trunk's foot.
const CELL = 2;
const GW = W / CELL;
const GH = H / CELL;
const BUSY = (() => {
  const { chestnut: tree, pole } = SPOT;
  // the worst to cover: the tree's trunk, the pole and its wire, the path
  const core = (x, y) =>
    (x > tree.x - 10 && x < tree.x + 10 && y > tree.y + tree.ry * 0.6 && y < tree.trunk + 2) ||
    (x > pole.x - 9 && x < pole.x + 9 && y > pole.top - 4 && y < pole.y + 2) ||
    (x > pole.x && x < tree.x && y > pole.top - 2 && y < pole.top + 12) ||
    (y > 466 && x > pathX(y) - pathW(y) / 2 - 10 && x < pathX(y) + pathW(y) / 2 + 8);
  const hard = (x, y) => {
    if (y < MEADOW_TOP) return true;
    const ex = (x - tree.x) / (tree.rx + 3);
    const ey = (y - tree.y) / (tree.ry + 3);
    if (ex * ex + ey * ey < 1) return true;
    if (x > tree.x - 10 && x < tree.x + 10 && y < tree.trunk - 4) return true; // the trunk
    if (y > 466 && x > pathX(y) - pathW(y) / 2 - 11 && x < pathX(y) + pathW(y) / 2 + 3) return true; // path and fence
    if (x > pole.x - 9 && x < pole.x + 9 && y > pole.top - 4 && y < pole.y + 2) return true;
    if (x > pole.x && x < tree.x && y > pole.top - 2 && y < pole.top + 12) return true; // the wire
    if (x > 640 && Math.abs(y - roadY(x)) < 4) return true;
    if (inPoly(x, y, PASTURE) || inPoly(x - 3, y, PASTURE) || inPoly(x + 3, y - 4, PASTURE)) return true;
    return x > 952 && y < 506; // the Rain farm
  };
  const soft = (x, y) => {
    if (x > tree.x - 16 && x < tree.x + 16 && y < tree.trunk + 4) return true; // the trunk's foot
    return RAIN_TREES.some(([tx, foot, r]) => {
      const dx = (x - tx) / (r * 1.25);
      const dy = (y - (foot - r * 1.7)) / (r * 1.3);
      return dx * dx + dy * dy < 1 || (Math.abs(x - tx) < 3 && y < foot + 2 && y > foot - r * 1.5);
    });
  };
  const sums = (test) => {
    const s = new Int32Array((GW + 1) * (GH + 1));
    for (let gy = 0; gy < GH; gy++) {
      let row = 0;
      for (let gx = 0; gx < GW; gx++) {
        row += test(gx * CELL + 1, gy * CELL + 1) ? 1 : 0;
        s[(gy + 1) * (GW + 1) + gx + 1] = s[gy * (GW + 1) + gx + 1] + row;
      }
    }
    return s;
  };
  return { core: sums(core), hard: sums(hard), soft: sums(soft) };
})();

/** How many busy cells a box of the world covers: [x0, y0, x1, y1] in world pixels. */
function busyIn(s, x0, y0, x1, y1) {
  const a = clamp(Math.floor(x0 / CELL), 0, GW);
  const b = clamp(Math.floor(y0 / CELL), 0, GH);
  const c = clamp(Math.ceil(x1 / CELL), 0, GW);
  const d = clamp(Math.ceil(y1 / CELL), 0, GH);
  if (c <= a || d <= b) return 0;
  const R = GW + 1;
  return s[d * R + c] - s[b * R + c] - s[d * R + a] + s[b * R + a];
}

let picture = null; // the whole world at 1:1, once painted
let view = null;

function frame() {
  const almanac = document.querySelector("[data-almanac]");
  const dpr = window.devicePixelRatio || 1;
  const box = canvas.parentElement.getBoundingClientRect();
  const dw = Math.round(box.width * dpr);
  const dh = Math.round(box.height * dpr);
  const portrait = box.height > box.width * 1.1;
  // never so few device pixels per picture pixel that the world runs out (a 32:9 screen)
  const least = Math.max(1, Math.ceil(dw / W), Math.ceil(dh / H));
  if (almanac) {
    almanac.removeAttribute("style");
    almanac.classList.remove("is-short", "is-bar");
  }

  view = portrait ? framePortrait(dw, dh, dpr, least) : frameLandscape(dw, dh, dpr, least, box);
  canvas.dataset.view = `${view.x},${view.y},${view.cols},${view.rows},${view.scale}`;
  hero.dataset.fit = view.fit;
  setPixel(view.px, dpr);
  if (portrait) placeAlmanacTall(almanac);
  else placeAlmanacWide(almanac, box);

  if (!picture) return;
  canvas.width = view.cols * view.scale;
  canvas.height = view.rows * view.scale;
  canvas.style.width = `${(view.cols * view.scale) / dpr}px`;
  canvas.style.height = `${(view.rows * view.scale) / dpr}px`;
  const ctx = canvas.getContext("2d", { alpha: false });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(picture, view.x, view.y, view.cols, view.rows, 0, 0, view.cols * view.scale, view.rows * view.scale);
}

/** The size of a picture pixel, and of the almanac's glyph pixels (about 2.5 to 4 CSS pixels, whole device pixels). */
function setPixel(px, dpr) {
  document.documentElement.style.setProperty("--px", `${px}px`);
  document.documentElement.style.setProperty("--npx", `${Math.round(clamp(px, 2.5, 4) * dpr) / dpr}px`);
}

/** Tall screens: about 240 columns or 480 rows; the church a little right of the middle, the Roggenflue at 40 %. */
function framePortrait(dw, dh, dpr, least) {
  const scale = Math.max(least, Math.round(Math.min(dw / 240, dh / 480)));
  const cols = Math.min(W, Math.ceil(dw / scale));
  const rows = Math.min(H, Math.ceil(dh / scale));
  const x = clamp(Math.min(Math.round(FOCUS - cols * 0.42), PORTRAIT_LEFT), 0, W - cols);
  const y = clamp(Math.round(SUMMIT.y - rows * 0.4), 0, H - rows);
  return { x, y, cols, rows, scale, px: scale / dpr, fit: 0 };
}

/**
 * Landscape screens: about 380 rows or 600 columns, the village a little above the middle. Two rules must both hold:
 * the words stand on the meadow below the front row of farms, and the Roggenflue keeps a band of sky above it, clear
 * of the bar. Where they can't both hold, the magnification steps down (more of the world shows); where it can't step
 * down, the words do: the short lede, then no lede and a smaller headline, then the headline on one line.
 */
function frameLandscape(dw, dh, dpr, least, box) {
  const first = Math.max(least, Math.round(Math.min(dh / 380, dw / 600)));
  let fallback = null;
  for (let fit = 0; fit <= 3; fit++) {
    hero.dataset.fit = fit;
    const copy = rel(document.querySelector(".hero__copy"));
    const bar = Math.max(0, ...[".brand", ".bar__tag", ".nav"].map((q) => rel(document.querySelector(q))).filter(Boolean).map((b) => b.bottom));
    for (let scale = first; scale >= least; scale--) {
      const px = scale / dpr;
      const cols = Math.min(W, Math.ceil(dw / scale));
      const rows = Math.min(H, Math.ceil(dh / scale));
      const x = clamp(Math.round(FOCUS - cols * 0.58), 0, W - cols);
      const lowest = copy ? VILLAGE_FRONT - (copy.top - 16) / px : 0; // the frame's top that puts the words on the meadow
      const clear = SUMMIT.y - Math.max(MIN_SKY, (bar + 16) / px); // the highest top that keeps the summit off the bar
      const roomy = Math.min(clear, SUMMIT.y - (box.height * SKY_SHARE) / px); // and that gives it its share of sky
      const top = Math.max(lowest, Math.min(450 - rows * 0.56, roomy));
      const v = { x, y: clamp(Math.round(top), 0, H - rows), cols, rows, scale, px, fit };
      if (fit === 3 && scale === first) fallback = v; // if nothing fits: the fewest words, the usual magnification
      if (lowest > H - rows) continue;
      if (lowest <= roomy + 1 || (scale === least && lowest <= clear + 1)) return v;
    }
  }
  return fallback;
}

/**
 * Wide screens: the almanac on its spot beside the chestnut if it is clear there; else on the nearest patch of the
 * Rain that is clear of the tree, the path, the pole and its wire, the road and the pasture, right of the words; else
 * the same with two lines instead of four.
 */
function placeAlmanacWide(almanac, box) {
  if (!almanac || !view) return;
  const { px } = view;
  const title = document.querySelector(".hero__title");
  const buttons = [...document.querySelectorAll(".hero__actions > *")].map((b) => rel(b)?.right || 0);
  const words = Math.max(inkRight(title), inkRight(document.querySelector(".hero__lede")), ...buttons);
  let best = null;
  let least = null; // if nowhere is clear: the two lines where they cover the least, the trunk and the path above all
  for (const short of [false, true]) {
    almanac.classList.toggle("is-short", short);
    const a = rel(almanac);
    if (!a) return;
    const maxLeft = a.left; // the stylesheet's place: as far right and as low as it may go
    const maxTop = a.top;
    const minLeft = words + 40;
    const minTop = Math.max(0, (MEADOW_TOP - view.y) * px);
    const want = { left: clamp((ANCHOR.x - view.x) * px, minLeft, maxLeft), top: clamp((ANCHOR.y - view.y) * px, minTop, maxTop) };
    for (let top = maxTop; top >= minTop; top -= 4) {
      for (let left = maxLeft; left >= minLeft; left -= 4) {
        const wx0 = view.x + left / px;
        const wy0 = view.y + top / px;
        const wx1 = wx0 + a.width / px;
        const wy1 = wy0 + a.height / px;
        const hard = busyIn(BUSY.hard, wx0, wy0, wx1, wy1);
        if (hard > 0) {
          if (short) {
            const cost = busyIn(BUSY.core, wx0, wy0, wx1, wy1) * 12 + hard + Math.abs(left - want.left) / (8 * px);
            if (!least || cost < least.score) least = { left, top, score: cost, short };
          }
          continue;
        }
        const score = Math.abs(left - want.left) + Math.abs(top - want.top) * 1.5 + busyIn(BUSY.soft, wx0, wy0, wx1, wy1) * 6 * px;
        if (!best || score < best.score) best = { left, top, score, short };
      }
    }
    if (best) break;
  }
  best = best || least;
  if (!best) return;
  almanac.classList.toggle("is-short", best.short);
  almanac.style.cssText = `left: ${Math.round(best.left)}px; top: ${Math.round(best.top)}px; right: auto; bottom: auto;`;
}

/**
 * Tall screens: the one-line almanac in the sky under the lede, unless it would sit on the Roggenflue (a small
 * phone). Then, if the bar has room beside the name (the narrow phones show no button there), the dial and the
 * chestnuts alone, up in the bar; else where the stylesheet puts it, on the meadow just above the buttons.
 */
function placeAlmanacTall(almanac) {
  if (!almanac || !view) return;
  const lede = rel(document.querySelector(".hero__lede")) || rel(document.querySelector(".hero__title"));
  const a = rel(almanac);
  if (!lede || !a) return;
  const top = Math.round(lede.bottom + 14);
  const summit = (SUMMIT.y - view.y) * view.px;
  if (top + a.height < summit - 8) {
    almanac.style.cssText = `top: ${top}px; bottom: auto;`;
    return;
  }
  const brand = rel(document.querySelector(".brand"));
  if (!brand) return;
  almanac.classList.add("is-bar");
  const b = rel(almanac);
  if (b.left > brand.right + 16) almanac.style.cssText = `top: ${Math.round((brand.top + brand.bottom - b.height) / 2)}px; bottom: auto;`;
  else almanac.classList.remove("is-bar");
}

// ── the almanac: the season's lines, the dial and the five nuts, drawn as pixel glyphs
const S = SEASONS[season];
const INK = "#2e1e16";
const QUARTERS = [
  // from the day each season begins, its colour on the dial
  { from: 79, key: "spring", color: "#9ccb4a" },
  { from: 172, key: "summer", color: "#e1b84a" },
  { from: 265, key: "autumn", color: "#b85a2a" },
  { from: 355, key: "winter", color: "#c9d3da" },
];
const quarterOf = (day) => {
  let q = QUARTERS[3];
  for (const k of QUARTERS) if (day >= k.from) q = k;
  return q;
};

/** Ring every glyph pixel with ink on its four sides, so the glyphs read on snow as on grass. */
function outlined(cells) {
  const lit = new Set(cells.map(([x, y]) => `${x},${y}`));
  const ring = new Map();
  for (const [x, y] of cells) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = `${x + dx},${y + dy}`;
      if (!lit.has(k)) ring.set(k, [x + dx, y + dy, INK]);
    }
  }
  return [...ring.values(), ...cells];
}

function rects(cells) {
  // cells: [x, y, colour]; one path per colour
  const by = new Map();
  for (const [x, y, c] of cells) by.set(c, (by.get(c) || "") + `M${x} ${y}h1v1h-1z`);
  return [...by].map(([c, d]) => `<path fill="${c}" d="${d}"/>`).join("");
}

function drawDial(svg) {
  const cells = [];
  const now = quarterOf(S.day);
  for (let y = 0; y < 15; y++) {
    for (let x = 0; x < 15; x++) {
      const dx = x - 7;
      const dy = y - 7;
      const r = Math.hypot(dx, dy);
      if (r > 7.4) continue;
      if (r > 6.5) {
        cells.push([x, y, INK]);
        continue;
      }
      // the year runs clockwise from the top: 1 January at twelve o'clock
      const angle = (Math.atan2(dx, -dy) + Math.PI * 2) % (Math.PI * 2);
      const q = quarterOf((angle / (Math.PI * 2)) * 365);
      cells.push([x, y, q === now ? q.color : mixHex(q.color, INK, 0.45)]);
    }
  }
  // the hand, to today
  const a = (S.day / 365) * Math.PI * 2;
  for (let i = 0; i <= 6; i++) cells.push([Math.round(7 + Math.sin(a) * i), Math.round(7 - Math.cos(a) * i), "#f6efdf"]);
  cells.push([7, 7, INK]);
  svg.innerHTML = rects(cells); // the dial has its own ring of ink
}

const NUT = {
  ripe: [".mhm.", "mhmmm", "mmmmd", "mmmmd", ".bbb."],
  burr: [".s.s.", "sGggs", ".ggg.", "sgggs", ".s.s."],
  bud: ["..g..", ".gGg.", ".gGg.", "..w..", "..w.."],
  empty: ["..c..", ".ccc.", "ccccc", "ccccc", ".ccc."], // the harvest is in: a pale nut, the shape of one gone
};
const NUT_COLOURS = { m: "#6b3418", h: "#a0582a", d: "#4a2410", b: "#e8d7b0", g: "#6e8f3a", s: "#9fbf5a", G: "#9ccb4a", w: "#7a5a3a", c: "#f6efdf" };
const NUTS = {
  ripe: { glyphs: ["ripe", "ripe", "ripe", "burr", "burr"], text: "three ripe, two still green" },
  burr: { glyphs: ["burr", "burr", "burr", "burr", "burr"], text: "five green burrs" },
  bud: { glyphs: ["bud", "bud", "bud", "bud", "bud"], text: "only buds yet" },
  empty: { glyphs: ["empty", "empty", "empty", "empty", "empty"], text: "none, the harvest is in" },
};

function drawNuts(svg, label) {
  const set = NUTS[S.almanac.nuts] || NUTS.ripe;
  const cells = [];
  set.glyphs.forEach((g, i) => {
    NUT[g].forEach((row, y) => {
      for (let x = 0; x < 5; x++) if (row[x] !== ".") cells.push([i * 6 + x, y, NUT_COLOURS[row[x]]]);
    });
  });
  svg.innerHTML = rects(outlined(cells));
  label.textContent = set.text;
}

function mixHex(a, b, t) {
  const p = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const c = [0, 1, 2].map((i) => Math.round(p(a, i) * (1 - t) + p(b, i) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

const almanac = document.querySelector("[data-almanac]");
if (almanac) {
  almanac.querySelector("[data-when]").textContent = S.almanac.when;
  almanac.querySelector("[data-short]").textContent = S.almanac.short;
  almanac.querySelector("[data-weather]").textContent = S.almanac.weather;
  drawDial(almanac.querySelector("[data-dial]"));
  drawNuts(almanac.querySelector("[data-nuts]"), almanac.querySelector("[data-nuts-text]"));
}

frame();
let pending = 0;
const reframe = () => {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(frame);
};
window.addEventListener("resize", reframe);
if (document.fonts) document.fonts.ready.then(reframe);

// The painted world, kept for what comes next (the weather, the night, the living scene): from the worker as it came
// (scene/pack.js), revived into Layers the first time it is asked for; painted here, as it is.
let painted = null;
const scene = async () => {
  if (painted && !painted.revived) {
    const { revive } = await import("./scene/pack.js");
    painted = { revived: true, world: revive(painted.world) };
  }
  return painted ? painted.world : null;
};

// for tools/shoot.mjs: the whole picture at 1:1, how long it took to paint, how long until it was on the screen, and
// the world behind it
window.__chestene = { season, paintMs: null, readyMs: null, worker: null, view: () => view, marks: null, world: () => null, scene };

function show({ w, h, pixels, paintMs, marks, world }, worker) {
  painted = world ? { revived: !worker, world } : null;
  picture = document.createElement("canvas");
  picture.width = w;
  picture.height = h;
  picture.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(pixels), w, h), 0, 0);
  frame();
  document.documentElement.classList.add("is-drawn");
  Object.assign(window.__chestene, {
    paintMs,
    readyMs: Math.round(performance.now()),
    worker,
    marks,
    world: () => picture.toDataURL("image/png"),
  });
}

async function paintHere() {
  const [{ paintWorld }, { compose }] = await Promise.all([import("./scene/world.js"), import("./scene/compose.js")]);
  const started = performance.now();
  const world = paintWorld(season);
  const frameLayer = compose(world);
  show({ w: frameLayer.w, h: frameLayer.h, pixels: frameLayer.buffer, paintMs: Math.round(performance.now() - started), marks: world.marks, world: { ...world, season: world.season.key } }, false);
}

function paint() {
  let worker;
  try {
    const url = new URL("./paint.worker.js", import.meta.url);
    url.search = new URL(import.meta.url).search; // the same version as this script
    worker = new Worker(url, { type: "module" });
  } catch {
    paintHere();
    return;
  }
  worker.onmessage = (event) => {
    worker.terminate();
    show(event.data, true);
  };
  worker.onerror = (event) => {
    event.preventDefault();
    worker.terminate();
    paintHere();
  };
  worker.postMessage({ season });
}
paint();

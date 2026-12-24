// The river of text, and the grid it shares with the picture.
//
// measure() publishes on <html> how large a pixel of the picture is (--px) and how large a pixel of the drawn typefaces may be
// (--f2 to --f8), so that both are a whole number of the screen's own pixels. data-layout says "wide" or "tall".
//
// startRiver() draws the water behind the text: one SVG for every [data-river] on the page, a section or the gap between two.
//
//   data-river="right" | "left"            a section: the water stands where the style sheet puts its .river
//   data-river="open right"                the gap after the hero: the Aare runs out of the picture, narrows and opens into the next river
//   data-river="right left"                a gap: the river narrows and swings to the other bank
//   data-river="left under"                it narrows and runs under the roof of the house
//   data-river="full none"                 it comes out from under the quay wall and runs dry
//
// On a tall screen the picture stands above the words, so the river keeps out of it: words have water from edge to edge, and between
// two texts a stream runs along one side of the window, the one data-stream names. Behind the words it changes over.
//
// Every drawing is a grid of cells, wet or dry. The distance of a cell to the water's edge then says what it is: four cells
// of quay on the dry side, foam and shallows on the wet one. So the quay is equally thick however the river turns.
// Colours are classes, so a change of theme needs no new drawing. Without this script .river is a plain panel of water.

import { trace } from "./icons.js";
import { cells } from "./picture/camera.js";

const html = document.documentElement;
const wide = matchMedia("(orientation: landscape) and (min-width: 640px)"); // the same words as in the style sheet
const FULL = 24; // cells beyond the edge of the window: no quay there

/** Device pixels for one pixel of the picture. */
function magnification(width, height, dpr, layout) {
  if (layout === "tall") return Math.max(1, Math.round((height / 420) * dpr));
  let k = Math.max(1, Math.round(Math.min(width / 480, height / 290) * dpr));
  while (cells(width, k / dpr) > 700) k++;
  return k;
}

export function measure() {
  // the page keeps its width when the scrollbar goes (style sheet); beyond is what the picture then has more
  const dpr = devicePixelRatio || 1, width = document.querySelector("main").offsetWidth, layout = wide.matches ? "wide" : "tall";
  const beyond = Math.min(24, Math.max(0, innerWidth - width));
  const height = document.querySelector(".view").offsetHeight || innerHeight; // 100lvh, and 100svh is what a phone's address bar leaves of it
  const short = Math.max(0, height - (parseFloat(getComputedStyle(document.querySelector(".hero")).minHeight) || height));
  const k = magnification(width, height, dpr, layout), px = k / dpr;
  html.dataset.layout = layout;
  html.style.setProperty("--px", `${px}px`);
  html.style.setProperty("--beyond", `${beyond}px`);
  // Small type follows the reader's own text size all the way, headlines a little, drawings not at all.
  const whole = (n) => `${Math.max(1, Math.round(n * dpr)) / dpr}px`, text = parseFloat(getComputedStyle(html).fontSize) / 16;
  for (const n of [2, 3, 4, 5, 6, 8]) {
    html.style.setProperty(`--f${n}`, whole(n * (n > 2 ? Math.min(text, 1.25) : text)));
    html.style.setProperty(`--g${n}`, whole(n));
  }
  return { width, height, dpr, layout, k, px, beyond, short, cols: cells(width, px), rows: cells(height, px), low: short / px };
}

// ── noise ──
const hash = (a, b) => {
  let h = Math.imul((a * 374761393 + b * 668265263) | 0, 1274126177);
  h ^= h >>> 13;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const noise = (x, seed) => {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return hash(i, seed) * (1 - u) + hash(i + 1, seed) * u;
};
const wander = (at, seed) => (noise(at / 17, seed) - 0.5) * 7 + (noise(at / 5, seed + 50) - 0.5) * 2.4;
const ease = (from, to, x) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;

// ── where the water is: for a row, its left and right edge ──
const NARROW = 48; // cells across, where the river is narrowest
const OPEN = 0.2; // of the window: so soon the water that leaves the first picture is a river

/** From one bank to the other in an S. The stream is equally wide however it lies: where it runs across, a row of it is longer. Neither bank
    turns back on the way over: the one in front waits until the river comes, the one behind goes when it has left. */
function swing(a, b, rows) {
  const mid = ([l, r]) => (l + r) / 2, wide = ([l, r]) => r - l, from = mid(a), way = mid(b) - from, turn = (y) => ease(0.12, 0.88, y / rows);
  const run = Array.from({ length: rows }, (_, y) => {
    const slope = way * (turn(y + 0.5) - turn(y - 0.5)), thin = ease(0, 0.4, y / rows), thick = ease(0.6, 1, y / rows);
    const half = (y * 2 < rows ? mix(wide(a), NARROW, thin) : mix(NARROW, wide(b), thick)) / 2 * Math.hypot(1, slope), c = from + way * turn(y);
    return [c - half, c + half];
  });
  const [ahead, behind] = way > 0 ? [1, 0] : [0, 1], [far, near] = way > 0 ? [Math.max, Math.min] : [Math.min, Math.max];
  run[0][ahead] = a[ahead];
  run[rows - 1][behind] = b[behind];
  for (let y = 1; y < rows; y++) run[y][ahead] = far(run[y][ahead], run[y - 1][ahead]);
  for (let y = rows - 2; y >= 0; y--) run[y][behind] = near(run[y][behind], run[y + 1][behind]);
  // Where the stream is wider here than in the bands above and below, its outer bank leaves their line at a slant and comes back to it at one.
  const slant = 0.7 * Math.sign(way);
  run.forEach((at, y) => {
    at[behind] = far(at[behind], a[behind] - slant * (y + 1));
    at[ahead] = near(at[ahead], b[ahead] + slant * (rows - y));
  });
  return (y) => run[y];
}

/** Out of the first picture: both banks come in at once, meet nearly, and then the river opens to where it goes. */
function mouth(to, open, rows, narrow) {
  const c = (to[0] + to[1]) / 2, near = (y) => Math.min(1, y / narrow) ** 0.5, on = (y) => ease(narrow, rows * 1.08, y) / ease(narrow, rows * 1.08, rows);
  return (y) => [mix(mix(open[0], c - NARROW / 2, near(y)), to[0], on(y)), mix(mix(open[1], c + NARROW / 2, near(y)), to[1], on(y))];
}

function gapWide(kind, a, b, cols, rows, high) {
  const open = [-FULL, cols + FULL];
  if (kind === "open") return mouth(b, open, rows, Math.min(rows * 0.6, high * OPEN));
  if (kind === "full") {
    const end = cols * 0.63;
    return (y) => { const t = y / rows / 0.72; return t > 1 ? null : [mix(open[0], end, ease(0.12, 1, t) ** 0.8), mix(open[1], end, ease(0.2, 1.02, t) ** 0.8)]; };
  }
  if (kind === "under") {
    const mid = mix(a[0], a[1], 0.56), half = Math.min(25, (a[1] - a[0]) / 4);
    return (y) => [mix(a[0], mid - half, ease(0.05, 0.8, y / rows)), mix(a[1], mid + half, ease(0.12, 0.9, y / rows))];
  }
  return swing(a, b, rows);
}

const STREAM = 13; // cells of the stream that runs along the side of a tall window
/** That stream, or what is left of the full width: t from 0, water from edge to edge, to 1, the stream alone. */
const aside = (side, t, cols) => (side === "left" ? [-FULL, mix(cols + FULL, STREAM, t)] : [mix(-FULL, cols - STREAM, t), cols + FULL]);

function gapTall(kind, side, cols, rows, high) {
  if (kind === "open") { const narrow = Math.min(rows * 0.7, high * OPEN); return (y) => aside(side, Math.min(1, y / narrow) ** 0.7, cols); }
  if (kind === "full") return (y) => { const t = y / rows / 0.72, e = aside(side, Math.min(1, t * 1.4) ** 0.7, cols), dry = STREAM * Math.max(0, t * 3 - 2); return t > 1 ? null : side === "left" ? [e[0], e[1] - dry] : [e[0] + dry, e[1]]; };
  return () => aside(side, 1, cols);
}

/** The water behind the words of a tall window: at both ends it opens from the stream to the full width, or closes to it, within `high` rows. */
function panelTall(above, below, cols, rows, high) {
  return (y) => {
    const up = y * 2 < rows, t = Math.min(1, (up ? y : rows - 1 - y) / high);
    return aside(up ? above : below, 1 - t ** 1.25, cols);
  };
}

// ── the drawing ──
/** On a tall screen the river needs so many CSS px to open to the full width behind the words. */
export const MOUTH = 96;
const M = 14; // rows and columns drawn beyond the edges, so that a quay closes the same way in two neighbours

/** quiet: boxes of words, [left, top, right, bottom] in cells. steady: how far the banks wander, 1 or less. */
function draw(cols, rows, edges, seed, { quiet = [], steady = 1 } = {}) {
  const w = cols + 2 * M, h = rows + 2 * M, wet = new Uint8Array(w * h);
  const calm = (y) => Math.min(1, Math.max(0, Math.min(y, rows - 1 - y) / 9)); // neighbours meet without a step
  const dx = [], dy = [];
  for (let y = 0; y < h; y++) dx[y] = [wander(y, seed) * calm(y - M) * steady, wander(y, seed + 7) * calm(y - M) * steady];
  for (let x = 0; x < w; x++) dy[x] = wander(x, seed + 13);
  const memo = [];
  const at = (y) => (memo[y] ??= edges(y) ?? [1, 0]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const row = Math.round(Math.min(rows - 1, Math.max(0, y - M + dy[x] * calm(y - M))));
      const [l, r] = at(row);
      if (r > l && x - M >= l + dx[y][0] && x - M < r + dx[y][1]) wet[y * w + x] = 1;
    }
  }

  // steps to the nearest cell of the other kind: 3 straight, 4 across
  const far = new Uint8Array(w * h).fill(99);
  const near = (i, x, y) => {
    let best = far[i];
    for (const [ox, oy, cost] of NEXT) {
      const nx = x + ox, ny = y + oy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      best = Math.min(best, wet[j] === wet[i] ? far[j] + cost : cost);
    }
    far[i] = best;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) near(y * w + x, x, y);
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) near(y * w + x, x, y);

  // what every cell is, and those of one row more: on a screen whose pixels are no whole number to a CSS px, the edge between two drawings
  // falls into a pixel, and without it neither of them would paint that one
  const is = new Uint8Array(cols * (rows + 1));
  for (let y = 0; y <= rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = (y + M) * w + x + M, d = far[i];
      let c = DRY;
      if (wet[i]) c = d <= 3 ? DEEP : d <= 6 && hash((x >> 1) + 9, (y >> 1) + 19) > 0.35 ? FOAM : d <= 30 && hash(x * 3 + seed, y) > 0.3 + d * 0.021 ? SHOAL : WATER;
      else if (d <= 9) {
        const along = [1, 2, 3].some((k) => wet[i + k] || wet[i - k]) ? y : x, block = Math.floor(along / 4);
        c = along % 4 === 0 ? JOINT : hash(block, seed + 3) > 0.5 ? STONE : BAND;
      } else if (d <= 12) c = INK;
      is[y * cols + x] = c;
    }
  }

  // the current: strips like those on the Aare in the picture, more of them along the banks and none behind words. Where the river runs
  // across they go down with it, a row at a time.
  for (let n = 0; n < (cols * rows) / 150; n++) {
    const x = Math.floor(hash(n, seed + 2) * cols), y = Math.floor(hash(n, seed + 1) * rows), long = 6 + Math.floor(hash(n, seed + 4) ** 2 * 17);
    if (is[y * cols + x] !== WATER || hash(n, seed + 5) > (far[(y + M) * w + x + M] < 54 ? 0.85 : 0.3)) continue;
    const [l, r] = at(y), [l2, r2] = at(Math.min(rows - 1, y + 1)), slope = (l2 + r2 - l - r) / 2, colour = hash(n, seed + 6) > 0.4 ? DEEP : CURRENT;
    const box = Math.abs(slope) < 2 ? [x, y, x + long, y + 1] : [x, y, x + long, y + 1 + Math.ceil(long / Math.abs(slope))];
    if (quiet.some(([a, b, c, d]) => box[0] < c && box[2] > a && box[1] < d && box[3] > b)) continue;
    for (let i = 0; i < long; i++) {
      const at = (Math.abs(slope) < 2 ? y : y + Math.floor(i / Math.abs(slope))) * cols + (slope <= -2 ? x + long - 1 - i : x + i);
      if (x + i < cols && is[at] === WATER) is[at] = colour;
    }
  }

  let out = `<path class="r-water" d="${trace(cols, rows + 1, (x, y) => is[y * cols + x] >= WATER)}"/>`;
  for (let c = 1; c < CLASS.length; c++) if (c !== WATER) out += `<path class="r-${CLASS[c]}" d="${trace(cols, rows + 1, (x, y) => is[y * cols + x] === c)}"/>`;
  return out;
}

const NEXT = [[-1, 0, 3], [1, 0, 3], [0, -1, 3], [0, 1, 3], [-1, -1, 4], [1, -1, 4], [-1, 1, 4], [1, 1, 4]];
const CLASS = ["dry", "ink", "stone", "band", "joint", "water", "deep", "foam", "shoal", "current"];
const [DRY, INK, STONE, BAND, JOINT, WATER, DEEP, FOAM, SHOAL, CURRENT] = CLASS.keys();

/** Draws the river, again when the window or a section changes. `changed(grid)` is told about every new grid. banks() says where it runs
    between two sections, and on a tall screen where it opens to the next, quay included: boxes of eight rows, [left, top, right, bottom] on
    the page in CSS px. */
export function startRiver(changed) {
  const bands = [...document.querySelectorAll("[data-river]")];
  const svgs = new Map(), done = new Map(), runs = new Map();
  let grid = measure();

  /** Where the words of a section stand, in its own cells, with some room round them */
  const wordsOf = (el) => {
    const { left, top } = el.getBoundingClientRect(), range = document.createRange(), cell = (v) => Math.round(v / grid.px);
    return [...el.querySelectorAll(".text > *")].map((part) => {
      range.selectNodeContents(part);
      const r = (part.matches(".plate, .compass, .scene") ? part : range).getBoundingClientRect();
      return [cell(r.left - left) - 4, cell(r.top - top) - 3, cell(r.right - left) + 4, cell(r.bottom - top) + 3];
    });
  };
  const edgesOf = (el) => {
    const box = el?.querySelector(".river")?.getBoundingClientRect();
    return box && [Math.round(box.left / grid.px), Math.round(box.right / grid.px)];
  };
  const paint = (el) => {
    const { px, cols, layout } = grid, seed = bands.indexOf(el) * 31 + 1;
    // a band ends on a whole cell, so the next one goes on without a seam
    const snap = parseFloat(el.style.getPropertyValue("--snap")) || 0, own = el.getBoundingClientRect().height - snap;
    const rows = Math.ceil(own / px - 0.01), rest = rows * px - own;
    if (Math.abs(rest - snap) > 0.02) el.style.setProperty("--snap", `${rest.toFixed(3)}px`);
    const [from, to] = el.dataset.river.split(" "), i = bands.indexOf(el), tall = layout === "tall", quiet = to ? [] : wordsOf(el);
    const key = `${layout} ${cols} ${rows} ${quiet}`;
    if (done.get(el) === key) return;
    done.set(el, key);
    let edges;
    if (!to) {
      const e = edgesOf(el), side = (band) => band.dataset.stream;
      edges = tall ? panelTall(side(bands[i - 1]), side(bands[i + 1]), cols, rows, Math.round(MOUTH / px)) : () => e;
    } else {
      const kind = from === "open" || from === "full" ? from : to === "under" ? to : "swing";
      edges = tall ? gapTall(kind, el.dataset.stream, cols, rows, grid.rows) : gapWide(kind, edgesOf(bands[i - 1]), edgesOf(bands[i + 1]), cols, rows, grid.rows);
    }
    const ends = to ? rows : tall ? Math.ceil(MOUTH / px) : 0; // of a section only its two mouths, and only on a tall screen
    runs.set(el, Array.from({ length: Math.ceil(rows / 8) }, (_, n) => [n * 8, edges(Math.min(rows - 1, n * 8 + 4))]).filter(([y, e]) => e && (y < ends || y > rows - ends)));
    let svg = svgs.get(el);
    if (!svg) {
      svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "river__svg");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("shape-rendering", "crispEdges");
      el.prepend(svg);
      svgs.set(el, svg);
    }
    svg.setAttribute("viewBox", `0 0 ${cols} ${rows + 1}`);
    svg.style.cssText = `width:${cols * px}px;height:${(rows + 1) * px}px`;
    svg.innerHTML = draw(cols, rows, edges, seed, { quiet, steady: tall ? 0.6 : 1 });
    el.classList.add("has-river");
  };

  const watch = new ResizeObserver((list) => list.forEach((e) => paint(e.target)));
  const all = () => {
    grid = measure();
    changed(grid);
    bands.forEach(paint);
  };
  let timer = 0;
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(all, 120);
  };
  addEventListener("resize", later);
  // A window that is moved to a screen of another scale may keep its size, and then nobody says so.
  const scale = () => matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener("change", () => { later(); scale(); }, { once: true });
  scale();
  all();
  for (const el of bands) watch.observe(el);
  return {
    get grid() { return grid; },
    banks: () => [...runs].flatMap(([el, run]) => {
      const { px } = grid, top = el.getBoundingClientRect().top + scrollY;
      return run.map(([y, [l, r]]) => [(l - 6) * px, top + y * px, (r + 6) * px, top + (y + 8) * px]);
    }),
  };
}

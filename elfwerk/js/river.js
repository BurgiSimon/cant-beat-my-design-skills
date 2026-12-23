// The river of text, and the grid it shares with the picture.
//
// measure() publishes on <html> how large a pixel of the picture is (--px) and how large a pixel of the drawn typefaces may be
// (--f2 to --f8), so that both are a whole number of the screen's own pixels. data-layout says "wide" or "tall".
//
// startRiver() draws the water behind the text: one SVG for every [data-river] on the page, a section or the gap between two.
//
//   data-river="right" | "left"            a section: the water stands where the style sheet puts its .river
//   data-river="open right"                the gap after the hero: water over the full width, narrowing into the next river
//   data-river="right left"                a gap: the river swings to the other bank
//   data-river="left under"                it narrows and runs under the roof of the house
//   data-river="full none"                 it comes out from under the quay wall and runs dry
//
// Every drawing is a grid of cells, wet or dry. The distance of a cell to the water's edge then says what it is: four cells
// of quay on the dry side, foam and shallows on the wet one. So the quay is equally thick however the river turns.
// Colours are classes, so a change of theme needs no new drawing. Without this script .river is a plain panel of water.

import { trace } from "./icons.js";

const html = document.documentElement;
const wide = matchMedia("(orientation: landscape) and (min-width: 640px)"); // the same words as in the style sheet
const FULL = 24; // cells beyond the edge of the window: no quay there

/** Device pixels for one pixel of the picture. */
function magnification(width, height, dpr, layout) {
  if (layout === "tall") return Math.max(1, Math.round((height / 420) * dpr));
  let k = Math.max(1, Math.round(Math.min(width / 480, height / 290) * dpr));
  while (Math.ceil((width * dpr) / k) > 700) k++;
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
  return { width, height, dpr, layout, k, px, beyond, short, cols: Math.ceil(width / px - 1e-6), rows: Math.ceil(height / px - 1e-6), low: short / px };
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
/** From one bank to the other. The bank the river turns towards goes first, so the water keeps its width all the way round. */
function swing(a, b, rows) {
  const left = b[0] < a[0], first = (y) => ease(0.03, 0.6, y / rows), second = (y) => ease(0.4, 0.97, y / rows);
  return (y) => [mix(a[0], b[0], (left ? first : second)(y)), mix(a[1], b[1], (left ? second : first)(y))];
}

function gapWide(kind, a, b, cols, rows) {
  const open = [-FULL, cols + FULL];
  if (kind === "open") return (y) => (y < 8 ? null : [mix(open[0], b[0], ease(0.3, 1, y / rows)), mix(open[1], b[1], ease(0.36, 1, y / rows))]);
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

/** On a phone the text stands on water from edge to edge, and between two texts a stream of 30 cells swings from side to side: last to the
    side the text has on a wide screen. */
function streamTall(kind, to, cols, rows) {
  const mid = cols / 2, reach = cols * (to === "right" ? -0.27 : 0.27);
  if (kind === "open") return (y) => (y < 8 ? null : [mix(-FULL, mid - 15, ease(0.25, 0.8, y / rows)), mix(cols + FULL, mid + 15, ease(0.2, 0.86, y / rows))]);
  if (kind === "full") return (y) => { const t = y / rows / 0.72; return t > 1 ? null : [mix(-FULL, mid, ease(0.1, 1, t)), mix(cols + FULL, mid, ease(0.2, 1.02, t))]; };
  const turns = kind === "under" ? 1 : Math.max(1, Math.round(rows / 180)), turn = (y) => (y / rows) * Math.PI * 2 * turns;
  return (y) => {
    const calm = ease(0, 0.14, y / rows) * ease(0, 0.14, 1 - y / rows), c = mid + Math.sin(turn(y)) * reach * calm;
    const half = 15 * Math.hypot(1, (Math.cos(turn(y)) * reach * calm * Math.PI * 2 * turns) / rows) ** 0.8;
    return [c - half, c + half];
  };
}

function panelTall(cols, rows, mouth) {
  const mid = cols / 2, flat = (y) => Math.floor(y / 3) * 3;
  return (y) => {
    const t = Math.min(1, flat(Math.min(y, rows - 1 - y)) / mouth), half = mix(15, mid + FULL, ease(0.16, 1, t) ** 1.7);
    return [mid - half, mid + half];
  };
}

// ── the drawing ──
const M = 14; // rows and columns drawn beyond the edges, so that a quay closes the same way in two neighbours

function draw(cols, rows, edges, seed) {
  const w = cols + 2 * M, h = rows + 2 * M, wet = new Uint8Array(w * h);
  const calm = (y) => Math.min(1, Math.max(0, Math.min(y, rows - 1 - y) / 9)); // neighbours meet without a step
  const dx = [], dy = [];
  for (let y = 0; y < h; y++) dx[y] = [wander(y, seed) * calm(y - M), wander(y, seed + 7) * calm(y - M)];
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

  // what every cell is
  const is = new Uint8Array(cols * rows);
  for (let y = 0; y < rows; y++) {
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

  // the current: short strokes that follow the flow
  for (let n = 0; n < (cols * rows) / 900; n++) {
    const from = Math.floor(hash(n, seed + 1) * rows), t = 0.06 + 0.88 * hash(n, seed + 2), long = 3 + Math.floor(hash(n, seed + 4) * 7);
    for (let y = from, left = long, last = null; y < rows && left > 0; y++) {
      const [l, r] = at(y);
      if (r <= l) break;
      const x = Math.round(l + (r - l) * t), step = last === null || x === last ? 0 : Math.sign(x - last);
      for (let q = last === null ? x : last + step; left > 0; q += step) {
        if (q >= 0 && q < cols && is[y * cols + q] === WATER) is[y * cols + q] = CURRENT;
        left--;
        if (q === x) break;
      }
      last = x;
    }
  }

  let out = `<path class="r-water" d="${trace(cols, rows, (x, y) => is[y * cols + x] >= WATER)}"/>`;
  for (let c = 1; c < CLASS.length; c++) if (c !== WATER) out += `<path class="r-${CLASS[c]}" d="${trace(cols, rows, (x, y) => is[y * cols + x] === c)}"/>`;
  return out;
}

const NEXT = [[-1, 0, 3], [1, 0, 3], [0, -1, 3], [0, 1, 3], [-1, -1, 4], [1, -1, 4], [-1, 1, 4], [1, 1, 4]];
const CLASS = ["dry", "ink", "stone", "band", "joint", "water", "deep", "foam", "shoal", "current"];
const [DRY, INK, STONE, BAND, JOINT, WATER, DEEP, FOAM, SHOAL, CURRENT] = CLASS.keys();

/** Draws the river, again when the window or a section changes. `changed(grid)` is told about every new grid. banks() says where it runs
    between two sections, quay included: boxes of eight rows, [left, top, right, bottom] on the page in CSS px. */
export function startRiver(changed) {
  const bands = [...document.querySelectorAll("[data-river]")];
  const svgs = new Map(), done = new Map(), runs = new Map();
  let grid = measure();

  const edgesOf = (el) => {
    const box = el?.querySelector(".river")?.getBoundingClientRect();
    return box && [Math.round(box.left / grid.px), Math.round(box.right / grid.px)];
  };
  const paint = (el) => {
    const { px, width, layout } = grid, seed = bands.indexOf(el) * 31 + 1;
    // a band ends on a whole cell, so the next one goes on without a seam
    const snap = parseFloat(el.style.getPropertyValue("--snap")) || 0, own = el.getBoundingClientRect().height - snap;
    const rows = Math.ceil(own / px - 0.01), rest = rows * px - own;
    if (Math.abs(rest - snap) > 0.02) el.style.setProperty("--snap", `${rest.toFixed(3)}px`);
    const cols = Math.ceil(width / px), key = `${layout} ${cols} ${rows}`;
    if (done.get(el) === key) return;
    done.set(el, key);
    const [from, to] = el.dataset.river.split(" "), i = bands.indexOf(el), tall = layout === "tall";
    const mouth = Math.round(96 / px);
    let edges;
    if (!to) {
      const e = edgesOf(el);
      edges = tall ? panelTall(cols, rows, mouth) : () => e;
    } else {
      const kind = from === "open" || from === "full" ? from : to === "under" ? to : "swing";
      edges = tall ? streamTall(kind, to, cols, rows) : gapWide(kind, edgesOf(bands[i - 1]), edgesOf(bands[i + 1]), cols, rows);
      runs.set(el, Array.from({ length: Math.ceil(rows / 8) }, (_, n) => [n * 8, edges(Math.min(rows - 1, n * 8 + 4))]).filter(([, e]) => e));
    }
    let svg = svgs.get(el);
    if (!svg) {
      svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "river__svg");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("shape-rendering", "crispEdges");
      el.prepend(svg);
      svgs.set(el, svg);
    }
    svg.setAttribute("viewBox", `0 0 ${cols} ${rows}`);
    svg.style.cssText = `width:${cols * px}px;height:${rows * px}px`;
    svg.innerHTML = draw(cols, rows, edges, seed);
    el.classList.add("has-river");
  };

  const watch = new ResizeObserver((list) => list.forEach((e) => paint(e.target)));
  const all = () => {
    grid = measure();
    changed(grid);
    bands.forEach(paint);
  };
  let timer = 0;
  addEventListener("resize", () => {
    clearTimeout(timer);
    timer = setTimeout(all, 120);
  });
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

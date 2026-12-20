import { H, ROADS, SPOT, W, along, at, inPoly, polyLength } from "./scene/geometry.js";
import { SEASONS } from "./scene/season.js";

// The hero shows a window of the world, magnified by a whole number of device pixels so every pixel of the picture
// is a crisp square. Landscape screens keep the pitch and the church a little right of the middle, the words on the
// fields at the lower left, the pitch's near end and the clubhouse in the frame, a band of sky over the Alps and the
// crest of the Rain clear of the bar, and the almanac on a quiet patch of the fields by the chestnut; tall screens
// centre the church and the pitch and give the sky to the headline. ?season=spring, summer, autumn or winter picks
// the day; anything else is late September.
//
// The world is painted in a worker (js/paint.worker.js), started first of all, so the page is never held up: the
// words and a gradient of the season's sky show at once and the picture follows. Where a module worker can't start,
// it is painted here. The tables the framing needs (the skyline, the village's front row) come from the same
// painters, loaded while the worker paints.

const canvas = document.querySelector("[data-scene]");
const hero = canvas.closest(".hero");
const asked = new URLSearchParams(window.location.search).get("season");
const season = asked && asked !== "default" && SEASONS[asked] ? asked : "autumn";
document.documentElement.dataset.season = season;

let picture = null; // the whole world at 1:1, once painted
let view = null;
let painted = null; // the painted world, kept for what comes next (scene())

// for tools/shoot.mjs: the whole picture at 1:1, how long it took to paint, how long until it was on the screen, and
// the world behind it
const scene = async () => {
  if (painted && !painted.revived) {
    const { revive } = await import("./scene/pack.js");
    painted = { revived: true, world: revive(painted.world) };
  }
  return painted ? painted.world : null;
};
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

const FOCUS = SPOT.pitch.x; // the pitch's axis, with the church straight behind it
const PITCH_FOOT = SPOT.clubhouse.y + 8; // the pitch's near end with its goal, the clubhouse and the car park
const PITCH_FOOT_MIN = SPOT.pitch.near.y + 6; // or, where the words need the room, the near goal and the clubhouse's roof
const TREE_FOOT = SPOT.chestnut.y + 3; // the chestnut's trunk, where it stands
// what a frame shows whole or not at all: the chestnut's crown and the chapel (their columns, and the row their foot
// needs above the frame's bottom)
const WHOLE = [
  { x0: SPOT.chestnut.x - 54, x1: SPOT.chestnut.x + 54, foot: TREE_FOOT },
  { x0: SPOT.chapel.x - 30, x1: SPOT.chapel.x + 34, foot: SPOT.chapel.y + 6 },
];
const ANCHOR = { x: SPOT.chestnut.x - 214, y: SPOT.chestnut.y - 16 }; // the almanac's corner: the field left of the chestnut
// The sky over the Alps and the crest: always at least this many rows and clear of the bar; and, where a smaller
// magnification can give it, this share of the screen too
const MIN_SKY = 26;
const SKY_SHARE = 0.12;
const SKY_ABOVE = 180; // on a tall screen, at most this many rows of sky above the world's top (more of its sky)

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ── The skyline (the Alps, the hills, the crest of the Rain with the barn on it) and the village's front row, column
// by column: the sky rule keeps a band of sky over the first, the words stand below the second. Loaded after the
// worker has started.
let T = null;
const tables = Promise.all([import("./scene/alps.js"), import("./scene/ground.js"), import("./scene/village.js")]).then(([{ farTop }, { crestRow }, { frontRows }]) => {
  const step = 8;
  const pts = [];
  for (let x = 0; x <= W; x += step) pts.push(Math.min(farTop(x), crestRow(x), x >= SPOT.barn.x - 24 && x <= SPOT.barn.x + 24 ? SPOT.barn.y - 18 : H));
  T = { SKYLINE: (x) => pts[clamp(Math.round(x / step), 0, pts.length - 1)], FRONT: frontRows(W), BUSY: null };
  frame();
});
const highest = (table, x0, x1) => {
  let m = H;
  for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, Math.ceil(x1)); x += 2) m = Math.min(m, table(x));
  return m;
};
const lowest = (x0, x1) => {
  let m = 0;
  for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, Math.ceil(x1)); x++) m = Math.max(m, T.FRONT[x] + 4);
  return m;
};

const rel = (el) => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const h = hero.getBoundingClientRect();
  return { left: r.left - h.left, right: r.right - h.left, top: r.top - h.top, bottom: r.bottom - h.top, width: r.width, height: r.height };
};
const $ = (q) => document.querySelector(q);
/** The boxes the words take: each line of the headline and of the lede, each button (hero-relative CSS pixels). */
function wordBoxes() {
  const h = hero.getBoundingClientRect();
  const boxes = [];
  for (const el of [$(".hero__title"), $(".hero__lede")]) {
    if (!el || !el.offsetParent) continue;
    const range = document.createRange();
    range.selectNodeContents(el);
    for (const r of range.getClientRects()) if (r.width > 2) boxes.push({ left: r.left - h.left, right: r.right - h.left, top: r.top - h.top });
  }
  for (const el of document.querySelectorAll(".hero__actions > *")) {
    const r = rel(el);
    if (r) boxes.push(r);
  }
  return boxes;
}
const barBottom = () => Math.max(0, ...[".brand", ".bar__tag", ".nav"].map((q) => rel($(q))).filter(Boolean).map((b) => b.bottom));

/** The right edge of an element's words, not of its box (a headline's block is wider or narrower than its lines). */
const inkRight = (el) => {
  if (!el || !el.offsetParent) return 0;
  const range = document.createRange();
  range.selectNodeContents(el);
  return range.getBoundingClientRect().right - hero.getBoundingClientRect().left;
};

// ── Where the almanac must not stand, on a coarse map of the world (one cell per 2 × 2 pixels) with running sums, so
// testing a box is four lookups. Hard: the pitch, the church, the top of the hill and the Alps, the chestnut's crown
// and trunk, the field road and its hedge, the chapel. Village: the houses above the front row (a little of them is
// allowed, never much). Soft (better avoided): the hedge's surroundings, the foot of the trunk, the chestnut's shadow.
// Core (worst of all, when nothing else is left): the trunk, the near goal, the clubhouse. The St. Peterstrasse along
// the pitch counts as hard. Made when first needed.
const CELL = 2;
const GW = W / CELL;
const GH = H / CELL;
function busyMaps() {
  const tree = SPOT.chestnut;
  const crown = { x: tree.x, y: tree.y - 58, rx: 51, ry: 39 };
  // the field road to the chapel, laid into the grid once: near (the road and its hedge) and around it
  const road = ROADS.find((r) => r.id === "chapelroad");
  const near = new Uint8Array(GW * GH);
  for (let d = 0, n = polyLength(road.pts); d <= n; d += 3) {
    const p = along(road.pts, d);
    const q = at(p.u, p.v);
    for (const [k, mark] of [[11, 1], [5, 2]]) {
      for (let gy = Math.floor((q.y - k * 0.7) / CELL); gy <= (q.y + k * 0.7) / CELL; gy++) {
        for (let gx = Math.floor((q.x - k) / CELL); gx <= (q.x + k) / CELL; gx++) if (gx >= 0 && gy >= 0 && gx < GW && gy < GH) near[gy * GW + gx] = Math.max(near[gy * GW + gx], mark);
      }
    }
  }
  // the St. Peterstrasse along the pitch's near end and its side: the road itself, hard
  const street = ROADS.find((r) => r.id === "peterstrasse");
  for (let d = 0, n = polyLength(street.pts); d <= n; d += 2) {
    const p = along(street.pts, d);
    if (p.v < 360 || p.v > 520) continue;
    const q = at(p.u, p.v);
    for (let gy = Math.floor((q.y - 3) / CELL); gy <= (q.y + 3) / CELL; gy++) {
      for (let gx = Math.floor((q.x - 4) / CELL); gx <= (q.x + 4) / CELL; gx++) if (gx >= 0 && gy >= 0 && gx < GW && gy < GH) near[gy * GW + gx] = 2;
    }
  }
  const chapel = SPOT.chapel;
  const goal = SPOT.pitch.near;
  const core = (x, y) =>
    (x > tree.x - 8 && x < tree.x + 8 && y > crown.y + crown.ry * 0.5 && y < tree.y + 2) ||
    (Math.abs(x - goal.x) < 16 && y > goal.y - 10 && y < goal.y + 4) ||
    (Math.abs(x - SPOT.clubhouse.x) < 24 && y > SPOT.clubhouse.y - 16 && y < SPOT.clubhouse.y + 4);
  // the pitch and its near end, as a quadrilateral a little larger than the lines, and on up to the church's foot:
  // the pitch and the church are one picture, nothing stands between them
  const [c0, c1, c2, c3] = SPOT.pitch.corners;
  const church = SPOT.church.box;
  const pitch = [[c0[0] - 14, c0[1] + 16], [c1[0] + 14, c1[1] + 16], [c2[0] + 14, church[3]], [c3[0] - 30, church[3]]];
  const hard = (x, y, gx, gy) => {
    if (y < SPOT.church.box[1]) return true; // the hill of houses' upper half, the crest, the Alps
    if (inPoly(x, y, pitch)) return true;
    if (x > church[0] - 4 && x < church[2] + 4 && y > church[1] - 4 && y < church[3] + 4) return true;
    const ex = (x - crown.x) / (crown.rx + 3);
    const ey = (y - crown.y) / (crown.ry + 3);
    if (ex * ex + ey * ey < 1) return true;
    if (x > tree.x - 8 && x < tree.x + 8 && y < tree.y + 3) return true; // the trunk
    if (Math.abs(x - chapel.x) < 26 && y > chapel.y - 52 && y < chapel.y + 6) return true;
    return near[gy * GW + gx] === 2;
  };
  const village = (x, y) => y < T.FRONT[Math.min(W - 1, x)] + 6;
  const soft = (x, y, gx, gy) => (x > tree.x - 14 && x < tree.x + 14 && y < tree.y + 6) || near[gy * GW + gx] === 1 || (x < tree.x && x > tree.x - 190 && Math.abs(y - tree.y) < 12);
  const sums = (test) => {
    const s = new Int32Array((GW + 1) * (GH + 1));
    for (let gy = 0; gy < GH; gy++) {
      let row = 0;
      for (let gx = 0; gx < GW; gx++) {
        row += test(gx * CELL + 1, gy * CELL + 1, gx, gy) ? 1 : 0;
        s[(gy + 1) * (GW + 1) + gx + 1] = s[gy * (GW + 1) + gx + 1] + row;
      }
    }
    return s;
  };
  return { core: sums(core), hard: sums(hard), village: sums(village), soft: sums(soft) };
}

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

function frame() {
  const almanac = $("[data-almanac]");
  if (almanac) {
    almanac.removeAttribute("style");
    almanac.hidden = false;
    almanac.classList.remove("is-short", "is-bar");
  }
  if (!T) return; // the words as the stylesheet sets them, until the tables are there
  const dpr = window.devicePixelRatio || 1;
  const box = canvas.parentElement.getBoundingClientRect();
  const dw = Math.round(box.width * dpr);
  const dh = Math.round(box.height * dpr);
  const portrait = matchMedia("(max-aspect-ratio: 10/11)").matches; // the stylesheet's own test
  // never so few device pixels per picture pixel that the world runs out (a 32:9 screen; a tall one may look into
  // the sky above the world's top)
  const least = Math.max(1, Math.ceil(dw / W), Math.ceil(dh / (portrait ? H + SKY_ABOVE : H)));

  view = portrait ? framePortrait(dw, dh, dpr, least) : frameLandscape(dw, dh, dpr, least, box);
  canvas.dataset.view = `${view.x},${view.y},${view.cols},${view.rows},${view.scale}`;
  hero.dataset.fit = view.fit;
  setPixel(view.px, dpr);
  if (portrait) placeAlmanacTall(almanac);
  else placeAlmanacWide(almanac);

  if (!picture) return;
  canvas.width = view.cols * view.scale;
  canvas.height = view.rows * view.scale;
  canvas.style.width = `${(view.cols * view.scale) / dpr}px`;
  canvas.style.height = `${(view.rows * view.scale) / dpr}px`;
  const ctx = canvas.getContext("2d", { alpha: false });
  ctx.imageSmoothingEnabled = false;
  // a tall screen may look up past the world's top: the sky goes on up, a little deeper row by row, as it deepens
  // over the world's first rows
  const above = Math.max(0, -view.y);
  if (above) {
    const strip = (y) => {
      const d = picture.getContext("2d").getImageData(Math.round(view.x + view.cols / 2) - 8, y, 16, 1).data;
      const c = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) c[k] += d[i + k] / 16;
      return c;
    };
    const [top, below] = [strip(0), strip(40)];
    for (let k = 1; k <= above; k++) {
      const t = Math.min(1.5, k / 40);
      const [r, g, b] = top.map((c, i) => Math.round(Math.max(0, Math.min(255, c + (c - below[i]) * t))));
      ctx.fillStyle = `rgb(${r} ${g} ${b})`;
      ctx.fillRect(0, (above - k) * view.scale, canvas.width, view.scale);
    }
  }
  ctx.drawImage(picture, view.x, view.y + above, view.cols, view.rows - above, 0, above * view.scale, view.cols * view.scale, (view.rows - above) * view.scale);
}

/** The size of a picture pixel, and of the almanac's glyph pixels (about 2.5 to 4 CSS pixels, whole device pixels). */
function setPixel(px, dpr) {
  document.documentElement.style.setProperty("--px", `${px}px`);
  document.documentElement.style.setProperty("--npx", `${Math.round(clamp(px, 2.5, 4) * dpr) / dpr}px`);
}

/**
 * Tall screens: about 240 columns or 480 rows, the church and the pitch in the middle. The headline stands in the sky,
 * so the skyline must stay below the lede (and the almanac's line under it); the buttons stand at the bottom, so the
 * pitch's near end must stay above them. The window may look a little above the world's top, into more of the same
 * sky. Where both rules can't hold, the magnification steps down; where it can't, the words do (data-fit: no lede,
 * then only the first button); and where nothing holds, the pitch wins.
 */
function framePortrait(dw, dh, dpr, least) {
  const first = Math.max(least, Math.round(Math.min(dw / 240, dh / 480)));
  let last = null;
  for (let fit = 0; fit <= 2; fit++) {
    hero.dataset.fit = fit;
    const lede = rel($(".hero__lede")) || rel($(".hero__title"));
    const actions = rel($(".hero__actions"));
    const almanac = rel($("[data-almanac]"));
    const words = lede ? lede.bottom + 14 + (almanac ? almanac.height + 8 : 0) : 0; // the headline, the lede and the almanac's line
    for (let scale = first; scale >= least; scale--) {
      const px = scale / dpr;
      const cols = Math.min(W, Math.ceil(dw / scale));
      const rows = Math.min(H + SKY_ABOVE, Math.ceil(dh / scale));
      const x = keepWhole(clamp(Math.round(FOCUS - cols * 0.5), 0, W - cols), cols, cols * 0.12);
      const summit = highest(T.SKYLINE, x, x + cols);
      const upper = summit - (words || rows * 0.3 * px) / px; // the highest top that keeps the skyline under the words
      const lower = PITCH_FOOT - (actions ? actions.top - 8 : rows * 0.85 * px) / px; // the lowest that keeps the pitch over the buttons
      const y = Math.round(clamp(Math.min(upper, Math.max(lower, upper - rows * 0.04)), -SKY_ABOVE, H - rows));
      last = { x, y: Math.round(clamp(lower, -SKY_ABOVE, H - rows)), cols, rows, scale, px, fit };
      if (lower <= upper && y >= -SKY_ABOVE) return { ...last, y };
    }
  }
  return last;
}

/**
 * Landscape screens: about 380 rows or 600 columns, the pitch a little right of the middle. Three rules must hold: the
 * words stand on the fields below the village's front row; the pitch's near end, with its goal and the clubhouse,
 * stays in the frame; and the skyline (the Alps and the crest of the Rain) keeps a band of sky above it, clear of the
 * bar. Then, as far as they go: the chestnut's trunk in the frame, and a good share of sky. The chestnut and the chapel
 * are shown whole or not at all, never without their foot. Where the rules can't all hold, the pitch moves a little
 * further right, then the words step down (the short lede and a smaller headline, with the pitch's near end allowed to
 * the clubhouse's roof, then no lede, then the headline on one line, and only then may the pitch move further right
 * still), then the magnification (more of the world shows). Where nothing holds, the skyline and the pitch keep their
 * places and the words stand where they must.
 */
function frameLandscape(dw, dh, dpr, least, box) {
  const first = Math.max(least, Math.round(Math.min(dh / 380, dw / 600)));
  let fallback = null;
  for (let scale = first; scale >= least; scale--) {
    const px = scale / dpr;
    const cols = Math.min(W, Math.ceil(dw / scale));
    const rows = Math.min(H, Math.ceil(dh / scale));
    for (let fit = 0; fit <= 3; fit++) {
      hero.dataset.fit = fit;
      const boxes = wordBoxes();
      const bar = barBottom();
      /** The frame's top for a left edge: the words on the fields, the pitch's near end in, the skyline's sky clear. */
      const place = (x, foot) => {
        const summit = highest(T.SKYLINE, x, x + cols);
        // the frame's top that puts every line of the words on the fields, below the village's front row
        let low = 0;
        for (const b of boxes) low = Math.max(low, lowest(x + b.left / px, x + b.right / px) - (b.top - 8) / px);
        const firm = summit - Math.max(MIN_SKY, (bar + 10) / px); // the highest top that keeps the skyline off the bar
        const clear = Math.min(firm, summit - (bar + 24) / px); // and a little way below it
        const roomy = Math.min(clear, summit - (box.height * SKY_SHARE) / px); // and that gives it its share of sky
        const lo = Math.max(low, foot - rows); // the words on the fields, the pitch's near end in the frame
        let top = Math.max(lo, Math.min(roomy, firm));
        top = Math.max(top, Math.min(clear, TREE_FOOT - rows)); // the chestnut's trunk, where the sky can spare it
        return { x, y: clamp(Math.round(Math.min(top, firm)), 0, H - rows), lo, low, firm, roomy };
      };
      // the pitch a little right of the middle, the chestnut in the frame; only with the fewest words further right
      const shares = fit < 3 ? [0.6, 0.64] : box.height <= 500 ? [0.6, 0.64, 0.68, 0.72] : [0.6, 0.64, 0.68];
      for (const foot of fit === 1 ? [PITCH_FOOT, PITCH_FOOT_MIN] : [PITCH_FOOT]) {
        for (const share of shares) {
          let p = place(keepWhole(clamp(Math.round(FOCUS - cols * share), 0, W - cols), cols, cols * 0.07), foot);
          // a crown or a chapel in the frame whose foot the frame's bottom cuts off: leave it out instead
          const cut = WHOLE.find((o) => p.x < o.x1 && p.x + cols > o.x0 && o.foot > p.y + rows);
          if (cut) {
            const x2 = clamp(cut.x0 - cols, 0, W - cols);
            if ((FOCUS - x2) / cols <= 0.72) p = place(x2, foot);
          }
          const v = { x: p.x, y: p.y, cols, rows, scale, px, fit };
          if (fit === 3 && scale === first && share === shares[shares.length - 1]) {
            // if nothing fits: the fewest words, the usual magnification, the skyline clear and the pitch in the frame
            fallback = { ...v, y: clamp(Math.round(Math.max(PITCH_FOOT - rows, Math.min(p.firm, p.low))), 0, H - rows) };
          }
          if (p.lo > p.firm + 1 || p.low > H - rows) continue;
          if (p.lo <= p.roomy + 1 || scale === least) return v;
        }
      }
    }
  }
  return fallback;
}

/**
 * A frame's left edge, moved where its right edge would cut the chestnut's crown or the chapel in two: to the right,
 * showing it whole, where that is the shorter move or no more than `reach` columns; else to the left, leaving it out.
 */
function keepWhole(x, cols, reach) {
  const right = x + cols;
  const o = WHOLE.find((k) => right > k.x0 && right < k.x1);
  if (!o) return x;
  const grow = o.x1 - right;
  const drop = right - o.x0;
  if ((grow <= reach || grow <= drop) && x + grow <= W - cols) return x + grow;
  return Math.max(0, x - drop);
}

/**
 * Wide screens: the almanac on its spot on the field beside the chestnut if it is clear there; else, four lines or
 * two, the nearest patch of the fields that is clear of the tree, the field road and its hedge, the chapel, the pitch,
 * the church and the hill, and covers next to none of the village, right of the words; else the dial and the
 * chestnuts up in the bar, between the tagline and the links; else the two lines where they cover the least.
 */
function placeAlmanacWide(almanac) {
  if (!almanac || !view) return;
  const { px } = view;
  if (!T.BUSY) T.BUSY = busyMaps();
  const { BUSY } = T;
  const buttons = [...document.querySelectorAll(".hero__actions > *")].map((b) => rel(b)?.right || 0);
  const words = Math.max(inkRight($(".hero__title")), inkRight($(".hero__lede")), ...buttons);
  let best = null;
  let least = null; // if nowhere is clear: the two lines where they cover the least, the trunk and the goal above all
  for (const short of [false, true]) {
    almanac.classList.toggle("is-short", short);
    const a = rel(almanac);
    if (!a) return;
    const maxLeft = a.left; // the stylesheet's place: as far right and as low as it may go
    const maxTop = a.top;
    const minLeft = words + 40;
    const minTop = Math.max(0, (SPOT.church.box[1] - view.y) * px);
    const want = { left: clamp((ANCHOR.x - view.x) * px, minLeft, maxLeft), top: clamp((ANCHOR.y - view.y) * px, minTop, maxTop) };
    for (let top = maxTop; top >= minTop; top -= 4) {
      for (let left = maxLeft; left >= minLeft; left -= 4) {
        const wx0 = view.x + left / px;
        const wy0 = view.y + top / px;
        const wx1 = wx0 + a.width / px;
        const wy1 = wy0 + a.height / px;
        const hard = busyIn(BUSY.hard, wx0, wy0, wx1, wy1);
        const cells = ((wx1 - wx0) * (wy1 - wy0)) / (CELL * CELL);
        const village = busyIn(BUSY.village, wx0, wy0, wx1, wy1);
        if (hard > 0 || village > cells * 0.1) {
          if (short) {
            const cost = busyIn(BUSY.core, wx0, wy0, wx1, wy1) * 12 + hard + village + Math.abs(left - want.left) / (8 * px);
            if (!least || cost < least.score) least = { left, top, score: cost, short };
          }
          continue;
        }
        // four lines are better than two; near the spot better than far; the fields better than the village
        const score = Math.abs(left - want.left) + Math.abs(top - want.top) * 1.5 + (busyIn(BUSY.soft, wx0, wy0, wx1, wy1) + village * 3) * 6 * px + (short ? 160 : 0);
        if (!best || score < best.score) best = { left, top, score, short };
      }
    }
  }
  almanac.classList.remove("is-short");
  if (!best && inBar(almanac)) return;
  best = best || least;
  if (!best) return;
  almanac.classList.toggle("is-short", best.short);
  almanac.style.cssText = `left: ${Math.round(best.left)}px; top: ${Math.round(best.top)}px; right: auto; bottom: auto;`;
}

/** The dial and the chestnuts up in the bar, if there is room for them beside the name (and the tagline) and the links. */
function inBar(almanac) {
  almanac.classList.add("is-bar");
  const b = rel(almanac);
  const brand = rel($(".brand"));
  const tag = rel($(".bar__tag"));
  const nav = rel($(".nav"));
  if (!b || !brand) {
    almanac.classList.remove("is-bar");
    return false;
  }
  const from = Math.max(brand.right, tag ? tag.right : 0) + 20;
  const to = (nav ? nav.left : innerWidth) - 20;
  if (to - from < b.width) {
    almanac.classList.remove("is-bar");
    return false;
  }
  almanac.style.cssText = `left: ${Math.round(Math.max(from, (from + to - b.width) / 2))}px; right: auto; top: ${Math.round((brand.top + brand.bottom - b.height) / 2)}px; bottom: auto;`;
  return true;
}

/**
 * Tall screens: the one-line almanac in the sky under the lede, right or left, wherever it stays clear of the skyline;
 * else the dial and the chestnuts alone, up in the bar, if it has room beside the name; else on the fields just above
 * the buttons, on whichever side is clear of the pitch and the clubhouse; and if neither is, not at all.
 */
function placeAlmanacTall(almanac) {
  if (!almanac || !view) return;
  if (!T.BUSY) T.BUSY = busyMaps();
  const { px } = view;
  const lede = rel($(".hero__lede")) || rel($(".hero__title"));
  const a = rel(almanac);
  if (!lede || !a) return;
  const top = Math.round(lede.bottom + 14);
  const pad = parseFloat(getComputedStyle(hero.querySelector(".hero__copy")).paddingLeft) || 18;
  const clearOf = (left) => {
    const x0 = view.x + left / px;
    const summit = (highest(T.SKYLINE, x0, x0 + a.width / px) - view.y) * px;
    return top + a.height < summit - 8;
  };
  if (clearOf(a.left)) {
    almanac.style.cssText = `top: ${top}px; bottom: auto;`;
    return;
  }
  if (clearOf(pad)) {
    almanac.style.cssText = `top: ${top}px; bottom: auto; left: ${Math.round(pad)}px; right: auto;`;
    return;
  }
  if (inBar(almanac)) return;
  // on the fields above the buttons: the stylesheet's place on the right, or the same on the left
  for (const left of [a.left, pad]) {
    const x0 = view.x + left / px;
    const y0 = view.y + a.top / px;
    const x1 = x0 + a.width / px;
    const y1 = y0 + a.height / px;
    if (!busyIn(T.BUSY.hard, x0, y0, x1, y1) && !busyIn(T.BUSY.core, x0, y0, x1, y1)) {
      if (left !== a.left) almanac.style.cssText = `left: ${Math.round(left)}px; right: auto;`;
      return;
    }
  }
  almanac.hidden = true;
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
if (document.fonts) document.fonts.ready.then(() => tables.then(reframe));

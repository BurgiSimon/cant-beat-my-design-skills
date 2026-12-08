// Meridian — the engraving, drawn in code. Everything here works in design units (u): 1u is 1px of the footer at
// 1440 wide. The viaduct is drawn once into a bitmap; the train is drawn once into sprites (its wheels and rods are
// drawn live, so they turn); the steam is a handful of puffs, each a cluster of lobes drawn back to front, every lobe
// a white disc with an inked edge and a crescent of hatching on its shaded side, as an engraver would cut it.

export const INK = "#43291a";
export const INK_DEEP = "#2e1a0e";
export const PAPER = "#ffffff";
const TONE = "#5a3822";
const TONE_DEEP = "#3b2213";
const WASH = "#efe4d8";
const MID = "#a8876c";

/** A small seeded random: the same viaduct every time. */
export function rng(seed = 7) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// The viaduct
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Geometry of the viaduct in u, for a scene `wu` wide whose deck (the parapet's top) is at `deck`. */
export function viaductGeometry(wu, deck) {
  const P = 175; // one bay: an arch and a pier
  const R_IN = 68; // the opening
  const R_OUT = 84; // the ring of voussoirs
  const first = wu / 2 - 710; // a pier sits 10u in from the left at 1440, as in the shot
  const piers = [];
  for (let x = first - P * Math.ceil((first + P) / P); x < wu + P; x += P) piers.push(x);
  return {
    P,
    R_IN,
    R_OUT,
    deck,
    crown: deck + 138, // the arches' centre line (they are stilted: the curve springs above the imposts)
    spring: deck + 159, // the impost's top
    masonry: deck + 56, // the first course under the corbels
    depth: { x: 60, y: 23 }, // how far the far face of the viaduct sits, as the shot draws it
    piers,
    arches: piers.map((x) => x + P / 2),
  };
}

function frontOpening(ctx, ax, g, bottom) {
  ctx.moveTo(ax - g.R_IN, bottom);
  ctx.lineTo(ax - g.R_IN, g.crown);
  ctx.arc(ax, g.crown, g.R_IN, Math.PI, 0);
  ctx.lineTo(ax + g.R_IN, bottom);
  ctx.closePath();
}

/** Draw the viaduct into ctx (already scaled to u), from the deck down to `hu`. */
export function drawViaduct(ctx, wu, hu, deck, { lw = 1, seed = 11 } = {}) {
  const r = rng(seed);
  const g = viaductGeometry(wu, deck);
  const L = (w) => Math.max(w, lw); // a line never thinner than a device hairline
  ctx.save();
  ctx.lineCap = "butt";
  ctx.lineJoin = "miter";

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, deck, wu, hu - deck);

  // ── ashlar: courses of drafted stones in running bond, over everything below the corbels ──
  const CH = 9.4;
  let row = 0;
  for (let y = g.masonry; y < hu; y += CH, row++) {
    let x = -r() * 22;
    while (x < wu) {
      const len = 15 + r() * 10;
      stone(ctx, x + 0.6, y + 0.6, len - 1.2, CH - 1.2, r, L);
      x += len;
    }
  }

  for (const ax of g.arches) {
    // the ring's ground: clear the courses where the voussoirs go
    ctx.fillStyle = PAPER;
    ctx.beginPath();
    ctx.moveTo(ax - g.R_OUT, g.spring);
    ctx.lineTo(ax - g.R_OUT, g.crown);
    ctx.arc(ax, g.crown, g.R_OUT + 1.2, Math.PI, 0);
    ctx.lineTo(ax + g.R_OUT, g.spring);
    ctx.closePath();
    ctx.fill();

    // ── the opening: the underside of the vault and the inner face of the pier, then the sky through the far side ──
    ctx.save();
    ctx.beginPath();
    frontOpening(ctx, ax, g, hu + 4);
    ctx.clip();
    const grd = ctx.createLinearGradient(ax - g.R_IN, g.crown - g.R_IN, ax - g.R_IN + g.depth.x * 1.2, g.crown);
    grd.addColorStop(0, TONE);
    grd.addColorStop(1, TONE_DEEP);
    ctx.fillStyle = grd;
    ctx.fillRect(ax - g.R_IN - 2, g.crown - g.R_IN - 2, g.R_IN * 2 + 4, hu - g.crown + g.R_IN + 6);
    soffit(ctx, ax, g, hu, r, L);
    // the far face: where the sky shows
    ctx.fillStyle = PAPER;
    ctx.beginPath();
    frontOpening(ctx, ax + g.depth.x, { ...g, crown: g.crown + g.depth.y }, hu + 30);
    ctx.fill();
    ctx.restore();

    // the opening's edge
    ctx.strokeStyle = INK;
    ctx.lineWidth = L(1.1);
    ctx.beginPath();
    ctx.moveTo(ax - g.R_IN, hu + 2);
    ctx.lineTo(ax - g.R_IN, g.crown);
    ctx.arc(ax, g.crown, g.R_IN, Math.PI, 0);
    ctx.lineTo(ax + g.R_IN, hu + 2);
    ctx.stroke();

    voussoirs(ctx, ax, g, r, L);
  }

  // ── imposts: a projecting band at the springing of every arch, running back along the pier's inner face ──
  for (const px of g.piers) impost(ctx, px, g, L);

  // ── the top: parapet, cornice, corbels and pilasters ──
  parapet(ctx, wu, g, r, L);

  ctx.restore();
  return g;
}

function stone(ctx, x, y, w, h, r, L) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = L(0.95);
  ctx.strokeRect(x, y, w, h);
  // the drafted margin: a fainter line just inside, on two sides
  ctx.strokeStyle = "rgba(67,41,26,0.38)";
  ctx.lineWidth = L(0.6);
  ctx.beginPath();
  ctx.moveTo(x + 1.6, y + h - 1.5);
  ctx.lineTo(x + w - 1.4, y + h - 1.5);
  ctx.lineTo(x + w - 1.4, y + 1.6);
  ctx.stroke();
  // the stone's face: a few strokes of the burin, as the shot has them
  const n = r() < 0.55 ? 1 + Math.floor(r() * 3) : 0;
  ctx.strokeStyle = "rgba(67,41,26,0.5)";
  ctx.lineWidth = L(0.7);
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const yy = y + 2.6 + r() * (h - 5);
    const x0 = x + 2 + r() * (w * 0.5);
    ctx.moveTo(x0, yy);
    ctx.lineTo(Math.min(x + w - 2, x0 + 2 + r() * 6), yy + (r() - 0.5) * 0.4);
  }
  ctx.stroke();
}

function soffit(ctx, ax, g, hu, r, L) {
  const { x: dx, y: dy } = g.depth;
  const dl = Math.hypot(dx, dy);
  const brick = 4.6;
  ctx.lineCap = "butt";
  // brick courses running back into the vault: short light dashes laid along the depth
  const lane = (px, py, k) => {
    const n = Math.ceil(dl / 9);
    const off = (k % 2) * 0.5;
    for (let i = -1; i < n; i++) {
      const t0 = (i + off) / n + 0.012;
      const t1 = (i + off + 1) / n - 0.03;
      if (t1 <= 0) continue;
      ctx.moveTo(px + dx * Math.max(0, t0), py + dy * Math.max(0, t0));
      ctx.lineTo(px + dx * t1, py + dy * t1);
    }
  };
  ctx.strokeStyle = "rgba(222,198,172,0.42)";
  ctx.lineWidth = L(2.2);
  ctx.beginPath();
  let k = 0;
  const steps = Math.round((Math.PI * g.R_IN) / brick);
  for (let i = 0; i <= steps; i++, k++) {
    const a = Math.PI + (i / steps) * Math.PI;
    lane(ax + Math.cos(a) * (g.R_IN - 0.5), g.crown + Math.sin(a) * (g.R_IN - 0.5), k);
  }
  for (let y = g.crown + brick; y < hu + dy; y += brick, k++) lane(ax - g.R_IN, y, k);
  ctx.stroke();
  // the joints between courses: fine dark lines following the arch, a little deeper each time
  ctx.strokeStyle = "rgba(30,16,8,0.45)";
  ctx.lineWidth = L(0.7);
  ctx.beginPath();
  for (let t = 0.18; t < 1; t += 0.2) {
    const cx = ax + dx * t;
    const cy = g.crown + dy * t;
    ctx.moveTo(cx - g.R_IN, hu + 4);
    ctx.lineTo(cx - g.R_IN, cy);
    ctx.arc(cx, cy, g.R_IN, Math.PI, 1.5 * Math.PI);
  }
  ctx.stroke();
  // deep in the pier's foot, shadowed recesses, cut as close vertical lines
  ctx.strokeStyle = "rgba(24,12,6,0.55)";
  ctx.lineWidth = L(1.1);
  ctx.beginPath();
  const foot = g.spring + 92;
  for (let x = ax - g.R_IN + 6; x < ax - g.R_IN + dx - 4; x += 2.6) {
    const y0 = foot + 6 + Math.sin((x - ax) * 0.4) * 2;
    ctx.moveTo(x, y0);
    ctx.lineTo(x, hu + 4);
  }
  ctx.stroke();
  // the impost carried back along the pier's inner face: a step in the shadow
  ctx.strokeStyle = "rgba(214,190,166,0.45)";
  ctx.lineWidth = L(0.8);
  ctx.beginPath();
  ctx.moveTo(ax - g.R_IN, g.spring + 0.5);
  ctx.lineTo(ax - g.R_IN + dx * 0.55, g.spring + dy * 0.55);
  ctx.stroke();
  ctx.strokeStyle = "rgba(20,10,4,0.6)";
  ctx.lineWidth = L(1.6);
  ctx.beginPath();
  ctx.moveTo(ax - g.R_IN, g.spring + 8.5);
  ctx.lineTo(ax - g.R_IN + dx * 0.55, g.spring + 8 + dy * 0.55);
  ctx.stroke();
}

function voussoirs(ctx, ax, g, r, L) {
  const N = 17;
  const gap = 0.012;
  const cy = g.crown;
  for (let i = 0; i < N; i++) {
    let a0 = Math.PI + (i / N) * Math.PI + gap;
    let a1 = Math.PI + ((i + 1) / N) * Math.PI - gap;
    let ro = g.R_OUT;
    let ri = g.R_IN + 0.6;
    if (i === (N - 1) / 2) {
      // the keystone: wider, proud of the ring above and below
      a0 -= 0.035;
      a1 += 0.035;
      ro += 5;
      ri -= 2;
    }
    ctx.beginPath();
    ctx.arc(ax, cy, ro, a0, a1);
    ctx.arc(ax, cy, ri, a1, a0, true);
    ctx.closePath();
    ctx.fillStyle = PAPER;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = L(1);
    ctx.stroke();
    // drafted margin and a mark or two
    const am = (a0 + a1) / 2;
    ctx.strokeStyle = "rgba(67,41,26,0.42)";
    ctx.lineWidth = L(0.6);
    ctx.beginPath();
    ctx.arc(ax, cy, ri + 2, a0 + 0.02, a1 - 0.02);
    ctx.stroke();
    if (r() < 0.7) {
      ctx.beginPath();
      const rr = ri + 4 + r() * (ro - ri - 8);
      ctx.arc(ax, cy, rr, am - 0.03, am + 0.03);
      ctx.stroke();
    }
  }
  // the stilt: two stones a side between the curve and the impost
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? ax - g.R_OUT : ax + g.R_IN + 0.6;
    const w = g.R_OUT - g.R_IN - 0.6;
    const h = (g.spring - g.crown) / 2;
    for (let j = 0; j < 2; j++) {
      const y = g.crown + j * h + 0.6;
      ctx.fillStyle = PAPER;
      ctx.fillRect(x0, y, w, h - 1.2);
      ctx.strokeStyle = INK;
      ctx.lineWidth = L(1);
      ctx.strokeRect(x0, y, w, h - 1.2);
    }
  }
}

function impost(ctx, px, g, L) {
  const half = (g.P - 2 * g.R_IN) / 2 + 4.5;
  const y = g.spring;
  ctx.fillStyle = PAPER;
  ctx.fillRect(px - half, y, half * 2, 8);
  ctx.strokeStyle = INK;
  ctx.lineWidth = L(1.15);
  ctx.strokeRect(px - half, y, half * 2, 8);
  ctx.lineWidth = L(0.6);
  ctx.strokeStyle = "rgba(67,41,26,0.6)";
  ctx.beginPath();
  ctx.moveTo(px - half + 1, y + 2.6);
  ctx.lineTo(px + half - 1, y + 2.6);
  for (let x = px - half + 3; x < px + half - 2; x += 3.2) {
    ctx.moveTo(x, y + 4);
    ctx.lineTo(x, y + 6.6);
  }
  ctx.stroke();
  // the shadow it throws on the pier below
  ctx.fillStyle = "rgba(67,41,26,0.28)";
  ctx.fillRect(px - half + 4.5, y + 8, half * 2 - 9, 1.6);
}

function parapet(ctx, wu, g, r, L) {
  const d = g.deck;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, d - 0.5, wu, 57);

  const hline = (y, w, a = 1) => {
    ctx.strokeStyle = a === 1 ? INK : `rgba(67,41,26,${a})`;
    ctx.lineWidth = L(w);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(wu, y);
    ctx.stroke();
  };

  // the coping: a fine-hatched cap
  hline(d + 0.6, 1);
  ctx.strokeStyle = "rgba(67,41,26,0.55)";
  ctx.lineWidth = L(0.6);
  ctx.beginPath();
  for (let x = 0; x < wu; x += 2.2) {
    ctx.moveTo(x, d + 1.6);
    ctx.lineTo(x, d + 4.2);
  }
  ctx.stroke();
  hline(d + 5, 1.7);
  // the upper band: close vertical strokes, the balusters
  ctx.strokeStyle = "rgba(67,41,26,0.82)";
  ctx.lineWidth = L(0.85);
  ctx.beginPath();
  for (let x = 0; x < wu; x += 2.6 + r() * 0.5) {
    const top = d + 7 + r() * 0.8;
    ctx.moveTo(x, top);
    ctx.lineTo(x, d + 18.4 - r() * 0.8);
  }
  ctx.stroke();
  ctx.strokeStyle = "rgba(67,41,26,0.35)";
  ctx.lineWidth = L(0.6);
  ctx.beginPath();
  ctx.moveTo(0, d + 12.5);
  ctx.lineTo(wu, d + 12.5);
  ctx.stroke();
  hline(d + 20, 1.6);
  // the lower band: the balusters' feet, sparser and lighter, with a block here and there
  ctx.strokeStyle = "rgba(67,41,26,0.55)";
  ctx.lineWidth = L(0.75);
  ctx.beginPath();
  for (let x = r() * 3; x < wu; x += 3.6 + r() * 1.4) {
    if (r() < 0.12) {
      ctx.moveTo(x, d + 24);
      ctx.lineTo(x + 3, d + 24);
      ctx.moveTo(x, d + 28);
      ctx.lineTo(x + 3, d + 28);
      x += 3;
      continue;
    }
    ctx.moveTo(x, d + 22.5 + r() * 1.2);
    ctx.lineTo(x, d + 30.2 - r() * 1.2);
  }
  ctx.stroke();
  hline(d + 32, 1.6);
  // the cornice, in shadow
  ctx.fillStyle = INK;
  ctx.fillRect(0, d + 36.6, wu, 4.8);
  ctx.fillStyle = "rgba(67,41,26,0.18)";
  ctx.fillRect(0, d + 41.4, wu, 2.4);
  hline(d + 45.6, 1.2);
  // the corbel course: a row of small blocks under the cornice
  ctx.strokeStyle = INK;
  ctx.lineWidth = L(0.8);
  ctx.beginPath();
  for (let x = r() * 10; x < wu; ) {
    const w = 12 + r() * 9;
    ctx.rect(x + 0.5, d + 46.6, w - 1, 8.4);
    x += w;
  }
  ctx.stroke();
  hline(d + 55.6, 1.1);

  // at every pier: a pilaster up the parapet and a pair of corbels under the cornice
  for (const px of g.piers) {
    const x0 = px - 21;
    const fw = 30;
    const sw = 12;
    // its face
    ctx.fillStyle = PAPER;
    ctx.fillRect(x0, d - 0.5, fw, 37);
    ctx.strokeStyle = INK;
    ctx.lineWidth = L(1.1);
    ctx.strokeRect(x0, d - 0.5, fw, 37);
    ctx.lineWidth = L(0.65);
    ctx.strokeStyle = "rgba(67,41,26,0.75)";
    ctx.strokeRect(x0 + 3.5, d + 5, fw - 7, 26);
    ctx.strokeStyle = "rgba(67,41,26,0.4)";
    ctx.lineWidth = L(0.6);
    ctx.beginPath();
    for (let y = d + 8; y < d + 29; y += 2.6) {
      const inset = 6 + r() * 3;
      ctx.moveTo(x0 + inset, y);
      ctx.lineTo(x0 + fw - 6 - r() * 4, y);
    }
    ctx.stroke();
    // its side, in shadow, down through the cornice
    ctx.fillStyle = INK;
    ctx.fillRect(x0 + fw, d - 0.5, sw, 48);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(x0 + fw + 2, d + 2, 0.9, 42);
    // two corbels
    for (const cx of [px - 15, px + 3]) {
      ctx.fillStyle = PAPER;
      ctx.fillRect(cx, d + 45.6, 9, 11);
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.moveTo(cx + 5, d + 45.6);
      ctx.lineTo(cx + 9, d + 45.6);
      ctx.lineTo(cx + 9, d + 56.6);
      ctx.quadraticCurveTo(cx + 5.5, d + 56, cx + 5, d + 50);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = L(0.9);
      ctx.strokeRect(cx, d + 45.6, 9, 11);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// The train: two open wagons, a tender and a small tank engine with a tall chimney, facing right
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

// x from the rear of the last wagon (0) to the front buffers (640); y up from the rail is negative
export const TRAIN = {
  length: 640,
  height: 112,
  wheels: [
    // wagon A
    { x: 28, r: 8.5 },
    { x: 96, r: 8.5 },
    // wagon B
    { x: 160, r: 8.5 },
    { x: 220, r: 8.5 },
    // tender
    { x: 284, r: 10 },
    { x: 327, r: 10 },
    { x: 370, r: 10 },
    // engine: trailing, two coupled drivers, leading
    { x: 430, r: 10.5 },
    { x: 496, r: 18, driver: true },
    { x: 542, r: 18, driver: true },
    { x: 612, r: 10.5 },
  ],
  chimney: { x: 613, y: -106 },
  whistle: { x: 474, y: -80 },
  crank: 8,
  rod: 50,
  crossheadY: -20,
  cylinder: { x0: 562, x1: 594 },
};

function hatch(ctx, x0, y0, x1, y1, step, { dir = "h", lw = 0.7, color = INK, wobble = 0, r = Math.random } = {}) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  if (dir === "h") {
    for (let y = y0 + step / 2; y < y1; y += step) {
      ctx.moveTo(x0, y + (r() - 0.5) * wobble);
      ctx.lineTo(x1, y + (r() - 0.5) * wobble);
    }
  } else if (dir === "v") {
    for (let x = x0 + step / 2; x < x1; x += step) {
      ctx.moveTo(x + (r() - 0.5) * wobble, y0);
      ctx.lineTo(x + (r() - 0.5) * wobble, y1);
    }
  } else {
    // diagonal, 45°
    const h = y1 - y0;
    for (let x = x0 - h; x < x1; x += step) {
      ctx.moveTo(x, y1);
      ctx.lineTo(x + h, y0);
    }
  }
  ctx.stroke();
}

function box(ctx, x, y, w, h, { fill = PAPER, stroke = INK, lw = 1 } = {}) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.strokeRect(x, y, w, h);
  }
}

/** A horizontal cylinder (boiler, dome) shaded with horizontal lines that close up toward its underside. */
function cylinderShade(ctx, x0, x1, top, bottom, { lw = 0.7, light = 0.28 } = {}) {
  const h = bottom - top;
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.beginPath();
  const hi = top + h * light;
  // above the highlight: a few, widening
  for (let t = 0; t < 1; t += 0.34) {
    const y = top + (hi - top) * t * t + 0.8;
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
  }
  // below it: closer and closer toward the shadow
  let y = hi + h * 0.12;
  let step = h * 0.13;
  while (y < bottom - 0.4) {
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    step = Math.max(0.95, step * 0.74);
    y += step;
  }
  ctx.stroke();
}

function wagon(ctx, x0, len, h, r) {
  const top = -h;
  const bot = -14;
  // body
  box(ctx, x0 + 2, top, len - 4, bot - top, { fill: "#e6d6c5", lw: 1.1 });
  // planks: horizontal lines with grain
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  for (let y = top + 4.2; y < bot - 1; y += 4.3) {
    ctx.moveTo(x0 + 2, y);
    ctx.lineTo(x0 + len - 2, y);
  }
  ctx.stroke();
  ctx.strokeStyle = "rgba(67,41,26,0.45)";
  ctx.lineWidth = 0.55;
  ctx.beginPath();
  for (let y = top + 1.4; y < bot - 1; y += 4.3) {
    for (let x = x0 + 4 + r() * 6; x < x0 + len - 6; x += 5 + r() * 9) {
      ctx.moveTo(x, y + 0.6 + r() * 1.6);
      ctx.lineTo(x + 2 + r() * 5, y + 0.6 + r() * 1.6);
    }
  }
  ctx.stroke();
  // the top rail
  box(ctx, x0, top - 1.6, len, 3.2, { fill: TONE, lw: 0.9 });
  // stanchions: the ends and two in between
  const posts = [x0 + 1, x0 + len / 3 - 1.5, x0 + (2 * len) / 3 - 1.5, x0 + len - 5];
  for (const px of posts) {
    box(ctx, px, top - 1.6, 4, bot - top + 2, { fill: TONE, lw: 0.9 });
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fillRect(px + 0.8, top, 0.8, bot - top - 1);
  }
  // diagonal braces, light boards in each outer panel
  const brace = (xa, ya, xb, yb) => {
    const ang = Math.atan2(yb - ya, xb - xa);
    const nx = -Math.sin(ang) * 2.2;
    const ny = Math.cos(ang) * 2.2;
    ctx.beginPath();
    ctx.moveTo(xa + nx, ya + ny);
    ctx.lineTo(xb + nx, yb + ny);
    ctx.lineTo(xb - nx, yb - ny);
    ctx.lineTo(xa - nx, ya - ny);
    ctx.closePath();
    ctx.fillStyle = WASH;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.9;
    ctx.stroke();
  };
  brace(posts[0] + 4, bot - 1.5, posts[1], top + 2);
  brace(posts[3], bot - 1.5, posts[2] + 4, top + 2);
  // solebar and headstocks
  box(ctx, x0 - 2, bot, len + 4, 4.2, { fill: TONE_DEEP, lw: 0.8 });
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  ctx.fillRect(x0, bot + 1, len, 0.7);
  // buffers
  for (const [bx, dir] of [
    [x0 - 2, -1],
    [x0 + len + 2, 1],
  ]) {
    box(ctx, dir < 0 ? bx - 4 : bx, bot + 0.8, 4, 2.6, { fill: TONE, lw: 0.6 });
    box(ctx, dir < 0 ? bx - 5.6 : bx + 4, bot - 0.6, 1.6, 5.4, { fill: TONE_DEEP, lw: 0.5 });
  }
  // axle guards and boxes, under where the wheels go (the wheels are drawn live, in front)
  ctx.fillStyle = TONE_DEEP;
  for (const w of TRAIN.wheels) {
    if (w.x < x0 || w.x > x0 + len) continue;
    ctx.fillRect(w.x - 4, bot + 3, 8, 3.4);
  }
}

function tender(ctx, x0, len, r) {
  const top = -47;
  const bot = -15;
  // coal, heaped above the tank
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0 + 8, top);
  let x = x0 + 8;
  while (x < x0 + len - 12) {
    const w = 3 + r() * 5;
    ctx.quadraticCurveTo(x + w / 2, top - 6 - r() * 6, x + w, top - 1 - r() * 4);
    x += w;
  }
  ctx.lineTo(x0 + len - 8, top);
  ctx.closePath();
  ctx.fillStyle = TONE_DEEP;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = "rgba(230,210,190,0.55)";
  for (let i = 0; i < 70; i++) {
    const cx = x0 + 10 + r() * (len - 22);
    const cy = top - r() * 11;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 0.7 + r() * 1.3, 0.5 + r() * 0.8, r() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // the tank: fluted, vertical lines
  box(ctx, x0, top, len, bot - top, { fill: "#dccab7", lw: 1.1 });
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let xx = x0 + 2.2; xx < x0 + len - 1; xx += 2.3) {
    ctx.moveTo(xx, top + 5);
    ctx.lineTo(xx, bot - 3);
  }
  ctx.stroke();
  // shading toward the foot
  ctx.fillStyle = "rgba(67,41,26,0.22)";
  ctx.fillRect(x0, bot - 8, len, 8);
  // coping and the foot band
  box(ctx, x0 - 1.5, top - 1, len + 3, 5.5, { fill: TONE, lw: 0.9 });
  ctx.fillStyle = "rgba(255,255,255,0.3)";
  ctx.fillRect(x0, top + 0.4, len, 0.8);
  box(ctx, x0, bot - 3.2, len, 3.2, { fill: TONE, lw: 0.8 });
  // the frame, with springs above each axle
  box(ctx, x0 - 3, bot, len + 6, 5.4, { fill: TONE_DEEP, lw: 0.8 });
  ctx.strokeStyle = "rgba(240,225,205,0.7)";
  ctx.lineWidth = 0.6;
  for (const w of TRAIN.wheels) {
    if (w.x < x0 || w.x > x0 + len) continue;
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      ctx.moveTo(w.x - 7 + k, bot + 1.2 + k * 1.2);
      ctx.quadraticCurveTo(w.x, bot + 3.2 + k * 1.2, w.x + 7 - k, bot + 1.2 + k * 1.2);
    }
    ctx.stroke();
    ctx.fillStyle = TONE_DEEP;
    ctx.fillRect(w.x - 4, bot + 4.5, 8, 4);
  }
  // buffers at the rear
  box(ctx, x0 - 7, bot + 1, 4, 2.6, { fill: TONE, lw: 0.6 });
  box(ctx, x0 - 8.6, bot - 0.4, 1.6, 5.4, { fill: TONE_DEEP, lw: 0.5 });
}

function engineBody(ctx, L, r) {
  const board = -21; // the running board
  // ── the frames behind the wheels ──
  ctx.fillStyle = TONE_DEEP;
  ctx.beginPath();
  ctx.moveTo(L + 2, board);
  ctx.lineTo(L + 226, board);
  ctx.lineTo(L + 226, -9);
  for (const w of TRAIN.wheels.filter((w) => w.x > L).reverse()) {
    ctx.lineTo(w.x + w.r * 0.7, -9);
    ctx.lineTo(w.x + w.r * 0.5, -12);
    ctx.lineTo(w.x - w.r * 0.5, -12);
    ctx.lineTo(w.x - w.r * 0.7, -9);
  }
  ctx.lineTo(L + 2, -9);
  ctx.closePath();
  ctx.fill();
  hatch(ctx, L + 2, board, L + 226, -9, 1.6, { dir: "h", lw: 0.4, color: "rgba(235,215,190,0.25)", r });

  // ── the cab ──
  const cab0 = L + 6;
  const cab1 = L + 62;
  // back and side sheets
  ctx.fillStyle = MID;
  ctx.fillRect(cab0, -72, cab1 - cab0, 51);
  hatch(ctx, cab0, -72, cab1, board, 1.35, { dir: "h", lw: 0.6, color: INK, r });
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.1;
  ctx.strokeRect(cab0, -72, cab1 - cab0, 51);
  // the side window and the opening behind it
  box(ctx, cab0 + 8, -66, 20, 15, { fill: TONE_DEEP, lw: 0.9 });
  ctx.fillStyle = "rgba(240,225,205,0.8)";
  ctx.fillRect(cab0 + 10.5, -64, 3.4, 11);
  box(ctx, cab0 + 31, -66, 15, 15, { fill: PAPER, lw: 0.9 });
  hatch(ctx, cab0 + 31, -66, cab0 + 46, -51, 2.2, { dir: "d", lw: 0.5, color: "rgba(67,41,26,0.5)", r });
  // the number plate
  box(ctx, cab0 + 12, -42, 22, 8, { fill: PAPER, lw: 0.9 });
  ctx.fillStyle = INK;
  ctx.fillRect(cab0 + 16, -39.2, 14, 2.2);
  // the roof, overhanging, with its curve
  ctx.beginPath();
  ctx.moveTo(cab0 - 6, -73);
  ctx.quadraticCurveTo((cab0 + cab1) / 2, -79, cab1 + 6, -73);
  ctx.lineTo(cab1 + 6, -70.4);
  ctx.quadraticCurveTo((cab0 + cab1) / 2, -76.2, cab0 - 6, -70.4);
  ctx.closePath();
  ctx.fillStyle = TONE;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.stroke();
  // ── the firebox and its whistle ──
  box(ctx, L + 62, -62, 20, 41, { fill: MID, lw: 1 });
  hatch(ctx, L + 62, -62, L + 82, board, 1.4, { dir: "h", lw: 0.6, r });
  box(ctx, L + 67, -69, 7, 7, { fill: TONE, lw: 0.8 });
  box(ctx, L + 69, -77, 3, 8, { fill: TONE_DEEP, lw: 0.6 });
  ctx.beginPath();
  ctx.ellipse(L + 70.5, -79, 2.4, 1.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = MID;
  ctx.fill();
  ctx.stroke();

  // ── the boiler ──
  const b0 = L + 82;
  const b1 = L + 196;
  const bt = -58;
  const bb = -30;
  ctx.fillStyle = "#cdb39a";
  ctx.fillRect(b0, bt, b1 - b0, bb - bt);
  cylinderShade(ctx, b0, b1, bt, bb, { lw: 0.7 });
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.1;
  ctx.strokeRect(b0, bt, b1 - b0, bb - bt);
  // bands
  for (const bx of [b0 + 28, b0 + 58, b0 + 88]) {
    ctx.fillStyle = PAPER;
    ctx.fillRect(bx, bt, 2.4, bb - bt);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.6;
    ctx.strokeRect(bx, bt, 2.4, bb - bt);
  }
  // the handrail
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(b0 + 2, -44);
  ctx.lineTo(b1 + 18, -44);
  ctx.stroke();
  // a pipe from the dome down to the cylinder
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(L + 120, -50);
  ctx.quadraticCurveTo(L + 150, -40, L + 176, -27);
  ctx.stroke();

  // ── domes: steam dome and safety valve ──
  const dome = (cx, w, h) => {
    ctx.beginPath();
    ctx.moveTo(cx - w / 2 - 2, bt + 0.5);
    ctx.quadraticCurveTo(cx - w / 2, bt - 1, cx - w / 2, bt - h * 0.45);
    ctx.quadraticCurveTo(cx - w / 2, bt - h, cx, bt - h);
    ctx.quadraticCurveTo(cx + w / 2, bt - h, cx + w / 2, bt - h * 0.45);
    ctx.quadraticCurveTo(cx + w / 2, bt - 1, cx + w / 2 + 2, bt + 0.5);
    ctx.closePath();
    ctx.fillStyle = WASH;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (let x = cx - w / 2 + 1; x < cx + w / 2; x += 1.3 + Math.abs(x - cx - w * 0.15) * 0.12) {
      ctx.moveTo(x, bt - h);
      ctx.lineTo(x, bt + 1);
    }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.stroke();
  };
  dome(L + 122, 15, 14);
  dome(L + 92, 9, 10);

  // ── the smokebox and the chimney ──
  const s0 = b1;
  const s1 = L + 220;
  ctx.fillStyle = TONE;
  ctx.fillRect(s0, -61, s1 - s0, 33);
  cylinderShade(ctx, s0, s1, -61, -28, { lw: 0.6, light: 0.22 });
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.1;
  ctx.strokeRect(s0, -61, s1 - s0, 33);
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fillRect(s0 + 3, -59, 1.1, 29);
  // the door's rim at the front
  ctx.beginPath();
  ctx.ellipse(s1, -44.5, 2.6, 16, 0, 0, Math.PI * 2);
  ctx.fillStyle = TONE_DEEP;
  ctx.fill();
  // chimney
  const c = TRAIN.chimney.x;
  ctx.beginPath();
  ctx.moveTo(c - 9, -61);
  ctx.quadraticCurveTo(c - 5.5, -63, c - 5.5, -70);
  ctx.lineTo(c - 5, TRAIN.chimney.y + 5);
  ctx.lineTo(c - 8.5, TRAIN.chimney.y + 1);
  ctx.lineTo(c - 8.5, TRAIN.chimney.y - 1);
  ctx.lineTo(c + 8.5, TRAIN.chimney.y - 1);
  ctx.lineTo(c + 8.5, TRAIN.chimney.y + 1);
  ctx.lineTo(c + 5, TRAIN.chimney.y + 5);
  ctx.lineTo(c + 5.5, -70);
  ctx.quadraticCurveTo(c + 5.5, -63, c + 9, -61);
  ctx.closePath();
  ctx.fillStyle = TONE;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = TONE_DEEP;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (let x = c - 9; x < c + 9; x += 1.25) {
    if (x > c - 3.2 && x < c - 1.4) continue; // a highlight down its length
    ctx.moveTo(x, TRAIN.chimney.y - 2);
    ctx.lineTo(x, -60);
  }
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // ── the cylinder and slide bars ──
  const cy0 = TRAIN.cylinder.x0;
  const cy1 = TRAIN.cylinder.x1;
  box(ctx, cy0, -27, cy1 - cy0, 14, { fill: MID, lw: 1 });
  cylinderShade(ctx, cy0, cy1, -27, -13, { lw: 0.55 });
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.strokeRect(cy0, -27, cy1 - cy0, 14);
  box(ctx, cy0 - 2, -28.5, 3, 17, { fill: TONE, lw: 0.7 });
  box(ctx, cy1 - 1, -28.5, 3, 17, { fill: TONE, lw: 0.7 });
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(cy0 - 26, TRAIN.crossheadY - 3.6);
  ctx.lineTo(cy0, TRAIN.crossheadY - 3.6);
  ctx.moveTo(cy0 - 26, TRAIN.crossheadY + 3.6);
  ctx.lineTo(cy0, TRAIN.crossheadY + 3.6);
  ctx.stroke();

  // ── buffer beam, buffers, coupling ──
  box(ctx, L + 222, -25, 7, 13, { fill: TONE_DEEP, lw: 0.9 });
  for (const by of [-21.5, -15.5]) {
    box(ctx, L + 229, by - 1.2, 5, 2.4, { fill: TONE, lw: 0.6 });
    box(ctx, L + 234, by - 3, 2, 6, { fill: TONE_DEEP, lw: 0.5 });
  }
  // a lamp on the buffer beam
  box(ctx, L + 222, -31, 5, 6, { fill: PAPER, lw: 0.8 });
}

function engineFront(ctx, L) {
  const board = -21;
  // the running board, the length of the engine
  box(ctx, L + 2, board, 226, 3.2, { fill: TONE, lw: 0.9 });
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fillRect(L + 4, board + 0.6, 222, 0.7);
  // splashers over the two drivers
  for (const w of TRAIN.wheels.filter((w) => w.driver)) {
    const R = w.r + 2.6;
    ctx.beginPath();
    ctx.moveTo(w.x - R, board);
    ctx.arc(w.x, -w.r, R, Math.PI, 0);
    ctx.lineTo(w.x + R, board);
    ctx.closePath();
    ctx.fillStyle = MID;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (let k = 1; k < 8; k++) {
      ctx.moveTo(w.x - R, board - k * 0.1);
      ctx.arc(w.x, -w.r, R - k * 1.25, Math.PI, 0);
    }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(w.x, -w.r, R, Math.PI, 0);
    ctx.stroke();
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(w.x, -w.r, R - 2, Math.PI + 0.05, -0.05);
    ctx.stroke();
  }
  // the valance under the board
  box(ctx, L + 2, board + 3.2, 226, 2.2, { fill: TONE_DEEP, lw: 0.6 });
}

/** Draw a spoked wheel at (x, y) (its centre) turned by `a`. */
export function drawWheel(ctx, x, y, R, a, { lw = 1, driver = false } = {}) {
  ctx.save();
  ctx.translate(x, y);
  // the disc behind the spokes
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.fillStyle = "#e7d9ca";
  ctx.fill();
  // spokes
  const n = R > 14 ? 14 : 10;
  ctx.rotate(a);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(lw * 0.85, R * 0.07);
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    ctx.moveTo(Math.cos(t) * R * 0.22, Math.sin(t) * R * 0.22);
    ctx.lineTo(Math.cos(t) * R * 0.86, Math.sin(t) * R * 0.86);
  }
  ctx.stroke();
  if (driver) {
    // the balance weight, a dark crescent opposite the crank
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.84, Math.PI - 0.75, Math.PI + 0.75);
    ctx.arc(0, 0, R * 0.48, Math.PI + 0.55, Math.PI - 0.55, true);
    ctx.closePath();
    ctx.fillStyle = TONE_DEEP;
    ctx.fill();
  }
  // hub
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.24, 0, Math.PI * 2);
  ctx.fillStyle = TONE;
  ctx.fill();
  ctx.lineWidth = lw * 0.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.08, 0, Math.PI * 2);
  ctx.fillStyle = PAPER;
  ctx.fill();
  ctx.restore();
  // tyre and rim (not turned: round); however thick a tiny drawing's hairline gets, the tyre stays inside the wheel
  ctx.strokeStyle = INK_DEEP;
  ctx.lineWidth = Math.min(R, Math.max(lw * 1.6, R * 0.16));
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, R - ctx.lineWidth / 2), 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = lw * 0.5;
  ctx.beginPath();
  ctx.arc(x, y, R * 0.8, Math.PI * 1.1, Math.PI * 1.6);
  ctx.stroke();
}

/**
 * Pre-draw the train's sprites at a pixel scale `px` (device px per u). Returns { body, front, ox, oy, px }:
 * draw `body`, then the wheels and rods, then `front`, each at (x - ox, y - oy) in u where (x, y) is the rear on the rail.
 */
export function makeTrain(px, seed = 5) {
  const r = rng(seed);
  const ox = 14;
  const oy = TRAIN.height + 4;
  const w = Math.ceil((TRAIN.length + ox + 10) * px);
  const h = Math.ceil((oy + 4) * px);
  const mk = () => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    ctx.setTransform(px, 0, 0, px, ox * px, oy * px);
    ctx.lineJoin = "miter";
    return [c, ctx];
  };
  const [body, b] = mk();
  wagon(b, 0, 124, 41, r);
  wagon(b, 132, 116, 38, r);
  tender(b, 262, 132, r);
  // couplings between the cars
  b.strokeStyle = INK;
  b.lineWidth = 1.2;
  b.beginPath();
  for (const [x0, x1] of [
    [124, 132],
    [248, 254],
    [394, 406],
  ]) {
    b.moveTo(x0, -11.5);
    b.lineTo(x1, -11.5);
  }
  b.stroke();
  engineBody(b, 404, r);
  const [front, f] = mk();
  engineFront(f, 404);
  return { body, front, ox, oy, px };
}

/** Draw the whole train with its rear at (x, rail) in u, wheels turned by `turn` (distance run, in u). */
export function drawTrain(ctx, sprites, x, rail, turn, { lw = 1, bob = 0 } = {}) {
  const { body, front, ox, oy, px } = sprites;
  const wu = body.width / px;
  const hu = body.height / px;
  ctx.drawImage(body, x - ox, rail - oy + bob, wu, hu);
  // wheels: each turns by the distance over its own radius
  for (const w of TRAIN.wheels) drawWheel(ctx, x + w.x, rail - w.r, w.r, turn / w.r, { lw, driver: w.driver });
  // the motion: coupling rod, connecting rod, crosshead and piston rod
  const drivers = TRAIN.wheels.filter((w) => w.driver);
  const R = drivers[0].r;
  const a = turn / R;
  const cr = TRAIN.crank;
  const pins = drivers.map((w) => [x + w.x + Math.cos(a) * cr, rail - R + Math.sin(a) * cr]);
  ctx.lineCap = "round";
  ctx.strokeStyle = INK_DEEP;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(pins[0][0], pins[0][1]);
  ctx.lineTo(pins[1][0], pins[1][1]);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = 0.6;
  ctx.stroke();
  const yh = rail + TRAIN.crossheadY;
  const p = pins[0];
  const dy = yh - p[1];
  const xh = p[0] + Math.sqrt(Math.max(0, TRAIN.rod * TRAIN.rod - dy * dy));
  ctx.strokeStyle = INK_DEEP;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(p[0], p[1]);
  ctx.lineTo(xh, yh);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(xh, yh);
  ctx.lineTo(x + TRAIN.cylinder.x0, yh);
  ctx.stroke();
  ctx.lineCap = "butt";
  ctx.fillStyle = TONE;
  ctx.fillRect(xh - 3.5, yh - 3.2, 7, 6.4);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(xh - 3.5, yh - 3.2, 7, 6.4);
  for (const q of pins) {
    ctx.beginPath();
    ctx.arc(q[0], q[1], 1.6, 0, Math.PI * 2);
    ctx.fillStyle = TONE;
    ctx.fill();
    ctx.stroke();
  }
  ctx.drawImage(front, x - ox, rail - oy + bob, wu, hu);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Steam
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const LIGHT = { x: 0.42, y: -0.9 }; // the light comes from above and a little right: the hatching gathers below-left

export class Steam {
  constructor(seed = 3) {
    this.r = rng(seed);
    this.puffs = [];
  }

  /** A puff at (x, y) in u. kind: "chuff" (from the chimney) or "whistle" (a thin white jet). */
  emit(x, y, { vx = 0, vy = -70, size = 1, kind = "chuff", life } = {}) {
    const r = this.r;
    const lobes = [];
    if (kind === "whistle" || kind === "draft") {
      const k = kind === "draft" ? 3 : 2;
      for (let i = 0; i < k; i++) lobes.push({ ox: (r() - 0.5) * 0.6, oy: (r() - 0.5) * 0.5, rr: 0.48 + r() * 0.2, spin: r() * 6.28 });
    } else {
      // a cumulus: a body, a crown of smaller lobes round its upper half, one or two hanging under it
      lobes.push({ ox: 0, oy: 0.08, rr: 0.56, spin: r() * 6.28 });
      const n = 4 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (1.02 + (i / (n - 1)) * 0.96) + (r() - 0.5) * 0.25; // across the top, left to right
        const d = 0.44 + r() * 0.16;
        lobes.push({ ox: Math.cos(a) * d * 1.08, oy: Math.sin(a) * d * 0.86, rr: 0.3 + r() * 0.17, spin: r() * 6.28 });
      }
      for (let i = 0; i < 1 + Math.floor(r() * 2); i++) {
        const a = Math.PI * (0.2 + r() * 0.6);
        lobes.push({ ox: Math.cos(a) * 0.4, oy: Math.sin(a) * 0.34, rr: 0.3 + r() * 0.12, spin: r() * 6.28 });
      }
      // back to front: the crown behind, the body and the hanging lobes in front
      lobes.sort((a, b) => a.oy - b.oy);
    }
    this.puffs.push({
      x,
      y,
      vx,
      vy,
      px: 0,
      py: 0,
      age: 0,
      life: life ?? (kind === "whistle" ? 1.7 + r() * 0.5 : kind === "draft" ? 0.9 + r() * 0.35 : 5 + r() * 2.6),
      size: size * (kind === "whistle" ? 0.42 : kind === "draft" ? 0.8 + r() * 0.4 : 0.6 + r() * 0.85),
      kind,
      lobes,
    });
  }

  /** Step the puffs; `push` is an optional pointer in u { x, y, vx, vy } that parts the steam. */
  update(dt, { wind = -14, push = null } = {}) {
    for (const p of this.puffs) {
      p.age += dt;
      const drag = Math.exp(-(p.kind === "whistle" ? 1.6 : 1.05) * dt);
      p.vx = (p.vx - wind) * drag + wind;
      p.vy = p.vy * drag - (p.kind === "whistle" ? 4 : 1.6) * dt; // a little buoyancy
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (push) {
        const R = this.radius(p) + 46;
        const dx = p.x + p.px - push.x;
        const dy = p.y + p.py - push.y;
        const d = Math.hypot(dx, dy);
        if (d < R && d > 0.01) {
          const f = (1 - d / R) ** 2;
          p.px += (dx / d) * f * 120 * dt + push.vx * f * 0.05;
          p.py += (dy / d) * f * 120 * dt + push.vy * f * 0.05;
        }
      }
      // the parting heals, slowly
      p.px *= Math.exp(-0.35 * dt);
      p.py *= Math.exp(-0.35 * dt);
    }
    this.puffs = this.puffs.filter((p) => p.age < p.life);
  }

  radius(p) {
    if (p.kind === "draft") {
      const t = Math.min(1, p.age / 0.9);
      return 3.2 + (1 - (1 - t) ** 2) * 15 * p.size;
    }
    const t = Math.min(1, p.age / (p.kind === "whistle" ? 1.2 : 3));
    const grow = 1 - (1 - t) ** 3;
    return (p.kind === "whistle" ? 6 : 9) + grow * 44 * p.size + p.age * 1.4;
  }

  draw(ctx, { lw = 1, top = -Infinity } = {}) {
    ctx.lineCap = "round";
    for (const p of this.puffs) {
      const R = this.radius(p);
      const life = p.age / p.life;
      const fade = Math.min(1, (1 - life) / 0.32) * Math.min(1, p.age / 0.1);
      if (fade <= 0.01) continue;
      // fresh steam is dark with soot and cut close; it whitens and the hatching opens as it rises
      const fresh = p.kind === "whistle" ? 0 : p.kind === "draft" ? 1 - p.age / p.life * 0.5 : Math.max(0, 1 - p.age / 1.4);
      const x = p.x + p.px;
      const y = p.y + p.py;
      // fade out before the type above
      const edge = Math.min(1, Math.max(0, (y - R * 0.6 - top) / 40 + 1));
      // the paper stays opaque (a fading puff still hides what is behind it); only its ink fades
      const ink = fade * edge;
      if (ink <= 0.01) continue;
      for (const l of p.lobes) {
        const wob = Math.sin(p.age * 0.9 + l.spin) * 0.035;
        const lx = x + l.ox * R * (1 + wob);
        const ly = y + l.oy * R * (1 - wob);
        const lr = l.rr * R * (1 + Math.sin(p.age * 1.3 + l.spin * 2) * 0.03);
        lobe(ctx, lx, ly, lr, fresh * ink, lw, p.kind === "whistle", l.spin + p.age * 0.12, ink);
      }
    }
    ctx.globalAlpha = 1;
  }
}

function lobe(ctx, x, y, r, fresh, lw, thin, spin, ink = 1) {
  // the disc, its edge a little lumpy, as steam is
  ctx.globalAlpha = 1;
  ctx.beginPath();
  const steps = Math.max(18, Math.min(48, Math.round(r * 1.6)));
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const rr = r * (1 + Math.sin(a * 3 + spin) * 0.035 + Math.sin(a * 5 + spin * 1.7) * 0.025 + Math.sin(a * 8 - spin) * 0.012);
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
  if (fresh > 0) {
    const g = Math.round(255 - fresh * 96);
    ctx.fillStyle = `rgb(${g},${Math.round(g - fresh * 9)},${Math.round(g - fresh * 14)})`;
  } else ctx.fillStyle = PAPER;
  ctx.fill();
  ctx.globalAlpha = ink;
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(lw, Math.min(1, 0.6 + r * 0.014));
  ctx.stroke();
  if (r < 3.5) return;
  // the hatching: a few arcs that follow the edge on the shaded side (below, a little left), each shorter and
  // further in than the last; fresh steam gets more of them
  const n = thin ? 1 : Math.min(8, Math.round(2 + r * 0.11 + fresh * 3));
  const sa = Math.atan2(-LIGHT.y, -LIGHT.x) + Math.sin(spin) * 0.3;
  ctx.lineWidth = Math.max(lw * 0.7, Math.min(0.7, 0.42 + r * 0.008));
  ctx.beginPath();
  for (let i = 1; i <= n; i++) {
    const k = i / (n + 1.2);
    const rr = r * (1 - k * 0.42);
    const off = r - rr;
    const cx = x + LIGHT.x * off * 0.95;
    const cy = y + LIGHT.y * off * 0.95;
    const half = (0.95 - k * 0.6) * (thin ? 0.6 : 1);
    ctx.moveTo(cx + Math.cos(sa - half) * rr, cy + Math.sin(sa - half) * rr);
    ctx.arc(cx, cy, rr, sa - half, sa + half);
  }
  ctx.stroke();
  // a curl, the cloud's inner fold, on the bigger lobes
  if (r > 15 && !thin && Math.sin(spin * 3) > -0.2) {
    ctx.beginPath();
    const cr = r * 0.34;
    const cx = x - r * 0.12;
    const cy = y - r * 0.18;
    ctx.arc(cx, cy, cr, Math.PI * 0.95, Math.PI * 1.6);
    ctx.stroke();
  }
}

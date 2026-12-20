import { P, hex, hexes, mix, shade } from "./color.js";
import { FLAG, Layer, SHADE } from "./layer.js";
import { HIT, SPOTS, hotspot } from "./marks.js";
import { bayer, hash2, rng, tnoise2 } from "./noise.js";
import { CHESTNUT, H, K, SPOT, W, scaleAt, viewV, vp } from "./geometry.js";
import { sun as sunDir, tone } from "./light.js";
import { S } from "./season.js";

// The chestnut tree, the Chestene's namesake, in the meadow by the field road at the right of the view: an old sweet
// chestnut with a short, twisted trunk and a broad round crown, drawn far larger than life. Its trunk, its first limbs
// and its shadow belong to the land; its crown is a sprite of its own (drawn last, over everything), so that it can be
// shaken and the nuts can fall. The afternoon sun is on its right: the crown is lit on its upper right, and its long
// shadow falls to the left, across the meadow towards the pitch.
//
// Every season it looks different: in late April bare, its buds just breaking; in July covered in cream catkins; in
// late September golden-green and full of spiny burrs, some split open on their glossy nuts, a few nuts already in
// the grass; in January bare, snow along its limbs and a few brown leaves clinging on.

const FOOT = SPOT.chestnut; // where the trunk stands, in world pixels
const CS = 0.88; // the tree's size, against the first drawing of it
const C = { x: FOOT.x, y: FOOT.y - Math.round(66 * CS), rx: Math.round(58 * CS), ry: Math.round(44 * CS) };
const TRUNK = { x0: FOOT.x - 4, x1: FOOT.x + 4, top: FOOT.y - Math.round(31 * CS), base: FOOT.y };
const BOX = { x: C.x - Math.round(70 * CS), y: C.y - Math.round(54 * CS), w: Math.round(140 * CS), h: Math.round(104 * CS) }; // the crown sprite's rectangle

const BARK = hexes(["#2a211b", "#3e3128", "#56463a", "#6f5d4d", "#8a7663"]);
const LEAVES = {
  summer: hexes(["#1d3117", "#28421d", "#345724", "#44702c", "#5a8a36", "#7aa448"]),
  autumn: hexes(["#253518", "#32481e", "#435d26", "#5a742e", "#7d8a37", "#a9a246"]),
};
const GOLDEN = hex("#c9b23e"); // the crown's edge yellowing in late September
const CLINGING = hexes(["#7a5230", "#9a6a3a"]); // a few dead leaves that hang on through the winter
// the burrs, from the shade to the sun: olive turning yellow-brown, never paler than the leaves around them
const BURR = hexes(["#565c24", "#727428", "#968a34", "#b8963a"]);
const SPINE = hex("#6e7a2e");
const WINTER_SHADOW = hex("#6e7fa8");
const NUT = { dark: hex("#4a2410"), body: hex("#6b3418"), lit: hex("#a0582a"), shine: hex("#d08a54") };
const CATKIN = hexes(["#a8a070", "#e6d690", "#efe2a6"]); // in the shade, in the sun, the tip
const BUD = hexes(["#8fae4a", "#b6cf6a"]);

const LIMBS = [
  // the scaffold: from the top of the trunk out and up into the crown (angle from straight up, length, width)
  { a: -0.95, len: 40 * CS, w: 3 },
  { a: -0.45, len: 40 * CS, w: 3 },
  { a: 0.12, len: 38 * CS, w: 3 },
  { a: 0.6, len: 40 * CS, w: 3 },
  { a: 1.05, len: 35 * CS, w: 3 },
];

/** A thick line, lit on its right. */
function limb(L, x0, y0, x1, y1, w, ramp, flags) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    const ww = Math.max(1, w * (1 - t * 0.55));
    for (let k = 0; k < ww; k++) {
      const tone = ww >= 2 ? (k === 0 ? 1 : k >= ww - 1 ? 3 : 2) : 2;
      L.px(Math.round(x - ww / 2 + k), Math.round(y), ramp[tone]);
    }
  }
  if (flags) flags.push([Math.round(x1), Math.round(y1)]);
}

// The crown, painted once per paint (it casts the shadow), and cropped into its sprite by chestnutCrown().
let crown = null;

/**
 * The tree's shadow on the meadow, cast along the sun's rays from every pixel of the crown (a lumpy round body: its
 * outline is the sprite's, its depth that of a ball) and of the trunk. A leafy crown throws a solid shadow with its
 * own ragged edge and a few holes; a bare one only the lace of its limbs; the trunk's joins it to the tree's foot.
 */
function castShadow(L, d, leafy) {
  const sun = sunDir();
  const a = sun.u / sun.z; // metres to the side and ahead the shadow moves per metre of height
  const b = sun.v / sun.z;
  const s = scaleAt(CHESTNUT.u, CHESTNUT.v); // pixels per metre across, and up the tree
  const r = K / vp(d) ** 2; // rows per metre of the ground ahead
  const Ru = C.rx / s;
  const Rz = C.ry / s;
  const z0 = (FOOT.y - C.y) / s;
  const zTop = (FOOT.y - BOX.y) / s;
  const tw = 8 / s;
  const tz = (FOOT.y - TRUNK.top + 12) / s; // the trunk and its first forks
  const mask = crown.L.d;
  const u0 = Math.min(-Ru * 1.3, -Ru * 1.3 - zTop * a);
  const u1 = Math.max(Ru * 1.3, Ru * 1.3 - zTop * a);
  const v0 = -Ru - Math.max(0, zTop * b);
  const v1 = Ru - Math.min(0, zTop * b);
  const X0 = Math.max(0, Math.floor(FOOT.x + u0 * s));
  const X1 = Math.min(W - 1, Math.ceil(FOOT.x + u1 * s));
  const Y0 = Math.max(0, Math.floor(FOOT.y - v1 * r));
  const Y1 = Math.min(H - 1, Math.ceil(FOOT.y - v0 * r));
  const w = X1 - X0 + 1;
  const hit = new Uint8Array(w * (Y1 - Y0 + 1));
  // every pixel of the crown (and of the trunk) throws its shadow down along the sun's rays: to the side a per row
  // of height, a run of that many columns so the rows leave no gaps, across the depth of the crown at that place
  const run = Math.max(1, Math.ceil(a));
  const splat = (mx, my, depth, mark) => {
    const z = (FOOT.y - my) / s;
    const X = Math.round(mx - z * a * s);
    const vc = -z * b;
    const ya = Math.max(Y0, Math.round(FOOT.y - (vc + depth) * r));
    const yb = Math.min(Y1, Math.round(FOOT.y - (vc - depth) * r));
    for (let y = ya; y <= yb; y++) {
      const row = (y - Y0) * w;
      for (let x = Math.max(X0, X - run + 1); x <= Math.min(X1, X); x++) if (hit[row + x - X0] < mark) hit[row + x - X0] = mark;
    }
  };
  for (let my = BOX.y; my < BOX.y + BOX.h; my++) {
    for (let mx = BOX.x; mx < BOX.x + BOX.w; mx++) {
      if (mask[my * W + mx] >>> 24 === 0) continue;
      if (!leafy) {
        splat(mx, my, 1.3, 1);
        continue;
      }
      if (tnoise2(mx / 5, my / 4, 806) < 0.2) continue; // a hole the sun comes through
      const eu = (mx - FOOT.x) / s / Ru;
      const ez = ((FOOT.y - my) / s - z0) / Rz;
      // the crown's depth: a ball, a little hollowed here and there
      splat(mx, my, Ru * 0.4 * Math.sqrt(Math.max(0.15, 1 - eu * eu - ez * ez)) * (0.55 + 0.75 * tnoise2(mx / 4, my / 3, 805)), 1);
    }
  }
  for (let y = Math.round(FOOT.y - tz * s); y < FOOT.y; y++) for (let x = Math.round(FOOT.x - tw * s); x <= FOOT.x + tw * s; x++) splat(x, y, tw, 2);
  // darken the ground under it, as every other cast shadow (shadows.js): a leafy crown's in two steps, its edge a
  // little lighter; a bare one's lace dithered
  const g = L.g;
  for (let Y = Y0; Y <= Y1; Y++) {
    for (let X = X0; X <= X1; X++) {
      const k = (Y - Y0) * w + X - X0;
      if (!hit[k]) continue;
      const i = Y * W + X;
      if (!L.d[i] || g.shadow[i] || Math.abs(g.depth[i] - d) > 60) continue;
      const edge = X === X0 || X === X1 || Y === Y0 || Y === Y1 || !hit[k - 1] || !hit[k + 1] || !hit[k - w] || !hit[k + w];
      if (hit[k] === 1 && !leafy && bayer(X, Y) > 0.62) continue; // the trunk's is solid
      const soft = hit[k] === 1 && edge && leafy;
      L.d[i] = S.snow ? mix(L.d[i], WINTER_SHADOW, soft ? 0.26 : 0.42) : tone(L.d[i], soft ? -0.36 : -0.62);
      g.shadow[i] = SHADE.CAST;
    }
  }
}

/** The trunk, the first forks, the shadow and, in autumn, the nuts in the grass: all part of the land. */
export function drawChestnutTrunk(L) {
  const d = viewV(CHESTNUT.u, CHESTNUT.v);
  const leafy = S.key === "summer" || S.key === "autumn";
  crown = { L: new Layer(W, H), burrs: [], tips: [] };
  if (leafy) leafyCrown(crown.L, LEAVES[S.key], crown.burrs, crown.tips);
  else bareCrown(crown.L, crown.tips);
  castShadow(L, d, leafy);

  // nuts and empty husks in the grass under the tree, in autumn
  const drop = { x: C.x - 6, y: FOOT.y + 5, rx: Math.round(50 * CS), ry: 8 };
  const nuts = [];
  if (S.key === "autumn") {
    const r = rng(811);
    for (let i = 0; i < 14; i++) {
      const a = r() * Math.PI * 2;
      const q = Math.sqrt(r());
      const x = Math.round(drop.x + Math.cos(a) * q * drop.rx);
      const y = Math.round(drop.y + Math.sin(a) * q * drop.ry);
      if (x >= TRUNK.x0 - 3 && x <= TRUNK.x1 + 3 && y < TRUNK.base + 2) continue;
      L.stamp({ depth: Math.round(d) - 2, foot: y, flags: 0, hit: HIT.CHESTNUT, obj: 0 });
      if (i % 3 === 2) {
        // an empty husk, split in four
        L.px(x, y, BURR[0]);
        L.px(x + 1, y, BURR[1]);
        L.px(x - 1, y - 1, BURR[1]);
        L.px(x + 2, y - 1, BURR[0]);
        L.px(x, y - 1, NUT.dark);
      } else {
        L.px(x, y, NUT.body);
        L.px(x + 1, y, NUT.dark);
        L.px(x, y - 1, NUT.lit);
        L.px(x + 1, y - 1, NUT.body);
        nuts.push({ x, y });
      }
    }
  }

  // the trunk: short, broad and twisted, its bark in ridges spiralling up to the left, lit on its right; a root flare
  L.stamp({ depth: Math.round(d), foot: TRUNK.base, flags: FLAG.WALL, hit: HIT.CHESTNUT, obj: 0 });
  for (let y = TRUNK.top; y < TRUNK.base; y++) {
    const t = (y - TRUNK.top) / (TRUNK.base - TRUNK.top);
    const flare = t > 0.78 ? Math.round((t - 0.78) * 22) : 0;
    const sway = Math.round(Math.sin(t * 2.4) * 1.2);
    const x0 = TRUNK.x0 - flare + sway;
    const x1 = TRUNK.x1 + flare + sway;
    for (let x = x0; x <= x1; x++) {
      const u = (x - x0) / Math.max(1, x1 - x0);
      const ridge = (x - x0 + Math.round((y - TRUNK.top) * 0.6)) % 4 === 0;
      let tone = u > 0.8 ? 4 : u > 0.55 ? 3 : u > 0.25 ? 2 : 1;
      if (ridge) tone = Math.max(0, tone - 2);
      if (hash2(x, y, 812) > 0.94) tone = Math.max(0, tone - 1);
      L.px(x, y, BARK[tone]);
    }
  }
  // a hollow, low on the trunk
  L.rect(TRUNK.x0 + 2, TRUNK.base - 13, 2, 3, BARK[0]);
  // the first limbs, forking from the top of the trunk; in summer and autumn mostly hidden by the leaves
  for (const l of LIMBS) {
    const x1 = C.x + Math.sin(l.a) * l.len * 1.2;
    const y1 = TRUNK.top - Math.cos(l.a) * l.len * 0.8;
    limb(L, C.x + l.a * 3, TRUNK.top + 3, x1, y1, l.w + 1, BARK);
  }

  SPOTS.chestnut = {
    x: C.x,
    y: C.y,
    rx: C.rx,
    ry: C.ry,
    d: Math.round(d),
    trunk: [TRUNK.x0, TRUNK.top, TRUNK.x1, TRUNK.base],
    pivot: { x: C.x, y: TRUNK.base },
    drop,
    fallen: nuts,
    burrs: [],
    tips: [],
  };
  hotspot("chestnut", HIT.CHESTNUT, "The chestnut tree", [C.x - C.rx, C.y - C.ry, C.x + C.rx, TRUNK.base + 4], { x: C.x, y: C.y });
}

/** The crown's outline: a broad dome, lumpy, its underside lifted near the trunk so the first forks show. */
function lobes() {
  const r = rng(821);
  const list = [{ x: 0, y: 0.02, rx: 0.8, ry: 0.78 }];
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI + (i / (n - 1)) * Math.PI * 1.06 - 0.03; // round the top, from the left to the right
    list.push({ x: Math.cos(a) * r.range(0.55, 0.66), y: Math.sin(a) * r.range(0.52, 0.64), rx: r.range(0.3, 0.4), ry: r.range(0.3, 0.38) });
  }
  // the lower shoulders, left and right of the trunk
  list.push({ x: -0.62, y: 0.38, rx: 0.36, ry: 0.32 }, { x: 0.6, y: 0.4, rx: 0.38, ry: 0.3 }, { x: -0.25, y: 0.55, rx: 0.3, ry: 0.22 }, { x: 0.28, y: 0.56, rx: 0.3, ry: 0.22 });
  return list;
}

function insideCrown(list, x, y) {
  const gx = (x + 0.5 - C.x) / C.rx;
  const gy = (y + 0.5 - C.y) / C.ry;
  for (const l of list) {
    const ex = (gx - l.x) / l.rx;
    const ey = (gy - l.y) / l.ry;
    if (ex * ex + ey * ey <= 1) return true;
  }
  return false;
}

/** The leafy crown: the dome, then sprays of leaves, each lit on its upper right, then the season's burrs or catkins. */
function leafyCrown(L, ramp, burrs, tips) {
  const list = lobes();
  const r = rng(822);
  // the body: light from the upper right; the underside and the left in shade
  for (let y = BOX.y; y < BOX.y + BOX.h; y++) {
    for (let x = BOX.x; x < BOX.x + BOX.w; x++) {
      if (!insideCrown(list, x, y)) continue;
      const gx = (x + 0.5 - C.x) / C.rx;
      const gy = (y + 0.5 - C.y) / C.ry;
      let v = 0.48 + gx * 0.3 - gy * 0.34 + (tnoise2(x / 7, y / 6, 823) - 0.5) * 0.32;
      v += (bayer(x, y) - 0.5) * 0.08;
      L.px(x, y, ramp[Math.max(0, Math.min(5, Math.floor(v * 6)))]);
    }
  }
  // dark pockets inside, where the eye goes into the crown, and limbs crossing them
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2;
    const q = Math.sqrt(r()) * 0.7;
    const px = C.x + Math.cos(a) * q * C.rx;
    const py = C.y + Math.sin(a) * q * C.ry + 6;
    const s = r.range(3, 6);
    L.ellipse(px, py, s, s * 0.7, (x, y) => (insideCrown(list, x, y) && L.get(x, y) ? ramp[0] : L.get(x, y)));
    if (i % 3 === 0) L.line(px - s, py + 1, px + s * 0.6, py - 1, BARK[1]);
  }
  // sprays of leaves: lumps of long leaves, the lower ones over the upper ones
  const n = Math.round(420 * CS * CS);
  const sprays = [];
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const q = Math.sqrt(r()) * 1.02;
    sprays.push({ x: C.x + Math.cos(a) * q * C.rx, y: C.y + Math.sin(a) * q * C.ry, s: r.range(2.6, 5.2) });
  }
  sprays.sort((a, b) => a.y - b.y);
  for (const p of sprays) {
    if (!insideCrown(list, Math.round(p.x), Math.round(p.y))) continue;
    const gx = (p.x - C.x) / C.rx;
    const gy = (p.y - C.y) / C.ry;
    const base = 0.52 + gx * 0.32 - gy * 0.38 + (hash2(Math.round(p.x), Math.round(p.y), 824) - 0.5) * 0.2;
    const sy = p.s * 0.72;
    for (let y = Math.floor(p.y - sy); y <= Math.ceil(p.y + sy); y++) {
      for (let x = Math.floor(p.x - p.s); x <= Math.ceil(p.x + p.s); x++) {
        const lx = (x + 0.5 - p.x) / p.s;
        const ly = (y + 0.5 - p.y) / sy;
        // a spray is ragged: long leaves poke out of its outline
        const rr = lx * lx + ly * ly - (hash2(x, y, 825) > 0.8 ? 0.35 : 0);
        if (rr > 1) continue;
        const k = -lx + ly * 1.2;
        let v = base + (k < -0.7 ? 0.2 : k < -0.1 ? 0.07 : k > 0.8 ? -0.2 : 0);
        let c = ramp[Math.max(0, Math.min(5, Math.floor(v * 6)))];
        // autumn: clusters of yellowing leaves along the sunny edge of the crown
        if (ramp === LEAVES.autumn && gx * gx + gy * gy > 0.5 && gy - gx < 0.1 && k < 0.2 && hash2(Math.round(p.x), Math.round(p.y), 826) > 0.62) c = mix(c, GOLDEN, k < -0.5 ? 0.7 : 0.45);
        L.px(x, y, c);
      }
    }
    if (gy < 0.1 && gx * gx + gy * gy > 0.5) tips.push([Math.round(p.x), Math.round(p.y - sy)]);
  }
  // trim stray pixels back to the outline, so the silhouette stays clean
  for (let y = BOX.y; y < BOX.y + BOX.h; y++) {
    for (let x = BOX.x; x < BOX.x + BOX.w; x++) {
      if (L.get(x, y) === 0) continue;
      const ok = insideCrown(list, x, y) || (insideCrown(list, x, y + 1) && hash2(x, y, 827) > 0.5);
      if (!ok) L.d[y * L.w + x] = 0;
    }
  }

  if (S.key === "autumn") {
    // the burrs: spiny balls among the outer leaves, some split open on their nuts
    let placed = 0;
    for (let i = 0; i < 400 && placed < 24; i++) {
      const a = r() * Math.PI * 2;
      const q = 0.35 + Math.sqrt(r()) * 0.58;
      const x = Math.round(C.x + Math.cos(a) * q * C.rx);
      const y = Math.round(C.y + Math.sin(a) * q * C.ry * 0.95);
      if (!insideCrown(list, x - 2, y) || !insideCrown(list, x + 2, y) || !insideCrown(list, x, y + 2)) continue;
      if (burrs.some((b) => Math.abs(b.x - x) < 6 && Math.abs(b.y - y) < 5)) continue;
      const open = placed % 6 === 5;
      const lit = (y - C.y) / C.ry - (x - C.x) / C.rx < 0.3;
      drawBurr(L, x, y, open, lit);
      burrs.push({ x, y, open });
      placed++;
    }
  } else {
    // the catkins of July: bunches of cream strands over the sunny upper part of the crown, fanning outwards
    let strands = 0;
    for (let i = 0; i < 300 && strands < 150; i++) {
      const a = r() * Math.PI * 2;
      const q = 0.3 + Math.sqrt(r()) * 0.65;
      const gx = Math.cos(a) * q;
      const gy = Math.sin(a) * q;
      if (gy > 0.3 || gx - gy < -0.7) continue;
      const tx = Math.round(C.x + gx * C.rx);
      const ty = Math.round(C.y + gy * C.ry);
      if (!insideCrown(list, tx, ty) || !insideCrown(list, tx, ty - 4)) continue;
      const out = gx >= 0 ? 1 : -1;
      const lit = gx - gy > 0.1;
      const count = 3 + Math.floor(r() * 3);
      for (let k = 0; k < count; k++) {
        const x0 = tx + Math.round((k - count / 2) * 1.5);
        const y0 = ty + (k & 1);
        const len = 3 + Math.floor(r() * 3);
        for (let j = 0; j < len; j++) L.px(x0 + out * (j >> 1) * (k >= count / 2 ? 1 : 0), y0 - j, CATKIN[lit ? (j === len - 1 ? 2 : 1) : 0]);
        strands++;
      }
    }
  }
}

/** A burr: a ball of spines, olive turning yellow-brown, lit on its upper right; an open one shows its glossy nuts. */
function drawBurr(L, x, y, open, lit) {
  const b = lit ? BURR : [BURR[0], BURR[0], BURR[1], BURR[2]];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const k = dy - dx;
      L.px(x + dx, y + dy, b[k <= -2 ? 3 : k <= 0 ? 2 : k <= 1 ? 1 : 0]);
    }
  }
  // the spines: single olive pixels standing off it
  for (const [dx, dy] of [[0, -2], [-2, 0], [2, 0], [0, 2], [-2, -2], [2, -1]]) if (hash2(x + dx, y + dy, 828) > 0.3) L.px(x + dx, y + dy, SPINE);
  if (open) {
    // split, a glossy nut showing
    L.px(x, y, NUT.body);
    L.px(x + 1, y, NUT.lit);
    L.px(x + 1, y - 1, NUT.shine);
    L.px(x - 1, y + 1, NUT.dark);
  }
}

/** The bare crown: limbs forking into a net of boughs, sprays of one-pixel twigs at their ends; buds or snow on them. */
function bareCrown(L, tips) {
  const r = rng(831);
  const winter = S.snow;
  // limbs grow in a few bending segments and fork at their ends, thinner each time
  const grow = (x, y, a, len, w, depth) => {
    let cx = x;
    let cy = y;
    let ca = a;
    const segs = depth < 2 ? 3 : 2;
    const ramp = depth < 2 ? BARK : [BARK[1], BARK[1], BARK[2], BARK[3], BARK[3]];
    for (let s = 0; s < segs; s++) {
      ca += r.range(-0.18, 0.18) - ca * 0.06;
      const nx = cx + Math.sin(ca) * (len / segs) * 1.2;
      const ny = cy - Math.cos(ca) * (len / segs) * 0.85;
      limb(L, cx, cy, nx, ny, Math.max(1, w - s * 0.5), ramp);
      cx = nx;
      cy = ny;
    }
    if (depth >= 5 || len < 5) {
      tips.push([Math.round(cx), Math.round(cy)]);
      return;
    }
    const forks = depth === 0 ? 3 : depth < 3 && r() < 0.4 ? 3 : 2;
    for (let i = 0; i < forks; i++) {
      const na = ca + (i - (forks - 1) / 2) * (0.62 - depth * 0.04) + r.range(-0.15, 0.15);
      grow(cx, cy, na, len * r.range(0.62, 0.76), Math.max(1, w - 1), depth + 1);
    }
  };
  for (const [a, len, w] of [[-0.85, 25 * CS, 4], [-0.05, 26 * CS, 4], [0.8, 25 * CS, 4]]) grow(C.x + a * 3, TRUNK.top + 2, a, len, w, 0);
  // the finest twigs: short one-pixel sprays forking from every tip, out and up, so the crown ends in a lace
  const list = lobes();
  const scaffold = tips.slice();
  const twig = (x, y, a, len, depth) => {
    let cx = x;
    let cy = y;
    for (let k = 0; k < len; k++) {
      a += r.range(-0.25, 0.25) - a * 0.05;
      cx += Math.sin(a);
      cy -= Math.cos(a) * 0.9;
      const px = Math.round(cx);
      const py = Math.round(cy);
      if (!insideCrown(list, px, py) && hash2(px, py, 839) > 0.4) return;
      if (L.get(px, py) === 0) L.px(px, py, k < len / 2 ? BARK[3] : BARK[4]);
    }
    if (depth >= 1) {
      tips.push([Math.round(cx), Math.round(cy)]);
      return;
    }
    for (const da of [-0.45, 0.45]) if (r() < 0.8) twig(cx, cy, a + da, Math.max(2, Math.round(len * 0.6)), depth + 1);
  };
  for (const [tx, ty] of scaffold) {
    if (hash2(tx, ty, 841) > 0.45) continue; // sprays from some of the tips only, so the lace stays open
    const out = Math.atan2(tx - C.x, (C.y - ty) * 1.4); // away from the crown's middle
    const n = r() < 0.5 ? 1 : 2;
    for (let i = 0; i < n; i++) twig(tx, ty, out + (i - (n - 1) / 2) * 0.5 + r.range(-0.2, 0.2), r.int(3, 6), 0);
  }
  // trim twigs that ran outside the outline
  for (let y = BOX.y; y < BOX.y + BOX.h; y++) for (let x = BOX.x; x < BOX.x + BOX.w; x++) if (L.get(x, y) && !insideCrown(list, x, y) && y < TRUNK.top && hash2(x, y, 840) > 0.15) L.d[y * L.w + x] = 0;
  // and the specks left floating on their own
  for (let y = BOX.y; y < TRUNK.top; y++) {
    for (let x = BOX.x; x < BOX.x + BOX.w; x++) {
      if (!L.get(x, y)) continue;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && L.get(x + dx, y + dy)) n++;
      if (n === 0) L.d[y * L.w + x] = 0;
    }
  }

  if (S.key === "spring") {
    // buds breaking at the twigs' ends: a haze of fresh green on a fifth of the crown
    for (const [x, y] of tips) {
      if (hash2(x, y, 834) < 0.8) L.px(x, y - 1, BUD[hash2(x, y, 835) > 0.5 ? 1 : 0]);
      if (hash2(x, y, 836) < 0.45) L.px(x + 1, y, BUD[0]);
    }
    // and along the fine twigs, where the light falls
    for (let y = BOX.y; y < TRUNK.top - 14; y++) {
      for (let x = BOX.x; x < BOX.x + BOX.w; x++) {
        const c = L.get(x, y);
        if ((c === BARK[4] || c === BARK[3]) && !L.get(x, y - 1) && hash2(x, y, 842) < 0.3) L.px(x, y - 1, BUD[hash2(x, y, 843) > 0.6 ? 1 : 0]);
      }
    }
  }
  if (winter) {
    // snow along the tops of the boughs: wherever a branch runs more across than up, a white pixel lies on it
    const bark = new Set([...BARK]);
    for (let y = BOX.y + 1; y < Math.min(BOX.y + BOX.h, TRUNK.top + 4); y++) {
      for (let x = BOX.x + 1; x < BOX.x + BOX.w - 1; x++) {
        const c = L.get(x, y);
        if (!bark.has(c) || L.get(x, y - 1)) continue;
        const across = bark.has(L.get(x - 1, y)) || bark.has(L.get(x + 1, y));
        if (across || hash2(x, y, 837) > 0.75) L.px(x, y - 1, hash2(x, y, 838) > 0.25 ? P.snow[4] : P.snow[3]);
      }
    }
    const lr = rng(838);
    for (let i = 0; i < 14; i++) {
      const [tx, ty] = tips[Math.floor(lr() * tips.length)] || [C.x, C.y];
      L.px(tx, ty + 1, CLINGING[i % 2]);
    }
  }
}

/** Paint the crown into a sprite, and mark its pixels in the land's hit plane as the chestnut's. */
export function chestnutCrown(land) {
  const L = crown.L.crop(BOX.x, BOX.y, BOX.w, BOX.h);
  const g = land.g;
  for (let y = 0; y < BOX.h; y++) {
    for (let x = 0; x < BOX.w; x++) {
      if (L.d[y * BOX.w + x] >>> 24 === 0) continue;
      const i = (BOX.y + y) * land.w + BOX.x + x;
      g.hit[i] = HIT.CHESTNUT;
      g.obj[i] = 0;
    }
  }
  if (SPOTS.chestnut) {
    SPOTS.chestnut.burrs = crown.burrs;
    SPOTS.chestnut.tips = crown.tips;
    SPOTS.chestnut.box = [BOX.x, BOX.y, BOX.x + BOX.w, BOX.y + BOX.h];
  }
  crown = null;
  return { L, x: BOX.x, y: BOX.y };
}

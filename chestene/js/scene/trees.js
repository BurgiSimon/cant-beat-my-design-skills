import { P, hex, hexes, mix, shade } from "./color.js";
import { FLAG } from "./layer.js";
import { bayer, hash2, rng } from "./noise.js";
import { S, hazeAt } from "./season.js";

// Trees, in every season. The Gäu's Hochstamm orchards (apple, pear, cherry, plum and walnut on tall clear trunks),
// the big field trees, the planes round the chapel, and the spruces and thujas of the gardens. A leafy crown is a few
// clumps lit on their upper right (the afternoon sun is on the right); the season decides its colour, its blossom or
// fruit, or takes the leaves away and shows the branches, with snow along their tops in winter.

const BARK = hexes(["#2f2620", "#4a3c32", "#5e4e42", "#7a6858"]);
const TWIG = hex("#6e625a");
const TWIG_LIT = hex("#8a7c70");

// Seasonal looks for each kind of tree that is not simply green.
const BLOSSOM = {
  cherry: hexes(["#c9c0bc", "#e2dbd6", "#f2eee8", "#f7f4ee", "#ffffff"]),
  apple: hexes(["#b98e96", "#d6aeb6", "#e8c8ce", "#f2d8dc", "#fbeef0"]),
  pear: hexes(["#c4c2b8", "#dddbd0", "#ecebe2", "#f6f5ee", "#ffffff"]),
  plum: hexes(["#c8c4bc", "#e0dcd4", "#efece6", "#f8f6f2", "#ffffff"]),
};
const AUTUMN = {
  cherry: hexes(["#6a2e1c", "#8e3e22", "#b8562a", "#d07a36", "#e0a048", "#ecc068"]),
  walnut: hexes(["#4e4626", "#6a5e2c", "#8a7a34", "#a8963e", "#c4ae4c", "#d8c466"]),
  plane: hexes(["#2e3e22", "#40542a", "#566a32", "#74783a", "#9a8a44", "#bea458"]),
  horse: hexes(["#4a3220", "#6a4428", "#8a5a30", "#a8723a", "#c08a46", "#d4a458"]),
};

/** The colour ramp (six tones, dark to light) a crown wears this season, and what it carries on top. */
function look(species, seed) {
  const s = S.key;
  if (s === "winter") return { bare: true };
  if (s === "spring") {
    if (species === "walnut" || species === "chestnut") return { bare: true, buds: hex("#9a8a5a") };
    if (species === "horse") return { ramp: hexes(["#2e4e24", "#3e6a2e", "#568a38", "#74a846", "#94c25a", "#b4d676"]), flecks: hex("#f4efe4"), k: 0.08 };
    if (BLOSSOM[species]) return { ramp: BLOSSOM[species], flecks: S.leaf[3], k: species === "apple" ? 0.22 : 0.1, bloom: true };
    return { ramp: S.leaf };
  }
  if (s === "summer") {
    if (species === "walnut") return { ramp: hexes(["#2c4422", "#3a5a2a", "#4c7232", "#62883c", "#7c9e48", "#98b65a"]) };
    return { ramp: S.leaf };
  }
  // autumn
  if (AUTUMN[species]) return { ramp: AUTUMN[species], edge: species === "plane" ? null : null };
  if (species === "apple") return { ramp: S.leaf, fruit: [hex("#c63a2a"), hex("#e0b030"), hex("#d24a2a")], k: 0.07, yellow: hex("#b8b040") };
  if (species === "pear") return { ramp: S.leaf, fruit: [hex("#c8b440"), hex("#a89a3a")], k: 0.03, yellow: hex("#c0a83e") };
  if (species === "plum") return { ramp: S.leaf, fruit: [hex("#5a3a6a")], k: 0.04, yellow: hex("#b8a43e") };
  return { ramp: S.leaf, yellow: seed % 3 === 0 ? hex("#b0a83e") : null };
}

/** A crown's shape for each kind: how wide it is against how tall, and how many clumps make it. */
const SHAPE = {
  apple: { w: 1.15, h: 0.85, clumps: 6 },
  pear: { w: 0.8, h: 1.15, clumps: 6 },
  cherry: { w: 1, h: 1, clumps: 6 },
  plum: { w: 0.9, h: 0.85, clumps: 5 },
  walnut: { w: 1.25, h: 0.95, clumps: 7 },
  plane: { w: 1.1, h: 1.05, clumps: 7 },
  horse: { w: 1.05, h: 1.1, clumps: 7 },
  field: { w: 1.05, h: 1, clumps: 6 },
  poplar: { w: 0.45, h: 1.9, clumps: 5 },
};

const SPRUCE = hexes(["#16261c", "#1f3426", "#2a4430", "#38563c", "#4a6a48"]);
const THUJA = hexes(["#1e301c", "#2a4226", "#3a5630", "#4c6a3a", "#5e7c44"]);

/**
 * A tree standing on (x, base): a trunk `trunk` pixels tall and a crown of radius r over it. Hochstamm orchard trees
 * have a long clear trunk; field trees a shorter one. Returns where its crown is, for the marks.
 */
export function tree(L, x, base, r, opts = {}) {
  const { species = "apple", seed = 1, d = 600, trunk = Math.max(1, Math.round(r * 0.75)), haze = hazeAt(d) } = opts;
  const z = (c) => (haze > 0 ? mix(c, S.haze, haze) : c);
  const shape = SHAPE[species] || SHAPE.field;
  const rx = r * shape.w;
  const ry = r * shape.h;
  const cx = x;
  const cy = base - trunk - ry * 0.85;
  const lk = look(species, seed);

  // a pool of shade on the ground, falling away from the drone and a little to the right
  if (opts.shadow !== false && r >= 3) {
    const sh = opts.shadowOn;
    if (sh) L.ellipse(x + r * 0.5, base - 0.5, rx * 0.9, Math.max(1, r * 0.22), (px, py) => (bayer(px, py) < 0.8 ? sh(px, py) : L.get(px, py)));
  }

  if (species === "spruce" || species === "thuja") return conifer(L, x, base, r, species, z, seed);

  // the trunk: lit on its right
  const tw = r >= 7 ? 2 : 1;
  const prev = L.stamp({ flags: 0 });
  L.rect(Math.round(cx) - (tw > 1 ? 1 : 0), Math.round(base - trunk - (lk.bare ? 0 : 1)), tw, trunk + (lk.bare ? 0 : 1), z(BARK[1]));
  if (tw > 1) L.vline(Math.round(cx), Math.round(base - trunk), base - 1, z(BARK[2]));
  L.restore(prev);

  if (lk.bare) {
    bareCrown(L, cx, base - trunk, rx, ry, { seed, z, buds: lk.buds, snow: S.snow, mistletoe: species === "apple" && seed % 4 === 0 });
    return { x: cx, y: cy, rx, ry };
  }
  if (r < 2.5) {
    tinyCrown(L, cx, cy, r, lk.ramp, z, seed);
    return { x: cx, y: cy, rx, ry };
  }
  leafyCrown(L, cx, cy, rx, ry, { ...lk, seed, z, clumps: shape.clumps });
  return { x: cx, y: cy, rx, ry };
}

/** A crown of a few pixels, for trees far off. */
function tinyCrown(L, cx, cy, r, ramp, z, seed) {
  const prev = L.stamp({ flags: FLAG.LEAF });
  const x = Math.round(cx);
  const y = Math.round(cy);
  L.px(x, y, z(ramp[3]));
  L.px(x + 1, y, z(ramp[3]));
  L.px(x, y - 1, z(ramp[4]));
  L.px(x - 1, y, z(ramp[1]));
  if (r >= 1.8) {
    L.px(x + 1, y - 1, z(ramp[4]));
    L.px(x, y + 1, z(ramp[1]));
    L.px(x + 1, y + 1, z(ramp[2]));
    L.px(x - 1, y - 1, z(ramp[2]));
  }
  L.restore(prev);
}

/**
 * A leafy crown made of clumps. Each clump is lit on its upper right; the crown as a whole is lit on its upper right
 * (the sun is low on the right) and darkens to its lower left. Blossom, fruit and yellowing leaves come last.
 */
export function leafyCrown(L, cx, cy, rx, ry, o) {
  const r = rng(o.seed * 131 + 7);
  const ramp = o.ramp;
  const z = o.z || ((c) => c);
  const n = rx < 4.5 ? 3 : o.clumps || 6; // a small crown far off needs fewer clumps
  const big = rx >= 8; // near trees: smoother clumps, then sprays of leaves over them
  const clumps = [{ x: 0, y: 0.05, s: 0.78 }];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r.range(-0.3, 0.3);
    const dist = r.range(0.4, 0.58);
    clumps.push({ x: Math.cos(a) * dist, y: Math.sin(a) * dist * 0.9, s: r.range(0.46, 0.6) });
  }
  // back to front: upper clumps first, so the lower ones overlap them
  clumps.sort((a, b) => a.y - b.y);
  const prev = L.stamp({ flags: FLAG.LEAF });
  const hz = ramp.map(z); // the ramp in the haze, once for the whole crown
  for (const c of clumps) {
    const bx = cx + c.x * rx;
    const by = cy + c.y * ry;
    const brx = rx * c.s;
    const bry = ry * c.s * 0.92;
    L.ellipse(bx, by, brx, bry, (x, y) => {
      const lx = (x + 0.5 - bx) / brx;
      const ly = (y + 0.5 - by) / bry;
      const gx = (x + 0.5 - cx) / rx;
      const gy = (y + 0.5 - cy) / ry;
      let v = 0.5 + lx * 0.32 - ly * 0.38 + gx * 0.28 - gy * 0.26;
      v += big ? (hash2(x >> 1, y >> 1, o.seed) - 0.5) * 0.12 + (bayer(x, y) - 0.5) * 0.12 : (hash2(x, y, o.seed) - 0.5) * 0.28 + (bayer(x, y) - 0.5) * 0.2;
      const i = Math.max(0, Math.min(ramp.length - 1, Math.floor(v * ramp.length)));
      // yellowing at the edges of the crown in autumn
      if (o.yellow && gx * gx + gy * gy > 0.6 && hash2(x, y, o.seed + 3) > 0.62) return z(mix(ramp[i], o.yellow, 0.55));
      return hz[i];
    });
  }
  // near trees: sprays of leaves, each lit on its upper right, the lower ones over the upper ones
  if (big) {
    const inside = (x, y) =>
      clumps.some((c) => {
        const ex = (x + 0.5 - cx - c.x * rx) / (rx * c.s);
        const ey = (y + 0.5 - cy - c.y * ry) / (ry * c.s * 0.92);
        return ex * ex + ey * ey <= 1;
      });
    sprays(L, cx, cy, rx, ry, ramp, z, r, { ...o, inside });
  }
  // flecks: blossom between the leaves, or new leaves between the blossom, fruit, flowering candles
  const area = Math.PI * rx * ry;
  if (o.flecks || o.fruit) {
    const count = Math.round(area * (o.k || 0.06));
    for (let i = 0; i < count; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 0.88;
      const x = Math.round(cx + Math.cos(a) * d * rx);
      const y = Math.round(cy + Math.sin(a) * d * ry);
      if (L.get(x, y) === 0) continue;
      const col = o.fruit ? o.fruit[i % o.fruit.length] : o.flecks;
      L.px(x, y, z(col));
    }
  }
  L.restore(prev);
}

/**
 * Sprays of leaves over a near crown: small lumps, each a tone lighter on its upper right and a tone darker on its
 * lower left than the crown's light at that place, so the crown reads as foliage rather than as a smooth ball.
 */
export function sprays(L, cx, cy, rx, ry, ramp, z, r, o = {}) {
  const n = Math.round((Math.PI * rx * ry) / (o.density || 9));
  const list = [];
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.92;
    list.push({ x: cx + Math.cos(a) * d * rx, y: cy + Math.sin(a) * d * ry, s: r.range(1.6, o.spray || 3.2) });
  }
  list.sort((a, b) => a.y - b.y);
  for (const p of list) {
    const gx = (p.x - cx) / rx;
    const gy = (p.y - cy) / ry;
    const base = 0.52 + gx * 0.32 - gy * 0.38 + (hash2(Math.round(p.x), Math.round(p.y), o.seed || 1) - 0.5) * 0.16;
    const sy = p.s * 0.8;
    let col = null;
    for (let y = Math.floor(p.y - sy); y <= Math.ceil(p.y + sy); y++) {
      for (let x = Math.floor(p.x - p.s); x <= Math.ceil(p.x + p.s); x++) {
        const lx = (x + 0.5 - p.x) / p.s;
        const ly = (y + 0.5 - p.y) / sy;
        if (lx * lx + ly * ly > 1 || !o.inside(x, y)) continue;
        const v = base + (ly - lx < -0.6 ? 0.18 : ly - lx > 0.7 ? -0.2 : 0);
        col = ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(v * ramp.length)))];
        if (o.yellow && gx * gx + gy * gy > 0.55 && hash2(Math.round(p.x), Math.round(p.y), 9) > 0.6) col = mix(col, o.yellow, 0.5);
        L.px(x, y, z(col));
      }
    }
  }
}

/** Bare branches: a few limbs fanning up from the trunk, each forking into finer twigs. */
export function bareCrown(L, cx, top, rx, ry, o) {
  const r = rng(o.seed * 977 + 3);
  const z = o.z || ((c) => c);
  const ink = z(BARK[1]);
  const lit = z(BARK[3]);
  const twig = z(TWIG);
  const twigLit = z(TWIG_LIT);
  const tips = [];
  const prev = L.stamp({ flags: FLAG.LEAF });
  const limb = (x, y, a, len, w, depth) => {
    const x1 = x + Math.cos(a) * len * rx;
    const y1 = y - Math.sin(a) * len * ry * 1.1;
    const col = depth === 0 ? ink : depth === 1 ? z(BARK[2]) : depth === 2 ? twig : twigLit;
    L.line(x, y, x1, y1, col);
    if (w > 1) L.line(x + 1, y, x1 + 1, y1, depth === 0 ? lit : z(BARK[2]));
    if (depth >= 3 || len < 0.12) {
      tips.push([Math.round(x1), Math.round(y1)]);
      return;
    }
    const forks = depth === 0 ? 2 : r() < 0.6 ? 2 : 3;
    for (let i = 0; i < forks; i++) {
      const spread = 0.42 + depth * 0.1;
      const na = a + (i - (forks - 1) / 2) * spread + r.range(-0.2, 0.2);
      limb(x1, y1, na, len * r.range(0.55, 0.72), w > 1 ? w - 1 : 1, depth + 1);
    }
  };
  const limbs = rx > 6 ? 4 : 3;
  for (let i = 0; i < limbs; i++) {
    const a = Math.PI / 2 + (i - (limbs - 1) / 2) * 0.55 + r.range(-0.12, 0.12);
    limb(cx, top + 1, a, r.range(0.48, 0.62), rx > 9 ? 2 : 1, 0);
  }
  // snow along the tops of the branches, and here and there a ball of mistletoe
  if (o.snow) {
    for (const [x, y] of tips) if (r() < 0.5) L.px(x, y - 1, z(P.snow[4]));
    for (let y = Math.round(top - ry * 2.2); y < top; y++) {
      for (let x = Math.round(cx - rx * 1.2); x <= cx + rx * 1.2; x++) {
        const c = L.get(x, y);
        const above = L.get(x, y - 1);
        if ((c === ink || c === lit || c === z(BARK[2])) && above !== ink && hash2(x, y, 5) > 0.35) L.px(x, y - 1, z(P.snow[4]));
      }
    }
  }
  if (o.mistletoe) {
    const [mx, my] = tips[Math.floor(tips.length / 3)] || [cx, top - ry];
    L.rect(mx - 1, my + 1, 2, 2, z(hex("#4e6a3a")));
  }
  if (o.buds) for (const [x, y] of tips) if (r() < 0.4) L.px(x, y, z(o.buds));
  L.restore(prev);
  return tips;
}

/**
 * A spruce (a tall dark cone in tiers, lit on its right) or a thuja (a narrow green column), from the gardens; snow on
 * the tiers in winter.
 */
function conifer(L, x, base, r, species, z, seed) {
  const spruce = species === "spruce";
  const ramp = spruce ? SPRUCE : THUJA;
  const h = Math.max(3, Math.round(r * (spruce ? 4.2 : 3.4)));
  const cx = Math.round(x);
  const prev = L.stamp({ flags: FLAG.LEAF });
  if (spruce) L.vline(cx, base - 1, base - 1, z(BARK[1]));
  for (let k = 0; k < h; k++) {
    const y = base - 1 - (spruce ? 1 : 0) - k;
    const t = k / h;
    // a spruce widens in tiers towards its foot; a thuja is a rounded column
    let hw = spruce ? (1 - t) * r * 1.05 * (0.82 + 0.18 * (((k + seed) % 3) / 2)) : r * 0.62 * Math.sqrt(Math.max(0, 1 - Math.pow(t * 2 - 1, 4))) * (0.8 + 0.35 * hash2(k, seed, 7)); // a thuja's outline a little ragged
    hw = Math.max(0.5, hw);
    const x0 = Math.round(cx - hw);
    const x1 = Math.round(cx + hw);
    for (let xx = x0; xx <= x1; xx++) {
      const side = (xx + 0.5 - cx) / Math.max(0.5, hw); // -1 left, 1 right
      let tone = side > 0.35 ? 3 : side > -0.2 ? 2 : 1;
      if (spruce && (k + seed) % 3 === 0) tone = Math.max(0, tone - 1); // the shade under each tier
      if (hash2(xx, y, seed) > 0.9) tone = Math.max(0, tone - 1);
      if (t > 0.85 && side > -0.2) tone = Math.min(4, tone + 1);
      let c = ramp[tone];
      if (S.snow && spruce && (k + seed) % 3 === 1 && hash2(xx, y, seed + 1) > 0.35) c = side > 0 ? P.snow[4] : P.snow[2];
      L.px(xx, y, z(c));
    }
  }
  L.restore(prev);
  return { x: cx, y: base - h / 2, rx: r, ry: h / 2 };
}

export { BARK, look };

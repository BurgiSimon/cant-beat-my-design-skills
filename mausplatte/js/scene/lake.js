// The Matterhorn from the shore of the Stellisee (2537 m), on a July morning between 04:08 and 05:57. The mountain is
// the hero's: same map, same rays, same light, another place to stand. LakeWorld paints and lights it, in the worker or
// in Node; the lake's two shores are painted by rule, for the map knows no stones. Night is what moves: the stars, the
// lamps on the Hörnli ridge, and the water, which is the picture above it upside down, darker, greener and never still.

import { Land } from "./data.js";
import { Camera, LAKE } from "./camera.js";
import { GBuf, NORMALS, packN } from "./gbuf.js";
import { paintGround } from "./ground.js";
import { Relight } from "./relight.js";
import { ShadowGrid } from "./shadow.js";
import { albedo, M } from "./materials.js";
import { lightAt } from "./light.js";
import { sunAt } from "./sun.js";
import { RIDGE } from "./lines.js";
import { BAYER, hash, vnoise, fbm, rng, clamp, lerp, smooth } from "./noise.js";

export const SHORE = 0xff30130c; // #0c1330, the footer's own colour: the near shore is made of it
const D = Math.PI / 180;
const KNOTS = [200, 600, 1100, 1700, 2600, 4000, 5600, 8000, 9400, 20000];

/** How a picture of W × H is divided: water from row `wl` on, the summit (11.8 km away) at (xc, top). */
export const plan = (W, H, tall) => {
  const wl = Math.round(H * (tall ? 0.57 : 0.58)), top = Math.round(H * (tall ? 0.13 : 0.085)), fv = (wl - top) * 8.5;
  return { W, H, tall, wl, top, xc: Math.round(W * (tall ? 0.53 : 0.59)), fv, fh: fv * 0.9, yh: top + 0.1629 * fv };
};

// The panorama painters' lens once more: what lies between the lake and the mountain is pressed flat.
const lens = ({ wl, xc, fv, fh, yh }) => {
  const melt = (a, b) => KNOTS.map((d) => lerp(a, b, smooth(Math.log(900), Math.log(9000), Math.log(d))));
  return new Camera({ ...LAKE, h: 2541, xc, knots: KNOTS, fh: melt(fh * 0.8, fh), fv: melt(fv * 0.42, fv), yh: melt(wl, yh) });
};

// ── the light ──────────────────────────────────────────────────────────────────────────────────────────────────────

const rgb = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => (Array.isArray(v) ? mix(v, b[i], t) : lerp(v, b[i], t)));
const pack = (c) => (0xff000000 | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
const lin = (v) => (v / 255) ** 2.2, out8 = (v) => 255 * clamp(v) ** 0.4545;

// The sky away from the sun, by how high the sun stands: [degrees above the horizon, colour] from the bottom up. Before
// sunrise the earth's own shadow lies on this horizon, steel blue, with the first rose above it; as the sun comes up
// behind the lake, the shadow goes down behind the mountain.
const DUSK = [
  [-14.5, [0, "#1c2749"], [3, "#192344"], [7, "#121a38"], [12, "#0b112a"], [20, "#070b1e"]],
  [-10.5, [0, "#24335c"], [3, "#22305a"], [7, "#1a264e"], [12, "#121b3d"], [20, "#0c1430"]],
  [-7, [0, "#31416d"], [3.5, "#364675"], [7.5, "#394278"], [12, "#273568"], [20, "#1a2854"]],
  [-5, [0, "#43557f"], [3.8, "#53628f"], [7.6, "#76699a"], [12, "#515a92"], [20, "#2a3f78"]],
  [-3.4, [0, "#53668f"], [3.2, "#6b739e"], [6.2, "#a580a6"], [10.5, "#8480b2"], [20, "#3a5592"]],
  [-1.8, [0, "#6b7ca3"], [2.4, "#8586ad"], [5, "#cf96ac"], [9.5, "#a896c2"], [20, "#4a6cab"]],
  [0.2, [0, "#8c98ba"], [1.8, "#ab9fbb"], [4.2, "#e8aeb0"], [9, "#c0aacb"], [20, "#5b80bc"]],
].map(([el, ...s]) => [el, s.map(([deg, c]) => [deg, rgb(c)])]);

/** The light over the lake at a minute after midnight. */
export const lakeLight = (min) => {
  const sun = sunAt("summer", min), L = lightAt(sun, { view: 249.4 }), el = sun.el;
  let i = 0;
  while (i < DUSK.length - 2 && el > DUSK[i + 1][0]) i++;
  const [a, s] = DUSK[i], [b, q] = DUSK[i + 1];
  L.sky = mix(s, q, clamp((el - a) / (b - a)));
  // the high cloud has the first light long before the ground
  L.veil = mix(mix([30, 38, 72], [150, 118, 160], smooth(-10, -4.6, el)), [255, 196, 176], smooth(-5, -0.5, el));
  L.haze = mix(L.sky[0][1], L.sky[1][1], 0.5).map((v) => v * 0.94);
  // the moon goes out slowly while the sky behind the lake begins to shine
  L.moon = smooth(-6.4, -11, el);
  if (L.moon > 0) (L.sun = [0.064, 0.09, 0.172].map((v) => v * L.moon)), (L.az = 128), (L.el = 38);
  L.dawn = { az: sun.az + 26, el, k: 0.44 * smooth(-13, -5, el) }; // a little to the left of the truth, so that the ridge stays an edge
  L.min = min;
  return L;
};

/** The hero's light, but the sky's share comes from where the sun will rise, long before it does. */
class Dawn extends Relight {
  light(L) {
    super.light(L);
    const gx = Math.sin(L.dawn.az * D) * L.dawn.k, gy = Math.cos(L.dawn.az * D) * L.dawn.k;
    // the first sun on the summit at 05:45, on the Solvay hut at 05:57: the peaks that hide it before stand off the map
    if (!L.moon) this.floor = Math.max(this.floor, 4478 - (L.min - 345) * 39.6);
    for (let i = 0; i < this.ambN.length; i++) this.ambN[i] = 0.47 + 0.35 * NORMALS[i * 3 + 2] + gx * NORMALS[i * 3] + gy * NORMALS[i * 3 + 1];
  }
}

// ── the picture ────────────────────────────────────────────────────────────────────────────────────────────────────

// What the near shore is painted with: its colour before any light falls on it, and how much of the light it gets.
const STUFF = [null, null, ["#4b5a4a", 0.62], ["#64744e", 0.85], ["#98a266", 1.1], ["#454850", 0.62], ["#64686f", 0.95], ["#8d8f90", 1.3], ["#bdbbb4", 1.55], ["#56665f", 0.6], ["#c9d6d8", 0.8], ["#3b4a50", 0.42], ["#6c7850", 0.95]];
const TURF = 1, BLADE = 2, GREEN = 3, TIP = 4, STONE = 5, WET = 9, GLINT = 10, DEEP = 11, BANK = 12;

export class LakeWorld {
  constructor(map, P) {
    Object.assign(this, { map, P, land: new Land(map), cam: lens(P) });
    this.G = new GBuf(P.W, P.wl);
  }

  paint() {
    const { G, cam, land, map } = this, alb = albedo("summer");
    [0.2, 0.25, 0.165].forEach((v, i) => (alb[M.alp * 3 + i] = v)); // up here the grass is short and grey
    paintGround(G, cam, land, "summer");
    this.bank();
    this.route = this.ridge();
    this.fore();
    this.clouds();
    this.R = new Dawn(G, alb, new ShadowGrid(map.far), null);
    return this;
  }

  /** The far shore: a low bank of turf with stones in it, and its darkest line where it meets the water. */
  bank() {
    const { G, P: { W, wl } } = this, up = packN(-0.35, -0.13, 1), e = LAKE.e - 280, n = LAKE.n - 105;
    for (let x = 0; x < W; x++) {
      const u = x / W, h = 2 + 5 * vnoise(x / 70, 3, 7) + 2.4 * vnoise(x / 13, 5, 7) + 5 * smooth(0.72, 1, u) + 3 * smooth(0.25, 0, u);
      for (let j = 0; j < h; j++) {
        const t = j < 1 ? -9 : (vnoise(x / 6, j / 2, 9) - 0.6) * 9 - (h - j < 1.2 ? 0 : 3);
        G.put(x, wl - 1 - j, vnoise(x / 9, j / 3, 12) > 0.66 ? M.scree : M.alp, up, Math.round(t), 260, e, n, 2539);
      }
    }
    const r = rng(77);
    for (let k = 0; k < W / 11; k++) {
      const x = (r() * W) | 0, w = 2 + ((r() * r() * 9) | 0), h = 1 + ((w * (0.35 + 0.3 * r())) | 0), y = wl - 1 - ((r() * r() * 5) | 0);
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w - (j === h - 1 && w > 2 ? 2 : 0); i++) G.put(x + i + (j === h - 1 && w > 2 ? 1 : 0), y - j, j === h - 1 ? M.rockPale : M.scree, up, j === h - 1 ? 4 : j ? -2 : -8, 255, e, n, 2539);
    }
  }

  /** Thin high cloud, a few long streaks. */
  clouds() {
    const { W, wl, yh, fv } = this.P, C = (this.C = new Float32Array(W * wl));
    for (let y = 0; y < wl; y++) {
      const deg = Math.atan((yh - y) / fv) / D, f = smooth(3, 5.6, deg) * smooth(10.5, 7.6, deg);
      if (f > 0) for (let x = 0; x < W; x++) C[y * W + x] = clamp((fbm((x + y * 2.4) / 120, y / 7.5, 41, 4) - 0.68 + 0.17 * f) * 5.5) * f * (1 - 0.7 * smooth(90, 30, Math.abs(x - this.P.xc)));
    }
  }

  /** The near shore, painted once as a sheet of STUFF numbers from the water's edge down. */
  fore() {
    const { W, H, wl, tall } = this.P, F = H - wl, S = (this.S = new Uint8Array(W * F)), r = rng(1865);
    const set = (x, y, v) => x >= 0 && y >= 0 && x < W && y < F && (S[(y | 0) * W + (x | 0)] = v);
    const edge = (x) => {
      const u = x / W;
      return F - (5 + F * (tall ? 0.13 : 0.2) * smooth(0.42, 0.02, u) + F * 0.3 * smooth(0.66, 1, u) + 6 * vnoise(x / 34, 1, 21) + 2 * vnoise(x / 8, 2, 21));
    };
    // a boulder: a broken line for its back, another for the edge between its top and its front, and cracks in the front
    const stone = (cx, cy, w, h, seed) => {
      const q = rng(seed * 7919), n = 6, back = [], brow = [];
      for (let i = 0; i <= n; i++) {
        const u = i / n, m = Math.sin(Math.PI * clamp(u * 0.94 + 0.03)) ** 0.7;
        back.push(h * m * (0.72 + 0.34 * q()));
        brow.push(back[i] * (0.36 + 0.4 * q()) * (i % n ? 1 : 0.3));
      }
      const at = (a, x) => { const u = clamp((x + w) / (2 * w)) * n, i = Math.min(n - 1, u | 0); return a[i] + (a[i + 1] - a[i]) * (u - i); };
      const c1 = (q() - 0.6) * w, c2 = c1 + w * (0.45 + 0.3 * q()), l1 = (q() - 0.5) * 1.2, l2 = (q() - 0.3) * 1.2;
      for (let x = -w; x <= w; x++) {
        const top = Math.round(at(back, x)), mid = at(brow, x), X = cx + x;
        for (let y = 0; y < top; y++) {
          const g = (BAYER[(((cy - y) & 3) << 2) | (X & 3)] - 0.5) * 0.7, grain = (vnoise(X / 5, (cy - y) / 2.4, seed) - 0.5) * 1.5;
          const side = x < c1 + l1 * y ? 1.15 : x < c2 + l2 * y ? 0.5 : -0.05;
          let v = y > mid ? 2.35 + (y > top - 2 ? 0.7 : 0) + grain * 0.7 : side + grain * 0.6 + y / h * 0.5;
          if (y < 2) v -= 1;
          set(X, cy - 1 - y, STONE + clamp(Math.floor(v + g + 0.5), 0, 3));
        }
        // it stands on its own dark reflection
        for (let y = 0; y < top * 0.72; y++) if (!(y % 4 === 3 && hash(x >> 3, y, seed) > 0.4) && S[Math.min(F - 1, cy + y) * W + X] < STONE) set(X, cy + y, y > mid * 0.75 ? WET : DEEP);
        if (hash(x >> 2, seed, 6) > 0.72) set(X, cy, GLINT);
      }
      for (let x = 1; x < 6; x++) if (hash(x, seed, 7) > 0.4) set(cx - w - x, cy, GLINT), set(cx + w + x + 1, cy, GLINT);
    };
    const big = clamp(H / 270, 0.8, 1.4), at = tall
      ? [[0.1, 0.5, 15, 11], [0.27, 0.61, 8, 5], [0.02, 0.66, 11, 9], [0.985, 0.36, 9, 6], [0.88, 0.5, 21, 14], [0.7, 0.66, 7, 4], [0.76, 0.6, 5, 3]]
      : [[0.075, 0.46, 24, 17], [0.128, 0.56, 14, 9], [0.172, 0.62, 7, 5], [0.015, 0.58, 17, 13], [0.235, 0.71, 11, 6], [0.965, 0.3, 14, 9], [0.885, 0.46, 30, 20], [0.83, 0.55, 15, 9], [0.785, 0.6, 6, 4], [0.755, 0.52, 4, 2]];
    at.sort((a, b) => a[1] - b[1]).forEach(([u, v, w, h], i) => stone(Math.round(u * W), Math.round(v * F), Math.round(w * big), Math.round(h * big), 30 + i * 9));
    // small points of land push out from the far shore
    for (let x = 0; x < W; x++) {
      const b = Math.max(0, (vnoise(x / 44, 9, 31) - 0.45) * 7 + (vnoise(x / 7, 9, 32) - 0.5) * 1.4);
      for (let y = 0; y < b; y++) set(x, y, y > b - 1.2 ? WET : BANK);
      if (hash(x >> 2, 8, 33) > 0.5) set(x, Math.ceil(b), GLINT);
    }
    // the turf, its blades, and between them the cotton grass
    for (let x = 0; x < W; x++) {
      const y0 = edge(x) | 0;
      for (let y = Math.max(0, y0); y < F; y++) set(x, y, TURF);
    }
    const blade = (x0, y0, h, lean, dim) => {
      for (let j = 0; j < h; j++) set(Math.floor(x0 + lean * j * (j / h)), y0 - j, dim ? (j > h * 0.5 ? BLADE : TURF) : j > h - 1.6 && h > 6 ? TIP : j > h * 0.45 ? GREEN : j > 1 ? BLADE : TURF);
    };
    // short turf on the shore itself, thinning out towards the text
    for (let k = 0; k < W * 1.1; k++) {
      const x = r() * W, d = r() ** 2.2 * 22;
      blade(x, Math.min(F - 5, edge(x) + 3 + d), 2 + r() * 3, (r() - 0.5) * 0.8, d > 4);
    }
    for (let k = 0; k < W * 1.3; k++) {
      const x = r() * W, tuft = vnoise(x / 23, 4, 5);
      blade(x, edge(x) + 2, 2 + r() * (3 + 13 * smooth(0.42, 0.9, tuft)), (r() - 0.5) * (0.5 + tuft * 1.3), false);
    }
    this.cotton = [];
    for (let k = 0; k < (tall ? 26 : 46); k++) {
      const left = r() < 0.45, u = left ? 0.02 + 0.27 * r() ** 1.3 : 1 - 0.3 * r() ** 1.25, x = Math.round(u * W + (r() - 0.5) * 14);
      this.cotton.push([x, wl + Math.round(edge(x)) + 1, 7 + Math.round(r() * 11), r()]);
    }
  }

  /** The Hörnli ridge, the highest line from the hut to the top, as [column, row, height] and so on; and the two huts on it. */
  ridge() {
    const { G, cam, land } = this, [ax, ay] = RIDGE.hut, [bx, by] = RIDGE.top, L = Math.hypot(bx - ax, by - ay), nx = (ay - by) / L, ny = (bx - ax) / L, route = [];
    for (let k = 0; k <= 80; k++) {
      const t = k / 80, w = 90 * Math.sin(Math.PI * t);
      let best = null;
      for (let o = -w; o <= w; o += 10) {
        const e = ax + (bx - ax) * t + nx * o, n = ay + (by - ay) * t + ny * o, z = land.z(e, n);
        if (!best || z > best[2]) best = [e, n, z];
      }
      const p = cam.project(...best);
      route.push(p[0], p[1], best[2]);
    }
    const up = packN(-0.4, 0.3, 1), at = (h) => route.slice(route.findIndex((z, i) => i % 3 === 2 && z >= h) - 2).map(Math.round);
    const put = (x, y, m, tone, z) => G.put(x, y, m, up, tone, 9000, ...RIDGE.hut, z), [hx, hy] = at(3260), [sx, sy] = at(4003);
    for (let i = -3; i < 4; i++) for (let j = 0; j < 3; j++) if (j < 2 || Math.abs(i) < 3) put(hx + i, hy + 1 - j, j ? M.tin : M.slabDark, j ? 3 : -4, 3260);
    put(sx, sy, M.tin, 8, 4003), put(sx + 1, sy, M.tin, 2, 4003);
    return Float32Array.from(route);
  }

  /** What the moving layer has to know: where the sky is, the route, and the near shore's cotton grass. */
  give() {
    const { G, P, route, cotton } = this, sky = new Uint8Array(P.W * P.wl);
    for (let i = 0; i < sky.length; i++) sky[i] = G.mat[i] ? 0 : 1;
    return { sky, route, cotton };
  }

  light(min) {
    const L = (this.L = lakeLight(min));
    this.R.light(L);
    const f = L.amb.map((v, i) => v * 0.95 + L.sun[i] * 0.55 * L.moon); // the sun itself comes to the lake much later
    this.ink = Uint32Array.from(STUFF, (s) => (s ? pack(rgb(s[0]).map((v, i) => out8(lin(v) * f[i] * s[1]))) : 0));
    for (const k of [BLADE, GREEN]) this.ink[k] = pack([0, 8, 16].map((q) => Math.max((SHORE >> q) & 255, (this.ink[k] >> q) & 255))); // never darker than the shore itself
    this.ink[TURF] = SHORE;
    L.cotton = ["#5f6d47", "#f4f6f2", "#aeb6bd"].map((c, k) => pack(rgb(c).map((v, i) => out8(lin(v) * f[i] * [0.6, 1.5, 1][k]))));
    return L;
  }

  /** The finished picture; where the water shows, it holds 0. */
  frame(out) {
    const { P, L, S, ink } = this, n = P.W * P.wl;
    paintDusk(out, P, L, this.C);
    this.R.draw(out, 0, 0, P.W, P.wl);
    for (let i = 0; i < S.length; i++) out[n + i] = ink[S[i]];
    return L;
  }
}

/** The sky over the lake in dithered bands, and the thin cloud C in it. */
export const paintDusk = (out, { W, wl, yh, fv }, { sky, veil }, C = null) => {
  const BAND = 5, at = (row) => {
    const deg = Math.atan((yh - row) / fv) / D;
    let i = 0;
    while (i < sky.length - 2 && deg > sky[i + 1][0]) i++;
    return mix(sky[i][1], sky[i + 1][1], clamp((deg - sky[i][0]) / (sky[i + 1][0] - sky[i][0])));
  };
  for (let y = 0; y < wl; y++) {
    const lo = Math.floor(y / BAND) * BAND, f = (y - lo) / BAND, c = [at(lo), at(lo + BAND)], plain = c.map(pack), lit = c.map((v) => pack(mix(v, veil, 0.5)));
    for (let x = 0; x < W; x++) {
      const g = BAYER[((y & 3) << 2) | (x & 3)];
      out[y * W + x] = (C && C[y * W + x] > g ? lit : plain)[f > g ? 1 : 0];
    }
  }
};

// ── what moves ─────────────────────────────────────────────────────────────────────────────────────────────────────

const TW = 256, TH = 128, SL = Math.sin(46.01 * D), CL = Math.cos(46.01 * D);
const SQUASH = 0.7; // how much lower the mountain is in the water than over it

/** Ripples: a tile that joins up with itself, -127..127. */
const ripples = () => {
  const a = new Int8Array(TW * TH), n = (x, y, p, q, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, U = u * u * (3 - 2 * u), V = v * v * (3 - 2 * v), h = (i, j) => hash(i % p, j % q, s);
    return (h(xi, yi) * (1 - U) + h(xi + 1, yi) * U) * (1 - V) + (h(xi, yi + 1) * (1 - U) + h(xi + 1, yi + 1) * U) * V;
  };
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) a[y * TW + x] = ((n((x / TW) * 32, (y / TH) * 16, 32, 16, 3) * 0.65 + n((x / TW) * 64, (y / TH) * 48, 64, 48, 5) * 0.35) * 2 - 1) * 127;
  return a;
};

// The stars that stand in the west-south-west before a July dawn, over the Matterhorn: Ophiuchus, the Serpent's tail,
// the Shield, the Eagle, Sagittarius, Hercules. Right ascension in hours, declination in degrees, magnitude.
const STARS = [[17.58, 12.6, 2.1], [17.73, 4.6, 2.8], [17.8, 2.7, 3.7], [17.17, -15.7, 2.4], [16.62, -10.6, 2.6], [16.24, -3.7, 2.7], [16.31, -4.7, 3.2], [16.96, 9.4, 3.2], [17.98, -9.8, 3.3], [18.36, -2.9, 3.3], [18.94, 4.2, 4], [17.63, -15.4, 3.5], [18.59, -8.2, 3.9], [19.1, -4.9, 3.4], [19.43, 3.1, 3.4], [19.09, 13.9, 3], [19.77, 10.6, 2.7], [19.85, 8.9, 0.8], [19.92, 6.4, 3.7], [19.87, 1, 3.9], [20.19, -0.8, 3.2], [18.92, -26.3, 2.1], [18.47, -25.4, 2.8], [18.35, -29.8, 2.7], [19.16, -21, 2.9], [17.24, 14.4, 3.1], [17.25, 24.8, 3.1], [17.77, 27.7, 3.4], [20.3, -12.5, 3.6], [20.35, -14.8, 3.1]];

/** The dark clouds before the Milky Way, 0 … 1, l along it and b across, in degrees: a ragged lane near its middle that
 *  opens in places, softer on one side than on the other, and an arm that leaves it. */
const dust = (l, b) => {
  const n = fbm(l / 2.4 + 90, b / 2.4 + 90, 7, 4) - 0.5, d = b - 1.6 - Math.sin(l / 7) * 1.4 + 11 * n;
  const lane = Math.exp(-((d / (d < 0 ? 3 : 2)) ** 2)), arm = Math.exp(-(((d + 1.3 * (l - 17)) / 1.2) ** 2)) * smooth(-10, -2, d);
  return Math.max(lane, 0.7 * arm) * smooth(0.3, 0.6, fbm(l / 1.8 + 90, b / 1.3 + 90, 8, 3));
};

/** The star time over the lake, in radians, at a minute after midnight. */
const starTime = (min) => ((19.45 + (min / 60 - 2) * 1.00274) * 15 + 7.79) * D;

/** Where a place in the Milky Way's own grid stands among the stars: right ascension and declination, radians. */
const galactic = (l, b) => {
  const s = Math.sin(27.13 * D), c = Math.cos(27.13 * D), q = (122.93 - l) * D, sd = Math.sin(b * D) * s + Math.cos(b * D) * c * Math.cos(q);
  return [192.86 * D + Math.atan2(Math.cos(b * D) * Math.sin(q), Math.sin(b * D) * c - Math.cos(b * D) * s * Math.cos(q)), Math.asin(sd)];
};

/** The pairs of climbers: the minute they leave the hut, the metres they climb in one, and when they need no lamp any more. */
const PAIRS = 17;
const LEAVES = Array.from({ length: PAIRS }, (_, i) => ({ at: 196 + i * 7.1 + hash(i, 3, 5) * 5, up: 6.6 - i * 0.03 + (hash(i, 4, 5) - 0.5) * 0.3, out: 349.4 + i * 0.32 + hash(i, 5, 5) * 0.6 }));

export class Night {
  /** Without a painted picture (none yet, or none at all) it is an open lake under an open sky. */
  constructor(P, { sky, route = null, cotton = [] } = {}) {
    Object.assign(this, { P, sky: sky ?? new Uint8Array(P.W * P.wl).fill(1), route, cotton, h: { ...P, az: LAKE.az }, rings: [], next: 4, m: 0 });
    this.tile = ripples();
    this.stars = STARS.map(([ra, dec, mag], i) => [ra * 15 * D, dec * D, mag, hash(i, 5, 9)]);
    for (let i = 0; i < 700; i++) this.stars.push([(14 + hash(i, 1, 8) * 8) * 15 * D, Math.asin(hash(i, 2, 8) * 1.3 - 0.6), 3.9 + 2.2 * hash(i, 3, 8) ** 0.6, hash(i, 4, 8)]);
    // the Milky Way stands upright on the ridge at this hour, left of the mountain
    for (let i = 0; i < 3200; i++) {
      const l = -8 + hash(i, 4, 6) * 62, b = (hash(i, 1, 6) + hash(i, 2, 6) + hash(i, 3, 6) - 1.5) * 10;
      if (hash(i, 7, 6) < 0.7 * dust(l, b)) continue;
      this.stars.push([...galactic(l, b), 4.6 + 1.3 * hash(i, 5, 6) ** 0.5, hash(i, 6, 6)]);
    }
    this.stars = this.stars.map(([ra, dec, mag, k]) => ({ ra, sd: Math.sin(dec), cd: Math.cos(dec), mag, k }));
    // most of them never come into this window between the beginning and dawn
    const p = [0, 0];
    this.stars = this.stars.filter((q) => {
      for (let m = 246; m < 338; m += 4) if (this.place(q, starTime(m), p) && p[0] > -30 && p[0] < P.W + 30 && p[1] > -30 && p[1] < P.wl) return true;
      return false;
    });
    this.glow = new Float32Array(P.W * P.wl);
    this.dy = new Int16Array(P.W * (P.H - P.wl));
  }

  /** One pixel mixed in, a: 0..1. */
  dot(out, x, y, c, a) {
    const i = y * this.P.W + x, o = out[i], b = 1 - a;
    out[i] = 0xff000000 | ((((o >> 16) & 255) * b + ((c >> 16) & 255) * a) << 16) | ((((o >> 8) & 255) * b + ((c >> 8) & 255) * a) << 8) | ((o & 255) * b + (c & 255) * a);
  }

  /** Something that shines by itself, and its image in the water. */
  shine(out, base, x, y, c, a, below) {
    const { W, H, wl } = this.P;
    if (x < 0 || x >= W || y < 0 || y >= wl) return;
    this.dot(out, x, y, c, a);
    if (!below) return;
    const r = Math.round((wl - 1 - y) * SQUASH), j = wl + r;
    if (j >= H - 1) return;
    const q = j - Math.round(this.dy[r * W + x] / 16);
    if (q >= wl && q < H && !base[q * W + x]) this.dot(out, x, q, c, a * below);
  }

  /** Draws the picture `base` and all that moves in it. s: { min, t in seconds, L, wind in km/h } */
  draw(out, base, s) {
    const { P: { W, H, wl } } = this;
    out.set(base);
    this.water(out, base, s);
    const k = smooth(-3.6, -9.5, s.L.dawn.el);
    if (k > 0) this.starlight(out, base, s, k);
    this.fish(out, base, s);
    if (this.route) this.lamps(out, base, s);
    this.grass(out, s);
  }

  water(out, base, { t, L, wind = 10 }) {
    const { P: { W, H, wl, xc }, tile, dy, glow, sky, m } = this, milk = m > 0, F = H - wl, rough = 0.7 + wind / 40, deep = L.amb.map((v, i) => out8(v * [0.05, 0.1, 0.09][i]));
    for (let r = 0; r < F; r++) {
      const v = r / F, z = 1 / (r + 13), ky = 5200 * z, kx = 15 * z, y1 = (((ky + t * 1.7) | 0) & (TH - 1)) * TW, y2 = (((ky * 1.7 - t * 2.4 + 60) | 0) & (TH - 1)) * TW;
      const y3 = (((ky * 0.2 + t * 0.35 + 20) | 0) & (TH - 1)) * TW, a1 = 2048 + t * 1.1, a2 = 2048 - ((t * 0.8) % 256), a3 = 2048 + t * 0.12;
      const amp = ((0.55 + 5 * v) * rough) / 127, keep = 0.84 - 0.4 * v ** 1.4, kr = keep * 0.86 * 256, kg = keep * 0.98 * 256, kb = keep * 256;
      const dr = deep[0] * (1 - keep) * 256, dg = deep[1] * (1 - keep) * 256, db = deep[2] * (1 - keep) * 256, sink = smooth(0.5, 1.02, v) * 6, row = (wl + r) * W;
      for (let x = 0; x < W; x++) {
        const X = x - xc;
        // here and there a breath of wind roughens the water, elsewhere it is a mirror
        const calm = 0.35 + Math.max(0, tile[y3 + (((X * kx * 0.14 + a3) | 0) & 255)] + 20) * 0.021;
        const d = (tile[y1 + (((X * kx + a1) | 0) & 255)] + tile[y2 + (((X * kx * 1.7 + a2) | 0) & 255)]) * amp * calm;
        dy[r * W + x] = d * 16;
        if (base[row + x]) continue;
        let q = wl - 1 - (((r + d) / SQUASH + 0.5) | 0);
        if (q >= wl) q = wl - 1;
        else if (q < 0) q = 0;
        const wave = d > 1.1 ? 1.09 : d < -1.3 ? 0.92 : 1;
        const c = base[q * W + x], g = ((sink + BAYER[(((wl + r) & 3) << 2) | (x & 3)]) | 0) / 6, f = (1 - g) * wave;
        const R = ((c & 255) * kr + dr) * f + 3072 * g, G = (((c >> 8) & 255) * kg + dg) * f + 4864 * g, B = (((c >> 16) & 255) * kb + db) * f + 12288 * g;
        out[row + x] = 0xff000000 | ((B & 0xff00) << 8) | (G & 0xff00) | (R >> 8);
        if (milk) {
          const u = (glow[q * W + x] * m * (1 - v) * (1 - g) + BAYER[((r & 3) << 2) | (x & 3)]) | 0;
          if (u && sky[q * W + x]) out[row + x] += u * 0x060505;
        }
      }
    }
  }

  /** Now and then a fish comes up, and its ring runs out over the water. */
  fish(out, base, { t }) {
    const { P: { W, H, wl }, rings } = this, F = H - wl, LIFE = 4.6;
    if (t > this.next) {
      const v = 0.1 + 0.4 * Math.random();
      rings.push({ x: Math.round(W * (0.16 + 0.62 * Math.random())), y: Math.round(F * v), v, at: t });
      this.next = t + 7 + 9 * Math.random();
    }
    if (rings[0] && t - rings[0].at > LIFE) rings.shift();
    const put = (x, y, c, a) => x >= 0 && x < W && y >= wl && y < H && !base[y * W + x] && this.dot(out, x, y, c, a);
    for (const q of rings)
      for (const late of [0, 0.8]) {
        const a = t - q.at - late, R = 0.6 + a * (4 + 13 * q.v), flat = 0.17 + 0.16 * q.v, k = (1 - (a + late) / LIFE) * (late ? 0.55 : 1);
        if (a < 0) continue;
        for (let i = -Math.floor(R); i <= R; i++) {
          const j = Math.round(R * flat * Math.sqrt(1 - (i / R) ** 2));
          if (j) put(q.x + i, wl + q.y - j, 0xffe8d8cc, 0.42 * k);
          put(q.x + i, wl + q.y + j, j ? 0xff20140c : 0xffe8d8cc, 0.45 * k);
        }
      }
  }

  /** Where a star stands in the picture at star time lst: false if it is out of it. */
  place(q, lst, p) {
    const h = this.h, ha = lst - q.ra, se = q.sd * SL + q.cd * CL * Math.cos(ha);
    if (se < 0.02 || se > 0.4) return false;
    const da = ((Math.atan2(-q.cd * Math.sin(ha), q.sd * CL - q.cd * SL * Math.cos(ha)) / D - h.az + 900) % 360) - 180;
    if (da > 45 || da < -45) return false;
    p[0] = Math.floor(h.xc + Math.tan(da * D) * h.fh);
    p[1] = Math.floor(h.yh - (se / Math.sqrt(1 - se * se)) * h.fv);
    return true;
  }

  /** How bright the Milky Way is everywhere in the sky: reckoned at every fourth pixel, and smoothly between them. */
  milk(lst) {
    const { h, glow, P: { W, wl } } = this, sg = Math.sin(27.13 * D), cg = Math.cos(27.13 * D), gw = Math.ceil(W / 4) + 1, grid = new Float32Array(gw * (Math.ceil(wl / 4) + 1));
    for (let i = 0; i < grid.length; i++) {
      const x = (i % gw) * 4, y = Math.floor(i / gw) * 4, u = (x - h.xc) / h.fh, az = h.az * D + Math.atan(u), t = (h.yh - y) / h.fv, sa = t / Math.sqrt(1 + t * t), ca = 1 / Math.sqrt(1 + t * t);
      const sd = sa * SL + ca * CL * Math.cos(az), ra = lst - Math.atan2(-ca * Math.sin(az), sa * CL - ca * SL * Math.cos(az)) - 192.86 * D, cd = Math.sqrt(1 - sd * sd);
      const b = Math.asin(sd * sg + cd * cg * Math.cos(ra)) / D, l = 122.93 - Math.atan2(cd * Math.sin(ra), sd * cg - cd * sg * Math.cos(ra)) / D, w = b / 5.6;
      const f = Math.exp(-w * w) * (0.35 + 1.1 * vnoise(l / 5 + 90, b / 4 + 90, 3) + 0.5 * vnoise(l / 1.7 + 90, b / 1.7 + 90, 4));
      grid[i] = Math.max(0, 3.8 * f * (1 - 0.85 * dust(l, b)) - 0.4);
    }
    for (let y = 0, i = 0; y < wl; y++)
      for (let x = 0, v = (y & 3) / 4; x < W; x++, i++) {
        const g = (y >> 2) * gw + (x >> 2), u = (x & 3) / 4;
        glow[i] = (grid[g] * (1 - u) + grid[g + 1] * u) * (1 - v) + (grid[g + gw] * (1 - u) + grid[g + gw + 1] * u) * v;
      }
  }

  starlight(out, base, s, k) {
    const { sky, glow, P: { W, wl } } = this, lst = starTime(s.min), p = [0, 0];
    // the Milky Way's own light, a few steps of it, dithered
    const m = (this.m = smooth(-9.4, -12, s.L.dawn.el));
    if (m > 0) {
      if (!(Math.abs(this.lit - s.min) < 0.45)) this.milk(lst, (this.lit = s.min));
      for (let y = 0, i = 0; y < wl; y++)
        for (let x = 0; x < W; x++, i++) {
          const v = (glow[i] * m + BAYER[((y & 3) << 2) | (x & 3)]) | 0;
          if (v && sky[i]) out[i] += v * 0x0a0908;
        }
    }
    for (const q of this.stars) {
      if (!this.place(q, lst, p)) continue;
      const [x, y] = p;
      if (x < 1 || y < 1 || x >= W - 1 || y >= wl || !sky[y * W + x]) continue;
      const a = clamp((1.32 - q.mag * 0.185) * k + (hash((s.t * 4) | 0, (q.k * 1e4) | 0) - 0.5) * 0.12 * k - (1 - k) * 0.3), c = q.k < 0.2 ? 0xffb8d8ff : q.k > 0.75 ? 0xffffe2c8 : 0xffffffff;
      if (a <= 0.02) continue;
      this.shine(out, base, x, y, c, a, q.mag < 4.6 ? 0.55 : 0);
      if (q.mag < 2.9) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (sky[(y + j) * W + x + i]) this.dot(out, x + i, y + j, c, a * 0.3);
    }
  }

  /** Where the route is z metres above the sea. */
  up(z, p) {
    const r = this.route;
    let k = 0;
    while (k < r.length - 6 && r[k + 5] < z) k += 3;
    const t = clamp((z - r[k + 2]) / (r[k + 5] - r[k + 2] || 1));
    p[0] = r[k] + (r[k + 3] - r[k]) * t;
    p[1] = r[k + 1] + (r[k + 4] - r[k + 1]) * t;
    return p;
  }

  lamps(out, base, s) {
    const p = [0, 0], WARM = 0xffa8e4ff, GLOW = 0xff58aef0;
    // the hut's windows go dark last
    const on = smooth(356.4, 355.8, s.min);
    this.up(3260, p);
    const hx = Math.round(p[0]), hy = Math.round(p[1]);
    for (let i = -2; i < 3; i++) this.shine(out, base, hx + i, hy, 0xff70c8ff, on * [0.95, 0.35, 1, 0.9, 0.3][i + 2], 0.6);
    for (const [i, q] of LEAVES.entries()) {
      const z = 3266 + (s.min - q.at) * q.up;
      if (s.min < q.at || s.min > q.out) continue;
      if (Math.abs(z - 4003) < 40) continue; // behind the Solvay hut
      this.up(z, p);
      const x = Math.round(p[0] + (hash(i, 6) - 0.5) * 2), y = Math.round(p[1]), a = 0.86 + 0.14 * hash((s.t * 3) | 0, i);
      this.shine(out, base, x, y, WARM, a, 0.8);
      this.shine(out, base, x + 1, y + (i & 1), WARM, a * 0.8, 0.6);
      for (const [u, v, w] of [[-1, 0, 0.3], [2, i & 1, 0.26], [0, -1, 0.22], [0, 1, 0.3], [1, 1 + (i & 1), 0.2]]) this.shine(out, base, x + u, y + v, GLOW, w, 0.6);
    }
  }

  grass(out, { t, L, wind = 10 }) {
    const { P: { W, H } } = this, [stem, head, shade] = L.cotton ?? [];
    for (const [x, y, h, k] of this.cotton) {
      const lean = Math.sin(t * (0.9 + k * 0.5) + x * 0.05) * (0.7 + wind / 40) + (k - 0.4) * 5;
      let X = x;
      for (let j = 0; j < h; j++) {
        X = Math.round(x + lean * (j / h) ** 2);
        if (X >= 0 && X < W && y - j < H) out[(y - j) * W + X] = stem;
      }
      if (X < 1 || X > W - 3) continue;
      const o = (y - h) * W + X, d = lean < 0 ? -1 : 1;
      out[o] = out[o + d] = out[o - W] = head;
      out[o + W + d] = shade;
      if (k > 0.5) out[o - W + d] = head;
    }
  }
}

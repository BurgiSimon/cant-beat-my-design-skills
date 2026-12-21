// The firm's own Stadel, close up: a barn of black larch on eight wooden legs, and on every leg the stone that keeps
// the mice down. It stands beside the rack railway, on a knoll above the village. Built in metres (x to the right,
// y away from us, z up) and painted with the same pen, so the same sun lights it and it throws its own shadow.

import { M } from "./materials.js";
import { packN, UP } from "./gbuf.js";
import { Camera } from "./camera.js";
import { tree } from "./wood.js";
import { Pen } from "./raster.js";
import { hash, vnoise, fbm, clamp, smooth } from "./noise.js";

export const FORE = { W: 400, H: 212 };
export const AT = { e: 2624080, n: 1095520, z: 1772, az: 236.4 }; // by the Findelbach, where the railway really passes
const F = 655, HC = 9.4, Y0 = 46, XC = 104, YH = 40;
const flat = Array(4).fill(F), S = Math.sin((AT.az * Math.PI) / 180), C = Math.cos((AT.az * Math.PI) / 180);

/** The knoll: metres above the barn's own ground. The railway climbs behind it, from right to left. */
const railZ = (x) => 1.15 - x * 0.135;
const RAILY = 82, BEND = 17; // where it goes round behind the shoulder of the hill
const hill = (x, y) => {
  let z = (fbm(x / 9, y / 9, 41, 2) - 0.5) * 0.9 - 0.02 * x;
  z -= smooth(6, 24, x) * (4 + 5 * smooth(70, 40, y)) + smooth(19, 32, x) * 22; // falls away to the right
  z += 4.2 * Math.exp(-(((x - 15.5) / 8.5) ** 2) - ((y - 70) / 9) ** 2) + 1.5 * fbm(x / 5, y / 6, 77, 2) * smooth(6, 13, x); // the shoulder the train comes round
  z += smooth(-5, -26, x) * 2.6;
  z -= smooth(Y0 - 9, Y0 - 30, y) * 3.4; // and towards us
  const flatHere = 1 - smooth(5, 9, Math.hypot(x + 0.2, y - Y0));
  z *= 1 - flatHere;
  const t = (1 - smooth(1.8, 5.5, Math.abs(y - RAILY))) * (1 - smooth(BEND, BEND + 4, x)); // the railway's bank
  z = z * (1 - t) + (railZ(x) - 0.35) * t;
  if (y > RAILY + 2.4) z -= (y - RAILY - 2.4) * 0.8;
  return z;
};

const SIGN = { M: ["1   1", "11 11", "1 1 1", "1   1", "1   1"], A: [" 11 ", "1  1", "1111", "1  1", "1  1"], U: ["1  1", "1  1", "1  1", "1  1", " 11 "], S: [" 111", "1   ", " 11 ", "   1", "111 "], P: ["111 ", "1  1", "111 ", "1   ", "1   "], L: ["1  ", "1  ", "1  ", "1  ", "111"], T: ["111", " 1 ", " 1 ", " 1 ", " 1 "], E: ["111", "1  ", "11 ", "1  ", "111"] };
const NAME = [..."MAUSPLATTE"].map((c) => SIGN[c]), NAMEW = NAME.reduce((w, r) => w + r[0].length + 1, -1);

/** Paints the knoll and all that stands on it into G. Returns what the living layer needs to know. */
export const paintFore = (G, season) => {
  const winter = season === "winter";
  const cam = new Camera({ e: AT.e - S * Y0, n: AT.n - C * Y0, h: AT.z + HC, az: AT.az, xc: XC, knots: [10, 100, 1000, 5000], fh: flat, fv: flat, yh: Array(4).fill(YH) });
  const W = (x, y, z = 0) => [AT.e + C * x + S * (y - Y0), AT.n - S * x + C * (y - Y0), AT.z + z];
  const pen = new Pen(G, cam), at = (x, y, z) => cam.project(...W(x, y, z));
  pen.clear = 0.6;
  const dir = (x, y, z) => packN(C * x + S * y, -S * x + C * y, z); // a direction in the knoll's own axes

  // the shadow grid: 0.4 m, ninety metres square
  const step = 0.4, sw = 220, sh = 220, near = { e0: AT.e - 48, n1: AT.n + 36, w: sw, h: sh, step, a: new Float32Array(sw * sh), bias: 0.28, edge: 2.6 };
  const local = (e, n) => [(e - AT.e) * C - (n - AT.n) * S, (e - AT.e) * S + (n - AT.n) * C + Y0];
  for (let j = 0; j < sh; j++)
    for (let i = 0; i < sw; i++) {
      const [x, y] = local(near.e0 + (i + 0.5) * step, near.n1 - (j + 0.5) * step);
      near.a[j * sw + i] = AT.z + hill(x, y);
    }
  const raise = (x, y, r, z) => {
    const [e, n] = W(x, y), i0 = Math.floor((e - r - near.e0) / step), i1 = Math.ceil((e + r - near.e0) / step), j0 = Math.floor((near.n1 - n - r) / step), j1 = Math.ceil((near.n1 - n + r) / step);
    for (let j = Math.max(0, j0); j <= Math.min(sh - 1, j1); j++)
      for (let i = Math.max(0, i0); i <= Math.min(sw - 1, i1); i++) {
        const d = Math.hypot(near.e0 + (i + 0.5) * step - e, near.n1 - (j + 0.5) * step - n);
        if (d <= r) near.a[j * sw + i] = Math.max(near.a[j * sw + i], AT.z + (typeof z === "function" ? z(d / r) : z));
      }
  };

  // --- the ground, column by column ---
  for (let cx = 0; cx < G.w; cx++) {
    let yb = G.h;
    const t = (cx + 0.5 - cam.xc) / F;
    for (let d = 11; d < 108 && yb > 0; d += 0.05 + d * 0.0012) {
      const x = t * d, y = d, z = hill(x, y), row = Math.ceil(YH + ((HC - z) / d) * F);
      if (row >= yb) continue;
      if (y > RAILY + 12) break;
      const gx = (hill(x + 0.3, y) - hill(x - 0.3, y)) / 0.6, gy = (hill(x, y + 0.3) - hill(x, y - 0.3)) / 0.6, nr = dir(-gx, -gy, 1);
      const [e, n] = W(x, y), onRail = Math.abs(y - RAILY) < 1.7 && x < BEND;
      const path = Math.abs(y - Y0 + 8.4 - (x - 2) * 0.22 + Math.sin(x / 3.4) * 0.7) < 0.62 && x > -2.5;
      for (let q = Math.max(0, row); q < yb; q++) {
        const r = hash(cx, q, 3), p = fbm(x / 3, y / 3, 8, 2), v = vnoise(cx / 2.4, q / 5.5, 5);
        let mat = season === "autumn" ? M.alp : M.meadow, tone = Math.round((p - 0.5) * 12 + (v - 0.5) * 9 + (r - 0.5) * 3), nn = nr;
        if (onRail) (mat = M.ballast), (tone = Math.round((r - 0.5) * 9));
        else if (path) (mat = M.path), (tone = Math.round((r - 0.5) * 5));
        else if (p > 0.72 && r > 0.35) (mat = M.scree), (tone = Math.round((r - 0.5) * 6) + 1);
        if (winter) {
          tone = Math.round((p - 0.5) * 3 + (r > 0.96 ? -2 : 0));
          mat = onRail && r > 0.72 ? M.ballast : M.snow;
          if (path) tone = r > 0.5 ? -4 : -3;
        } else if (!onRail && !path && mat !== M.scree) {
          // flowers: arnica, bellflowers, alpine roses
          const f = hash(cx >> 0, q >> 0, 90), thick = vnoise(x / 1.7, y / 1.7, 33);
          if (season !== "autumn" && thick > 0.52 && f > 1.02 - thick * 0.085 && d < 66) (mat = hash(Math.floor(x / 2.6), Math.floor(y / 2.6), 44) < 0.4 ? M.yellow : hash(Math.floor(x / 2.6), Math.floor(y / 2.6), 44) < 0.75 ? M.white : M.red), (tone = 3), (nn = UP);
          else if (r > 0.9) tone += 5;
          else if (r < 0.1) tone -= 5;
        }
        G.put(cx, q, mat, nn, clamp(tone, -14, 14), d, e, n, AT.z + z + 0.05);
      }
      yb = Math.max(0, row);
    }
  }

  // --- things ---
  const post = (x, y, z0, z1, r, mat, tone = 0) => {
    const a = at(x, y, z0), b = at(x, y, z1), w = Math.max(1, Math.round(r * 2 * cam.sx(a[2]))), x0 = Math.round(a[0] - w / 2), [e, n] = W(x, y - r - 0.3);
    for (let i = 0; i < w; i++) {
      const u = ((i + 0.5) / w) * 2 - 1, nr = dir(u, -Math.sqrt(1 - u * u), 0.05);
      for (let q = Math.round(b[1]); q < Math.round(a[1]); q++) pen.put(x0 + i, q, mat, nr, tone + (hash(i, q >> 1, 5) < 0.25 ? -2 : 0), a[2] - r, e, n, AT.z + z0 + ((a[1] - q) / (a[1] - b[1] || 1)) * (z1 - z0));
    }
  };
  const disc = (x, y, z, r, th, mat) => {
    const a = at(x, y, z), k = cam.sx(a[2]), rx = r * k, ry = rx * (HC - z) / a[2], t = Math.max(2, Math.round(th * k)), [e, n] = W(x, y);
    for (let i = Math.floor(-rx); i <= rx; i++) {
      const u = (i + 0.5) / rx;
      if (Math.abs(u) >= 1) continue;
      const c = Math.sqrt(1 - u * u), half = ry * c, X = Math.round(a[0]) + i;
      const y0 = Math.round(a[1] - half), y1 = Math.round(a[1] + half);
      for (let q = y0; q < y1; q++) pen.put(X, q, winter && c > 0.5 ? M.snow : mat, UP, Math.round((hash(X, q, 8) - 0.5) * 5) + 2, a[2] - r * 0.4, e, n - 0.5, AT.z + z + 0.1);
      for (let q = y1; q < y1 + t; q++) pen.put(X, q, mat, dir(u, -c, 0.1), Math.round((hash(X >> 1, q, 18) - 0.5) * 5), a[2] - r * c, ...W(x + u * r * 1.4, y - c * r - 0.5), AT.z + z - 0.05);
    }
  };
  const ball = (x, y, z, rx, rz, mat) => {
    const a = at(x, y, z), k = cam.sx(a[2]), w = rx * k, h = rz * k;
    for (let i = Math.floor(-w); i <= w; i++)
      for (let j = Math.floor(-h); j <= h; j++) {
        const u = i / w, v = j / h, r = u * u + v * v + (hash(i, j, 77) - 0.5) * 0.12;
        if (r > 1) continue;
        const c = Math.sqrt(Math.max(0, 1 - r)), cap = winter && v < -0.5;
        pen.put(a[0] + i, a[1] + j, cap ? M.snow : mat, dir(u, -c, -v), Math.round((fbm(i / 4, j / 3, 9, 2) - 0.5) * 14), a[2] - c * rx, ...W(x + u * rx * 1.2, y - c * rx - 0.4), AT.z + z - v * rz + 0.3);
      }
    raise(x, y, rx, z + rz * 0.8);
  };

  // the railway: sleepers, the two rails and the rack between them; the poles with the two wires
  for (let x = -30; x < BEND + 0.5; x += 0.62) for (let q = -1.1; q <= 1.1; q += 0.35) { const a = at(x, RAILY + q, railZ(x) - 0.2); if (a && (!winter || hash(x * 10, 1) > 0.4)) pen.put(a[0], a[1], M.woodDark, UP, 2, a[2] - 0.3, ...W(x, RAILY + q), AT.z + railZ(x)); }
  for (const [q, m, t] of [[0.72, M.steel, -4], [0, M.rail, -2], [-0.72, M.steel, 2]]) for (let x = -30; x < BEND; x += 1) pen.line(W(x, RAILY + q, railZ(x)), W(x + 1, RAILY + q, railZ(x + 1)), m, t, { push: 0.5, nrm: UP });
  const poles = [];
  for (let x = -19; x < 20; x += 17) {
    post(x, RAILY + 2.6, railZ(x) - 0.5, railZ(x) + 6.3, 0.11, M.steel);
    pen.line(W(x, RAILY + 2.6, railZ(x) + 5.9), W(x, RAILY - 0.6, railZ(x) + 5.4), M.iron, 0, { push: 0.4 });
    poles.push(x);
  }
  for (const [q, h] of [[0.5, 5], [-0.5, 5]]) for (let i = 0; i < poles.length - 1; i++) for (let k = 0; k < 6; k++) {
    const a = poles[i] + (17 * k) / 6, b = poles[i] + (17 * (k + 1)) / 6, sag = (t) => -0.5 * 4 * t * (1 - t);
    pen.line(W(a, RAILY + q, railZ(a) + h + 0.4 + sag(k / 6)), W(b, RAILY + q, railZ(b) + h + 0.4 + sag((k + 1) / 6)), M.iron, 2, { push: 0.6 });
  }

  // trees: a larch behind the barn, a young one beside it, two pines on the left
  const grow = (x, y, h, kind, s) => {
    const z = hill(x, y), [e, n] = W(x, y);
    tree(G, cam, e, n, AT.z + z - 0.1, h, kind, s, winter);
    raise(x, y, h * 0.17, (r) => z + h * (1 - 0.75 * r));
  };
  grow(-13.5, 88, 14, 0, 5);
  grow(-19, 74, 10, 1, 7);
  grow(-9.2, 66, 10, 0, 9);
  grow(10.6, 70, 6, 0, 13);
  grow(15, 74, 8.5, 0, 25);
  grow(19.6, 73, 7.5, 1, 21);
  grow(22.4, 69, 5, 2, 23);

  // boulders
  ball(5.6, 38.6, -0.1, 0.75, 0.5, M.stone);
  ball(6.8, 39.4, -0.35, 0.4, 0.28, M.rockPale);
  ball(-6.9, 40.4, 0.1, 0.55, 0.4, M.stone);
  ball(9.4, 47, -0.9, 0.9, 0.6, M.rockPale);

  // --- the Stadel ---
  const TH = 0.5, ct = Math.cos(TH), st = Math.sin(TH); // turned so that its gable looks a little to the left
  const B = (a, b, z) => W(a * ct + b * st, Y0 - a * st + b * ct, z); // a: across the gable, b: along the ridge (away)
  const loc = (a, b) => [a * ct + b * st, Y0 - a * st + b * ct];
  const hw = 3, hl = 3.4, Z = { base: 1.3, leg: 2.42, disc: 2.64, box: 2.92, mid: 4.9, eave: 6.45 }, RISE = 1.75;
  const wall = (a0, b0, a1, b1, z0, z1, tex) => {
    const p = B(a0, b0, 0), q = B(a1, b1, 0), up = typeof z1 === "function" ? (u) => AT.z + z1(u) : AT.z + z1;
    pen.wall(p[0], p[1], q[0], q[1], AT.z + z0, up, tex);
  };
  const front = (w, z0, z1, b, tex) => wall(-w, b, w, b, z0, z1, tex); // the gable
  const side = (w, l, z0, z1, tex) => wall(w, -l, w, l, z0, z1, tex); // the right-hand wall
  const fn = dir(-st, -ct, 0), sn = dir(ct, -st, 0);

  // the walled foot
  const masonry = (nr) => (i, j, w, h) => {
    const row = Math.floor(j / 4), off = (hash(row, 3) * 9) | 0, k = Math.floor((i + off) / (6 + (hash(row, 5) * 4) | 0)), edge = j % 4 === 3 || (i + off) % (6 + ((hash(row, 5) * 4) | 0)) === 0;
    return edge ? [M.slabDark, -3] : [hash(row, k) < 0.4 ? M.rockPale : M.stone, Math.round((hash(k, row, 6) - 0.5) * 9), 0, nr];
  };
  front(hw - 0.15, -0.3, Z.base, -hl + 0.15, (i, j, w, h) => {
    const u = i / w;
    if (u > 0.62 && u < 0.84 && j < h * 0.8) {
      const du = (u - 0.62) / 0.22;
      return du < 0.1 || du > 0.9 || j > h * 0.74 ? [M.wood, -2] : [M.woodOld, (i & 1) * -2];
    }
    if (u > 0.16 && u < 0.32 && j > h * 0.42 && j < h * 0.68) return [M.black, 0]; // the vent
    return masonry(fn)(i, j, w, h);
  });
  side(hw - 0.15, hl - 0.15, -0.6, Z.base, masonry(sn));

  // logs: round, each with its own colour, their ends standing out past the corner every second row
  const LOG = 0.27;
  const logs = (z0, z1, ends, base, extra) => (i, j, w, h, u) => {
    const pz = h / ((z1 - z0) / LOG), r = Math.floor(j / pz), f = j / pz - r, inU = w * ends, out = i < inU || i >= w - inU;
    const got = extra?.(i, j, w, h, u);
    if (got) return got;
    if (out && (r & 1)) return null;
    if (f < 1 / pz) return [M.woodDark, -5];
    const g = hash(r, 9, base), knot = hash((i / 5) | 0, r, base + 4), crack = hash((i / 9) | 0, j, base + 8) < 0.12;
    return [knot < 0.16 ? M.woodDark : g < 0.35 ? M.woodDark : g < 0.8 ? M.woodOld : M.wood, Math.round((hash(i >> 2, j, base) - 0.5) * 5) + (f > 0.7 ? 5 : f > 0.4 ? 2 : -1) + (crack ? -4 : 0) + (out ? 2 : 0), 0, 0];
  };
  const lit = (f) => (tex, nr) => (i, j, w, h, u) => {
    const t = tex(i, j, w, h, u);
    if (t && !t[3]) t[3] = nr;
    return t;
  };
  const L = lit();

  // the ring of beams on the foot, and the inside of the gap, dark
  const beam = (nr) => (i, j, w, h) => [M.woodOld, (j >= h - 1 ? 4 : -1) + Math.round((hash(i >> 2, j, 4) - 0.5) * 4), 0, nr];
  front(hw + 0.1, Z.base, Z.base + 0.24, -hl, beam(fn));
  side(hw + 0.1, hl + 0.1, Z.base, Z.base + 0.24, beam(sn));
  // legs and mouse plates: eight of them, the back ones first
  const legs = [];
  for (const [a, b] of [[-hw + 0.25, hl - 0.3], [0, hl - 0.3], [hw - 0.2, hl - 0.3], [-hw + 0.25, 0], [hw - 0.2, 0], [-hw + 0.25, -hl + 0.2], [0, -hl + 0.2], [hw - 0.25, -hl + 0.2]]) {
    const [x, y] = loc(a, b);
    post(x, y, Z.base + 0.2, Z.leg, 0.17, M.wood, -1);
    disc(x, y, Z.disc, 0.72, 0.21, M.plate);
    const p = at(x, y, Z.base + 0.24), q = at(x, y, Z.disc);
    if (b < 0 || a > 0) legs.push({ x: Math.round(p[0]), y0: Math.round(p[1]), y1: Math.round(q[1]) + 3, r: Math.round(0.72 * cam.sx(q[2])), front: b < 0 });
  }
  front(hw + 0.05, Z.disc + 0.02, Z.box, -hl, beam(fn));
  side(hw + 0.05, hl + 0.05, Z.disc + 0.02, Z.box, beam(sn));

  // the box: the door in the gable, the sign over it, a small window beside it
  let door = null, pane = null;
  front(hw + 0.22, Z.box, Z.mid, -hl, L(logs(Z.box, Z.mid, 0.034, 1, (i, j, w, h) => {
    const u = i / w;
    if (u > 0.39 && u < 0.61 && j < h * 0.88) {
      const x = Math.round((u - 0.39) * w), n = Math.round(0.22 * w);
      if (x < 2 || x >= n - 2 || j >= h * 0.88 - 2) return [M.wood, 2];
      if (j === Math.round(h * 0.4) && x > n - 5) return [M.steel, 6];
      if ((j === Math.round(h * 0.2) || j === Math.round(h * 0.66)) && x < n - 4) return [M.iron, 0];
      return [M.woodOld, x % 4 === 0 ? -5 : 2];
    }
    if (u > 0.71 && u < 0.87 && j > h * 0.34 && j < h * 0.8) {
      const x = Math.round((u - 0.71) * w), n = Math.round(0.16 * w), y = Math.round(j - h * 0.34), m = Math.round(h * 0.46);
      return x < 1 || x >= n - 1 || y < 1 || y >= m - 1 || x === n >> 1 || y === m >> 1 ? [M.woodNew, 3] : [M.glass, 0, 1];
    }
    return null;
  }), fn));
  side(hw + 0.02, hl + 0.22, Z.box, Z.mid, L(logs(Z.box, Z.mid, 0.032, 2, (i, j, w, h) => {
    const u = i / w;
    if (u > 0.42 && u < 0.62 && j > h * 0.36 && j < h * 0.76) {
      const x = Math.round((u - 0.42) * w), n = Math.round(0.2 * w);
      return x < 1 || x >= n - 1 || x === n >> 1 ? [M.woodNew, 1] : [M.glass, 0, 2];
    }
    return null;
  }), sn));
  // the upper storey stands out over it
  const gable = (u) => Z.eave + RISE * (1 - Math.abs(2 * u - 1));
  front(hw + 0.5, Z.mid, gable, -hl - 0.28, L(logs(Z.mid, Z.eave + RISE, 0.03, 3, (i, j, w, h, u) => {
    const zAt = Z.mid + (j / h) * (gable(u) - Z.mid), c = i - w / 2;
    if (Math.abs(c) < 6 && zAt > Z.eave + 0.1 && zAt < Z.eave + 0.75) return Math.abs(c) >= 5 || Math.abs(c) < 0.6 || zAt < Z.eave + 0.17 ? [M.woodNew, 2] : [M.glass, 0, 3];
    return null;
  }), fn));
  // the sign: white letters on a black board; each letter stands upright and whole, the row steps with the wall
  const [bx, by, bd] = at(...loc(0, -hl - 0.3), Z.mid + 0.42), fall = (at(...loc(1, -hl - 0.3), Z.mid + 0.42)[1] - by) / (at(...loc(1, -hl - 0.3), Z.mid + 0.42)[0] - bx);
  let lx = Math.round(bx - NAMEW / 2);
  NAME.forEach((rows, n) => {
    const w = rows[0].length, ly = Math.round(by + (lx + w / 2 - bx) * fall);
    for (let i = n ? 0 : -3; i < w + (n < NAME.length - 1 ? 1 : 3); i++)
      for (let j = -2; j < 7; j++) {
        const on = rows[j]?.[i] === "1";
        pen.put(lx + i, ly - 4 + j, on ? M.white : M.black, fn, on ? 9 : 2, bd - 2, ...B(0, -hl - 0.9, Z.mid + 0.6));
      }
    lx += w + 1;
  });
  side(hw + 0.46, hl + 0.5, Z.mid, Z.eave, L(logs(Z.mid, Z.eave, 0.03, 4), sn));

  // the roof: slabs of gneiss, laid like scales, no two alike
  const over = 0.75, A = hl + 1, ze = Z.eave - (RISE / hw) * over * 0.9, zr = Z.eave + RISE + 0.28, bw = hw + 0.5 + over;
  const slabs = (seed) => (u, v, x, y) => {
    const rows = 11, r = Math.floor(v * rows), f = v * rows - r, n = 9, off = hash(r, seed) , k = Math.floor((u + off / n) * n * (0.8 + 0.4 * hash(r, seed, 2))), g = ((u + off / n) * n * (0.8 + 0.4 * hash(r, seed, 2))) % 1;
    if (winter) return v < 0.04 || (u < 0.015 || u > 0.985) ? [M.snow, -3] : [M.snow, Math.round((vnoise(x / 6, y / 4, seed) - 0.5) * 5)];
    if (v < 0.03 && hash(Math.floor(u * 22), seed, 5) < 0.4) return null; // an uneven edge
    const c = hash(k, r, seed + 3);
    if (f < 0.13) return [M.slabDark, -7];
    if (g < 0.07) return [M.slabDark, -4];
    return [c < 0.25 ? M.slabWarm : c < 0.75 ? M.slab : M.slabDark, Math.round((c - 0.5) * 10) + (f > 0.8 ? 3 : 0) + (hash(x, y, 4) < 0.12 ? -3 : 0)];
  };
  const P = (a, b, z) => B(a, b, z), lift = winter ? 0.32 : 0;
  pen.face([P(bw, -A, ze), P(bw, A, ze), P(0, A, zr), P(0, -A, zr)].map(([e, n, z]) => [e, n, z + lift]), slabs(1), { push: 0.3, lift: 0.2 });
  pen.face([P(-bw, A, ze), P(-bw, -A, ze), P(0, -A, zr), P(0, A, zr)].map(([e, n, z]) => [e, n, z + lift]), slabs(2), { push: 0.3, lift: 0.2, both: true });
  // the bargeboards and the slabs' thickness along the front edge
  for (const s of [-1, 1])
    for (let k = 0; k < 8; k++) {
      const z = 0.2 + lift - k * 0.055, m = k < (winter ? 5 : 2) ? (winter ? M.snow : M.slab) : k < 4 ? M.slabDark : M.wood;
      pen.line(P(s * bw, -A, ze + z), P(0, -A, zr + z), m, k === 0 ? 3 : k === 4 ? 2 : -2, { push: 0.9, nrm: fn });
    }
  // the edge of the eaves on the right
  for (let k = 0; k < 4; k++) pen.line(P(bw, -A, ze + lift - k * 0.07), P(bw, A, ze + lift - k * 0.07), winter ? M.snow : k ? M.slabDark : M.slab, -k, { push: 0.6, nrm: sn });
  for (let a = -3; a <= 3; a += 0.3) for (let b = -3.5; b <= 3.5; b += 0.3) { const [x, y] = loc(a, b); raise(x, y, 0.5, Z.eave + RISE * (1 - Math.abs(a) / 3)); }

  // steps up to the door: they stop a hand's breadth before it, so nothing walks across
  for (let k = 0; k < 6; k++) {
    const b = -hl - 0.95 - (5 - k) * 0.4, z = 0.2 + k * 0.5;
    wall(-0.62, b, 0.62, b, z - 0.14, z, (i, j, w) => [M.woodNew, i === 0 || i === w - 1 ? -3 : 1]);
    pen.face([P(-0.62, b, z), P(0.62, b, z), P(0.62, b + 0.42, z), P(-0.62, b + 0.42, z)], () => [winter ? M.snow : M.woodNew, 5], { push: 0.1, both: true, lift: 0.1 });
    if (k) wall(-0.6, b + 0.02, 0.6, b + 0.02, z - 0.5, z - 0.14, () => [M.woodDark, -3]);
  }
  for (const a of [-0.68, 0.68]) for (let k = 0; k < 4; k++) pen.line(P(a, -hl - 3, 0.1 - k * 0.06), P(a, -hl - 0.6, 2.75 - k * 0.06), M.wood, k ? -2 : 3, { push: 0.3, nrm: a < 0 ? fn : sn });
  // the lamp over the door, the mast with the wind gauge, the cabinet by the wall with its one cable
  const lampAt = at(...loc(0.95, -hl - 0.35), Z.mid - 0.32);
  for (const [dx, dy, m] of [[0, 0, M.white], [1, 0, M.white], [0, -1, M.iron], [1, -1, M.iron], [-1, -1, M.iron], [2, -1, M.iron]]) pen.put(lampAt[0] + dx, lampAt[1] + dy, m, fn, 3, 38, ...B(0.9, -hl - 0.8, 3), 0);
  const mast = loc(0, 0.4);
  post(mast[0], mast[1], zr - 0.2, zr + 1.3, 0.05, M.steel, 2);
  const cups = at(mast[0], mast[1], zr + 1.4);
  const [cx, cy] = loc(-hw - 0.7, -hl + 0.9);
  post(cx, cy, -0.1, 1.25, 0.36, M.steel, 2);
  const led = at(cx, cy - 0.4, 1.02);
  raise(cx, cy, 0.4, 1.2);
  const cable = [loc(-hw - 0.7, -hl + 0.9), loc(-hw - 0.32, -hl + 1.1)];
  pen.line(W(...cable[0], 1.1), W(...cable[1], Z.disc + 0.2), M.black, 0, { push: 0.8 });

  // a fence down the slope, a bench, the woodpile under the eaves
  for (let k = 0; k < 7; k++) {
    const x = 5.2 + k * 2.1, y = 44.5 - k * 0.9 + 4, z = hill(x, y), x1 = x + 2.1, y1 = y - 0.9, z1 = hill(x1, y1);
    post(x, y, z - 0.2, z + 1.05, 0.07, M.wood, 1);
    if (k < 6) for (const h of [0.45, 0.85]) pen.line(W(x, y, z + h), W(x1, y1, z1 + h), M.wood, h > 0.6 ? 3 : -1, { push: 0.1, nrm: dir(-0.2, -1, 0.4) });
  }
  wall(-hw + 0.1, -hl + 0.02, -hw + 1.35, -hl + 0.02, 0, 0.95, (i, j) => (((i >> 1) + (j >> 1)) & 1 ? [M.woodNew, Math.round(hash(i >> 1, j >> 1, 6) * 6) - 2] : [M.wood, -3]));

  // where a seam between two walls let one pixel of the hill through, the wall closes it
  for (let y = 1; y < G.h - 1; y++)
    for (let x = 20; x < 184; x++) {
      const i = y * G.w + x;
      let near = 0, from = 0;
      for (const o of [-1, 1, -G.w, G.w, -G.w - 1, -G.w + 1, G.w - 1, G.w + 1]) if (G.mat[i + o] && G.dep[i + o] < (G.mat[i] ? G.dep[i] - 2.5 : 1e9)) (near++, (from ||= i + o));
      if (near > 6) for (const a of [G.mat, G.nrm, G.tone, G.dep, G.e, G.n, G.z]) a[i] = a[from];
    }

  const s0 = at(0, RAILY, railZ(0)), s1 = at(14, RAILY, railZ(14)), end = at(BEND, RAILY - 2.7, 0);
  return {
    near,
    marks: {
      legs,
      cups: [Math.round(cups[0]), Math.round(cups[1])],
      lamp: [Math.round(lampAt[0]), Math.round(lampAt[1])],
      sign: [Math.round(bx), Math.round(by), bd - 2],
      led: [Math.round(led[0]), Math.round(led[1])],
      door: at(...loc(0, -hl), Z.box).slice(0, 2).map(Math.round),
      ground: [-7, -5, -3, 3, 5, 7, 9].map((x) => { const p = at(x, 40.5, hill(x, 40.5)); return [Math.round(p[0]), Math.round(p[1])]; }),
      meadow: [[7.4, 53], [9.6, 56], [8.7, 50], [11.4, 54], [6.4, 58]].map(([x, y]) => { const p = at(x, y, hill(x, y)); return [Math.round(p[0]), Math.round(p[1]), y]; }),
      ridge: at(...loc(0, -A), zr + lift + 0.2).slice(0, 2).map(Math.round),
      rail: { x: s0[0], y: s0[1], dx: (s1[1] - s0[1]) / (s1[0] - s0[0]), k: cam.sx(s0[2]), d: RAILY, end: Math.round(end[0]) },
    },
  };
};

// A house: a box on its own footprint, turned as it stands, under a broad shallow roof. Chalets show their gable to
// the valley, white below and larch above, with rows of windows and balconies; the hotels are tall and plastered; the
// old barns are black from the sun and roofed with slabs of gneiss.

import { M } from "./materials.js";
import { hash, clamp } from "./noise.js";

const UPW = 1.42; // buildings are drawn a little taller than they are
const STOREY = 2.85;

/** The look of a house of the register, from its kind, its age and its size. */
export const look = (h) => {
  const r = (k) => hash(h.id, k, 77), old = h.per && h.per <= 12, big = h.l * h.w > 330;
  const o = { st: clamp(h.st || 2, 1, 8), base: M.plaster, up: M.wood, baseSt: 1, balcony: false, roof: M.slab, flat: false, pitch: 0.42, over: 1.1, win: M.glass, shut: 0, lit: 1 };
  o.roof = r(1) < 0.55 ? M.slab : r(1) < 0.75 ? M.slabWarm : r(1) < 0.92 ? M.slabDark : r(1) < 0.97 ? M.tin : M.copper;
  if (h.k === 3) Object.assign(o, { st: Math.min(o.st, 2), base: M.woodOld, up: M.woodOld, baseSt: 0, win: 0, lit: 0, barn: true, pitch: 0.5 }); // barn, shed
  else if (h.k === 4) Object.assign(o, { st: Math.min(o.st, 2), base: M.concrete, up: M.concrete, flat: r(2) < 0.7, win: r(3) < 0.5 ? M.glass : 0 });
  else if (h.k === 5) Object.assign(o, { base: M.grey, up: M.grey, flat: r(2) < 0.75 });
  else if (h.k === 2 || (big && o.st >= 5)) {
    const c = r(4);
    Object.assign(o, { base: c < 0.4 ? M.plaster : c < 0.7 ? M.cream : M.rose, balcony: r(5) < 0.75, pitch: 0.34, baseSt: Math.max(1, o.st - (r(6) < 0.6 ? 2 : 1)), up: r(7) < 0.7 ? M.wood : M.woodNew, shut: r(8) < 0.35 ? (r(9) < 0.5 ? M.shutter : M.shutterRed) : 0 });
    if (old) o.up = o.base;
  } else if (h.k === 0 || old) Object.assign(o, { up: r(4) < 0.7 ? M.woodOld : M.wood, base: r(5) < 0.5 ? M.stone : M.plaster, balcony: r(6) < 0.4, shut: r(7) < 0.4 ? M.shutter : 0 });
  else Object.assign(o, { up: r(4) < 0.25 ? M.woodOld : r(4) < 0.72 ? M.wood : M.woodNew, base: r(5) < 0.8 ? M.plaster : M.cream, balcony: r(6) < 0.8, baseSt: r(8) < 0.25 ? 2 : 1, shut: r(7) < 0.2 ? M.shutter : 0 });
  return o;
};

/** Paints one house. o: its look; returns its height to the ridge in metres. */
export const house = (pen, land, h, o, winter) => {
  const { cam } = pen, ca = Math.cos(h.a), sa = Math.sin(h.a), K = 1.1;
  let hl = (h.l / 2) * K, hw = (h.w / 2) * K, ux = ca, uy = sa; // u: along the ridge
  // near-square chalets turn their gable to the valley, others carry the ridge along their length
  if (h.l / h.w < 1.45 && !o.flat) {
    const gx = land.z(h.e + 12, h.n) - land.z(h.e - 12, h.n), gy = land.z(h.e, h.n + 12) - land.z(h.e, h.n - 12);
    if (Math.abs(gx * ca + gy * sa) < Math.abs(-gx * sa + gy * ca)) {
      [ux, uy] = [-sa, ca];
      [hl, hw] = [hw, hl];
    }
  }
  const vx = -uy, vy = ux; // v: across the ridge
  const at = (a, b) => [h.e + ux * a + vx * b, h.n + uy * a + vy * b];
  const c = [at(-hl, -hw), at(hl, -hw), at(hl, hw), at(-hl, hw)]; // counter-clockwise on the map
  const zs = c.map((p) => land.z(p[0], p[1])), zb = Math.min(...zs) - 0.5, zg = Math.max(...zs), H = o.st * STOREY * UPW, ze = Math.max(zb + H, zg + H * 0.72);
  const P0 = cam.project(h.e, h.n, zb);
  if (!P0 || P0[0] < -60 || P0[0] > pen.G.w + 60 || P0[1] - 60 > pen.G.h) return 0;
  const d = P0[2], sy = cam.sy(d), rise = o.flat ? 0 : Math.min(hw * o.pitch * UPW, 6.5), sh = STOREY * UPW * sy;
  const over = o.flat ? 0 : o.over * 1.25;
  let face = 0;
  const wallTex = (gable, L) => (i, j, w, hpx, u) => {
    const k = Math.floor(j / sh), jj = j - Math.round(k * sh), top = k >= o.st, m = k < o.baseSt ? o.base : o.up;
    const wood = m === M.wood || m === M.woodNew || m === M.woodOld;
    let tone = wood ? ((j & 1) && sh > 3 ? -2 : 0) + Math.round((hash(h.id, j, 3) - 0.5) * 3) : i === 0 && w > 5 ? -2 : 0;
    if (o.barn) return [m, tone + (hash(i, h.id, 6) < 0.2 ? -3 : 0)];
    if (sh < 1.9) return o.win && w > 3 && j % 3 === 1 && (i + 1) % 3 === 1 && j < hpx - 1 ? glass(k * 40 + i) : [m, tone];
    const cs = Math.max(3, Math.round(3.3 * (w / L))), n = Math.floor((w - 1) / cs), off = Math.floor((w - n * cs) / 2) + (cs > 3 ? 1 : 0), q = i - off, ii = ((q % cs) + cs) % cs;
    const ww = Math.max(1, Math.round(cs * 0.36)), wh = Math.max(1, Math.round(sh * 0.48)), wy = Math.max(1, Math.round(sh * 0.3));
    if (o.balcony && gable && k > 0 && !top && sh >= 2.6 && i > 0 && i < w - 1) {
      if (jj === 0) return [M.woodDark, 0];
      if (jj === 1 && sh > 4.2) return winter || hash(i, k, h.id) > 0.45 ? [o.up === M.woodNew ? M.wood : M.woodNew, 1] : [M.flower, 1];
    }
    if (o.win && !top && q >= 0 && q < n * cs && jj >= wy && jj < wy + wh) {
      if (ii < ww) return glass(k * 40 + Math.floor(q / cs));
      if (o.shut && sh > 4 && (ii === ww || ii === cs - 1)) return [o.shut, 0];
    }
    if (top && gable && Math.abs(u - 0.5) < 0.12 && jj < 2 && o.win) return glass(500);
    return [m, tone];
  };
  const glass = (id) => [o.win, 0, 1 + ((face * 61 + id) % 250)]; // each pane knows its number, for the lights at night
  const box = (a, b, gable) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), tex = wallTex(gable, L);
    face++;
    const zt = gable && rise ? (u) => ze + rise * (1 - Math.abs(2 * u - 1)) : ze;
    pen.wall(a[0], a[1], b[0], b[1], zb, zt, tex);
  };
  pen.own = h.id + 1;
  // the walls that face the drone, each run so that its outside is towards us (the pen skips the others)
  box(c[1], c[0], false);
  box(c[0], c[3], true);
  box(c[3], c[2], false);
  box(c[2], c[1], true);
  // the roof
  const snowy = winter, rt = (slope) => (u, v, x, y) => {
    const t = hash(x, y, h.id);
    if (snowy) return v < 0.12 && t < 0.5 && sy > 0.75 ? [o.roof, -2] : [M.snow, t < 0.12 ? -3 : t > 0.9 ? 1 : 0];
    if (o.roof === M.slab || o.roof === M.slabDark || o.roof === M.slabWarm) return [o.roof, Math.round((t - 0.5) * 7) + ((y & 1) && sy > 0.9 ? -1 : 0)];
    return [o.roof, (x + y) % 3 === 0 ? -1 : 0];
  };
  if (o.flat) {
    pen.face([[...c[0], ze], [...c[1], ze], [...c[2], ze], [...c[3], ze]], (u, v, x, y) => (snowy ? [M.snow, hash(x, y, 4) < 0.1 ? -2 : 0] : [M.flat, Math.round((hash(x >> 1, y >> 1, h.id) - 0.5) * 4)]), { push: 1 });
  } else {
    const a = hl + over * 1.1, b = hw + over, zr = ze + rise + 0.6, zo = ze - (rise / hw) * over + 0.6;
    const R0 = [...at(-a, 0), zr], R1 = [...at(a, 0), zr];
    pen.face([[...at(-a, -b), zo], [...at(a, -b), zo], R1, R0], rt(0), { push: 1.5 });
    pen.face([[...at(a, b), zo], [...at(-a, b), zo], R0, R1], rt(1), { push: 1.5 });
    // chimney
    if (!o.barn && sy > 0.55 && h.l * h.w > 60) {
      const s = hash(h.id, 5, 5) < 0.5 ? -1 : 1, q = at(s * hl * 0.35, hw * 0.25 * -s), p = cam.project(q[0], q[1], zr - 0.4);
      if (p) {
        const hh = Math.max(2, Math.round(2.2 * sy));
        for (let j = 0; j < hh; j++) pen.put(p[0], p[1] - j, j === hh - 1 && snowy ? M.snow : M.stone, 700, j === hh - 1 ? -3 : 1, d - 3, q[0], q[1], zr + 3);
        h.chimney = [Math.floor(p[0]), Math.floor(p[1]) - hh, d];
      }
    }
  }
  return ze + rise - zb;
};

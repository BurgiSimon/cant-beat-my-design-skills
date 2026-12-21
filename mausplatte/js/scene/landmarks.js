// What a visitor looks for: the parish church, the English church on its hill, the rack railway with its viaduct over
// the Findelbach, and the gondola's stations, pylons and ropes.

import { M } from "./materials.js";
import { packN } from "./gbuf.js";
import { RAIL, LIFTS, Way } from "./lines.js";
import { hash } from "./noise.js";

export const CHURCH = { e: 2623825, n: 1096490 };
const ENGLISH = { e: 2623790, n: 1096711 };

/** The houses of the register that make way for the ones drawn here. */
export const skip = (h) => h.k === 9 || (h.k === 8 && Math.hypot(h.e - ENGLISH.e, h.n - ENGLISH.n) < 25) || Math.hypot(h.e - CHURCH.e, h.n - CHURCH.n) < 24 || Math.hypot(h.e - LIFTS.furi[0][0], h.n - LIFTS.furi[0][1]) < 22;

/** A box with a gable roof (or a spire, if hl === hw and rise is steep). */
const gabled = (pen, land, { e, n, a, hl, hw, H, rise, wall, roof, winter, zb = null, over = 0.8, tex }) => {
  const ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux, at = (p, q) => [e + ux * p + vx * q, n + uy * p + vy * q];
  const c = [at(-hl, -hw), at(hl, -hw), at(hl, hw), at(-hl, hw)], z0 = zb ?? Math.min(...c.map((p) => land.z(p[0], p[1]))) - 0.5, ze = z0 + H;
  const side = (p, q, gable) => pen.wall(p[0], p[1], q[0], q[1], z0, gable && rise ? (u) => ze + rise * (1 - Math.abs(2 * u - 1)) : ze, (i, j, w, h, u) => tex?.(i, j, w, h, u, gable) ?? [wall, i === 0 ? -2 : Math.round((hash(i, j, 12) - 0.5) * 2)]);
  side(c[1], c[0], false);
  side(c[0], c[3], true);
  side(c[3], c[2], false);
  side(c[2], c[1], true);
  if (rise) {
    const A = hl + over, B = hw + over, zr = ze + rise + 0.4, zo = ze - (rise / hw) * over + 0.4, rt = (u, v, x, y) => (winter ? [v < 0.1 ? roof : M.snow, hash(x, y, 3) < 0.15 ? -2 : 0] : [roof, Math.round((hash(x, y, 9) - 0.5) * 5)]);
    pen.face([[...at(-A, -B), zo], [...at(A, -B), zo], [...at(A, 0), zr], [...at(-A, 0), zr]], rt, { push: 1.5 });
    pen.face([[...at(A, B), zo], [...at(-A, B), zo], [...at(-A, 0), zr], [...at(A, 0), zr]], rt, { push: 1.5 });
  }
  return { z0, ze, at };
};

const spire = (pen, e, n, a, r, zb, h, roof, winter) => {
  const p = [0, 1, 2, 3].map((k) => [e + Math.cos(a + Math.PI / 4 + (k * Math.PI) / 2) * r, n + Math.sin(a + Math.PI / 4 + (k * Math.PI) / 2) * r, zb]), top = [e, n, zb + h];
  for (let k = 0; k < 4; k++) pen.face([p[k], p[(k + 1) & 3], top, top], (u, v, x, y) => [winter && hash(x, y, 2) < 0.18 ? M.snow : roof, Math.round((hash(x, y, 7) - 0.5) * 4)], { push: 3 });
};

const church = (pen, land, roofs, winter) => {
  const { e, n } = CHURCH, a = 0.35, z = land.z(e, n) - 1;
  gabled(pen, land, { e, n, a, hl: 19, hw: 9, H: 13, rise: 10, wall: M.plaster, roof: M.slabDark, winter, tex: (i, j, w, h, u, gable) => (!gable && w > 12 && j > h * 0.25 && j < h * 0.75 && i % 6 === 3 ? [M.glass, 0] : null) });
  // the tower at the western end, tall and pointed
  const t = [e - Math.cos(a) * 20 + Math.sin(a) * 4, n - Math.sin(a) * 20 - Math.cos(a) * 4], H = 38;
  gabled(pen, land, { e: t[0], n: t[1], a, hl: 5.6, hw: 5.6, H, rise: 0, wall: M.plaster, roof: M.slabDark, winter, tex: (i, j, w, h) => {
    const v = j / h, u = (i + 0.5) / w;
    if (v > 0.66 && v < 0.78 && Math.abs(u - 0.5) < 0.3) return Math.hypot((u - 0.5) * w, (v - 0.72) * h) < w * 0.3 ? [M.white, 2] : null; // the clock
    if (v > 0.84 && v < 0.95 && Math.abs(u - 0.5) < 0.24) return [M.glass, -2]; // the belfry
    return i === 0 ? [M.stone, 0] : null;
  } });
  const zb = Math.min(land.z(t[0], t[1]), z) - 0.5 + H;
  spire(pen, t[0], t[1], a, 8.4, zb, 31, M.slabDark, winter);
  pen.line([t[0], t[1], zb + 30], [t[0], t[1], zb + 36], M.gold, 4, { push: 5 });
  roofs.box(e, n, 19, 9, a, z + 19);
  roofs.box(t[0], t[1], 5, 5, a, zb + 14);
  // the English church, small and grey, on its hill
  const g = ENGLISH, q = gabled(pen, land, { ...g, a: 0.5, hl: 12, hw: 6, H: 7, rise: 7, wall: M.stone, roof: M.slabWarm, winter });
  spire(pen, g.e, g.n, 0.5, 2.4, q.ze + 6, 9, M.slabDark, winter);
  return { tower: [t[0], t[1], zb - 7] };
};

/** The track, a man's height above the land; over the Findelbach and other gullies it runs on arches. */
export const railWay = (land) => {
  const raw = new Way(RAIL, (e, n) => land.z(e, n), 14), p = raw.p, z = p.map((q) => q[2]);
  // a railway climbs evenly: at most 20 %, and no dips
  for (let i = 1; i < p.length; i++) z[i] = Math.min(Math.max(z[i], z[i - 1]), z[i - 1] + 0.205 * (p[i][3] - p[i - 1][3]) + 0.4);
  for (let k = 0; k < 6; k++) for (let i = 1; i < p.length - 1; i++) z[i] = (z[i - 1] + z[i] * 2 + z[i + 1]) / 4;
  p.forEach((q, i) => {
    q[4] = q[2];
    q[2] = z[i] + 1;
  });
  return raw;
};

/** Where no tree may stand: on the track, and just before it as the drone sees it. */
export const corridor = (way, cam) => {
  const set = new Set(), C = 6;
  for (const [e, n, , s] of way.p) {
    if (s > 3300) break;
    const d = Math.hypot(cam.e - e, cam.n - n), dx = (cam.e - e) / d, dy = (cam.n - n) / d;
    for (let r = -10; r < 34; r += 5) for (let q = -8; q <= 8; q += 4) set.add(Math.round((e + dx * r - dy * q) / C) * 65536 + Math.round((n + dy * r + dx * q) / C) - 1e10);
  }
  return (e, n) => set.has(Math.round(e / C) * 65536 + Math.round(n / C) - 1e10);
};

const track = (pen, way, winter) => {
  const p = way.p;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1], air = a[2] - a[4];
    if (air > 6) {
      // the viaduct: a parapet, and piers down to the ground
      for (let k = 0; k < 3; k++) pen.line([a[0], a[1], a[2] - k * 1.1], [b[0], b[1], b[2] - k * 1.1], M.stone, 1 - k, { push: 8, nrm: packN(0.6, 0.5, 0.4) });
      if (i % 2 === 0) for (const o of [-1.4, 0, 1.4]) pen.line([a[0] + o, a[1], a[4]], [a[0] + o, a[1], a[2]], M.stone, o ? -2 : 0, { push: 7, nrm: packN(0.6, 0.5, 0) });
    }
    pen.line([a[0], a[1], a[2] + 0.6], [b[0], b[1], b[2] + 0.6], winter ? M.ballast : M.ballast, 2, { push: 9 });
    pen.line([a[0], a[1], a[2] + 1.7], [b[0], b[1], b[2] + 1.7], M.rail, -4, { push: 10 });
  }
};

const LIFTED = 19; // metres from the ground to the rope at a pylon

/** The ropes of a lift, sagging between the pylons. */
export const rope = (land, pts, side = 0) => {
  const N = pts.length - 1, [x0, y0] = pts[0], [x1, y1] = pts[N], L = Math.hypot(x1 - x0, y1 - y0), ox = (-(y1 - y0) / L) * side, oy = ((x1 - x0) / L) * side;
  const head = pts.map(([e, n], i) => land.z(e, n) + (i === 0 || i === N ? 7 : LIFTED + (i % 3) * 3));
  // a straight rope may not run into the hill between two pylons
  return new Way(pts.map(([e, n]) => [e + ox, n + oy]), (e, n, i, t) => {
    if (i >= N) return head[N];
    const span = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]), z = head[i] + (head[i + 1] - head[i]) * t - ((span * span) / 9000) * 4 * t * (1 - t);
    return Math.max(z, land.z(e, n) + 5);
  }, 24);
};

const lifts = (pen, land, roofs, winter) => {
  const out = {};
  for (const [id, pts] of Object.entries(LIFTS)) {
    const [up, down] = [rope(land, pts, 2.6), rope(land, pts, -2.6)];
    pts.forEach(([e, n], i) => {
      if (i === 0 || i === pts.length - 1) return;
      const z = land.z(e, n), h = LIFTED + (i % 3) * 3, d = Math.hypot(e - pen.cam.e, n - pen.cam.n), w = d < 2400 ? [-0.5, 0.5] : [0];
      for (const o of w) pen.line([e + o, n, z], [e + o, n, z + h + 1], M.steel, o > 0 ? -3 : 2, { push: 60, nrm: packN(0.5, 0.6, 0.1) });
      pen.line([e - 4.6, n + 2.6, z + h + 1], [e + 4.6, n - 2.6, z + h + 1], M.steel, 0, { push: 60 });
    });
    for (const w of [up, down])
      for (let i = 0; i < w.p.length - 1; i++) pen.line(w.p[i], w.p[i + 1], M.steel, -5, { push: 90 });
    out[id] = { up, down };
  }
  // the valley station: a long low hall, open towards the mountain
  const [e, n] = LIFTS.furi[0], a = Math.atan2(LIFTS.furi[1][1] - n, LIFTS.furi[1][0] - e);
  const st = gabled(pen, land, { e: e - Math.cos(a) * 8, n: n - Math.sin(a) * 8, a, hl: 17, hw: 9, H: 11, rise: 4, wall: M.grey, roof: M.tin, winter, tex: (i, j, w, h) => (j > h * 0.35 && j < h * 0.75 && w > 6 && i % 4 !== 0 ? [M.glass, 1] : null) });
  roofs.box(e, n, 17, 9, a, st.ze + 2);
  return out;
};

export const paintLandmarks = (pen, land, roofs, season, rail) => {
  const winter = season === "winter";
  track(pen, rail, winter);
  const lift = lifts(pen, land, roofs, winter);
  return { lift, ...church(pen, land, roofs, winter) };
};

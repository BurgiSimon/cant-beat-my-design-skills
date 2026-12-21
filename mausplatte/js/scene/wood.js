// The trees: larches (gold in October, bare in January), stone pines and spruces between them, and the leafy ones in
// the gardens. Each is a small lit body, so the sun goes round it.

import { M } from "./materials.js";
import { packN } from "./gbuf.js";
import { hash, vnoise, clamp } from "./noise.js";

/** One tree at (e, n), its foot at z. kind: 0 larch, 1 stone pine, 2 spruce, 3 leafy. */
export const tree = (G, cam, e, n, z, height, kind, seed, winter, { tag = 0, scale = 1 } = {}) => {
  const p = cam.project(e, n, z);
  if (!p) return;
  const [cx, by, d] = p, h = Math.round(height * cam.sy(d) * scale), wide = [0.36, 0.5, 0.3, 0.8][kind];
  const hw = Math.max(0.8, (height * cam.sx(d) * wide * scale) / 2);
  if (h < 2) {
    G.put(cx, by - 1, kind === 1 ? M.arve : kind ? M.arveDark : M.larch, 0, -2, d - 3, e, n, z + 8, tag);
    return;
  }
  const f = Math.atan2(e - cam.e, n - cam.n), rx = Math.cos(f), ry = -Math.sin(f), tx = -Math.sin(f), ty = -Math.cos(f);
  const [A, B] = [[M.larch, M.larchDark], [M.arve, M.arveDark], [M.arve, M.arveDark], [M.leaf, M.leafDark]][kind];
  const bare = winter && (kind === 0 || kind === 3), x0 = Math.floor(cx - hw - 1), x1 = Math.ceil(cx + hw + 1), foot = Math.max(1, Math.round(h * (kind === 3 ? 0.22 : kind ? 0.08 : 0.12)));
  const tier = Math.max(2, Math.round(h / (kind ? 5 : 6))), turn = Math.floor(hash(seed, 11) * tier);
  const step = Math.max(5, h / 13), branch = (x, y, j, H, dx, u, r, v) => {
    // each whorl of branches is a skirt: narrow at its top, wide at its hanging rim, dark underneath
    const wob = (hash(Math.floor(dx / 3) + 50, 3, seed) - 0.5) * step * 0.5, q = (j + Math.abs(dx) * 0.42 + wob) / step + hash(seed, 5), k = Math.floor(q), f = q - k; // f: 0 at the rim, 1 at the top
    const w = hw * Math.max(0, 1 - (k - 0.4) / (H / step + 1)) ** 0.9 * (1.05 - 0.55 * f) * (0.85 + 0.3 * hash(k, dx < 0 ? 1 : 2, seed)), a = Math.abs(dx) / Math.max(0.7, w || 0);
    if (a > 1 + (r - 0.5) * 0.3 || (kind === 0 && r > 0.93)) return;
    if (bare && r > (Math.abs(dx) < 1.5 ? 1 : 0.34)) return;
    const c = clamp(dx / Math.max(1, w), -1, 1), m = Math.sqrt(1 - c * c), rim = f < 0.24;
    let mat = rim ? (r < 0.7 ? B : A) : r < 0.16 ? B : A, tone = Math.round((r - 0.5) * 7 + (f - 0.45) * 9), nr = packN(rx * c + tx * m * 0.7, ry * c + ty * m * 0.7, 0.35 + f * 0.5);
    if (winter && !bare && f > 0.3 && r > 0.18 + 0.4 * (1 - f)) (mat = M.snow), (tone = Math.round((r - 0.7) * 6)), (nr = packN(rx * c * 0.5, ry * c * 0.5, 1));
    G.put(x, y, mat, nr, tone, d - 1.5 - m, e + tx * 1.2, n + ty * 1.2, z + v * height + 0.6, tag);
  };
  const big = h > 34; // near ones get real branches, hanging a little at their ends
  for (let j = 0; j < h; j++) {
    const y = Math.round(by) - 1 - j, v = j / h; // 0 at the foot
    if (j < foot) {
      if (h > 6) for (let k = 0; k < Math.max(1, h / 40); k++) G.put(cx + k, y, M.trunk, packN(tx, ty, 0), k * -3, d - 2, e, n, z + 2, tag);
      continue;
    }
    const u = (j - foot) / (h - foot);
    let half;
    if (kind === 0 || kind === 2) half = hw * (1 - u) ** 0.85 * (0.72 + 0.28 * (1 - ((j - foot + turn) % tier) / tier)) + 0.35;
    else if (kind === 1) half = hw * Math.sqrt(Math.max(0, 1 - (u * 1.5 - 0.42) ** 2 * 0.8)) * (u > 0.88 ? 0.6 : 1);
    else half = hw * Math.sqrt(Math.max(0, 1 - (u * 2 - 1) ** 2)) + 0.2;
    for (let x = x0; x <= x1; x++) {
      const s = (x + 0.5 - cx) / Math.max(0.6, half), edge = Math.abs(s), r = hash(x, y, seed);
      if (big && kind !== 3) {
        branch(x, y, j - foot, h - foot, s * half, u, r, v);
        continue;
      }
      if (edge > 1 + (r - 0.5) * 0.35) continue;
      if (bare && r > (edge < 0.25 ? 0.75 : 0.5 - 0.15 * edge)) continue;
      const q = clamp(s, -1, 1), up = kind === 3 ? (u * 2 - 1) * 0.9 + 0.2 : 0.42, k = Math.sqrt(Math.max(0, 1 - q * q));
      let mat = edge > 0.5 && r < 0.35 ? B : (j - foot + turn) % tier === 0 && kind !== 3 && h > 7 ? B : A, tone = Math.round((r - 0.5) * 7 - (1 - u) * 3);
      let nr = packN(rx * q + tx * k * 0.8, ry * q + ty * k * 0.8, up);
      if (winter && !bare && r > 0.4 && (h < 8 ? r > 0.76 - u * 0.25 : (j - foot + turn + Math.round(edge * 1.4)) % tier >= tier - 1)) {
        mat = M.snow;
        nr = packN(rx * q * 0.5, ry * q * 0.5, 1);
        tone = -2;
      }
      G.put(x, y, mat, nr, tone, d - 3 - k * 2, e + tx * 3, n + ty * 3, z + v * height * 1.1 + 3, tag);
    }
  }
};

/** Which tree grows at a place: more larch up at the tree line, more spruce and pine in the shade and lower down. */
export const kindAt = (e, n, z, seed) => {
  const m = vnoise(e / 130, n / 130, 21) * 0.7 + hash(seed, 7, 2) * 0.3 + (z - 1900) / 2600;
  return m > 0.42 ? 0 : hash(seed, 3, 1) < (z > 2000 ? 0.75 : 0.35) ? 1 : 2;
};

/** Every tree of the woods that the picture shows, from the far ones to the near. Calls each(e, n, z, height) too. */
export const paintWood = (G, cam, land, winter, each, clear = () => false) => {
  const rows = [];
  for (let d = 60; d < 7200; d += Math.max(5.2, d * 0.0052)) rows.push(d);
  for (let r = rows.length - 1; r >= 0; r--) {
    const d0 = rows[r], fh = cam.at(cam.FH, d0), gap = Math.max(6.2 / (d0 / fh), 2.1); // columns between two trees
    for (let c = (r & 1) * gap * 0.5 - 20, k = 0; c < G.w + 20; c += gap, k++) {
      const s = r * 2048 + k, d = d0 * (1 + (hash(s, 1) - 0.5) * 0.013), t = (c + (hash(s, 2) - 0.5) * gap * 0.9 - cam.xc) / fh, l = Math.sqrt(1 + t * t);
      const e = cam.e + ((cam.sin + cam.cos * t) / l) * d, n = cam.n + ((cam.cos - cam.sin * t) / l) * d, cov = land.cover(e, n);
      if (cov !== 3) {
        // a few stand alone on the alps and at the wood's edge
        if (!(cov === 1 || cov === 2) || hash(s, 9) > 0.022) continue;
      }
      if (d < 1700 && clear(e, n)) continue;
      const z = land.z(e, n);
      if (z > 2330 + hash(s, 4) * 60) continue;
      const p = cam.project(e, n, z);
      if (!p) continue;
      const x = p[0] | 0, y = p[1] | 0;
      if (x < 0 || x >= G.w || y < 0) continue;
      if (y < G.h && G.dep[y * G.w + x] < d - Math.max(25, d * 0.03)) continue; // behind a crest
      const kind = kindAt(e, n, z, s), height = (kind === 1 ? 13 : 17) * (0.7 + 0.6 * hash(s, 5)) * (z > 2150 ? 0.75 : 1) * (d > 2600 ? 1.35 : 1.15);
      tree(G, cam, e, n, z, height, kind, s, winter);
      each?.(e, n, z, height, kind);
    }
  }
};

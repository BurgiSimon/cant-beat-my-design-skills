// The ground. Along every column of the picture a ray walks out from the drone over the map, and wherever the land
// rises above what is already painted, the pixel learns its place: how far, how high, how steep, and what covers it.

import { M } from "./materials.js";
import { packN } from "./gbuf.js";
import { hash, vnoise, fbm, clamp, smooth } from "./noise.js";

/** Metres above the sea where the snow of each season begins, and how patchy its edge is. */
const SNOW = {
  winter: { line: 1000, soft: 300, steep: 47 },
  spring: { line: 2330, soft: 420, steep: 50 },
  summer: { line: 3260, soft: 420, steep: 43 },
  autumn: { line: 2840, soft: 420, steep: 47 },
};

export const paintGround = (G, cam, land, season) => {
  const { w, h } = G, S = SNOW[season], winter = season === "winter";
  const E0 = 2600000, N0 = 1080000;
  for (let x = 0; x < w; x++) {
    let yb = h, d = 40;
    while (d < 24000 && yb > 0) {
      const t = (x + 0.5 - cam.xc) / cam.at(cam.FH, d), l = Math.sqrt(1 + t * t);
      const se = (cam.sin + cam.cos * t) / l, cn = (cam.cos - cam.sin * t) / l;
      const e = cam.e + se * d, n = cam.n + cn * d, z = land.z(e, n);
      const y = cam.at(cam.YH, d) - ((z - d * d * 6.8e-8 - cam.h) / (d / l)) * cam.at(cam.FV, d);
      const yi = Math.max(0, Math.ceil(y));
      if (yi < yb) {
        const r = Math.max(d < 3200 ? 7 : 11, (d / cam.at(cam.FH, d)) * 1.2);
        const gx = (land.z(e + r, n) - land.z(e - r, n)) / (2 * r), gy = (land.z(e, n + r) - land.z(e, n - r)) / (2 * r);
        const slope = (Math.atan(Math.hypot(gx, gy)) * 180) / Math.PI, nr = packN(-gx, -gy, 1);
        for (let q = yi; q < yb; q++) {
          const i = q * w + x;
          const [mat, tone] = cover(land, e, n, z, gx, gy, slope, d, x, q, S, season, winter);
          G.mat[i] = mat;
          G.tone[i] = tone;
          G.nrm[i] = nr;
          G.dep[i] = d;
          G.e[i] = e - E0;
          G.n[i] = n - N0;
          G.z[i] = z;
        }
        yb = yi;
      }
      d += Math.max(1.2, d * 0.0011);
    }
  }
};

const out = [0, 0];
const cover = (land, e, n, z, gx, gy, slope, d, x, y, S, season, winter) => {
  const c = land.cover(e, n), near = d < 2600;
  // how hollow the place is: snow lies in the couloirs, rock stands out of the ribs
  const r = d > 5000 ? 26 : 16;
  const hollow = (land.z(e + r, n) + land.z(e - r, n) + land.z(e, n + r) + land.z(e, n - r)) / 4 - z;
  const north = gy < 0 ? -1 : 1; // the slope falls to the north where the land rises to the south
  const p = fbm(e / 90, n / 90, 3, 3), fine = hash(x >> 1, y, 5);
  const line = S.line + (north < 0 ? -190 : 160) * clamp(Math.abs(gy)) + (p - 0.5) * S.soft * 2;
  let snowy = Math.min(1.5, (z - line) / S.soft) + hollow * 0.09;
  snowy -= Math.max(0, slope - S.steep) * (winter ? 0.085 : 0.13);
  if (winter && z < 2900) snowy += 0.6;
  let mat, tone = 0;
  const horn = e < 2619600 && n < 1094600 && z > 2900; // the Matterhorn itself
  if (c === 4 && z > 2750) {
    mat = season === "summer" && z < 3150 && p > 0.45 ? M.ice : M.snow;
    if (slope > S.steep + 6) mat = M.rockDark;
  } else if (snowy > (winter ? 0.1 : 0.35) && !(near && (c === 6 || c === 7))) mat = M.snow;
  else if (horn || (z > 2950 && slope > 32) || slope > 46) {
    // gneiss in bands: the strata dip a little to the south-west
    const b = z + (e - 2617000) * 0.16 + (n - 1091700) * 0.1 + (p - 0.5) * 46, s = Math.floor(b / 34), k = hash(s, 0, 9);
    mat = z < 2600 ? M.cliff : k < 0.3 ? M.rockDark : k < 0.72 ? M.rock : M.rockPale;
    tone = Math.round((hash(s, 1, 4) - 0.5) * 5 + (fine - 0.5) * 3 - clamp(hollow, -4, 4));
  } else if (z > 2750 || (c === 0 && z > 2350)) {
    mat = slope > 36 ? M.cliff : M.scree;
    tone = Math.round((p - 0.5) * 9 + (fine - 0.5) * 3);
  } else if (c === 3) {
    mat = M.floor;
    tone = Math.round((fine - 0.5) * 6) - 2;
  } else if (c === 7) mat = M.water;
  else if (c === 6) mat = winter ? M.snow : M.road;
  else if (c === 5) mat = z > 1690 || slope > 20 ? M.gravel : M.paved;
  else if (c === 0) {
    mat = slope > 33 ? M.cliff : p > 0.56 ? M.scree : M.alp;
    tone = Math.round((p - 0.5) * 8 + (fine - 0.5) * 3);
  } else {
    mat = z > 2150 || c === 2 ? M.alp : z < 1700 && slope < 16 ? M.garden : M.meadow;
    if (p > 0.64 && slope > 30) mat = M.cliff;
    tone = Math.round((p - 0.5) * 10 + (vnoise(e / 14, n / 14, 8) - 0.5) * 5 + (fine > 0.93 ? 3 : 0));
  }
  if (mat === M.snow) {
    tone = Math.round((p - 0.5) * 3 - clamp(hollow * 0.4, -2, 2));
    if (winter && near && c === 6) tone = -4; // trodden
    if (winter && near && c === 5) tone = -2;
  }
  out[0] = mat;
  out[1] = tone;
  return out;
};

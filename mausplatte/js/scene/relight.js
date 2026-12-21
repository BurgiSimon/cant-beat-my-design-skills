// From what stands where to colours, for one minute of the day: the light on each surface in a few steps, dithered,
// and the air in front of it. Nothing is painted again: a frame like this costs a few milliseconds.

import { NORMALS } from "./gbuf.js";
import { COUNT } from "./materials.js";
import { BAYER, clamp } from "./noise.js";

const SUN = 8, AMB = 7; // steps of sunlight and of skylight
const SIN = 65; // table size for the gamma

const gamma = (v) => Math.pow(v < 0 ? 0 : v, 1 / 2.2);
const shoulder = (v) => (v > 0.8 ? 0.8 + (1 - Math.exp(-(v - 0.8) * 2.2)) * 0.2 : v);

export class Relight {
  /** G: the geometry buffer; alb: the materials' colours; far, near: the shadow grids (near may be null). */
  constructor(G, alb, far, near, haze = {}) {
    this.G = G;
    this.alb = alb;
    this.far = far;
    this.near = near;
    const n = G.w * G.h, { length = 21000, from = 500, max = 0.78 } = haze;
    this.lut = new Uint8Array(COUNT * SUN * AMB * 3);
    this.sunN = new Float32Array(NORMALS.length / 3);
    this.ambN = new Float32Array(NORMALS.length / 3);
    this.fi = new Int32Array(n);
    this.fu = new Uint8Array(n);
    this.fv = new Uint8Array(n);
    this.ni = new Int32Array(n);
    this.hz = new Uint8Array(n);
    const E = 2600000, N = 1080000;
    for (let i = 0; i < n; i++) {
      if (!G.mat[i]) continue;
      const x = clamp((G.e[i] + E - far.e0) / far.step - 0.5, 0, far.w - 2), y = clamp((far.n1 - N - G.n[i]) / far.step - 0.5, 0, far.h - 2);
      this.fi[i] = (y | 0) * far.w + (x | 0);
      this.fu[i] = (x - (x | 0)) * 255;
      this.fv[i] = (y - (y | 0)) * 255;
      if (near) {
        const u = ((G.e[i] + E - near.e0) / near.step) | 0, v = ((near.n1 - N - G.n[i]) / near.step) | 0;
        this.ni[i] = u > 0 && v > 0 && u < near.w - 1 && v < near.h - 1 ? v * near.w + u : -1;
      } else this.ni[i] = -1;
      const thin = Math.exp(-Math.max(0, G.z[i] - 1700) / 5200);
      this.hz[i] = 255 * max * (1 - Math.exp((-Math.max(0, G.dep[i] - from) / length) * thin));
    }
    this.key = "";
  }

  /** Sets the light: L from light.js. */
  light(L) {
    this.L = L;
    const { alb, lut } = this, day = 1 - L.night;
    for (let m = 0; m < COUNT; m++)
      for (let s = 0; s < SUN; s++)
        for (let a = 0; a < AMB; a++) {
          const k = (m * SUN * AMB + s * AMB + a) * 3, sv = s / (SUN - 1), av = 0.25 + (a / (AMB - 1)) * 1.05;
          for (let c = 0; c < 3; c++) lut[k + c] = 255 * gamma(shoulder(alb[m * 3 + c] * (L.amb[c] * av + L.sun[c] * sv * 1.12)));
        }
    const az = (L.az * Math.PI) / 180, el = (L.el * Math.PI) / 180;
    const lx = Math.sin(az) * Math.cos(el), ly = Math.cos(az) * Math.cos(el), lz = Math.sin(el), gx = Math.sin(az), gy = Math.cos(az);
    const bounce = 0.09 * clamp(L.el / 20) * (L.moon ? 0 : 1), glow = clamp((14 - L.el) / 16) * (L.moon ? 0.3 : 0.42);
    for (let i = 0; i < this.sunN.length; i++) {
      const x = NORMALS[i * 3], y = NORMALS[i * 3 + 1], z = NORMALS[i * 3 + 2];
      this.sunN[i] = Math.max(0, x * lx + y * ly + z * lz) ** 1.25 * 1.06;
      this.ambN[i] = 0.47 + 0.35 * z + (glow + bounce) * (x * gx + y * gy) + (z < 0.5 ? bounce : 0);
    }
    // the mountains' shadows (below the horizon the light still reaches the high places)
    this.far.sweep(L.az, Math.max(L.el, L.moon ? 38 : -2.4));
    if (this.near) this.near.sweep(L.az, Math.max(L.el, 1.2));
    this.floor = !L.moon && L.el < 0.4 ? 0.5 * 6371000 * ((L.el - 0.4) * Math.PI / 180) ** 2 : 0;
  }

  /** Writes the land's colours for the window into out (its stride the window's width); the sky's pixels stay as they are. */
  draw(out, X, Y, W, H, hazeK = 1) {
    const { G, lut, sunN, ambN, fi, fu, fv, ni, hz, L, floor } = this, fs = this.far.s, fw = this.far.w, ns = this.near?.s, { bias = 1.6, edge = 0.6 } = this.near ?? {};
    const [hr, hg, hb] = L.haze, soft = L.moon ? 0.02 : 0.03;
    const { mat, nrm, tone, z: zz } = G;
    for (let y = 0; y < H; y++) {
      const wy = Y + y;
      if (wy < 0 || wy >= G.h) continue;
      for (let x = 0; x < W; x++) {
        const wx = X + x;
        if (wx < 0 || wx >= G.w) continue;
        const i = wy * G.w + wx, m = mat[i];
        if (!m) continue;
        const nn = nrm[i], t = 1 + tone[i] * 0.04, th = BAYER[((wy & 3) << 2) | (wx & 3)];
        let s = sunN[nn];
        if (s > 0) {
          const z = zz[i], k = fi[i], u = fu[i] * 0.00392157, v = fv[i] * 0.00392157;
          const f = (fs[k] * (1 - u) + fs[k + 1] * u) * (1 - v) + (fs[k + fw] * (1 - u) + fs[k + fw + 1] * u) * v;
          let lit = (z + 9 - (f > floor ? f : floor)) * soft + 0.5;
          if (lit < 0) lit = 0;
          else if (lit > 1) lit = 1;
          const q = ni[i];
          if (lit > 0 && q >= 0) {
            const g = (z + bias - ns[q]) * edge + 0.5;
            if (g < lit) lit = g < 0 ? 0 : g;
          }
          s *= lit;
        }
        let si = (s * t * (SUN - 1) + 0.5 + (th - 0.5) * 0.8) | 0, ai = ((ambN[nn] * t) * (AMB - 1) + 0.5 + (th - 0.5) * 0.7) | 0;
        if (si > SUN - 1) si = SUN - 1;
        if (ai < 0) ai = 0;
        else if (ai > AMB - 1) ai = AMB - 1;
        const c = (m * SUN * AMB + si * AMB + ai) * 3, a = hz[i] * hazeK * 0.00392157;
        out[y * W + x] = 0xff000000 | ((lut[c + 2] + (hb - lut[c + 2]) * a) << 16) | ((lut[c + 1] + (hg - lut[c + 1]) * a) << 8) | (lut[c] + (hr - lut[c]) * a);
      }
    }
  }
}

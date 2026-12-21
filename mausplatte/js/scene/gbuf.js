// What the picture is painted into: not colours but, for every pixel, what stands there. Its material, which way it
// faces, a little tone of its own, how far away it is, and the place on the map it belongs to. relight.js turns that into colours for any
// minute of the day.

const RINGS = 32, SECT = 64;

/** A normal as a number: how far it leans from straight up (32 steps to 120°) and towards where (64 steps). */
export const packN = (x, y, z) => {
  const l = Math.hypot(x, y, z) || 1;
  const r = Math.min(RINGS - 1, Math.round((Math.acos(Math.max(-1, Math.min(1, z / l))) / 2.0944) * (RINGS - 1)));
  const s = Math.round((Math.atan2(y, x) / (2 * Math.PI)) * SECT) & (SECT - 1);
  return r * SECT + s;
};
export const NORMALS = (() => {
  const out = new Float32Array(RINGS * SECT * 3);
  for (let r = 0; r < RINGS; r++)
    for (let s = 0; s < SECT; s++) {
      const t = (r / (RINGS - 1)) * 2.0944, a = (s / SECT) * 2 * Math.PI, k = (r * SECT + s) * 3;
      out[k] = Math.sin(t) * Math.cos(a);
      out[k + 1] = Math.sin(t) * Math.sin(a);
      out[k + 2] = Math.cos(t);
    }
  return out;
})();
export const UP = packN(0, 0, 1);

export class GBuf {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    const n = w * h;
    this.mat = new Uint8Array(n); // 0: sky
    this.nrm = new Uint16Array(n);
    this.tone = new Int8Array(n); // -20 … 20, in 1/25 of the brightness
    this.dep = new Float32Array(n).fill(1e9); // metres from the drone
    this.e = new Float32Array(n); // place on the map, from (2600000, 1080000)
    this.n = new Float32Array(n);
    this.z = new Float32Array(n);
    this.tag = new Uint8Array(n); // what a click there means
    this.own = new Uint16Array(n); // whose it is: a house's number + 1
    this.win = new Uint8Array(n); // which of its windows, 0 if none
  }

  /** One pixel of a thing at (e, n, z), dep metres away, if nothing nearer stands there already. */
  put(x, y, mat, nrm, tone, dep, e, n, z, tag = 0) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    const i = y * this.w + x;
    if (dep > this.dep[i]) return false;
    this.mat[i] = mat;
    this.nrm[i] = nrm;
    this.tone[i] = tone;
    this.dep[i] = dep;
    this.e[i] = e - 2600000;
    this.n[i] = n - 1080000;
    this.z[i] = z;
    this.tag[i] = tag;
    this.own[i] = this.win[i] = 0;
    return true;
  }
}

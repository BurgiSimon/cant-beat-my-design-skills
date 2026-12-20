import { EX, G, H, HILLS, HY, K, PLAIN, VPX, W, elev, mapV, unpack, vp } from "./geometry.js";

// The ground, found by marching out from the drone along every column of the picture: each step a little farther
// (the steps grow with the distance), the ground's row there, and every pixel row it newly rises past takes the point
// of the ground it shows: u and v (metres to the side and ahead), its height, and how it faces. What a nearer rise
// hides stays hidden, so the Rain's crest cuts the back of the hill off, and the Chilchban's flank the plain behind it.
// The painters then colour each pixel from where it is on the ground (terrain.js).

const NEAR = 205; // metres ahead of the drone where the march starts (just below the picture's bottom edge)
const FAR = 4200; // and where it ends: the far side of the back ridge
const FLAT = Math.min(...HILLS.map((b) => b.v - b.rv)); // nearer than this the ground is level

/** The slope of the ground at (u, v): the rise in metres per metre across and ahead, as drawn (with EX). */
const slope = { su: 0, sv: 0 };
export function slopeAt(u, v) {
  let su = 0;
  let sv = 0;
  for (const b of HILLS) {
    const du = (u - b.u) / b.ru;
    const dv = (v - b.v) / b.rv;
    const r2 = du * du + dv * dv;
    if (r2 >= 1) continue;
    const k = -4 * b.h * (1 - r2);
    su += (k * du) / b.ru;
    sv += (k * dv) / b.rv;
  }
  slope.su = su * EX;
  slope.sv = sv * EX;
  return slope; // shared: read it before the next call
}

/**
 * March the ground. Returns per pixel u, v, height and the distance as the view has it (NaN where no ground shows:
 * the sky and the far mountains), and per column the highest row the ground reaches.
 */
export function marchGround() {
  const n = W * H;
  const U = new Float32Array(n).fill(NaN);
  const V = new Float32Array(n).fill(NaN);
  const E = new Float32Array(n).fill(NaN);
  const D = new Float32Array(n); // the distance as the view has it (for the depth plane and the haze)
  const top = new Int16Array(W).fill(H);
  // the steps are the same for every column: their distances, and those distances as the lens has them
  const steps = [];
  for (let w = NEAR; w < FAR; w += Math.max(0.5, w * 0.008)) steps.push(w);
  const ws = Float64Array.from(steps);
  const vps = ws.map(vp);
  const lift = G * EX;
  for (let x = 0; x < W; x++) {
    const px = (x + 0.5 - VPX) / G;
    let cover = H; // the pixel rows from here down are covered
    let pu = 0;
    let pv = 0;
    let pe = 0;
    let pw = NEAR;
    let py = Infinity;
    for (let k = 0; k < ws.length; k++) {
      const w = ws[k];
      const u = unpack(px * vps[k]);
      const v = mapV(u, w, pv + (w - pw));
      const e = v < FLAT ? PLAIN : elev(u, v);
      const y = HY + (K - lift * (e - PLAIN)) / vps[k];
      while (cover > 0 && cover - 0.5 >= y) {
        const r = cover - 1;
        const t = py > y && py !== Infinity ? Math.min(1, Math.max(0, (py - (r + 0.5)) / (py - y))) : 1;
        const i = r * W + x;
        U[i] = pu + (u - pu) * t;
        V[i] = pv + (v - pv) * t;
        E[i] = pe + (e - pe) * t;
        D[i] = pw + (w - pw) * t;
        cover = r;
      }
      pu = u;
      pv = v;
      pe = e;
      pw = w;
      py = y;
    }
    top[x] = cover;
  }
  return { U, V, E, D, top };
}


/** The highest row the ground reaches in one column (for the page's framing: the hills' skyline). */
export function crestRow(x) {
  const px = (x + 0.5 - VPX) / G;
  let top = H;
  for (let w = NEAR; w < FAR; w += Math.max(1, w * 0.01)) {
    const vpw = vp(w);
    const u = unpack(px * vpw);
    const y = HY + (K - G * EX * (elev(u, mapV(u, w)) - PLAIN)) / vpw;
    if (y < top) top = y;
  }
  return top;
}

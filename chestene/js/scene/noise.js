// Seeded randomness, so the village is the same village on every visit.

export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (lo, hi) => lo + (hi - lo) * next();
  next.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * next());
  next.pick = (list) => list[Math.floor(next() * list.length)];
  next.chance = (p) => next() < p;
  return next;
}

/** A hash of two integers to [0, 1). */
export function hash2(x, y, seed = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const smooth = (t) => t * t * (3 - 2 * t);

/** 1D value noise in [0, 1). */
export function noise1(x, seed = 0) {
  const i = Math.floor(x);
  const f = x - i;
  return hash2(i, 0, seed) * (1 - smooth(f)) + hash2(i + 1, 0, seed) * smooth(f);
}

/** Fractal 1D noise in roughly [0, 1). */
export function fbm1(x, seed = 0, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += noise1(x, seed + o * 17) * amp;
    norm += amp;
    x *= 2.03;
    amp *= 0.5;
  }
  return sum / norm;
}

/**
 * 2D value noise in [0, 1), from a table of 256 × 256 hashed values (one table per seed, made on first use), smoothly
 * interpolated between them: fast enough for the painters that ask for it at every pixel. It repeats every 256 units,
 * far beyond what any one painter shows.
 */
const tables = new Map();
export function tnoise2(x, y, seed = 0) {
  let t = tables.get(seed);
  if (!t) {
    t = new Float32Array(65536);
    for (let i = 0; i < 65536; i++) t[i] = hash2(i & 255, i >> 8, seed);
    tables.set(seed, t);
  }
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x0 = ix & 255;
  const x1 = (ix + 1) & 255;
  const y0 = (iy & 255) << 8;
  const y1 = ((iy + 1) & 255) << 8;
  const a = t[y0 | x0];
  const b = t[y0 | x1];
  const c = t[y1 | x0];
  const d = t[y1 | x1];
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** The 4 × 4 Bayer matrix, for ordered dithering: bayer(x, y) is in [0, 1). */
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x, y) => (B4[((y & 3) << 2) | (x & 3)] + 0.5) / 16;

/** Pick between two colours by a share t in [0, 1], through the Bayer pattern: clean dither, no noise. */
export const dither = (x, y, a, b, t) => (bayer(x, y) < t ? b : a);

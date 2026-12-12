// Room III — the materials of the print, made procedurally: the sheet of washi (its formation, kozo fibres and the odd
// fleck of bark), the figure of each cherry block's grain, the goma-zuri speckle of ink pressed up through the paper's
// fibres (together, how unevenly a block takes until the baren has been over it enough), the baren's flat pad, and the
// wood of the blocks as cut. Everything is seeded, so the same sheet comes back at every size.

/** A canvas of a size (an OffscreenCanvas would do, but drawImage from it into a visible 2D canvas is uneven). */
export function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

// ── seeded value noise, enough for paper and wood ──
function hash(x, y, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed), c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, seed, oct = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise(x, y, seed + i * 31);
    n += a;
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 5.7;
    a *= 0.5;
  }
  return s / n;
}
// a small seeded generator for the strokes (fibres, flecks)
function rng(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Paint a sheet of washi into a canvas of w × h device px: the paper's own colour, a cloudy formation where the pulp
 * lay thicker or thinner, long translucent kozo fibres, and a few flecks of bark (chiri). `unit` is the size of one CSS
 * px in device px, so fibres keep their width whatever the screen.
 */
export function paintWashi(c, w, h, { color = [241, 233, 215], seed = 7, unit = 1 } = {}) {
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const x = c.getContext("2d");
  // the formation: a low-resolution field of lightness, laid in smooth (the eye reads it as cloud in the sheet)
  const fw = Math.max(8, Math.round(c.width / 10)), fh = Math.max(8, Math.round(c.height / 10));
  const f = canvas(fw, fh);
  const fx = f.getContext("2d");
  const img = fx.createImageData(fw, fh);
  const aspect = c.width / c.height;
  for (let j = 0; j < fh; j++)
    for (let i = 0; i < fw; i++) {
      const u = (i / fw) * aspect * 5, v = (j / fh) * 5;
      const cloud = fbm(u, v, seed, 4) - 0.5; // ±0.5
      const fine = noise(u * 9, v * 9, seed + 3) - 0.5;
      const k = 1 + cloud * 0.045 + fine * 0.012;
      const p = (j * fw + i) * 4;
      img.data[p] = color[0] * k;
      img.data[p + 1] = color[1] * k;
      img.data[p + 2] = color[2] * (k - cloud * 0.012); // thicker pulp is a shade warmer
      img.data[p + 3] = 255;
    }
  fx.putImageData(img, 0, 0);
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = "high";
  x.drawImage(f, 0, 0, c.width, c.height);

  // kozo fibres: long, thin, translucent; most lie a little lighter than the sheet, a few catch a little dirt
  const r = rng(seed * 977 + 13);
  const area = (c.width / unit) * (c.height / unit);
  const count = Math.round(area / 700);
  x.lineCap = "round";
  for (let n = 0; n < count; n++) {
    const len = (18 + Math.pow(r(), 1.6) * 110) * unit;
    const a = r() * Math.PI * 2;
    const x0 = r() * c.width, y0 = r() * c.height;
    const bend = (r() - 0.5) * len * 0.28;
    const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len;
    const mx = (x0 + x1) / 2 - Math.sin(a) * bend, my = (y0 + y1) / 2 + Math.cos(a) * bend;
    const dark = r() < 0.16;
    x.strokeStyle = dark ? `rgba(118, 96, 64, ${0.05 + r() * 0.05})` : `rgba(255, 253, 246, ${0.12 + r() * 0.22})`;
    x.lineWidth = (0.45 + r() * 0.7) * unit;
    x.beginPath();
    x.moveTo(x0, y0);
    x.quadraticCurveTo(mx, my, x1, y1);
    x.stroke();
  }
  // chiri: the odd fleck of bark left in the pulp
  const flecks = Math.round(area / 26000);
  for (let n = 0; n < flecks; n++) {
    const s = (0.6 + r() * 1.4) * unit;
    x.fillStyle = `rgba(92, 70, 44, ${0.18 + r() * 0.22})`;
    x.save();
    x.translate(r() * c.width, r() * c.height);
    x.rotate(r() * Math.PI);
    x.fillRect(-s, -s * 0.35, s * 2, s * 0.7);
    x.restore();
  }
  return c;
}

/**
 * The figure of a cherry block (mokume), as how readily its face gives up ink (alpha 0..1), into a canvas of w × h:
 * growth rings running roughly along the block, bunching where the tree grew slowly and spreading where it grew fast,
 * wandering with the board; the hard latewood a narrow line that takes less ink; fibres in short streaks along them.
 * It is broad, so a quarter of the plate's size is plenty (the press lays it in smooth). `angle` (radians): how far this
 * board's grain runs off the horizontal.
 */
export function paintGrain(c, w, h, seed = 1, angle = 0) {
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const x = c.getContext("2d");
  const img = x.createImageData(c.width, c.height);
  const d = img.data;
  const A = c.width / c.height;
  const ca = Math.cos(angle), sa = Math.sin(angle);
  const rings = 13 + (seed % 5) * 2.2; // rings across the block's height
  const ph = hash(seed, 7, 3) * 6.283; // where in the log this board was cut
  for (let j = 0; j < c.height; j++) {
    const v0 = j / c.height;
    for (let i = 0; i < c.width; i++) {
      const u0 = (i / c.width) * A;
      const u = u0 * ca + v0 * sa, v = v0 * ca - u0 * sa;
      // the years: fast and slow growth (the spacing breathes), and the board's figure (the rings wander)
      const t = v + 0.03 * Math.sin(v * 6.1 + ph) + 0.018 * Math.sin(v * 15.7 + ph * 2.3);
      const ring = t * rings + (fbm(u * 0.8, v * 2.1, seed, 3) - 0.5) * 2.4;
      const s = 0.5 + 0.5 * Math.cos(ring * Math.PI * 2);
      const late = s * s * s * s * s * s;
      const fib = noise(u * 3.2, ring * 2.7, seed + 5);
      const a = 1 - 0.42 * late - 0.2 * fib * fib;
      const p = (j * c.width + i) * 4;
      d[p] = d[p + 1] = d[p + 2] = 0;
      d[p + 3] = a * 255;
    }
  }
  x.putImageData(img, 0, 0);
  return c;
}

/** The specks in which paper first takes ink from a block (goma-zuri, "sesame printing": its fibres touch the block
 *  in specks before they touch it everywhere), as alpha 0..1 at w × h: clusters of a px or two, with gaps. */
export function speckle(w, h, seed = 1) {
  const c = canvas(w, h);
  const x = c.getContext("2d");
  const img = x.createImageData(c.width, c.height);
  const d = img.data;
  for (let j = 0; j < c.height; j++)
    for (let i = 0; i < c.width; i++) {
      const n = 0.62 * noise(i * 0.55, j * 0.62, seed) + 0.38 * hash(i, j, seed + 1);
      const k = Math.min(1, Math.max(0, (n - 0.18) / 0.62));
      d[(j * c.width + i) * 4 + 3] = (0.3 + 0.7 * k * k * (3 - 2 * k)) * 255;
    }
  x.putImageData(img, 0, 0);
  return c;
}

/** The baren's contact: a soft, slightly flattened pad (alpha), drawn once and stamped scaled. */
export function paintBrush(size = 96) {
  const c = canvas(size, size);
  const x = c.getContext("2d");
  const img = x.createImageData(size, size);
  const h = size / 2;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const dx = (i + 0.5 - h) / h, dy = (j + 0.5 - h) / h;
      const r = Math.sqrt(dx * dx + dy * dy);
      // flat over most of the pad (a baren bears evenly), falling off softly over its rim
      const q = Math.min(1, Math.max(0, (1 - r) / 0.45));
      const a = q * q * (3 - 2 * q);
      img.data[(j * size + i) * 4 + 3] = a * 255;
    }
  x.putImageData(img, 0, 0);
  return c;
}

/** A bare cherry block for a thumbnail: pale wood, its grain in faint lines, and the carved-away ground a shade
 *  lower (darker), into w × h device px. */
export function paintWood(c, w, h, seed = 3) {
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const x = c.getContext("2d");
  const img = x.createImageData(c.width, c.height);
  const A = c.width / c.height;
  for (let j = 0; j < c.height; j++) {
    const v = j / c.height;
    for (let i = 0; i < c.width; i++) {
      const u = (i / c.width) * A;
      const warp = (fbm(u * 0.8, v * 2, seed, 3) - 0.5) * 2.2;
      const g = Math.pow(0.5 + 0.5 * Math.sin((v * 9 + warp) * Math.PI * 2), 3);
      const chisel = noise(u * 30, v * 4, seed + 2) - 0.5; // gouge marks in the cleared ground
      const k = 1 - g * 0.1 + chisel * 0.05;
      const p = (j * c.width + i) * 4;
      img.data[p] = 196 * k;
      img.data[p + 1] = 168 * k;
      img.data[p + 2] = 132 * k;
      img.data[p + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  return c;
}

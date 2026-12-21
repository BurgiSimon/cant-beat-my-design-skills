// The lens. It is the panorama painters' trick: near things are seen from high above with a short lens, far things
// from low down with a long one, and in between the two melt into each other. So the village lies spread out below, the
// Matterhorn stands as tall over it as it feels, and the wooded steps between them are pushed together. Every place
// still has exactly one spot in the picture (the tables below only depend on how far away it is).

const STEP = 20, FAR = 26000;

/** Monotone cubic through the knots, over the logarithm of the distance. */
const table = (knots, vals) => {
  const x = knots.map(Math.log), n = x.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((vals[i + 1] - vals[i]) / (x[i + 1] - x[i]));
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else {
      const h0 = x[i] - x[i - 1], h1 = x[i + 1] - x[i], w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  const out = new Float32Array(FAR / STEP + 2);
  for (let k = 0; k < out.length; k++) {
    const u = Math.min(x[n - 1], Math.max(x[0], Math.log(Math.max(1, k * STEP))));
    let i = 0;
    while (i < n - 2 && u > x[i + 1]) i++;
    const h = x[i + 1] - x[i], t = (u - x[i]) / h, t2 = t * t, t3 = t2 * t;
    out[k] = vals[i] * (2 * t3 - 3 * t2 + 1) + m[i] * h * (t3 - 2 * t2 + t) + vals[i + 1] * (3 * t2 - 2 * t3) + m[i + 1] * h * (t3 - t2);
  }
  return out;
};

export class Camera {
  /** at (e, n), h metres above the sea, looking to az degrees; xc is the column straight ahead; the knots in metres. */
  constructor({ e, n, h, az, xc, knots, fh, fv, yh }) {
    Object.assign(this, { e, n, h, az: (az * Math.PI) / 180, xc });
    this.FH = table(knots, fh);
    this.FV = table(knots, fv);
    this.YH = table(knots, yh);
    this.sin = Math.sin(this.az);
    this.cos = Math.cos(this.az);
  }

  at(T, d) {
    const u = d / STEP, i = u | 0;
    return i >= T.length - 2 ? T[T.length - 2] : T[i] + (T[i + 1] - T[i]) * (u - i);
  }

  /** Where a place in the world stands in the picture: [column, row, distance], or null behind the drone. */
  project(e, n, z, out = [0, 0, 0]) {
    const x = e - this.e, y = n - this.n, d = Math.hypot(x, y), f = x * this.sin + y * this.cos, r = x * this.cos - y * this.sin;
    if (f < 8) return null;
    out[0] = this.xc + (r / f) * this.at(this.FH, d);
    out[1] = this.at(this.YH, d) - ((z - d * d * 6.8e-8 - this.h) / f) * this.at(this.FV, d);
    out[2] = d;
    return out;
  }

  /** Pixels to a metre at this distance, across and upwards. */
  sx(d) {
    return this.at(this.FH, d) / d;
  }
  sy(d) {
    return this.at(this.FV, d) / d;
  }
}

/** The drone over the Wiesti, looking south-west over the village to the Matterhorn. */
export const VILLAGE = { W: 1088, H: 680, e: 2624900, n: 1096900, h: 1985, az: 236.4, xc: 620,
  knots: [200, 600, 1100, 1700, 2600, 4000, 5600, 8000, 9400, 20000],
  fh: [900, 900, 900, 950, 1020, 1180, 1330, 1470, 1500, 1500],
  fv: [690, 690, 690, 660, 570, 520, 560, 1400, 1640, 1640],
  yh: [166, 168, 176, 188, 228, 286, 318, 446, 475, 475] };

/** The shore of the Stellisee, 2537 m, for the foot of the page. */
export const LAKE = { W: 1088, H: 420, e: 2628120, n: 1095852, h: 2543, az: 249.4, xc: 600,
  knots: [200, 600, 1100, 1700, 2600, 4000, 5600, 8000, 9400, 20000],
  fh: Array(10).fill(1500), fv: Array(10).fill(1600), yh: Array(10).fill(290) };

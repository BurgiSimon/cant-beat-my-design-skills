// Drawing things that stand on the map into the geometry buffer: walls, roofs, lines.

import { packN } from "./gbuf.js";

const p4 = () => [0, 0, 0];

export class Pen {
  constructor(G, cam) {
    this.G = G;
    this.cam = cam;
    this.a = p4();
    this.b = p4();
    this.c = p4();
    this.d = p4();
    this.a2 = p4();
    this.b2 = p4();
    this.own = 0;
    this.tag = 0;
    this.clear = 4.5; // how far in front of a wall its light is looked up, metres
  }

  put(x, y, mat, nrm, tone, dep, e, n, z, win = 0) {
    const ok = this.G.put(x, y, mat, nrm, tone, dep, e, n, z, this.tag);
    if (ok) {
      const i = (y | 0) * this.G.w + (x | 0);
      this.G.own[i] = this.own;
      this.G.win[i] = win;
    }
    return ok;
  }

  /**
   * An upright wall from (e0, n0) to (e1, n1), zb to zt metres (zt may be a function of 0..1 along it). Drawn only if
   * its outside faces the drone (the outside is to the left of the way from the first point to the second).
   * tex(i, j, w, h, u) gives [mat, tone, light, normal] for column i of w and row j of h above the foot, or null for a hole;
   * light numbers the windows and lamps (0: none), normal may be left out.
   */
  wall(e0, n0, e1, n1, zb, zt, tex, push = 0) {
    const { cam } = this, A = cam.project(e0, n0, zb, this.a), B = cam.project(e1, n1, zb, this.b);
    if (!A || !B || A[0] >= B[0]) return 0; // seen from outside, the wall runs from the left to the right
    const L = Math.hypot(e1 - e0, n1 - n0) || 1, nx = -(n1 - n0) / L, ny = (e1 - e0) / L, nr = packN(-nx, -ny, 0);
    const x0 = Math.round(A[0]), x1 = Math.max(x0 + 1, Math.round(B[0])), w = x1 - x0, fn = typeof zt === "function";
    const s = cam.sy((A[2] + B[2]) / 2);
    for (let x = x0; x < x1; x++) {
      const u = (x + 0.5 - x0) / w, d = A[2] + (B[2] - A[2]) * u, yb = Math.round(A[1] + (B[1] - A[1]) * u);
      const z1 = fn ? zt(u) : zt, h = Math.max(1, Math.round((z1 - zb) * s));
      const e = e0 + (e1 - e0) * u, n = n0 + (n1 - n0) * u;
      for (let j = 0; j < h; j++) {
        const t = tex(x - x0, j, w, h, u);
        // the light is looked up a little in front of the wall, clear of its own shadow
        if (t) this.put(x, yb - 1 - j, t[0], t[3] ?? nr, t[1], d - push, e - nx * this.clear, n - ny * this.clear, zb + ((j + 0.5) / h) * (z1 - zb), t[2] || 0);
      }
    }
    return w;
  }

  /** A flat four-cornered face (roofs): corners as [e, n, z], going round. tex(u, v, x, y): u along the first edge, v away from it. */
  face(P, tex, { push = 0, both = false, lift = 1.5 } = {}) {
    const { cam } = this, Q = P.map((p) => cam.project(p[0], p[1], p[2]));
    if (Q.some((q) => !q)) return false;
    let ar = 0;
    for (let i = 0; i < 4; i++) {
      const a = Q[i], b = Q[(i + 1) & 3];
      ar += a[0] * b[1] - b[0] * a[1];
    }
    if (!both && ar >= 0) return false;
    const [a, b, , d] = P, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nz < 0) [nx, ny, nz] = [-nx, -ny, -nz];
    const nr = packN(nx, ny, nz);
    for (const [i, j, k, uv] of [[0, 1, 2, [0, 0, 1, 0, 1, 1]], [0, 2, 3, [0, 0, 1, 1, 0, 1]]]) {
      const A = Q[i], B = Q[j], C = Q[k], den = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]);
      if (Math.abs(den) < 1e-6) continue;
      const xa = Math.floor(Math.min(A[0], B[0], C[0])), xb = Math.ceil(Math.max(A[0], B[0], C[0])), ya = Math.floor(Math.min(A[1], B[1], C[1])), yb = Math.ceil(Math.max(A[1], B[1], C[1]));
      for (let y = ya; y <= yb; y++)
        for (let x = xa; x <= xb; x++) {
          const px = x + 0.5, py = y + 0.5;
          const s = ((B[1] - C[1]) * (px - C[0]) + (C[0] - B[0]) * (py - C[1])) / den, t = ((C[1] - A[1]) * (px - C[0]) + (A[0] - C[0]) * (py - C[1])) / den, r = 1 - s - t;
          if (s < -1e-4 || t < -1e-4 || r < -1e-4) continue;
          const u = uv[0] * s + uv[2] * t + uv[4] * r, v = uv[1] * s + uv[3] * t + uv[5] * r, m = tex(u, v, x, y);
          if (!m) continue;
          const pa = P[i], pb = P[j], pc = P[k];
          this.put(x, y, m[0], m[2] ?? nr, m[1], A[2] * s + B[2] * t + C[2] * r - push, pa[0] * s + pb[0] * t + pc[0] * r, pa[1] * s + pb[1] * t + pc[1] * r, pa[2] * s + pb[2] * t + pc[2] * r + lift);
        }
    }
    return true;
  }

  /** A thin line between two places (cables, rails, poles). */
  line(p, q, mat, tone = 0, { push = 2, nrm = 0, every = 0 } = {}) {
    const A = this.cam.project(p[0], p[1], p[2]), B = this.cam.project(q[0], q[1], q[2]);
    if (!A || !B) return;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(B[0] - A[0]), Math.abs(B[1] - A[1]))));
    for (let i = 0; i <= n; i++) {
      if (every && i % every) continue;
      const t = i / n;
      this.put(Math.floor(A[0] + (B[0] - A[0]) * t), Math.floor(A[1] + (B[1] - A[1]) * t), mat, nrm, tone, A[2] + (B[2] - A[2]) * t - push, p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t + 2);
    }
  }
}

// The map: one file (assets/zermatt.bin.gz) with the federal terrain model, the land's cover, the village's streets and
// river, and every house of the VECTOR25 footprints with its storeys, kind and age from the building register.
// tools/pack.py makes it. Heights are stored as the error of a plane predictor, low bytes and then high bytes, and then
// a bit for each cell that some camera sees.

const unplane = (b, off, w, h, q, masked) => {
  const n = w * h, hi = off + n, seen = hi + n, out = new Float32Array(n);
  let up = new Int32Array(w), row = new Int32Array(w);
  for (let i = 0, k = 0; i < h; i++) {
    let l = 0, ul = 0;
    for (let j = 0; j < w; j++, k++) {
      const z = b[off + k] | (b[hi + k] << 8), r = z & 1 ? -((z + 1) >> 1) : z >> 1;
      const u = i ? up[j] : 0;
      const v = r + (i && j ? u + l - ul : j ? l : u);
      row[j] = v;
      out[k] = masked && !(b[seen + (k >> 3)] & (128 >> (k & 7))) ? NaN : v * q;
      l = v;
      ul = u;
    }
    [up, row] = [row, up];
  }
  return out;
};

const inflate = async (buf) => {
  const d = new Uint8Array(buf);
  if (d[0] !== 0x1f || d[1] !== 0x8b) return d; // a server that unpacked it on the way
  const s = new Blob([d]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(s).arrayBuffer());
};

export const decode = (d) => {
  const n = new DataView(d.buffer, d.byteOffset).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(d.subarray(4, 4 + n)));
  const at = 4 + n, out = {};
  for (const [k, m] of Object.entries(head)) {
    const off = at + m.off;
    if (m.q) out[k] = { ...m, a: unplane(d, off, m.w, m.h, m.q, m.m) };
    else if (k === "houses") {
      const v = new DataView(d.buffer, d.byteOffset + off), H = [];
      for (let i = 0; i < m.n; i++) {
        const g = (f) => v.getInt16((f * m.n + i) * 2, true);
        H.push({ id: i, e: 2622000 + g(0) / 2, n: 1094000 + g(1) / 2, l: g(2) / 2, w: g(3) / 2, a: (g(4) * Math.PI) / 180, st: g(5), k: g(6), per: g(7) });
      }
      out.houses = H;
    } else out[k] = { ...m, a: d.slice(off, off + m.len) };
  }
  return out;
};

export const loadMap = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`map: ${r.status}`);
  return decode(await inflate(await r.arrayBuffer()));
};

/** The land's height, from the finest grid that covers the place. */
export class Land {
  constructor(map) {
    this.map = map;
    this.grids = [map.near, map.horn, map.mid, map.far].map((g) => ({ ...g, x1: g.e0 + g.w * g.step, y0: g.n1 - g.h * g.step }));
  }

  /** Bilinear height at (e, n), metres. */
  z(e, n) {
    for (let i = 0; i < 4; i++) {
      const g = this.grids[i], s = g.step;
      if (e > g.e0 + s && e < g.x1 - s && n < g.n1 - s && n > g.y0 + s) {
        const x = (e - g.e0) / s - 0.5, y = (g.n1 - n) / s - 0.5, xi = x | 0, yi = y | 0, u = x - xi, v = y - yi;
        const k = yi * g.w + xi, a = g.a;
        const r = (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + g.w] * (1 - u) + a[k + g.w + 1] * u) * v;
        if (r === r) return r; // cells no camera sees are not stored: the next coarser grid has them
      }
    }
    return 1500;
  }

  /** The cover at (e, n): 0 rock, 1 meadow, 2 alpine grass, 3 wood, 4 ice; in the village 5 paved, 6 road, 7 water. */
  cover(e, n) {
    const v = this.map.village;
    let x = ((e - v.e0) / v.step) | 0, y = ((v.n1 - n) / v.step) | 0;
    if (x > 1 && y > 1 && x < v.w - 2 && y < v.h - 2) {
      const k = y * v.w + x, c = v.a[k];
      if (v.a[k - 2] === 2 || v.a[k + 2] === 2 || v.a[k - 2 * v.w] === 2) return 7; // the river, a little wider than it is
      return c === 0 ? 1 : c === 1 ? 6 : c === 2 ? 7 : c;
    }
    const c = this.map.cover;
    x = ((e - c.e0) / c.step) | 0;
    y = ((c.n1 - n) / c.step) | 0;
    return x >= 0 && y >= 0 && x < c.w && y < c.h ? c.a[y * c.w + x] : 0;
  }
}

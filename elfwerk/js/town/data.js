/* Solothurn, unpacked: assets/solothurn.bin.gz into typed arrays that go straight into vertex buffers.

     import { loadTown } from "./town/data.js";
     const town = await loadTown(new URL("../assets/solothurn.bin.gz", import.meta.url));

   Runs in a page, in a worker and in Node (a path, a file: URL or the bytes themselves). tools/map/ makes the file.

   FRAME    metres; x east, y north, z up. 0,0,0 is LV95 E 2607600 / N 1228450 at the level of the Aare (426.1 m above sea).
            Front faces run counter-clockwise. The Aare flows from west to east.

   SOLID    town.solid = { data, stride: 32, vertices, index, chunks }: houses, towers, bridges, stairs, fountains, quay walls.
     byte  0  float32 x3   position
          12  int8    x4   normal (normalised)
          16  uint8   x4   material, part, kind of the house, tone 0..3
          20  int16   x4   in 1/20 m: u along the wall, v height over the ground, length of the wall, height of its eaves
          28  uint16  x2   house (row of town.houses, 65535 for what is none), storeys (0 where unknown)
     The wall of a gable is one wall: its quads share u, length and eaves, so windows can be laid out over the whole of it.
     v is negative below the ground: walls go half a metre into it. On dials u and v run from -20 to 20.

   SEE      town.see: the same layout, railings and balustrades. Flat, to be drawn from both sides with holes cut by the shader.

   GROUND   town.ground = { data, stride: 16, vertices, index, chunks }: float32 x3 position, int8 x3 normal, uint8 class.
            Class 255: look it up in town.cover; else it is fixed (the far ridges).
   COVER    town.cover.near | mid | far = { data: Uint8Array, size, x0, y1, step }: ground classes as textures, row 0 in the north.
            1, 4 and 16 m a cell; use the finest one that holds the point. classAt(x, y) does.
   WATER    town.water = { data: Float32Array, stride: 32, index }: x, y, z, flow x, flow y, metres downstream, side (-1 left bank,
            1 right bank, more below the banks), width.
   TREES    town.trees = Float32Array, 8 a tree: x, y, z, height, crown radius, kind, tint, chance 0..1. Real, single trees.
            kinds 0 round, 1 tall, 2 pollarded plane, 3 conifer; tints 0 fresh, 1 dark, 2 copper red, 3 pale. scatterForest() adds more.

   LISTS    houses {n, detailed, kind, roof, facade, storeys, year (0 unknown), x, y, z (foot), top}: arrays by house; the first
              `detailed` ones have their real roofs, the others are plain bodies
            landmarks [{id, name, x, y, z (foot), h, houses}]
            fountains [{id, name, x, y, z, a, b (half sizes of the basin), rot, foot, head (of the figure, over z), kind}]: the eleven;
              kinds 0 painted figure, 1 bronze, 2 stone vase, 3 white figure
            lamps Float32Array, 5 each: x, y, z (foot of the post or height of the bracket), kind 0 post 1 wall 2 bridge, direction
            streets [{class, name, points}], tracks [{narrow, points}]: points as x, y, x, y ...
            bridges [{id, name, deck (ground class), thick, ring (x, y, z ...), rail (by edge), piers}]
            dials [[house, x, y, z, direction, radius, kind 0 dark 1 astronomical 2 red]]
   ASK      groundAt(x, y), deckAt(x, y) (a bridge's deck or null), classAt(x, y)
   CHUNKS   {first, count, box: [x0, y0, z0, x1, y1, z1]} cut the index into pieces that can be left out when they are out of sight.

   Unpacking keeps a thread busy for about half a second to a second, so do it in a worker. Functions cannot be posted; there

     const { groundAt, classAt, deckAt, ...town } = await loadTown(url);
     postMessage(town, buffersOf(town));

   and in the page Object.assign(town, ask(town)).

   MATERIALS 0-15 roofs, 32-46 facades, 64-78 ground classes (snow only on the far ridges), 96 and up single things: see the tables below. */

export const ROOF = ["clay red", "clay brown", "dark tile", "slate", "copper", "grey flat", "green flat", "solar", "pale metal", "glass", "gold", "stone slab"];
export const FACADE = ["white lime", "cream", "ochre", "rose", "limestone", "sand", "pale green", "terracotta", "warm grey", "timber", "concrete", "metal and glass", "brick", "rubble stone", "bronze"];
export const GROUND = ["building", "water", "paving", "asphalt", "gravel", "grass", "garden", "meadow", "field", "forest", "rail", "rock", "steps", "concrete", "snow"];
export const KIND = ["house", "church", "tower", "hall", "shed", "wall", "open roof", "tank", "public"];
export const PART = { roof: 0, wall: 1, dormer: 2, chimney: 3, lathe: 4, bridge: 5, fountain: 6, dial: 7, stairs: 8, quay: 9, post: 10 };
export const STREET = ["lane", "street", "main road", "path", "motorway"];
export const M = {
  facade: 32, ground: 64, dial: 96, astroDial: 97, redDial: 98, paintedColumn: 100, paintedFigure: 101, bronze: 102, whiteFigure: 103,
  balustrade: 104, railing: 105, quay: 106, girder: 107, pier: 108, chimney: 110, dormer: 111,
};
const WATER = 1, FOREST = 9, ROCK = 11, SNOW = 14;

// ---------------------------------------------------------------- the file

async function bytesOf(src) {
  if (src instanceof ArrayBuffer) return new Uint8Array(src);
  if (ArrayBuffer.isView(src)) return new Uint8Array(src.buffer, src.byteOffset, src.byteLength);
  const url = String(src);
  if (typeof process !== "undefined" && process.versions?.node && !/^https?:/.test(url)) {
    const { readFile } = await import("node:fs/promises");
    return new Uint8Array(await readFile(url.startsWith("file:") ? new URL(url) : url));
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

async function open(src) {
  let b = await bytesOf(src);
  if (b[0] === 0x1f && b[1] === 0x8b) // some servers have unzipped it already
    b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  if (String.fromCharCode(...b.subarray(0, 4)) !== "SOLO") throw new Error("not a town");
  const n = new DataView(b.buffer, b.byteOffset).getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + n)));
  const where = new Map();
  let at = 8 + n;
  for (const [name, kind, count, wide] of head.sections) {
    where.set(name, { kind, count, at });
    at += count + wide * 2;
  }
  /* A section as numbers; sum: the values are steps from one to the next */
  const get = (name, sum = false) => {
    const { kind, count, at } = where.get(name);
    if (kind === "b") return b.subarray(at, at + count);
    const out = new Int32Array(count);
    let e = at + count, last = 0;
    for (let i = 0; i < count; i++) {
      let v = b[at + i];
      if (v === 255) { v = b[e] | b[e + 1] << 8; e += 2; }
      if (kind === "z") v = v & 1 ? -(v + 1) >> 1 : v >> 1;
      out[i] = sum ? last += v : v;
    }
    return out;
  };
  return { head, get };
}

// ---------------------------------------------------------------- the ground

function readRelief(r, n, unit) {
  const g = new Float32Array(n * n);
  let k = 0, s = 64;
  for (let i = 0; i < n; i += s) for (let j = 0; j < n; j += s)
    g[i * n + j] = (j ? g[i * n + j - s] : i ? g[(i - s) * n] : 0) + r[k++] * unit;
  while (s > 1) {
    const h = s >> 1, up = h * n;
    for (let i = h; i < n; i += s) for (let j = h; j < n; j += s) {
      const p = i * n + j;
      g[p] = (g[p - up - h] + g[p - up + h] + g[p + up - h] + g[p + up + h]) / 4 + r[k++] * unit;
    }
    for (let i = 0; i < n; i += h) for (let j = (i / h) & 1 ? 0 : h; j < n; j += s) {
      const p = i * n + j;
      let a = 0, c = 0;
      if (i >= h) { a += g[p - up]; c++; }
      if (i + h < n) { a += g[p + up]; c++; }
      if (j >= h) { a += g[p - h]; c++; }
      if (j + h < n) { a += g[p + h]; c++; }
      g[p] = a / c + r[k++] * unit;
    }
    s = h;
  }
  return g;
}

function readCover(runs, classes, size) {
  const a = new Uint8Array(size * size);
  let k = 0, next = runs[0];
  for (let i = 0, p = 0; i < size; i++) for (let j = 0; j < size; j++, p++) {
    if (p === next) {
      a[p] = classes[k++];
      next = k < runs.length ? p + runs[k] + 1 : -1;
      continue;
    }
    // beyond the edges the raster goes on as it ends
    const u = i ? a[p - size] : j ? a[p - 1] : 0, l = j ? a[p - 1] : u, d = i && j ? a[p - size - 1] : j ? l : u;
    a[p] = l === d ? u : l;
  }
  return a;
}

/* How far the ground is from a plane, for every node at which a right-angled triangle may be split, its later halves included */
function bumps(g, n) {
  const err = new Float32Array(n * n);
  for (let h = 1; h < n - 1; h *= 2) {
    const s = h * 2, q = h >> 1, up = q * n;
    for (let i = 0; i < n; i += h) { // the middles of the sides of the squares
      const odd = i / h & 1, d = odd ? h * n : h;
      for (let j = odd ? 0 : h; j < n; j += s) {
        const p = i * n + j;
        let e = Math.abs((g[p - d] + g[p + d]) / 2 - g[p]);
        if (q) {
          if (i > 0) { if (j > 0) e = Math.max(e, err[p - up - q]); if (j < n - 1) e = Math.max(e, err[p - up + q]); }
          if (i < n - 1) { if (j > 0) e = Math.max(e, err[p + up - q]); if (j < n - 1) e = Math.max(e, err[p + up + q]); }
        }
        err[p] = e;
      }
    }
    for (let i = h, k = 0; i < n; i += s, k++) for (let j = h, l = k; j < n; j += s, l++) { // and their own, on a diagonal that turns from square to square
      const p = i * n + j, d = l & 1 ? h * n - h : h * n + h;
      err[p] = Math.max(Math.abs((g[p - d] + g[p + d]) / 2 - g[p]), err[p - h], err[p + h], err[p - h * n], err[p + h * n]);
    }
  }
  return err;
}

/* Right-angled triangles that split where the ground is not flat enough (after Will Evans and others, 1998) */
function thin(g, n, limit) {
  const err = bumps(g, n);
  const at = new Int32Array(n * n).fill(-1), nodes = new Int32Array(n * n), tri = new Int32Array(n * n * 6);
  let N = 0, T = 0;
  const node = (k) => { if (at[k] < 0) { nodes[N] = k; at[k] = N++; } tri[T++] = at[k]; };
  const go = (ax, ay, bx, by, cx, cy) => {
    const mx = (ax + bx) >> 1, my = (ay + by) >> 1;
    if (Math.abs(ax - cx) + Math.abs(ay - cy) > 1 && err[my * n + mx] > limit) {
      go(cx, cy, ax, ay, mx, my);
      go(bx, by, cx, cy, mx, my);
    } else { node(ay * n + ax); node(by * n + bx); node(cy * n + cx); }
  };
  const t = n - 1;
  go(0, 0, t, t, t, 0);
  go(t, t, 0, 0, 0, t);
  return { at, nodes: nodes.subarray(0, N), tri: tri.subarray(0, T) };
}

/* Bounds of the points a piece of the index uses */
function boxOf(index, first, end, f, wide) {
  let a = 1e9, b = 1e9, c = 1e9, d = -1e9, e = -1e9, g = -1e9;
  for (let i = first; i < end; i++) {
    const v = index[i] * wide, x = f[v], y = f[v + 1], z = f[v + 2];
    if (x < a) a = x;
    if (x > d) d = x;
    if (y < b) b = y;
    if (y > e) e = y;
    if (z < c) c = z;
    if (z > g) g = z;
  }
  return [a, b, c, d, e, g];
}

class Ground {
  constructor() { this.n = this.m = 0; this.i = new Uint32Array(1 << 20); this.chunks = []; this.view(new ArrayBuffer(1 << 22)); }
  view(data) { this.data = data; this.f = new Float32Array(data); this.b = new Int8Array(data); this.u = new Uint8Array(data); }
  add(x, y, z, nx, ny, nz, c) {
    if (this.n * 16 === this.data.byteLength) { const old = this.u; this.view(new ArrayBuffer(old.length * 2)); this.u.set(old); }
    const n = this.n++, f = n * 4, b = n * 16;
    this.f[f] = x; this.f[f + 1] = y; this.f[f + 2] = z;
    this.b[b + 12] = nx * 127; this.b[b + 13] = ny * 127; this.b[b + 14] = nz * 127; this.u[b + 15] = c;
    return n;
  }
  t(a, b, c) {
    if (this.m + 3 > this.i.length) { const o = this.i; this.i = new Uint32Array(o.length * 2); this.i.set(o); }
    this.i[this.m++] = a; this.i[this.m++] = b; this.i[this.m++] = c;
  }
  cut(first, grid) { if (this.m > first) this.chunks.push({ first, count: this.m - first, grid, box: boxOf(this.i, first, this.m, this.f, 4) }); }
  done() { return { data: this.data.slice(0, this.n * 16), stride: 16, vertices: this.n, index: this.i.slice(0, this.m), chunks: this.chunks }; }
}

function groundMesh(grids, limits) {
  const G = new Ground();
  for (const [k, { n, step, z, x0, y1, name }] of grids.entries()) {
    const { at, nodes, tri } = thin(z, n, limits[k]), base = G.n;
    const beside = (q, p) => z[q] < -1 && z[p] > 0 ? z[p] : z[q]; // what was let down for a quay or a finer grid does not shade its neighbours
    for (const p of nodes) {
      const j = p % n, i = (p - j) / n, nx = beside(p - (j > 0), p) - beside(p + (j < n - 1), p), ny = beside(i < n - 1 ? p + n : p, p) - beside(i ? p - n : p, p);
      const q = Math.sqrt(nx * nx + ny * ny + step * step * 4);
      G.add(x0 + j * step, y1 - i * step, z[p], nx / q, ny / q, step * 2 / q, 255);
    }
    // in blocks of an eighth of the grid, without what was let down under the finer grid
    const b = (n - 1) / 8, block = (p) => Math.min(7, p / n / b | 0) * 8 + Math.min(7, p % n / b | 0), cells = Array.from({ length: 64 }, () => []);
    for (let t = 0; t < tri.length; t += 3) {
      const r = nodes[tri[t + 2]];
      if (!k || z[r] > -30 || z[nodes[tri[t]]] > -30 || z[nodes[tri[t + 1]]] > -30) cells[block(r)].push(t);
    }
    const walls = cells.map(() => []); // a skirt hides the seam to the next grid
    for (const way of [(i) => n - 1 - i, (i) => i * n, (i) => (n - 1) * n + i, (i) => (n - i) * n - 1]) {
      let edge = -1, low = -1;
      for (let i = 0; i < n; i++) {
        const p = way(i), v = at[p];
        if (v < 0) continue;
        const f = (base + v) * 4, d = G.add(G.f[f], G.f[f + 1], G.f[f + 2] - step * 1.5, 0, 0, 1, 255);
        if (low >= 0) walls[block(p)].push(low, d, base + v, low, base + v, edge);
        low = d; edge = base + v;
      }
    }
    for (let c = 0; c < 64; c++) {
      const first = G.m, w = walls[c];
      for (const t of cells[c]) G.t(base + tri[t], base + tri[t + 1], base + tri[t + 2]);
      for (let i = 0; i < w.length; i += 3) G.t(w[i], w[i + 1], w[i + 2]);
      G.cut(first, name);
    }
  }
  return G;
}

/* The ridges beyond the far grid, out to the Alps: rings of points as they stand over the horizon. */
function rimMesh(G, { eye, azimuths, unit, dist, earth, sea }, steps, edge) {
  const bands = dist.length, ang = new Float32Array(steps.length);
  for (let b = 0, p = 0; b < bands; b++) for (let i = 0, a = 0; i < azimuths; i++, p++) ang[p] = (a += steps[p]) * unit;
  const first = G.m, base = G.n;
  const point = (b, i) => {
    const t = i / azimuths * Math.PI * 2, s = Math.sin(t), c = Math.cos(t);
    let d, z;
    if (b < 0) { // along the edge of the far grid, a little inside and below it
      d = edge.half / Math.max(Math.abs(s), Math.abs(c)) - 40;
      z = edge.at(edge.x + s * d, edge.y + c * d) - 25;
      return G.add(edge.x + s * d, edge.y + c * d, z, 0, 0, 1, FOREST);
    }
    d = dist[b];
    z = eye[2] + Math.tan(ang[b * azimuths + i] * Math.PI / 180) * d;
    const high = z + d * d / 2 / earth + sea, l = ang[b * azimuths + (i + azimuths - 1) % azimuths], r = ang[b * azimuths + (i + 1) % azimuths];
    const lean = Math.atan2((l - r) * Math.PI / 180 * d, 4 * Math.PI / azimuths * d) * 0.8, k = Math.cos(lean) * 0.55;
    const nx = -s * k + c * Math.sin(lean), ny = -c * k - s * Math.sin(lean), q = Math.hypot(nx, ny, 0.8);
    return G.add(eye[0] + s * d, eye[1] + c * d, z, nx / q, ny / q, 0.8 / q, high > 2500 ? SNOW : high > 1900 ? ROCK : high < 700 ? 7 : FOREST);
  };
  for (let b = -1; b < bands; b++) for (let i = 0; i < azimuths; i++) point(b, i);
  for (let b = 0; b < bands; b++) for (let i = 0; i < azimuths; i++) {
    const p = base + b * azimuths + i, q = base + b * azimuths + (i + 1) % azimuths;
    G.t(p, q, p + azimuths); G.t(q, q + azimuths, p + azimuths);
  }
  G.chunks.push({ first, count: G.m - first, grid: "rim", box: [-2e5, -2e5, -3000, 2e5, 2e5, 6000] });
}

// ---------------------------------------------------------------- solid things

class Solid {
  constructor(vertices = 1 << 16) {
    this.n = 0; this.size = vertices; this.i = new Uint32Array(vertices * 2); this.m = 0; this.chunks = [];
    this.view(new ArrayBuffer(vertices * 32));
  }
  view(data) {
    this.data = data;
    this.f = new Float32Array(data); this.b = new Int8Array(data); this.u = new Uint8Array(data); this.s = new Int16Array(data); this.w = new Uint16Array(data);
  }
  /* What the next vertices have in common */
  as(material, part, kind = 0, tone = 0, house = 65535, storeys = 0) { this.q = [material, part, kind, tone, house, storeys]; return this; }
  normal(x, y, z) { const l = Math.sqrt(x * x + y * y + z * z) || 1; this.nx = x / l * 127; this.ny = y / l * 127; this.nz = z / l * 127; return this; }
  v(x, y, z, u = 0, v = 0, len = 0, high = 0) {
    if (this.n === this.size) {
      const old = this.u;
      this.size *= 2;
      this.view(new ArrayBuffer(this.size * 32));
      this.u.set(old);
    }
    const n = this.n++, f = n * 8, b = n * 32, s = n * 16, q = this.q;
    this.f[f] = x; this.f[f + 1] = y; this.f[f + 2] = z;
    this.b[b + 12] = this.nx; this.b[b + 13] = this.ny; this.b[b + 14] = this.nz;
    this.u[b + 16] = q[0]; this.u[b + 17] = q[1]; this.u[b + 18] = q[2]; this.u[b + 19] = q[3];
    this.s[s + 10] = u * 20; this.s[s + 11] = v * 20; this.s[s + 12] = len * 20; this.s[s + 13] = high * 20;
    this.w[s + 14] = q[4]; this.w[s + 15] = q[5];
    return n;
  }
  t(a, b, c) {
    if (this.m + 3 > this.i.length) { const o = this.i; this.i = new Uint32Array(o.length * 2); this.i.set(o); }
    this.i[this.m++] = a; this.i[this.m++] = b; this.i[this.m++] = c;
  }
  /* A flat four-cornered face, counter-clockwise; texture coordinates run along the first edge and up */
  face(p, len = 0, high = 0, v0 = 0) {
    const [a, b, c, d] = p, x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2], x2 = d[0] - a[0], y2 = d[1] - a[1], z2 = d[2] - a[2];
    this.normal(y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2);
    const w = Math.sqrt(x1 * x1 + y1 * y1 + z1 * z1), h = Math.sqrt(x2 * x2 + y2 * y2 + z2 * z2), l = len || w, e = high || h, n = this.v(a[0], a[1], a[2], 0, v0, l, e);
    this.v(b[0], b[1], b[2], w, v0, l, e); this.v(c[0], c[1], c[2], w, v0 + h, l, e); this.v(d[0], d[1], d[2], 0, v0 + h, l, e);
    this.t(n, n + 1, n + 2); this.t(n, n + 2, n + 3);
  }
  /* An upright box: centre, half sizes, turn, foot, top; the lid may have its own material */
  box(x, y, a, b, turn, z0, z1, lid = this.q[0]) {
    const c = Math.cos(turn), s = Math.sin(turn), P = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
    for (let i = 0; i < 4; i++) { const p = P[i], q = P[(i + 1) % 4]; this.face([[...p, z0], [...q, z0], [...q, z1], [...p, z1]]); }
    const m = this.q[0];
    this.q[0] = lid;
    this.face(P.map((p) => [...p, z1]));
    this.q[0] = m;
  }
  /* Closes a piece of the mesh once it is big enough, so that a renderer can leave out what it does not see */
  cut(force) {
    const first = this.from ?? 0;
    if (this.m - first < (force ? 1 : 9000)) return;
    this.chunks.push({ first, count: this.m - first, box: boxOf(this.i, first, this.m, this.f, 8) });
    this.from = this.m;
  }
  done() {
    this.cut(true);
    return { data: this.data.slice(0, this.n * 32), stride: 32, vertices: this.n, index: this.i.slice(0, this.m), chunks: this.chunks };
  }
}

/* Triangles of a polygon seen from above, by cutting ears; copes with the slits that lead into holes. */
function ears(x, y) {
  const n = x.length, out = [];
  if (n === 3) return [0, 1, 2];
  const next = [], prev = [];
  for (let i = 0; i < n; i++) { next.push((i + 1) % n); prev.push((i + n - 1) % n); }
  const side = (a, b, c) => (x[b] - x[a]) * (y[c] - y[a]) - (y[b] - y[a]) * (x[c] - x[a]);
  let left = n, i = 0, idle = 0, slack = 0;
  while (left > 3) {
    const a = prev[i], c = next[i], s = side(a, i, c);
    let ear = s > 1e-7 || slack && s > -1e-3 * slack;
    if (ear && slack < 2) for (let k = next[c]; k !== a; k = next[k]) {
      if ((x[k] === x[a] && y[k] === y[a]) || (x[k] === x[i] && y[k] === y[i]) || (x[k] === x[c] && y[k] === y[c])) continue;
      if (side(a, i, k) >= 0 && side(i, c, k) >= 0 && side(c, a, k) >= 0) { ear = false; break; }
    }
    if (ear) {
      if (s > 1e-7) out.push(a, i, c);
      next[a] = c; prev[c] = a;
      left--; idle = 0; i = slack ? c : next[c];
    } else if (++idle > left) { idle = 0; if (++slack > 3) break; } else i = c;
  }
  if (left === 3) out.push(prev[i], i, next[i]);
  return out;
}

function readHouses(S, file, groundAt, houses) {
  const { get, head } = file, { n, fine } = head.houses;
  const X = get("houses.x", true), Y = get("houses.y", true), Z = get("houses.z", true), turn = get("houses.turn"), facets = get("houses.facets");
  const kind = get("houses.kind"), roof = get("houses.roof"), facade = get("houses.facade"), storeys = get("houses.storeys"), year = get("houses.year");
  const corners = get("facets.corners"), material = get("facets.material"), ref = get("corners.ref"), wall = get("corners.wall");
  const DX = get("corners.dx"), DY = get("corners.dy"), DZ = get("corners.dz");
  let f = 0, c = 0, d = 0;
  for (let h = 0; h < n; h++) {
    if (h === fine) S.cut(true);
    const scale = h < fine ? 0.1 : 0.2, a = turn[h] / 4 * Math.PI / 180, co = Math.cos(a) * scale, si = Math.sin(a) * scale, k = kind[h];
    houses.kind[h] = k; houses.roof[h] = roof[h] & 15; houses.facade[h] = facade[h] & 15; houses.storeys[h] = storeys[h];
    houses.year[h] = year[h] === 255 ? 0 : year[h] + 1900;
    houses.x[h] = X[h] / 10; houses.y[h] = Y[h] / 10; houses.z[h] = houses.top[h] = groundAt(X[h] / 10, Y[h] / 10);
    const nx = [], ny = [], nz = [], px = [], py = [], pz = [], edges = [];
    let lx = 0, ly = 0, lz = 0;
    for (let e = f + facets[h]; f < e; f++) {
      const m = corners[f], ring = [], c0 = c;
      for (let i = 0; i < m; i++, c++) {
        if (i === 3 && m === 4) {
          lx = nx[ring[0]] - nx[ring[1]] + nx[ring[2]]; ly = ny[ring[0]] - ny[ring[1]] + ny[ring[2]]; lz = nz[ring[0]] - nz[ring[1]] + nz[ring[2]];
        }
        let p;
        if (ref[c]) p = nx.length - ref[c];
        else {
          p = nx.length;
          nx.push(lx + DX[d]); ny.push(ly + DY[d]); nz.push(lz + DZ[d]);
          d++;
          px.push(X[h] / 10 + nx[p] * co - ny[p] * si); py.push(Y[h] / 10 + nx[p] * si + ny[p] * co); pz.push((Z[h] + nz[p]) / 10);
        }
        lx = nx[p]; ly = ny[p]; lz = nz[p];
        ring.push(p);
      }
      // the facet
      let ax = 0, ay = 0, az = 0, low = 1e9;
      for (let i = 0; i < m; i++) {
        const p = ring[i], q = ring[(i + 1) % m];
        ax += (py[p] - py[q]) * (pz[p] + pz[q]); ay += (pz[p] - pz[q]) * (px[p] + px[q]); az += (px[p] - px[q]) * (py[p] + py[q]);
        low = Math.min(low, pz[p]);
        if (pz[p] > houses.top[h]) houses.top[h] = pz[p];
        if (wall[c0 + i]) edges.push({ a: p, b: q, code: wall[c0 + i], run: null, u: 0, dx: 0, dy: 0, l: 0, more: undefined, into: false });
      }
      S.as(material[f] ? material[f] - 1 : roof[h] & 15, PART.roof, k, roof[h] >> 4, h, storeys[h]).normal(ax, ay, az);
      const l = Math.sqrt(ax * ax + ay * ay) || 1, slope = Math.sqrt(l * l + az * az) / l, dx = ax / l, dy = ay / l, cut = ears(ring.map((p) => px[p]), ring.map((p) => py[p]));
      const flat = l < 0.05 * az, first = S.n; // u along the eaves, v up the slope
      for (const p of ring) S.v(px[p], py[p], pz[p], flat ? px[p] - px[ring[0]] : dx * (py[p] - py[ring[0]]) - dy * (px[p] - px[ring[0]]), flat ? py[p] - py[ring[0]] : (pz[p] - low) * slope);
      for (let i = 0; i < cut.length; i += 3) S.t(first + cut[i], first + cut[i + 1], first + cut[i + 2]);
      if (k === 6) {
        S.normal(-ax, -ay, -az);
        const under = S.n;
        for (const p of ring) S.v(px[p], py[p], pz[p] - 0.2);
        for (let i = 0; i < cut.length; i += 3) S.t(under + cut[i], under + cut[i + 2], under + cut[i + 1]);
      }
    }
    // outer edges in one line are one wall
    const from = []; // the edges that begin in a corner, one leading to the next
    for (const e of edges) {
      e.dx = px[e.b] - px[e.a]; e.dy = py[e.b] - py[e.a]; e.l = Math.sqrt(e.dx * e.dx + e.dy * e.dy);
      e.more = from[e.a];
      from[e.a] = e;
    }
    const next = (e) => {
      for (let g = from[e.b]; g; g = g.more) if (!g.run && g !== e && g.l > 0 && (e.dx * g.dx + e.dy * g.dy) / (e.l * g.l) > 0.9995) return g;
    };
    for (const e of edges) { const g = e.l && next(e); if (g) g.into = true; }
    for (const pass of [0, 1]) for (const e of edges) {
      if (e.run || e.l < 0.05 || !pass && e.into) continue;
      const run = { l: 0, foot: 1e9, eaves: 1e9 };
      for (let g = e; g; g = next(g)) {
        g.run = run; g.u = run.l; run.l += g.l;
        run.foot = Math.min(run.foot, groundAt(px[g.a], py[g.a]), groundAt(px[g.b], py[g.b]));
        run.eaves = Math.min(run.eaves, pz[g.a], pz[g.b]);
      }
    }
    S.as(M.facade + (facade[h] & 15), PART.wall, k, facade[h] >> 4, h, storeys[h]);
    const posts = new Set();
    for (const { a, b, code, run, dx, dy, l, u } of edges) {
      if (!run) continue;
      const g = run.foot, low = Math.min(pz[a], pz[b]), high = Math.max(0, run.eaves - g);
      let za, zb;
      if (code === 255) { za = pz[a] - 0.35; zb = pz[b] - 0.35; posts.add(a).add(b); }
      else if (code > 1) za = zb = low - (code - 2) / 2;
      else { za = Math.min(groundAt(px[a], py[a]) - 0.5, pz[a]); zb = Math.min(groundAt(px[b], py[b]) - 0.5, pz[b]); }
      S.normal(dy, -dx, 0);
      const v = S.v(px[a], py[a], za, u, za - g, run.l, high);
      S.v(px[b], py[b], zb, u + l, zb - g, run.l, high); S.v(px[b], py[b], pz[b], u + l, pz[b] - g, run.l, high); S.v(px[a], py[a], pz[a], u, pz[a] - g, run.l, high);
      S.t(v, v + 1, v + 2); S.t(v, v + 2, v + 3);
    }
    if (posts.size) {
      S.as(M.facade + 9, PART.post, k, 0, h);
      const mx = px.reduce((s, v) => s + v, 0) / px.length, my = py.reduce((s, v) => s + v, 0) / py.length;
      for (const p of posts) {
        const q = Math.hypot(px[p] - mx, py[p] - my) || 1, x = px[p] + (mx - px[p]) / q * 0.4, y = py[p] + (my - py[p]) / q * 0.4;
        S.box(x, y, 0.12, 0.12, a, groundAt(x, y) - 0.3, pz[p] - 0.1);
      }
    }
    S.cut();
  }
}

/* Plain bodies for the houses further away. */
function readBoxes(S, file, groundAt, houses, base) {
  const { get } = file, X = get("boxes.x", true), Y = get("boxes.y", true), L = get("boxes.long"), W = get("boxes.wide");
  const turn = get("boxes.turn"), eaves = get("boxes.eaves"), rise = get("boxes.rise"), roof = get("boxes.roof"), facade = get("boxes.facade");
  S.cut(true);
  for (let i = 0; i < X.length; i++) {
    const h = base + i, x = X[i] / 2, y = Y[i] / 2, l = L[i] / 2, w = W[i] / 2, a = turn[i] * 4 * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const g = groundAt(x, y), e = g + eaves[i] / 2, r = e + rise[i] / 2, type = roof[i] >> 6, kind = facade[i] >> 4, tone = roof[i] >> 4 & 3;
    houses.kind[h] = kind; houses.roof[h] = roof[i] & 15; houses.facade[h] = facade[i] & 15; houses.x[h] = x; houses.y[h] = y; houses.z[h] = g; houses.top[h] = r;
    const px = [x - l * c + w * s, x + l * c + w * s, x + l * c - w * s, x - l * c - w * s], py = [y - l * s - w * c, y + l * s - w * c, y + l * s + w * c, y - l * s + w * c];
    let foot = g;
    for (let k = 0; k < 4; k++) { const q = groundAt(px[k], py[k]); if (q < foot) foot = q; }
    foot -= 0.5;
    S.as(M.facade + (facade[i] & 15), PART.wall, kind, i & 3, h);
    for (let k = 0; k < 4; k++) {
      const q = (k + 1) % 4, n = k & 1 ? w * 2 : l * 2, first = S.n;
      S.normal(py[q] - py[k], px[k] - px[q], 0);
      S.v(px[k], py[k], foot, 0, foot - g, n, e - g); S.v(px[q], py[q], foot, n, foot - g, n, e - g); S.v(px[q], py[q], e, n, e - g, n, e - g); S.v(px[k], py[k], e, 0, e - g, n, e - g);
      S.t(first, first + 1, first + 2); S.t(first, first + 2, first + 3);
      if (type === 1 && k & 1) { S.v((px[k] + px[q]) / 2, (py[k] + py[q]) / 2, r, n / 2, r - g, n, e - g); S.t(first + 3, first + 2, first + 4); }
    }
    S.as(roof[i] & 15, PART.roof, kind, tone, h);
    if (!type) {
      const n = S.normal(0, 0, 1).n;
      for (let k = 0; k < 4; k++) S.v(px[k], py[k], e, k === 1 || k === 2 ? l * 2 : 0, k > 1 ? w * 2 : 0);
      S.t(n, n + 1, n + 2); S.t(n, n + 2, n + 3);
    } else {
      const hip = type === 2 ? Math.min(w, l * 0.9) : 0, m = l - hip, high = r - e, up = Math.sqrt(high * high + w * w);
      for (const k of [0, 2]) { // the two long sides; the ridge runs from x - m to x + m
        const j = k + 1, d = k ? -1 : 1, n = S.normal(d * s * high, -d * c * high, w).n;
        S.v(px[k], py[k], e); S.v(px[j], py[j], e, l * 2); S.v(x + d * m * c, y + d * m * s, r, l * 2 - hip, up); S.v(x - d * m * c, y - d * m * s, r, hip, up);
        S.t(n, n + 1, n + 2); S.t(n, n + 2, n + 3);
        if (!hip) continue;
        const q = (k + 2) % 4, t = S.normal(d * c * high, d * s * high, hip).n;
        S.v(px[j], py[j], e); S.v(px[q], py[q], e, w * 2); S.v(x + d * m * c, y + d * m * s, r, w, up); S.t(t, t + 1, t + 2);
      }
    }
    S.cut();
  }
}

function roofscape(S, { get }) {
  const X = get("roofs.x", true), Y = get("roofs.y", true), Z = get("roofs.z", true), high = get("roofs.high"), wide = get("roofs.wide"), turn = get("roofs.turn");
  for (let i = 0; i < X.length; i++) {
    const x = X[i] / 4, y = Y[i] / 4, z = Z[i] / 4, h = high[i] / 10, w = wide[i] / 10, a = (turn[i] & 63) / 32 * Math.PI, c = Math.cos(a), s = Math.sin(a);
    if (!(turn[i] >> 6)) { S.as(M.chimney, PART.chimney, 0, i & 3).box(x, y, w, w * 0.8, a, z - 1.4, z + h, 5); continue; }
    // u downhill: the front looks down the slope, the back runs into the roof
    const at = (u, v, q) => [x + u * c - v * s, y + u * s + v * c, z + q], f = 0.8, b = -2.2, e = h - 0.45;
    S.as(M.dormer, PART.dormer, 0, i & 3);
    S.face([at(f, -w, -1.5), at(f, w, -1.5), at(f, w, e), at(f, -w, e)], w * 2, e, -1.5);
    const n = S.n; S.v(...at(f, -w, e), 0, e, w * 2, e); S.v(...at(f, w, e), w * 2, e, w * 2, e); S.v(...at(f, 0, h), w, h, w * 2, e); S.t(n, n + 1, n + 2);
    S.face([at(b, -w, -0.4), at(f, -w, -1.5), at(f, -w, e), at(b, -w, e)]);
    S.face([at(f, w, -1.5), at(b, w, -0.4), at(b, w, e), at(f, w, e)]);
    S.face([at(b, w, -0.4), at(b, -w, -0.4), at(b, -w, e), at(b, w, e)]);
    S.as(1, PART.roof, 0, i & 3);
    S.face([at(b, -w - 0.15, e - 0.1), at(f + 0.2, -w - 0.15, e - 0.1), at(f + 0.2, 0, h), at(b, 0, h)]);
    S.face([at(f + 0.2, w + 0.15, e - 0.1), at(b, w + 0.15, e - 0.1), at(b, 0, h), at(f + 0.2, 0, h)]);
    S.cut();
  }
}

/* Domes, onions, spires, round towers: rings of a many-sided body, [half width across the flats, height, material above it] */
function lathe(S, x, y, sides, turn, rings, foot, house, houses, part = PART.lathe) {
  const wide = 1 / Math.cos(Math.PI / sides), t = turn * Math.PI / 180, round = sides > 11;
  for (let k = 0; k + 5 < rings.length; k += 3) {
    const [r0, z0, m, r1, z1] = rings.slice(k, k + 5);
    if (Math.abs(r0 - r1) < 1e-3 && Math.abs(z0 - z1) < 1e-3) continue;
    S.as(m, part, houses ? houses.kind[house] : 0, 3, house);
    const w = 2 * Math.max(r0, r1) * Math.tan(Math.PI / sides), slope = Math.hypot(r0 - r1, z1 - z0);
    for (let i = 0; i < sides; i++) {
      const a = t + (i - 0.5) / sides * 2 * Math.PI, b = t + (i + 0.5) / sides * 2 * Math.PI, up = r0 - r1, out = z1 - z0;
      const p = (q, r, z, u, v) => {
        const g = round ? q : (a + b) / 2;
        S.normal(Math.cos(g) * out, Math.sin(g) * out, up);
        return S.v(x + Math.cos(q) * r * wide, y + Math.sin(q) * r * wide, z, u, v, w, slope);
      };
      const n = p(a, r0, z0, 0, z0 - foot);
      p(b, r0, z0, w, z0 - foot); p(b, r1, z1, w, z1 - foot); p(a, r1, z1, 0, z1 - foot);
      if (r0 > 0.001) S.t(n, n + 1, n + 2);
      if (r1 > 0.001) S.t(n, n + 2, n + 3);
    }
    if (houses && z1 > houses.top[house]) houses.top[house] = z1;
  }
}

function handmade(S, See, head, groundAt, houses) {
  const foot = new Map(head.landmarks.flatMap((m) => m.houses.map((h) => [h, m.z])));
  S.cut(true);
  for (const [house, x, y, sides, turn, rings] of head.lathes) { lathe(S, x, y, sides, turn, rings, foot.get(house) ?? 0, house, houses); S.cut(); }
  for (const [house, x, y, z, dir, r, kind] of head.dials) {
    const a = dir * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), n = S.as(M.dial + kind, PART.dial, 0, 0, house).normal(c, s, 0).n;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) S.v(x + c * 0.12 - s * u * r, y + s * 0.12 + c * u * r, z + v * r, u, v, r, r);
    S.t(n, n + 1, n + 2); S.t(n, n + 2, n + 3);
  }
  // stairs: foot x, y, direction upwards, width, steps, tread, foot and head
  for (const [x, y, dir, width, steps, tread, z0, z1] of head.flights) {
    const a = dir * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), w = width / 2, at = (u, v, z) => [x + u * c - v * s, y + u * s + v * c, z], rise = (z1 - z0) / steps;
    for (let i = 0; i < steps; i++) {
      const u = i * tread, z = z0 + i * rise, top = z + rise;
      S.as(M.facade + 4, PART.stairs, 5, 2).face([at(u, w, z), at(u, -w, z), at(u, -w, top), at(u, w, top)]);
      S.face([at(u, -w, z0 - 3), at(u + tread, -w, z0 - 3), at(u + tread, -w, top), at(u, -w, top)]);
      S.face([at(u + tread, w, z0 - 3), at(u, w, z0 - 3), at(u, w, top), at(u + tread, w, top)]);
      S.as(11, PART.stairs, 5, 3).face([at(u, -w, top), at(u + tread, -w, top), at(u + tread, w, top), at(u, w, top)]);
    }
  }
  for (const [kind, ...p] of head.rails) fence(See, p, kind);
  for (const b of head.bridges) {
    const m = b.ring.length / 3, x = [], y = [], z = [];
    for (let i = 0; i < m; i++) { x.push(b.ring[i * 3]); y.push(b.ring[i * 3 + 1]); z.push(b.ring[i * 3 + 2]); }
    const cut = ears(x, y);
    for (const [mat, nz, dz] of [[M.ground + b.deck, 1, 0], [M.girder, -1, b.thick]]) {
      const n = S.as(mat, PART.bridge).normal(0, 0, nz).n;
      for (let i = 0; i < m; i++) S.v(x[i], y[i], z[i] - dz, x[i] - x[0], y[i] - y[0]);
      for (let i = 0; i < cut.length; i += 3) nz > 0 ? S.t(n + cut[i], n + cut[i + 1], n + cut[i + 2]) : S.t(n + cut[i], n + cut[i + 2], n + cut[i + 1]);
    }
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m;
      S.face([[x[i], y[i], z[i] - b.thick], [x[j], y[j], z[j] - b.thick], [x[j], y[j], z[j]], [x[i], y[i], z[i]]]);
      if (b.rail[i]) fence(See, [x[i], y[i], z[i], x[j], y[j], z[j]], 1);
    }
    for (const [px, py, a, c, turn, top] of b.piers) S.as(M.pier, PART.bridge).box(px, py, a, c, turn * Math.PI / 180, Math.min(-3, groundAt(px, py) - 1), top - b.thick + 0.1);
    S.cut(true);
  }
  for (const f of head.fountains) fountain(S, f);
}

/* kind 0: a stone balustrade, 1: an iron railing */
function fence(See, p, kind) {
  See.as(kind ? M.railing : M.balustrade, PART.post);
  let u = 0, len = 0;
  for (let i = 3; i < p.length; i += 3) len += Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2]);
  for (let i = 3; i < p.length; i += 3) {
    const [ax, ay, az, bx, by, bz] = p.slice(i - 3, i + 3), l = Math.hypot(bx - ax, by - ay), h = 1.1;
    See.normal(by - ay, ax - bx, 0);
    const n = See.v(ax, ay, az, u, 0, len, h);
    See.v(bx, by, bz, u + l, 0, len, h); See.v(bx, by, bz + h, u + l, h, len, h); See.v(ax, ay, az + h, u, h, len, h);
    See.t(n, n + 1, n + 2); See.t(n, n + 2, n + 3);
    u += l;
  }
}

function fountain(S, { x, y, z, a, b, rot, foot, head, kind }) {
  const t = rot * Math.PI / 180, stone = M.facade + 4, sides = 8, at = (i, k, h) => {
    const q = (i + 0.5) / sides * 2 * Math.PI, u = Math.cos(q) * a * k * 1.08, v = Math.sin(q) * b * k * 1.08;
    return [x + u * Math.cos(t) - v * Math.sin(t), y + u * Math.sin(t) + v * Math.cos(t), z + h];
  };
  S.as(stone, PART.fountain, 0, 3);
  for (let i = 0; i < sides; i++) {
    S.face([at(i, 1, -0.6), at(i + 1, 1, -0.6), at(i + 1, 1, 0.85), at(i, 1, 0.85)]);
    S.face([at(i, 1, 0.85), at(i + 1, 1, 0.85), at(i + 1, 0.86, 0.85), at(i, 0.86, 0.85)]);
    S.face([at(i + 1, 0.86, 0.5), at(i, 0.86, 0.5), at(i, 0.86, 0.85), at(i + 1, 0.86, 0.85)]);
  }
  S.as(M.ground + WATER, PART.fountain);
  const n = S.normal(0, 0, 1).n;
  for (let i = 0; i < sides; i++) S.v(...at(i, 0.87, 0.65));
  for (let i = 2; i < sides; i++) S.t(n, n + i - 1, n + i);
  const column = kind === 0 ? M.paintedColumn : stone, figure = [M.paintedFigure, M.bronze, stone, M.whiteFigure][kind], q = z + foot, p = z + head, l = head - foot;
  const c = kind === 1 ? 0.7 : 0.3;
  lathe(S, x, y, kind === 1 ? 4 : 8, rot, [c + 0.12, z - 0.2, stone, c + 0.12, z + 1.3, stone, c, z + 1.4, column, c, q - 0.3, column, c + 0.18, q - 0.1, column, c + 0.18, q, column, 0, q + 0.01, column], z, 65535, null, PART.fountain);
  if (kind === 3) lathe(S, x, y, 10, rot, [0.3, z + 1.5, stone, 1.05, z + 1.8, stone, 1.1, z + 1.95, stone, 0.3, z + 1.9, stone], z, 65535, null, PART.fountain); // the shell bowl
  if (kind === 2) lathe(S, x, y, 8, rot, [0.2, q, figure, 0.45, q + l * 0.5, figure, 0.3, q + l * 0.75, figure, 0.45, p, figure, 0, p + 0.01, figure], z, 65535, null, PART.fountain);
  else lathe(S, x, y, 6, rot, [0.36, q, figure, 0.3, q + l * 0.45, figure, 0.38, q + l * 0.74, figure, 0.14, q + l * 0.82, figure, 0.2, q + l * 0.92, figure, 0, p, figure], z, 65535, null, PART.fountain);
}

/* Quay walls, and the strip of ground behind them that covers where the relief was let down */
function quays(S, G, { get }) {
  const points = get("quay.points"), X = get("quay.x", true), Y = get("quay.y", true), turn = get("quay.turn", true), top = get("quay.top", true), back = get("quay.back");
  const first = G.m;
  let k = 0;
  for (const m of points) {
    let u = 0, last = -1;
    const at = (i, d) => [X[i] / 10 + Math.cos(turn[i] * Math.PI / 180) * d, Y[i] / 10 + Math.sin(turn[i] * Math.PI / 180) * d];
    for (let i = k; i < k + m; i++) {
      const [x, y] = at(i, 0), z = top[i] / 10, row = [0, 2.9, 5.8].map((d) => G.add(...at(i, d), d > 5 ? z + back[i] / 10 + 0.05 : z, 0, 0, 1, 255));
      if (last >= 0) {
        // the land may lie on either side of the way along the shore
        const px = X[i - 1] / 10, py = Y[i - 1] / 10, pz = top[i - 1] / 10, l = Math.hypot(x - px, y - py), c = Math.cos(turn[i] * Math.PI / 180), s = Math.sin(turn[i] * Math.PI / 180);
        const right = (x - px) * s - (y - py) * c < 0; // land on the right hand
        for (let a = 0; a < 2; a++) {
          const p = last + a, q = row[a];
          right ? (G.t(p, p + 1, q), G.t(q, p + 1, q + 1)) : (G.t(p, q, p + 1), G.t(q, q + 1, p + 1));
        }
        const A = [px, py, -1.9], B = [x, y, -1.9], C = [x, y, z], D = [px, py, pz];
        S.as(M.quay, PART.quay).normal(-c, -s, 0);
        const n = S.v(...A, u, -1.9, 0, pz); S.v(...B, u + l, -1.9, 0, z); S.v(...C, u + l, z, 0, z); S.v(...D, u, pz, 0, pz);
        right ? (S.t(n, n + 2, n + 1), S.t(n, n + 3, n + 2)) : (S.t(n, n + 1, n + 2), S.t(n, n + 2, n + 3));
        u += l;
      }
      if (i === k || i === k + m - 1) {
        const [p, q] = [at(i, 0), at(i, 5.8)], out = i === k ? 1 : -1, j = i + out, [hx, hy] = at(j, 0); // the end of a wall looks away from it
        const swap = (q[0] - p[0]) * (hy - p[1]) - (q[1] - p[1]) * (hx - p[0]) < 0;
        S.as(M.quay, PART.quay).face(swap ? [[...q, -1.9], [...p, -1.9], [...p, z], [...q, z]] : [[...p, -1.9], [...q, -1.9], [...q, z], [...p, z]]);
      }
      last = row[0];
    }
    k += m;
  }
  S.cut(true);
  G.cut(first, "quay");
}

function waterMesh({ get, head }) {
  const X = get("course.x", true), Y = get("course.y", true), turn = get("course.turn", true), L = get("course.left"), R = get("course.right"), n = X.length;
  const data = new Float32Array(n * 5 * 8), index = [];
  let along = 0;
  for (let i = 0; i < n; i++) {
    if (i) along += Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]);
    const a = turn[i] * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), r = Math.hypot(X[i], Y[i]), over = r < 560 ? 5 : r < 2100 ? 10 : 24, w = (L[i] + R[i]) / 2;
    [-L[i] - over, -L[i], 0, R[i], R[i] + over].forEach((d, k) => {
      data.set([X[i] + s * d, Y[i] - c * d, X[i] > head.weir[0] ? head.weir[1] : 0, c, s, along, d < 0 ? d / L[i] : d / R[i], w * 2], (i * 5 + k) * 8);
      if (i && k) { const q = i * 5 + k; index.push(q - 6, q - 5, q - 1, q - 1, q - 5, q); }
    });
  }
  return { data, stride: 32, vertices: n * 5, index: new Uint32Array(index) };
}

const readLines = ({ get }, name, unit = 0.5) => {
  const points = get(name + ".points"), X = get(name + ".x", true), Y = get(name + ".y", true);
  let k = 0;
  return Array.from(points, (m) => { const p = new Float32Array(m * 2); for (let i = 0; i < m; i++, k++) { p[i * 2] = X[k] * unit; p[i * 2 + 1] = Y[k] * unit; } return p; });
};

const chance = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };

// ---------------------------------------------------------------- everything

/* Heights, ground classes and bridge decks at any point */
export function ask({ relief, cover, bridges }) {
  const [near, mid, far] = relief;
  const on = (g, x, y) => {
    const u = (x - g.x0) / g.step, v = (g.y1 - y) / g.step, j = Math.floor(u), i = Math.floor(v), a = u - j, b = v - i, p = i * g.n + j, z = g.z;
    return (z[p] * (1 - a) + z[p + 1] * a) * (1 - b) + (z[p + g.n] * (1 - a) + z[p + g.n + 1] * a) * b;
  };
  const holds = (g, x, y) => x >= g.x0 && y <= g.y1 && x < g.x0 + g.half * 2 && y > g.y1 - g.half * 2;
  const groundAt = (x, y) => holds(near, x, y) ? on(near, x, y) : holds(mid, x, y) ? on(mid, x, y) : holds(far, x, y) ? on(far, x, y) : 0;
  const classAt = (x, y) => {
    for (const c of [cover.near, cover.mid, cover.far]) {
      const j = Math.floor((x - c.x0) / c.step), i = Math.floor((c.y1 - y) / c.step);
      if (i >= 0 && j >= 0 && i < c.size && j < c.size) return c.data[i * c.size + j];
    }
    return FOREST;
  };
  const decks = bridges.map(({ ring }) => {
    const x = ring.filter((_, i) => i % 3 === 0), y = ring.filter((_, i) => i % 3 === 1), z = ring.filter((_, i) => i % 3 === 2);
    return { x, y, z, box: [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] };
  });
  const deckAt = (px, py) => {
    for (const { x, y, z, box } of decks) {
      if (px < box[0] || py < box[1] || px > box[2] || py > box[3]) continue;
      let inside = false, sum = 0, all = 0;
      for (let i = 0, j = x.length - 1; i < x.length; j = i++) {
        if (y[i] > py !== y[j] > py && px < (x[j] - x[i]) * (py - y[i]) / (y[j] - y[i]) + x[i]) inside = !inside;
        const w = 1 / ((px - x[i]) ** 2 + (py - y[i]) ** 2 + 1) ** 2;
        sum += w * z[i]; all += w;
      }
      if (inside) return sum / all;
    }
    return null;
  };
  return { groundAt, classAt, deckAt };
}

/* detail: 1 as measured; larger numbers give a coarser ground */
export async function loadTown(src, { detail = 1 } = {}) {
  const file = await open(src), { head, get } = file;
  const grids = head.grids.map((g) => {
    const half = g.step * (g.n - 1) / 2;
    return { ...g, half, x0: g.x - half, y1: g.y + half, z: readRelief(get("relief." + g.name), g.n, g.unit) };
  });
  const cover = {};
  for (const g of grids) cover[g.name] = { data: readCover(get(`cover_${g.name}.runs`), get(`cover_${g.name}.class`), 1024), size: 1024, x0: g.x0, y1: g.y1, step: g.half / 512 };

  const { groundAt, classAt, deckAt } = ask({ relief: grids, cover, bridges: head.bridges });
  const G = groundMesh(grids, [0.3, 0.8, 4].map((e) => e * detail)), S = new Solid(1 << 18), See = new Solid(1 << 12);
  rimMesh(G, head.rim, get("rim.angle"), { ...grids[2], at: groundAt });
  const more = get("boxes.long").length, n = head.houses.n + more;
  const houses = { n, detailed: head.houses.n };
  for (const k of ["kind", "roof", "facade", "storeys"]) houses[k] = new Uint8Array(n);
  houses.year = new Uint16Array(n);
  for (const k of ["x", "y", "z", "top"]) houses[k] = new Float32Array(n);
  readHouses(S, file, groundAt, houses);
  readBoxes(S, file, groundAt, houses, head.houses.n);
  S.cut(true);
  roofscape(S, file);
  handmade(S, See, head, groundAt, houses);
  quays(S, G, file);

  const TX = get("trees.x", true), TY = get("trees.y", true), high = get("trees.high"), wide = get("trees.wide"), kind = get("trees.kind");
  const trees = new Float32Array(TX.length * 8);
  for (let i = 0; i < TX.length; i++) trees.set([TX[i] / 2, TY[i] / 2, groundAt(TX[i] / 2, TY[i] / 2), high[i], wide[i] / 2, kind[i] & 3, kind[i] >> 2, chance(i, 1)], i * 8);
  const LX = get("lamps.x", true), LY = get("lamps.y", true), LK = get("lamps.kind"), lamps = new Float32Array(LX.length * 5);
  for (let i = 0; i < LX.length; i++) {
    const x = LX[i] / 4, y = LY[i] / 4, k = LK[i] >> 6, z = k === 2 ? deckAt(x, y) ?? 5 : Math.max(groundAt(x, y), 0.5);
    lamps.set([x, y, k === 1 ? z + 4.2 : z, k, (LK[i] & 63) / 32 * Math.PI], i * 5);
  }
  const names = get("streets.name"), classes = get("streets.class"), narrow = get("tracks.narrow");
  return {
    solid: S.done(), see: See.done(), ground: G.done(), water: waterMesh(file), relief: grids, cover, trees, lamps, houses,
    landmarks: head.landmarks, fountains: head.fountains, bridges: head.bridges, dials: head.dials, source: head.source,
    streets: readLines(file, "streets").map((points, i) => ({ class: classes[i], name: head.streetNames[names[i]], points })),
    tracks: readLines(file, "tracks").map((points, i) => ({ narrow: !!narrow[i], points })),
    groundAt, classAt, deckAt,
  };
}

/* Trees for the woods outside the middle square kilometre, one about every `step` metres: the same 8 numbers a tree. */
export function scatterForest(town, { step = 14, reach = 2040, most = 30000 } = {}) {
  const out = [], { near } = town.cover, x1 = near.x0 + near.size * near.step, y0 = near.y1 - near.size * near.step;
  for (let y = -reach; y < reach && out.length < most * 8; y += step) for (let x = -64 - reach; x < -64 + reach; x += step) {
    const px = x + chance(x, y) * step, py = y + chance(y, x) * step;
    if (px > near.x0 && px < x1 && py > y0 && py < near.y1 || town.classAt(px, py) !== FOREST) continue;
    const c = chance(px, py), z = town.groundAt(px, py), dark = z > 120 ? 0.55 : 0.3; // more firs on the hills
    out.push(px, py, z, 14 + c * 12, 3 + c * 2.4, chance(py, px) < dark ? 3 : 0, c < 0.4 ? 1 : 0, c);
  }
  return new Float32Array(out);
}

/* What postMessage may hand over instead of copying */
export const buffersOf = ({ solid, see, ground, water, relief, cover, trees, lamps }) => [
  solid.data, see.data, ground.data, ...[solid, see, ground, water].map((m) => m.index.buffer), water.data.buffer, trees.buffer, lamps.buffer,
  ...relief.map((g) => g.z.buffer), cover.near.data.buffer, cover.mid.data.buffer, cover.far.data.buffer,
];

/* Unpacks the town away from the page's thread, and works out five things about it that the picture and the drone need.

     const worker = new Worker(new URL("../town/worker.js", import.meta.url), { type: "module" });
     worker.onmessage = ({ data }) => data.error ? … : Object.assign(data.town, ask(data.town));
     worker.postMessage({ url });

   It answers once, with { town, heights, lamps, lanes, forest, folds } or { error }, and is done.

   FIELD    heights, lamps and lanes lie on the same square kilometre in cells of one metre: column x + 660, row 512 - y.
   heights  Uint8Array, 1024 x 1024: the highest thing in every cell (ground, houses, bridges, trees), in half metres over the Aare.
   lamps    Uint8Array, 1024 x 1024 x 2: how much light the street lamps throw there (0 to 255), and at what height the ground is
            under them ((metres + 2.5) / 60 * 255), so that a lamp in a lane does not light the roofs beside it.
            A lamp whose place lies at the foot of a quay wall is lifted to the street above it first, in town.lamps as well.
   lanes    Uint8Array, 1024 x 1024 x 2: the lanes and squares one finds one's way by, as metres from their edge: (12 - metres) / 16 *
            255, up to four metres inside a lane and up to the edge of a square; and the height of the ground everywhere, as with the
            lamps. From far away the picture keeps them open, from nearby they get their gutters.
   forest   Float32Array, eight a tree like town.trees: the trees inside the woods.
   folds    Uint8Array, 512 x 512 x 4: which way the hills lean (x and y of the normal, * 127 + 128), smoothed so that they read as a few
            broad folds from a distance; how far the crest to the north rises over the place, in metres; and how much rock there is
            around it (0 to 255). On the same square as town.cover.far, whose classes are tidied up at the same time.

   The functions are exported too, for tools and checks that run without a browser. */

import { loadTown, scatterForest, buffersOf, GROUND } from "./data.js";

export const FIELD = { size: 1024, x0: -660, y1: 512 };

const REACH = 11; // metres a street lamp lights
const BESIDE = 9; // and the light at a fountain
const BESIDE_LANE = 12, DEEP = 4; // metres
/* Half the width of the lanes that make the plan of the town, in metres */
const LANES = {
  Hauptgasse: 4, Gurzelngasse: 4, Stalden: 3, Schmiedengasse: 3, Kronengasse: 3, Goldgasse: 2.6, Rathausgasse: 3, Barfüssergasse: 2.6, "St. Urbangasse": 2.6, Theatergasse: 2.6, Löwengasse: 2.4, Riedholzplatz: 4,
  Landhausquai: 3.5, Berntorstrasse: 3.5, Kreuzackergasse: 3, Kreuzackerquai: 3.5, Krummturmstrasse: 3, Hauptbahnhofstrasse: 5, Dornacherstrasse: 3.5, Ritterquai: 3, Rötistrasse: 6, Baselstrasse: 4, Werkhofstrasse: 4, Bielstrasse: 4,
  Poststrasse: 4, Rötiquai: 4,
};
/* and the squares: x, y, radius */
const SQUARES = [[-155, 91, 11], [8, 50, 10], [28, 55, 9], [-27, 127, 13], [-250, -29, 7], [-12, 137, 6]];
/* and the three bridges beside the old town: from, to, half the width */
const BRIDGES = [[-254, -122, -227, -183, 4.5], [41, -118, 9, -3, 2.6], [251, -108, 205, 88, 7]];
const CREST = 12; // cells of 32 metres: so far up a slope its crest is looked for
const ROCK = GROUND.indexOf("rock");

export function heightField(town) {
  const { size, x0, y1 } = FIELD, top = new Uint8Array(size * size);
  const put = (x, y, z) => {
    const i = Math.floor(x - x0), j = Math.floor(y1 - y);
    if (i < 0 || j < 0 || i >= size || j >= size) return;
    const h = Math.min(255, Math.ceil(z * 2)), k = j * size + i;
    if (h > top[k]) top[k] = h;
  };
  for (let j = 0, k = 0; j < size; j++) for (let i = 0; i < size; i++, k++)
    top[k] = Math.max(0, Math.min(255, Math.ceil(town.groundAt(x0 + i + 0.5, y1 - j - 0.5) * 2)));

  // houses: every triangle is walked over in steps shorter than a cell, so that walls and slender things count as well
  const p = new Float32Array(town.solid.data), index = town.solid.index;
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 8, b = index[t + 1] * 8, c = index[t + 2] * 8;
    const ax = p[a], ay = p[a + 1], az = p[a + 2], ux = p[b] - ax, uy = p[b + 1] - ay, uz = p[b + 2] - az, vx = p[c] - ax, vy = p[c + 1] - ay, vz = p[c + 2] - az;
    if (Math.max(ax, ax + ux, ax + vx) < x0 || Math.min(ax, ax + ux, ax + vx) > x0 + size || Math.max(ay, ay + uy, ay + vy) < y1 - size || Math.min(ay, ay + uy, ay + vy) > y1) continue;
    const n = Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uy), Math.hypot(vx, vy), Math.hypot(ux - vx, uy - vy)) / 0.7));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const q = i / n, r = j / n;
      put(ax + ux * q + vx * r, ay + uy * q + vy * r, az + uz * q + vz * r);
    }
  }

  const { trees } = town;
  for (let t = 0; t < trees.length; t += 8) {
    const x = trees[t], y = trees[t + 1], z = trees[t + 2] + trees[t + 3], r = trees[t + 4] * 0.9;
    for (let v = -r; v <= r; v += 0.7) for (let u = -r; u <= r; u += 0.7) {
      const q = (u * u + v * v) / (r * r);
      if (q <= 1) put(x + u, y + v, z - trees[t + 3] * 0.4 * (1 - Math.sqrt(1 - q)));
    }
  }
  return top;
}

/* Some lamps on the quays were surveyed a step too far out, at the foot of the wall: they go up to where the ground is */
export function raiseLamps({ lamps, groundAt }) {
  for (let i = 0; i < lamps.length; i += 5) {
    if (lamps[i + 3] !== 0) continue;
    let best = groundAt(lamps[i], lamps[i + 1]) + 1.2, to = null;
    for (const r of [1.5, 3, 4.5]) for (let a = 0; a < 12; a++) {
      const x = lamps[i] + Math.cos(a * Math.PI / 6) * r, y = lamps[i + 1] + Math.sin(a * Math.PI / 6) * r, z = groundAt(x, y);
      if (z > best) { best = z + 0.3; to = [x, y, z]; } // a little higher is not worth a longer way
    }
    if (to) lamps.set(to, i);
  }
}

export function lampLight(town) {
  const { size, x0, y1 } = FIELD, out = new Uint8Array(size * size * 2), { lamps } = town;
  const shine = (left, north, z, reach) => {
    const x = Math.floor(left - x0), y = Math.floor(y1 - north), under = Math.max(0, Math.min(255, Math.round((z + 2.5) / 60 * 255)));
    for (let v = -reach; v <= reach; v++) for (let u = -reach; u <= reach; u++) {
      const a = x + u, b = y + v, q = Math.max(0, 1 - Math.hypot(u, v) / reach), l = Math.round(q * q * 255), k = (b * size + a) * 2;
      if (a < 0 || b < 0 || a >= size || b >= size || l <= out[k]) continue;
      out[k] = l;
      out[k + 1] = under;
    }
  };
  // a lamp on a wall is stored by its bracket, some five metres up
  for (let i = 0; i < lamps.length; i += 5) shine(lamps[i], lamps[i + 1], lamps[i + 3] === 1 ? lamps[i + 2] - 5 : lamps[i + 2], REACH);
  // the fountains are lit as well, or nobody would find them by night; from half way up, so that the figure gets its share
  for (const { x, y, z, foot } of town.fountains) shine(x, y, z + foot / 2, BESIDE);
  return out;
}

export function laneMap(town) {
  const { size, x0, y1 } = FIELD, out = new Uint8Array(size * size * 2);
  const high = (z) => Math.max(0, Math.min(255, Math.round((z + 2.5) / 60 * 255)));
  for (let j = 0, k = 0; j < size; j++) for (let i = 0; i < size; i++, k += 2) out[k + 1] = high(town.groundAt(x0 + i + 0.5, y1 - j - 0.5));
  const pave = (ax, ay, bx, by, half, square) => {
    const reach = half + BESIDE_LANE, ux = bx - ax, uy = by - ay, l = ux * ux + uy * uy || 1;
    for (let j = Math.max(0, Math.floor(y1 - Math.max(ay, by) - reach)); j < Math.min(size, y1 - Math.min(ay, by) + reach); j++)
      for (let i = Math.max(0, Math.floor(Math.min(ax, bx) - reach - x0)); i < Math.min(size, Math.max(ax, bx) + reach - x0); i++) {
        const x = x0 + i + 0.5 - ax, y = y1 - j - 0.5 - ay, u = Math.max(0, Math.min(1, (x * ux + y * uy) / l)), d = Math.max(square ? 0 : -DEEP, Math.hypot(x - ux * u, y - uy * u) - half), k = (j * size + i) * 2, v = Math.round(255 * (BESIDE_LANE - d) / (BESIDE_LANE + DEEP));
        if (v > out[k] || square && !d) out[k] = v;
      }
  };
  for (const { name, points: p } of town.streets) if (LANES[name]) for (let i = 2; i < p.length; i += 2) pave(p[i - 2], p[i - 1], p[i], p[i + 1], LANES[name]);
  for (const [x, y, r] of SQUARES) pave(x, y, x, y, r, true);
  for (const [ax, ay, bx, by, half] of BRIDGES) {
    pave(ax, ay, bx, by, half);
    for (let j = Math.floor(y1 - Math.max(ay, by)) - 9; j < y1 - Math.min(ay, by) + 9; j++) for (let i = Math.floor(Math.min(ax, bx) - x0) - 9; i < Math.max(ax, bx) - x0 + 9; i++) {
      const deck = town.deckAt(x0 + i + 0.5, y1 - j - 0.5);
      if (deck !== null && deck !== undefined) out[(j * size + i) * 2 + 1] = high(deck);
    }
  }
  return out;
}

export function hillFolds(town) {
  const { x0, y1, size, step, data: cover } = town.cover.far, n = 512, cell = size * step / n, finer = size / n;
  let z = new Float32Array(n * n);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) z[k] = town.groundAt(x0 + (i + 0.5) * cell, y1 - (j + 0.5) * cell);
  const smooth = (q) => { // a mean over three cells each way
    const out = q.slice();
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const k = j * n + i;
      out[k] = (q[k - n - 1] + q[k - n] + q[k - n + 1] + q[k - 1] + q[k] + q[k + 1] + q[k + n - 1] + q[k + n] + q[k + n + 1]) / 9;
    }
    return out;
  };
  z = smooth(smooth(z));
  let crest = z.slice(), rock = new Float32Array(n * n);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    for (let v = 1; v <= Math.min(j, CREST); v++) crest[k] = Math.max(crest[k], z[k - v * n]);
    for (let v = 0; v < finer; v++) for (let u = 0; u < finer; u++) if (cover[(j * finer + v) * size + i * finer + u] === ROCK) {
      for (let q = Math.max(0, j - 5); q <= Math.min(n - 1, j + 5); q++) for (let p = Math.max(0, i - 8); p <= Math.min(n - 1, i + 8); p++) rock[q * n + p] += 12;
    }
  }
  crest = smooth(smooth(crest));
  const out = new Uint8Array(n * n * 4).fill(128);
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, x = (z[k - 1] - z[k + 1]) / 2 / cell, y = (z[k + n] - z[k - n]) / 2 / cell, l = Math.hypot(x, y, 1);
    out.set([128 + Math.round(x / l * 127), 128 + Math.round(y / l * 127), Math.min(255, Math.max(0, crest[k] - z[k])), Math.min(255, rock[k])], k * 4);
  }
  return out;
}

/* Every cell takes the class most of its neighbours have, so that woods, meadows and cliffs are patches and not crumbs. Rock counts more:
   the cliffs are thin, and they are what one knows the Jura by. */
export function tidy({ data, size }, reach = 2) {
  const from = data.slice(), count = new Float32Array(16);
  for (let j = reach; j < size - reach; j++) for (let i = reach; i < size - reach; i++) {
    const k = j * size + i, c = from[k], e = reach, f = reach * size;
    if (from[k - e] === c && from[k + e] === c && from[k - f] === c && from[k + f] === c) continue;
    count.fill(0);
    let best = c;
    for (let v = -reach; v <= reach; v++) for (let u = -reach; u <= reach; u++) {
      const d = from[k + v * size + u];
      count[d] += d === ROCK ? 2 : 1;
      if (count[d] > count[best]) best = d;
    }
    data[k] = best;
  }
}

/* Everything that is not a function, which cannot be posted */
export const plain = (town) => Object.fromEntries(Object.entries(town).filter(([, v]) => typeof v !== "function"));

if (typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope) {
  self.onmessage = async ({ data: { url } }) => {
    try {
      const all = await loadTown(url);
      raiseLamps(all);
      const heights = heightField(all), lamps = lampLight(all), lanes = laneMap(all), forest = scatterForest(all), folds = hillFolds(all), town = plain(all);
      tidy(town.cover.far);
      self.postMessage({ town, heights, lamps, lanes, forest, folds }, [...buffersOf(town), ...[heights, lamps, lanes, forest, folds].map((a) => a.buffer)]);
    } catch (error) {
      self.postMessage({ error: String(error?.message ?? error) });
    }
  };
}

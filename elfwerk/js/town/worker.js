/* Unpacks the town away from the page's thread, and works out four things about it that the picture and the drone need.

     const worker = new Worker(new URL("../town/worker.js", import.meta.url), { type: "module" });
     worker.onmessage = ({ data }) => data.error ? … : Object.assign(data.town, ask(data.town));
     worker.postMessage({ url });

   It answers once, with { town, heights, lamps, forest, folds } or { error }, and is done.

   FIELD    heights and lamps lie on the same square kilometre in cells of one metre: column x + 660, row 512 - y.
   heights  Uint8Array, 1024 x 1024: the highest thing in every cell (ground, houses, bridges, trees), in half metres over the Aare.
   lamps    Uint8Array, 1024 x 1024 x 2: how much light the street lamps throw there (0 to 255), and at what height the ground is
            under them ((metres + 2.5) / 60 * 255), so that a lamp in a lane does not light the roofs beside it.
   forest   Float32Array, eight a tree like town.trees: the trees inside the woods.
   folds    Uint8Array, 512 x 512 x 2: which way the hills lean (x and y of the normal, * 127 + 128), smoothed so that they read as a few
            broad folds from a distance. On the same square as town.cover.far, whose classes are tidied up at the same time.

   The functions are exported too, for tools and checks that run without a browser. */

import { loadTown, scatterForest, buffersOf, GROUND } from "./data.js";

export const FIELD = { size: 1024, x0: -660, y1: 512 };

const REACH = 11; // metres a street lamp lights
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

export function lampLight(town) {
  const { size, x0, y1 } = FIELD, out = new Uint8Array(size * size * 2), { lamps } = town;
  for (let i = 0; i < lamps.length; i += 5) {
    // a lamp on a wall is stored by its bracket, some five metres up
    const x = Math.floor(lamps[i] - x0), y = Math.floor(y1 - lamps[i + 1]), z = lamps[i + 3] === 1 ? lamps[i + 2] - 5 : lamps[i + 2];
    const under = Math.max(0, Math.min(255, Math.round((z + 2.5) / 60 * 255)));
    for (let v = -REACH; v <= REACH; v++) for (let u = -REACH; u <= REACH; u++) {
      const a = x + u, b = y + v, q = Math.max(0, 1 - Math.hypot(u, v) / REACH), l = Math.round(q * q * 255), k = (b * size + a) * 2;
      if (a < 0 || b < 0 || a >= size || b >= size || l <= out[k]) continue;
      out[k] = l;
      out[k + 1] = under;
    }
  }
  return out;
}

export function hillFolds(town) {
  const { x0, y1, size, step } = town.cover.far, n = 512, cell = size * step / n;
  let z = new Float32Array(n * n);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) z[k] = town.groundAt(x0 + (i + 0.5) * cell, y1 - (j + 0.5) * cell);
  for (let pass = 0; pass < 2; pass++) { // a mean over three cells each way
    const q = z.slice();
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const k = j * n + i;
      q[k] = (z[k - n - 1] + z[k - n] + z[k - n + 1] + z[k - 1] + z[k] + z[k + 1] + z[k + n - 1] + z[k + n] + z[k + n + 1]) / 9;
    }
    z = q;
  }
  const out = new Uint8Array(n * n * 2).fill(128);
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, x = (z[k - 1] - z[k + 1]) / 2 / cell, y = (z[k + n] - z[k - n]) / 2 / cell, l = Math.hypot(x, y, 1);
    out[k * 2] = 128 + Math.round(x / l * 127);
    out[k * 2 + 1] = 128 + Math.round(y / l * 127);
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
      const all = await loadTown(url), heights = heightField(all), lamps = lampLight(all), forest = scatterForest(all), folds = hillFolds(all), town = plain(all);
      tidy(town.cover.far);
      self.postMessage({ town, heights, lamps, forest, folds }, [...buffersOf(town), ...[heights, lamps, forest, folds].map((a) => a.buffer)]);
    } catch (error) {
      self.postMessage({ error: String(error?.message ?? error) });
    }
  };
}

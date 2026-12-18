import { P, mix, shade } from "./color.js";
import { bayer, fbm2, hash2, rng } from "./noise.js";
import { DIST, GROUND, HY, W, k, sx, sy } from "./geometry.js";
import { TILES, house, tree } from "./buildings.js";

// The old town, laid out in rows parallel to the river and drawn from the back row to the quay. Landmarks claim
// stretches of a row (in quay coordinates: where they would stand if they were on the quay); the houses fill the rest.

export const ROWS = [184, 162, 140, 118, 96, 74, 52, 30, 8];

const OLD_TOWN = [236, 800]; // west and east ends of the old town, in quay coordinates

/** Stretches of each row kept free for landmarks: [x0, x1, zMin, zMax] in quay coordinates. */
export const RESERVED = [
  [290, 356, -10, 12], // the Landhaus, standing in the water
  [436, 506, -10, 12], // the Palais Besenval on the quay
  [697, 727, -10, 34], // the street down to the bridge
  [440, 640, 104, 190], // St. Ursen and its terrace
  [334, 372, 104, 120], // the Franciscan church
  [250, 276, 88, 104], // the Buristurm
  [752, 790, 120, 140], // the Riedholz tower
];

const free = (x0, x1, z) => !RESERVED.some(([a, b, zMin, zMax]) => z >= zMin && z <= zMax && x1 > a && x0 < b);

/** Plan every house of every row; returns rows of house specs in screen space, back row first. */
export function planTown(seed = 1112) {
  const r = rng(seed);
  const rows = [];
  for (const z of ROWS) {
    const kk = k(z);
    const haze = Math.max(0, (z - 60) / 600);
    const houses = [];
    let X = OLD_TOWN[0] - r.range(0, 20);
    while (X < OLD_TOWN[1]) {
      const wq = r.range(18, 34); // width at the quay
      const x0 = X;
      let x1 = X + wq;
      X = x1;
      if (!free(x0, x1, z)) {
        // squeeze the house in up to the landmark rather than leave a gap
        const stop = RESERVED.filter(([a, b, zMin, zMax]) => z >= zMin && z <= zMax && x1 > a && x0 < b).map(([a]) => a);
        x1 = Math.min(...stop);
        if (x1 - x0 < 14 || !free(x0, x1, z)) continue;
        X = x1;
      }
      // now and then an alley opens between two houses
      if (r.chance(0.08)) {
        X += r.range(4, 8);
        continue;
      }
      const left = Math.round(sx(x0, z));
      const right = Math.round(sx(x1, z));
      const w = right - left;
      if (w < 6) continue;
      const tall = r.range(20, 30) + (z < 20 ? 2 : 0);
      const fh = Math.round(tall * kk);
      const rh = Math.round(r.range(11, 17) * kk);
      const roofType = r.chance(0.2) && w < 22 ? "gable" : r.chance(0.35) ? "hip" : "eave";
      houses.push({
        x: left,
        w,
        base: Math.round(sy(0, z)),
        fh,
        rh,
        roof: roofType,
        wall: r.pick(P.facades),
        tiles: r.chance(0.3) ? TILES.brown : r.chance(0.15) ? TILES.rose : TILES.red,
        shutter: r.chance(0.55) ? r.pick(P.shutters) : null,
        haze,
        s: kk,
        dormers: roofType === "gable" ? 0 : r.chance(0.6) ? Math.max(1, Math.floor(w / 9)) : 0,
        chimneys: r.chance(0.5) ? 1 : r.chance(0.2) ? 2 : 0,
        arcade: z < 20 && r.chance(0.3),
        seed: Math.floor(r() * 1e6),
        z,
      });
    }
    rows.push({ z, houses });
  }
  return rows;
}

export function drawRow(L, row) {
  for (const h of row.houses) house(L, h);
}

/** The ground under the town: shaded lanes and courtyards inside the walls, lawns outside, the promenade in front. */
export function drawGround(L, from = 378) {
  for (let y = from; y < GROUND; y++) {
    const z = DIST * ((GROUND - HY) / (y + 0.5 - HY) - 1);
    const a = sx(OLD_TOWN[0], z);
    const b = sx(OLD_TOWN[1], z);
    const haze = Math.max(0, (z - 60) / 600);
    for (let x = 0; x < W; x++) {
      let c;
      if (y >= GROUND - 2 && x > a) {
        c = hash2(x, y, 5) > 0.85 ? P.stoneShade : P.stone; // the promenade
      } else if (x > a && x < b) {
        c = hash2(x, y, 6) > 0.7 ? shade(P.stoneDark, -0.25) : shade(P.stoneDark, -0.35); // lanes in shadow
      } else {
        const n = fbm2(x / 9, y / 3, 14) + (bayer(x, y) - 0.5) * 0.25;
        c = n > 0.62 ? P.leafLit : n > 0.4 ? P.leaf : P.leafDark;
      }
      L.px(x, y, haze > 0 ? mix(c, P.haze, haze) : c);
    }
  }
}

/** The ring of parks where the fortifications stood, behind the old town and at either end of it. */
export function drawParks(L) {
  const r = rng(77);
  for (let z = 260; z >= 196; z -= 9) {
    const kk = k(z);
    const haze = Math.max(0, (z - 60) / 520);
    for (let X = -200; X < W + 200; X += r.range(12, 22)) {
      const x = sx(X, z);
      if (x < -10 || x > W + 10) continue;
      tree(L, x, Math.round(sy(0, z)), Math.max(2, kk * r.range(8, 12)), haze, Math.floor(r() * 999));
    }
  }
}

/** Beyond the walls, west and east: lower, newer houses among big trees. */
export function drawOutskirts(L) {
  const r = rng(404);
  for (const z of [150, 110, 70, 30]) {
    const kk = k(z);
    const haze = Math.max(0, (z - 60) / 600);
    for (const [a, b] of [
      [-260, OLD_TOWN[0] - 6],
      [OLD_TOWN[1] + 6, W + 260],
    ]) {
      for (let X = a; X < b; X += r.range(16, 30)) {
        const x = sx(X, z);
        if (x < -30 || x > W + 30) continue;
        const base = Math.round(sy(0, z));
        if (r.chance(0.55)) {
          tree(L, x, base, Math.max(3, kk * r.range(9, 14)), haze, Math.floor(r() * 999));
        } else {
          const w = Math.round(kk * r.range(18, 28));
          house(L, {
            x: Math.round(x),
            w,
            base,
            fh: Math.round(kk * r.range(14, 20)),
            rh: Math.round(kk * r.range(8, 12)),
            roof: r.chance(0.5) ? "hip" : "eave",
            wall: r.pick(P.facades),
            tiles: TILES.red,
            shutter: r.chance(0.4) ? r.pick(P.shutters) : null,
            haze,
            s: kk,
            dormers: r.chance(0.3) ? 1 : 0,
            chimneys: r.chance(0.4) ? 1 : 0,
            seed: Math.floor(r() * 1e6),
          });
        }
      }
    }
  }
}

export { HY, GROUND };

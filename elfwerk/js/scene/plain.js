import { P, mix, shade } from "./color.js";
import { fbm2, hash2, rng } from "./noise.js";
import { DIST, GROUND, HY, VPX, W, k } from "./geometry.js";

// Between the town and the Jura lies the plain: the newer town, orchards, woods and fields up to the villages at the
// foot of the chain, all fading into the afternoon haze. Fields lie in the ground plane, so their edges run to the
// vanishing point; woods and villages gather in clusters rather than salting the whole plain.

const FOOT = HY + 4;
const zAt = (y) => DIST * ((GROUND - HY) / Math.max(0.5, y - HY) - 1);
const hazeAt = (y) => Math.max(0.12, Math.min(0.7, ((GROUND - y) / (GROUND - HY)) ** 1.8 * 0.85));
const groundX = (x, kk) => VPX + (x + 0.5 - VPX) / kk;

export function drawPlain(L, bottom = 396) {
  const fields = [P.fieldDark, P.field, P.fieldLit, P.fieldGold];
  for (let y = FOOT; y < bottom; y++) {
    const z = zAt(y + 0.5);
    const kk = k(z);
    const haze = hazeAt(y);
    for (let x = 0; x < W; x++) {
      const xw = groundX(x, kk);
      const fx = Math.floor(xw / 90 + (fbm2(xw / 400, z / 400, 2) - 0.5) * 1.2);
      const fz = Math.floor(z / 120 + (fbm2(xw / 300, z / 600, 4) - 0.5) * 1.4);
      const h = hash2(fx, fz, 61);
      let c = fields[h > 0.82 ? 3 : h > 0.5 ? 2 : h > 0.18 ? 1 : 0];
      // woods: big dark patches on the plain
      if (fbm2(xw / 260, z / 300, 7) > 0.62) c = P.treeFar;
      L.px(x, y, mix(c, P.haze, haze));
    }
  }

  // Orchards, hedgerows and houses, scattered row by row from the far plain to the edge of the old town.
  const r = rng(1291);
  for (let y = FOOT + 1; y < bottom; y++) {
    const z = zAt(y + 0.5);
    const kk = k(z);
    const haze = hazeAt(y);
    const near = 1 - haze / 0.7;
    const tries = Math.round(W * (0.05 + near * 0.18));
    for (let i = 0; i < tries; i++) {
      const x = r() * W;
      const xw = groundX(x, kk);
      const wood = fbm2(xw / 180, z / 220, 7);
      const town = fbm2(xw / 140, z / 180, 9) + (z < 1200 ? 0.1 : -0.06) + (z < 500 ? 0.12 : 0);
      if (town > 0.62 && r() < (town - 0.58) * 2) {
        house(L, x, y, kk, haze, r);
      } else if (r() < wood * wood * 1.4) {
        tree(L, x, y, Math.max(0.6, kk * 6 * r.range(0.7, 1.3)), haze);
      }
    }
  }

  // The villages strung along the foot of the Jura catch the sun.
  for (let x = 2; x < W - 2; x++) {
    if (fbm2(x / 34, 0, 17) < 0.56 || hash2(x, 1, 17) > 0.4) continue;
    L.px(x, FOOT + (hash2(x, 2, 17) > 0.5 ? 1 : 0), mix(hash2(x, 3) > 0.45 ? P.stoneLit : P.tileLit, P.haze, 0.5));
  }
}

function tree(L, x, y, rad, haze) {
  const lit = mix(P.treeFarLit, P.haze, haze);
  const body = mix(P.treeFar, P.haze, haze);
  const dark = mix(shade(P.treeFar, -0.2), P.haze, haze * 0.9);
  if (rad < 1.4) {
    L.px(x, y, dark);
    L.px(x, y - 1, rad > 1 ? lit : body);
    return;
  }
  const cy = y - rad * 0.8;
  L.ellipse(x, cy, rad, rad * 0.85, (px, py) => {
    const dx = (px + 0.5 - x) / rad;
    const dy = (py + 0.5 - cy) / rad;
    const v = -dx * 0.6 - dy * 0.8 + (hash2(px, py, 3) - 0.5) * 0.5;
    return v > 0.35 ? lit : v > -0.3 ? body : dark;
  });
}

function house(L, x, y, kk, haze, r) {
  const w = Math.max(2, Math.round(kk * r.range(10, 18)));
  const h = Math.max(1, Math.round(kk * r.range(6, 9)));
  const roof = Math.max(1, Math.round(kk * r.range(4, 6)));
  const x0 = Math.round(x - w / 2);
  const wall = mix(r.pick([P.stoneLit, P.facades[0], P.facades[4], P.facades[2], P.facades[1]]), P.haze, haze * 0.75);
  const tile = mix(r.pick([P.tile, P.tileLit, P.tileOld]), P.haze, haze * 0.75);
  L.rect(x0, y - h, w, h, wall);
  if (w > 3) L.vline(x0 + w - 1, y - h, y - 1, mix(wall, P.stoneShade, 0.6));
  L.rect(x0 - (w > 4 ? 1 : 0), y - h - roof, w + (w > 4 ? 2 : 0), roof, tile);
  if (roof > 1) L.hline(x0, x0 + w - 1, y - h - roof, mix(shade(tile, 0.15), P.haze, haze * 0.75));
}

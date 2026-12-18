import { P, hex, mix, shade } from "./color.js";
import { hash2, rng } from "./noise.js";
import { GROUND, W, WATER, sx, sy } from "./geometry.js";
import { tree } from "./buildings.js";

// The north bank: a limestone quay wall with a balustrade along the promenade, plane trees, lamps and people; west of
// the old town the wall gives way to a green bank.

export const QUAY = [214, W + 40]; // where the wall runs, in quay coordinates

export function drawQuay(L) {
  const top = GROUND; // coping
  for (let x = Math.round(sx(QUAY[0], 0)); x < W; x++) {
    for (let y = top; y < WATER; y++) {
      const row = y - top;
      const course = Math.floor((row - 1) / 3);
      const joint = (row - 1) % 3 === 2;
      const offset = course % 2 ? 4 : 0;
      const vjoint = (x + offset) % 9 === 0;
      let c = P.stone;
      const h = hash2(Math.floor((x + offset) / 9), course, 41);
      if (h > 0.7) c = P.stoneLit;
      else if (h < 0.25) c = P.stoneShade;
      if (joint || vjoint) c = P.stoneDark;
      if (row === 0) c = P.stoneSun;
      if (row === 1) c = P.stoneShade;
      // the waterline: darker, damp stone
      if (y >= WATER - 3) c = mix(c, P.wallWater, y === WATER - 1 ? 0.8 : 0.5);
      if (hash2(x, y, 7) > 0.95) c = shade(c, -0.08);
      L.px(x, y, c);
    }
  }
  // the green bank to the west: grass down to a strip of reeds at the water
  const x0 = Math.round(sx(QUAY[0], 0));
  for (let x = 0; x < x0; x++) {
    for (let y = top - 1; y < WATER; y++) {
      const d = y - top;
      let c = d < 1 ? P.leafSun : d < 4 ? P.leafLit : d < 8 ? P.leaf : P.leafDark;
      if (hash2(x, y, 4) > 0.82) c = d < 4 ? P.leaf : P.leafLit;
      if (y >= WATER - 2) c = hash2(x, y, 9) > 0.5 ? P.leafDeep : P.leafDark;
      L.px(x, y, c);
    }
  }
}

/** The balustrade along the promenade, in front of the houses: a rail on short stone balusters. */
export function drawBalustrade(L, from, to) {
  const y = GROUND - 3;
  const a = Math.round(sx(from, 0));
  const b = Math.round(sx(to, 0));
  L.hline(a, b, y, P.stoneSun);
  L.hline(a, b, y + 1, P.stoneShade);
  for (let x = a; x <= b; x++) L.px(x, y + 2, x % 2 ? P.stoneLit : P.stoneDark);
  for (let x = a; x <= b; x += 14) L.vline(x, y - 1, y + 2, P.stoneLit); // posts
}

/** Plane trees, lamps and a few strollers on the promenade. */
export function drawPromenade(L, spans) {
  const r = rng(808);
  for (const [a, b, step] of spans) {
    for (let X = a; X <= b; X += step) {
      const x = sx(X, 3);
      tree(L, x, Math.round(sy(0, 3)), r.range(7, 9), 0, Math.floor(r() * 999));
    }
  }
}

export function drawPeople(L, spots) {
  const r = rng(99);
  const coats = [P.flagRed, P.white, hex("#2f5aa0"), hex("#e0b04a"), hex("#3d3d4a"), hex("#6a8f5e")];
  for (const X of spots) {
    const x = Math.round(sx(X, 4));
    const y = Math.round(sy(0, 4)) - 1;
    const c = r.pick(coats);
    L.px(x, y - 3, P.facades[3]); // head
    L.px(x, y - 2, c);
    L.px(x, y - 1, c);
    L.px(x, y, P.ink);
  }
}

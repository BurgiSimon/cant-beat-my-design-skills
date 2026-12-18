import { P, mix, shade } from "./color.js";
import { bayer, hash2 } from "./noise.js";
import { GROUND, H, HY, SPOT, VPX, WATER, k, sx, sy } from "./geometry.js";
import { TILES, house, tileFill } from "./buildings.js";
import { LAMPS, SPOTS, WINDOWS, addWindow } from "./marks.js";

// The landmarks, drawn pixel by pixel at the size they stand in the view. Each is anchored where the camera puts
// it (geometry.js); its details are laid out by hand around that anchor.

const R = Math.round;

// ── small tools
function stoneShadeAt(u) {
  // u: -1 (west, in the sun) … 1 (east, in shade) across a round body
  if (u < -0.55) return P.stoneSun;
  if (u < 0.05) return P.stoneLit;
  if (u < 0.5) return P.stone;
  if (u < 0.82) return P.stoneShade;
  return P.stoneDark;
}

function copperAt(light) {
  if (light > 0.78) return P.copperSun;
  if (light > 0.5) return P.copperLit;
  if (light > 0.22) return P.copper;
  if (light > -0.05) return P.copperDark;
  return P.copperDeep;
}

/** Light on a sphere-ish surface with normal (nx, ny), lit from the upper left and front. */
function lambert(nx, ny) {
  const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
  return nx * -0.55 + ny * -0.45 + nz * 0.7;
}

/** A dark opening with a round head. */
function arch(L, x, y, w, h, c = P.window) {
  L.rect(x, y + 1, w, h - 1, c);
  if (w <= 2) L.rect(x, y, w, 1, c);
  else L.rect(x + 1, y, w - 2, 1, c);
}

/** A cornice: a lit moulding with a line of shadow under it. */
function cornice(L, x0, x1, y) {
  L.hline(x0, x1, y, P.stoneSun);
  L.hline(x0 + 1, x1, y + 1, P.stoneDark);
}

/** A flat limestone wall, lit at its west edge. */
function wall(L, x, y, w, h, base = P.stoneLit) {
  L.rect(x, y, w, h, (px, py) => (hash2(px, py, 13) > 0.9 ? P.stone : base));
  L.vline(x, y, y + h - 1, P.stoneSun);
  L.vline(x + w - 1, y, y + h - 1, P.stoneShade);
}

/** A cross or a weathervane in gold. */
function cross(L, x, y) {
  L.vline(x, y - 4, y, P.gold);
  L.hline(x - 1, x + 1, y - 3, P.gold);
}

// ── St. Ursen: the west front, the nave, the transept under the green dome, the choir and the bell tower
function cathedral(L) {
  const { x: X, z } = SPOT.cathedral;
  const cx = R(sx(X, z));
  const T = R(sy(0, z)) - 10; // the cathedral stands on its terrace, above the streets

  // nave
  const n0 = cx - 66;
  const n1 = cx - 16;
  wall(L, n0, T - 30, n1 - n0, 30);
  for (let x = n0 + 3; x < n1 - 2; x += 7) {
    L.vline(x, T - 29, T - 1, P.stoneSun); // pilaster
    L.vline(x + 1, T - 29, T - 1, P.stone);
    arch(L, x + 3, T - 26, 2, 9);
    L.hline(x + 3, x + 4, T - 16, P.stoneSun);
    arch(L, x + 3, T - 11, 2, 7);
  }
  cornice(L, n0 - 1, n1, T - 31);
  // the attic balustrade above the cornice
  for (let x = n0; x <= n1; x++) {
    L.px(x, T - 33, P.stoneLit);
    L.px(x, T - 32, x % 2 ? P.stone : P.stoneDark);
  }
  // the nave roof, hipped at its west end
  L.poly(
    [
      [n0 - 1, T - 33],
      [n1 + 2, T - 33],
      [n1 + 2, T - 46],
      [n0 + 10, T - 46],
    ],
    tileFill(TILES.brown, T - 46, T - 34, 0, 5)
  );
  L.hline(n0 + 10, n1 + 2, T - 46, P.tileOldLit);
  L.line(n0 - 1, T - 34, n0 + 10, T - 46, P.tileOldLit);
  // dormers in the roof
  for (let x = n0 + 14; x < n1 - 4; x += 10) {
    L.rect(x, T - 39, 3, 3, P.stoneLit);
    L.px(x + 1, T - 38, P.window);
    L.px(x + 1, T - 37, P.window);
    L.hline(x - 1, x + 3, T - 40, P.tileOldLit);
  }

  // the west front: a taller block with a pediment and statues on its corners
  const f0 = n0 - 9;
  wall(L, f0, T - 38, 11, 38);
  cornice(L, f0 - 1, f0 + 11, T - 39);
  arch(L, f0 + 4, T - 32, 3, 10);
  arch(L, f0 + 4, T - 17, 3, 9);
  L.poly(
    [
      [f0 - 0.5, T - 39],
      [f0 + 11.5, T - 39],
      [f0 + 5.5, T - 45],
    ],
    P.stoneLit
  );
  L.line(f0, T - 40, f0 + 5, T - 45, P.stoneSun);
  L.line(f0 + 11, T - 40, f0 + 6, T - 45, P.stoneShade);
  for (const x of [f0, f0 + 10]) {
    L.vline(x, T - 43, T - 41, P.stoneSun);
    L.px(x, T - 44, P.stoneLit);
  }
  cross(L, f0 + 5, T - 46);

  // transept front facing the river, with its pediment
  const t0 = cx - 16;
  const t1 = cx + 16;
  wall(L, t0, T - 34, t1 - t0, 34);
  for (const x of [t0 + 2, t0 + 6, t1 - 7, t1 - 3]) {
    L.vline(x, T - 33, T - 1, P.stoneSun); // paired pilasters
    L.vline(x + 1, T - 33, T - 1, P.stoneShade);
  }
  arch(L, cx - 2, T - 30, 4, 13);
  L.hline(cx - 3, cx + 2, T - 16, P.stoneSun);
  arch(L, cx - 2, T - 13, 4, 12);
  arch(L, t0 + 9, T - 26, 2, 7);
  arch(L, t1 - 11, T - 26, 2, 7);
  cornice(L, t0 - 1, t1, T - 35);
  // the transept's roof runs back towards the dome
  L.poly(
    [
      [t0 - 1, T - 36],
      [cx, T - 45],
      [cx, T - 50],
      [t0 - 1, T - 41],
    ],
    tileFill({ ...TILES.brown, base: P.tileOldLit, dark: P.tileOld }, T - 50, T - 36, 0, 8)
  );
  L.poly(
    [
      [cx, T - 45],
      [t1 + 1, T - 36],
      [t1 + 1, T - 41],
      [cx, T - 50],
    ],
    tileFill({ ...TILES.brown, base: shade(P.tileOld, -0.12), dark: P.tileDeep }, T - 50, T - 36, 0, 9)
  );
  // pediment
  L.poly(
    [
      [t0 - 0.5, T - 35.5],
      [t1 + 0.5, T - 35.5],
      [cx, T - 44],
    ],
    P.stoneLit
  );
  L.line(t0 - 1, T - 36, cx - 1, T - 44, P.stoneSun);
  L.line(t1, T - 36, cx, T - 44, P.stoneShade);
  L.rect(cx - 1, T - 40, 2, 2, P.stoneDark); // oculus
  cross(L, cx, T - 45);

  // the choir, east of the crossing
  const c0 = t1;
  const c1 = cx + 32;
  wall(L, c0, T - 30, c1 - c0, 30, P.stone);
  for (let x = c0 + 3; x < c1 - 2; x += 6) arch(L, x, T - 25, 2, 8, P.window);
  cornice(L, c0, c1, T - 31);
  L.poly(
    [
      [c0, T - 32],
      [c1 + 1, T - 32],
      [c1 - 8, T - 42],
      [c0, T - 42],
    ],
    tileFill({ ...TILES.brown, base: shade(P.tileOld, -0.1), dark: P.tileDeep }, T - 42, T - 33, 0, 11)
  );

  // drum
  const dr = 11;
  const d0 = T - 57;
  for (let y = d0; y < T - 44; y++) {
    for (let x = cx - dr; x <= cx + dr; x++) {
      const u = (x + 0.5 - cx) / (dr + 0.5);
      L.px(x, y, stoneShadeAt(u));
    }
  }
  for (const off of [-8, -3, 2, 7]) {
    const u = (off + 1) / dr;
    arch(L, cx + off, d0 + 4, Math.abs(u) > 0.6 ? 1 : 2, 8, P.window);
  }
  for (const off of [-10, -5, 0, 5, 9]) L.vline(cx + off, d0 + 2, T - 46, off < -2 ? P.stoneSun : off > 4 ? P.stone : P.stoneLit);
  cornice(L, cx - dr - 1, cx + dr + 1, d0);
  L.hline(cx - dr, cx + dr, d0 - 1, P.copperDark); // the ring at the foot of the dome

  // dome
  const rx = 12.5;
  const ry = 15;
  const dy = d0 - 1;
  for (let y = R(dy - ry); y < dy; y++) {
    for (let x = R(cx - rx); x <= R(cx + rx); x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - dy) / ry;
      if (nx * nx + ny * ny > 1) continue;
      let l = lambert(nx, ny * 0.9);
      // ribs, every eighth of the circle
      const lon = Math.asin(Math.max(-1, Math.min(1, nx / Math.sqrt(Math.max(0.01, 1 - ny * ny)))));
      const rib = Math.abs(((lon / (Math.PI / 8)) % 1) + 1) % 1;
      if (rib < 0.18 && ny < -0.15) l -= 0.18;
      l += (bayer(x, y) - 0.5) * 0.12;
      L.px(x, y, copperAt(l));
    }
  }
  // lantern
  const l0 = R(dy - ry);
  wall(L, cx - 3, l0 - 8, 7, 8);
  L.rect(cx - 1, l0 - 6, 2, 4, P.window);
  L.hline(cx - 4, cx + 4, l0 - 9, P.stoneSun);
  L.ellipse(cx + 0.5, l0 - 9, 4, 3, (x, y) => copperAt(lambert((x + 0.5 - cx - 0.5) / 4, (y + 0.5 - (l0 - 9)) / 3)));
  L.vline(cx, l0 - 15, l0 - 12, P.copperDark);
  L.px(cx, l0 - 16, P.gold);
  cross(L, cx, l0 - 17);

  // the bell tower
  const w = 14;
  const x0 = c1 + 1;
  const tx = x0 + w / 2 - 0.5;
  wall(L, x0, T - 44, w, 44);
  L.vline(x0 + 1, T - 43, T - 1, P.stoneSun);
  L.vline(x0 + w - 2, T - 43, T - 1, P.stone);
  arch(L, x0 + 6, T - 34, 2, 6);
  arch(L, x0 + 6, T - 20, 2, 6);
  cornice(L, x0 - 1, x0 + w, T - 45);
  // belfry: the tall arched openings with green louvres
  wall(L, x0 + 1, T - 74, w - 2, 29);
  L.vline(x0 + 2, T - 73, T - 47, P.stoneSun);
  L.vline(x0 + 3, T - 73, T - 47, P.stoneLit);
  L.vline(x0 + w - 3, T - 73, T - 47, P.stoneShade);
  arch(L, x0 + 5, T - 69, 4, 17, P.copperDeep);
  for (let y = T - 66; y < T - 52; y += 2) L.hline(x0 + 5, x0 + 8, y, P.copperDark);
  L.hline(x0 + 4, x0 + 9, T - 51, P.stoneSun);
  cornice(L, x0 - 1, x0 + w, T - 75);
  // the gallery
  for (let x = x0 - 1; x <= x0 + w; x++) {
    L.px(x, T - 78, P.stoneLit);
    L.px(x, T - 77, x % 2 ? P.stoneShade : P.window);
    L.px(x, T - 76, P.stoneShade);
  }
  // the octagon
  for (let y = T - 89; y < T - 78; y++) {
    for (let x = x0 + 3; x < x0 + w - 3; x++) L.px(x, y, stoneShadeAt((x + 0.5 - tx - 0.5) / 4.5));
  }
  L.rect(R(tx) - 1, T - 86, 2, 3, P.window);
  cornice(L, x0 + 2, x0 + w - 3, T - 90);
  // the helm: a copper bell, a lantern, a spike, the ball and the cross
  const helm = [6, 6.5, 6.5, 6.5, 6, 5.5, 5, 4.5, 3.5, 3, 2.5, 2, 2, 2.5, 2.5, 2, 1.5];
  const hb = T - 91;
  helm.forEach((hw, i) => {
    const y = hb - i;
    for (let x = R(tx - hw + 0.5); x <= R(tx + hw - 0.5); x++) {
      const u = (x + 0.5 - (tx + 0.5)) / (hw + 0.5);
      const v = i < 9 ? (i - 4.5) / 6 : (i - 13) / 4;
      L.px(x, y, copperAt(lambert(u * 0.95, v * 0.5) + (bayer(x, y) - 0.5) * 0.1));
    }
  });
  const top = hb - helm.length;
  L.vline(R(tx), top - 3, top, P.copperDark);
  L.px(R(tx), top - 4, P.gold);
  L.px(R(tx) + 1, top - 4, P.goldDark);
  cross(L, R(tx), top - 5);
}

// ── the Zytglogge: a rough stone tower with its great clock and a two-stage copper spire
function zytglogge(L) {
  const { x: X, z } = SPOT.zytglogge;
  const cx = R(sx(X, z));
  const g = R(sy(0, z));
  const w = 9;
  const x0 = cx - 4;
  const top = g - 46;
  for (let y = top; y < g; y++) {
    for (let x = x0; x < x0 + w; x++) {
      // rusticated: big blocks, each its own grey
      const b = hash2(Math.floor((x + ((y >> 1) % 2) * 2) / 3), y >> 1, 23);
      let c = b > 0.6 ? P.stoneLit : b > 0.25 ? P.stone : P.stoneShade;
      if (x === x0) c = P.stoneSun;
      if (x === x0 + w - 1) c = P.stoneDark;
      L.px(x, y, c);
    }
  }
  // the clock: a dark dial in a gold ring, its hands at ten past eleven
  L.rect(x0 + 1, top + 2, 7, 7, P.goldDark);
  L.rect(x0 + 2, top + 3, 5, 5, P.ink);
  for (const [px, py] of [[1, 2], [7, 2], [1, 8], [7, 8]]) L.px(x0 + px, top + py, P.stoneShade);
  L.px(cx, top + 3, P.gold);
  L.px(x0 + 2, top + 5, P.gold);
  L.px(x0 + 6, top + 5, P.gold);
  L.px(cx, top + 7, P.gold);
  L.px(cx, top + 5, P.gold);
  L.px(cx - 1, top + 4, P.gold);
  L.px(cx + 1, top + 5, P.gold);
  L.hline(x0 - 1, x0 + w, top - 1, P.copperDark); // eaves
  // lower spire: a steep copper pyramid
  for (let i = 0; i < 20; i++) {
    const hw = 5 - i * 0.2;
    const y = top - 2 - i;
    for (let x = R(cx - hw); x <= R(cx + hw); x++) {
      const u = (x - cx) / (hw + 0.5);
      L.px(x, y, u < -0.35 ? P.copperLit : u < 0.25 ? P.copper : P.copperDark);
    }
  }
  // the little open lantern halfway up
  const ly = top - 22;
  L.rect(cx - 2, ly - 4, 5, 4, P.stoneLit);
  L.px(cx - 1, ly - 3, P.flagRed);
  L.px(cx + 1, ly - 3, P.flagRed);
  L.hline(cx - 2, cx + 2, ly - 5, P.copperDark);
  // upper spire
  for (let i = 0; i < 16; i++) {
    const y = ly - 6 - i;
    const hw = i < 6 ? 1 : 0;
    for (let x = cx - hw; x <= cx + hw; x++) L.px(x, y, x < cx ? P.copperLit : x > cx ? P.copperDark : P.copper);
  }
  L.px(cx, ly - 23, P.gold);
  cross(L, cx, ly - 24);
}

// ── a slender copper spire over a small church roof
function franciscans(L) {
  const { x: X, z } = SPOT.franciscans;
  const cx = R(sx(X, z));
  const g = R(sy(0, z));
  house(L, { x: cx - 14, w: 28, base: g, fh: 22, rh: 12, roof: "hip", wall: P.facades[0], tiles: TILES.brown, haze: 0.05, s: 0.7, seed: 7 });
  const b = g - 33;
  L.rect(cx - 1, b - 4, 3, 5, P.stoneLit);
  L.px(cx, b - 3, P.window);
  for (let i = 0; i < 26; i++) {
    const y = b - 5 - i;
    const hw = i < 10 ? 1 : 0;
    for (let x = cx - hw; x <= cx + hw; x++) L.px(x, y, x < cx ? P.copperLit : x > cx ? P.copperDark : P.copper);
  }
  L.px(cx, b - 31, P.gold);
}

/** A round fortification tower with a pointed tile roof. */
function roundTower(L, X, z, r, h, seed) {
  const cx = sx(X, z);
  const g = R(sy(0, z));
  const top = g - h;
  for (let y = top; y < g; y++) {
    for (let x = R(cx - r); x <= R(cx + r); x++) {
      const u = (x + 0.5 - cx) / r;
      if (Math.abs(u) > 1) continue;
      const block = hash2(Math.floor((x + (y % 4 < 2 ? 0 : 1.5)) / 3), y >> 1, seed) > 0.75;
      let c = stoneShadeAt(u * 1.1);
      if (block) c = shade(c, -0.06);
      if (y % 4 === 3 && hash2(x, y, seed) > 0.5) c = shade(c, -0.1);
      L.px(x, y, c);
    }
  }
  for (const [ox, oy] of [
    [-r * 0.4, 0.3],
    [r * 0.2, 0.6],
  ]) {
    L.vline(R(cx + ox), R(top + h * oy), R(top + h * oy) + 2, P.window);
  }
  // the roof: a cone, tiles in rings
  const rh = R(r * 1.7);
  for (let i = 0; i <= rh; i++) {
    const y = top - i;
    const hw = (r + 1.2) * (1 - i / (rh + 1));
    for (let x = R(cx - hw); x <= R(cx + hw); x++) {
      const u = (x + 0.5 - cx) / (hw + 0.5);
      let c = u < -0.45 ? P.tileSun : u < 0.1 ? P.tileLit : u < 0.55 ? P.tile : P.tileDark;
      if (i % 2 === 0 && u > -0.45) c = shade(c, -0.08);
      L.px(x, y, c);
    }
  }
  L.hline(R(cx - r - 1), R(cx + r + 1), top, P.tileDeep);
  L.vline(R(cx), top - rh - 3, top - rh - 1, P.stoneDark);
  L.px(R(cx), top - rh - 4, P.gold);
}

/** A small turret with a copper cupola, on the building by the theatre. */
function turret(L) {
  const cx = R(sx(SPOT.theater, 30));
  const g = R(sy(0, 30));
  const top = g - 42;
  for (let y = top; y < g - 20; y++) {
    for (let x = cx - 4; x <= cx + 4; x++) L.px(x, y, stoneShadeAt((x + 0.5 - cx) / 4.5));
  }
  arch(L, cx - 1, top + 4, 2, 5);
  cornice(L, cx - 5, cx + 5, top - 1);
  L.ellipse(cx + 0.5, top - 1, 5, 6, (x, y) => (y >= top - 1 ? P.copperDark : copperAt(lambert((x + 0.5 - cx - 0.5) / 5, (y + 0.5 - top + 1) / 6))));
  L.rect(cx - 1, top - 10, 3, 3, P.stoneLit);
  L.px(cx, top - 9, P.window);
  L.ellipse(cx + 0.5, top - 10, 2.5, 2, P.copperLit);
  L.vline(cx, top - 15, top - 12, P.copperDark);
  L.px(cx, top - 16, P.gold);
}

// ── the Palais Besenval: white, classical, a grey mansard roof, standing on the quay wall
function palais(L) {
  const x0 = R(sx(SPOT.palais - 34, 0));
  const x1 = R(sx(SPOT.palais + 36, 0));
  const w = x1 - x0;
  const base = GROUND - 1;
  const eave = base - 25;
  // the mansard: steep lower slopes with dormers, a shallow top
  L.poly(
    [
      [x0 - 1, eave],
      [x1 + 1, eave],
      [x1 - 2, eave - 8],
      [x1 - 8, eave - 13],
      [x0 + 8, eave - 13],
      [x0 + 2, eave - 8],
    ],
    (x, y) => {
      const lower = y > eave - 8;
      let c = lower ? P.slate : P.slateLit;
      if (lower && (eave - y) % 2 === 0) c = P.slateDark;
      if (hash2(x, y, 77) > 0.94) c = P.slateLit;
      return c;
    }
  );
  L.hline(x0 + 8, x1 - 8, eave - 13, P.stoneLit);
  L.hline(x0 + 2, x1 - 2, eave - 8, P.slateLit);
  for (let x = x0 + 5; x < x1 - 6; x += 7) {
    L.rect(x, eave - 6, 3, 4, P.white);
    L.rect(x + 1, eave - 5, 1, 3, P.window);
    L.hline(x - 1, x + 3, eave - 7, P.slateDark);
  }
  for (const cx of [x0 + 12, x1 - 12]) {
    L.rect(cx, eave - 17, 2, 5, P.stoneLit);
    L.hline(cx, cx + 1, eave - 17, P.stoneDark);
  }
  // the front
  L.rect(x0, eave, w, base - eave, (x, y) => (hash2(x, y, 51) > 0.93 ? P.stoneLit : P.white));
  L.vline(x0, eave, base, P.stoneSun);
  L.vline(x1 - 1, eave, base, P.stoneShade);
  // the middle projects a little and carries a pediment
  const m0 = x0 + R(w * 0.36);
  const m1 = x1 - R(w * 0.36);
  L.vline(m0, eave - 1, base, P.stoneSun);
  L.vline(m1, eave - 1, base, P.stoneShade);
  L.poly(
    [
      [m0 - 1, eave + 0.2],
      [m1 + 2, eave + 0.2],
      [(m0 + m1 + 1) / 2, eave - 7],
    ],
    P.white
  );
  L.line(m0 - 1, eave, (m0 + m1) / 2, eave - 7, P.stoneSun);
  L.line(m1 + 1, eave, (m0 + m1) / 2 + 1, eave - 7, P.stoneShade);
  L.hline(x0 - 1, x1, eave, P.stoneSun);
  L.hline(x0, x1 - 1, eave + 1, P.stoneShade);
  // three floors of tall windows
  for (let x = x0 + 3; x < x1 - 3; x += 5) {
    if (x > m0 - 2 && x < m0 + 1) continue;
    for (const [y, h] of [
      [eave + 4, 4],
      [eave + 11, 4],
      [eave + 18, 3],
    ]) {
      L.rect(x, y, 2, h, P.window);
      L.px(x, y, P.windowSky);
      L.hline(x - 1, x + 2, y + h, P.stoneLit);
      addWindow(x, y, 2, h, [P.window, P.windowSky]);
    }
  }
  // the terrace balustrade at its foot
  for (let x = x0 - 2; x <= x1 + 1; x++) {
    L.px(x, base - 2, P.stoneSun);
    L.px(x, base - 1, x % 2 ? P.stoneLit : P.stoneDark);
  }
  return [x0, x1];
}

/** Arches in the quay wall under the Palais, opening onto the water. */
function palaisArches(L, x0, x1) {
  const dark = mix(P.ink, P.aareDeep, 0.45);
  for (let x = x0 + 5; x < x1 - 6; x += 8) {
    L.rect(x, GROUND + 4, 3, WATER - GROUND - 4, dark);
    L.px(x + 1, GROUND + 3, dark);
    L.hline(x - 1, x + 3, GROUND + 2, P.stoneSun);
    L.hline(x, x + 2, WATER - 2, mix(dark, P.aareMid, 0.5)); // the river, lapping inside
  }
}

// ── the Landhaus: the old salt and wine store, standing in the river under a great hipped roof
function landhaus(L) {
  const x0 = R(sx(SPOT.landhaus - 30, -4));
  const x1 = R(sx(SPOT.landhaus + 32, -4));
  const w = x1 - x0;
  const base = WATER;
  const eave = base - 33;
  const wallC = P.facades[1];
  L.rect(x0, eave, w, base - eave, (x, y) => (hash2(x, y, 61) > 0.9 ? shade(wallC, -0.05) : wallC));
  // stone quoins at the corners
  for (let y = eave; y < base; y++) {
    const q = (y >> 1) % 2 ? 2 : 3;
    L.hline(x0, x0 + q - 1, y, (y >> 1) % 2 ? P.stoneSun : P.stoneLit);
    L.hline(x1 - q, x1 - 1, y, (y >> 1) % 2 ? P.stoneShade : P.stone);
  }
  L.hline(x0, x1 - 1, eave, shade(wallC, -0.3));
  L.hline(x0, x1 - 1, eave + 1, shade(wallC, -0.15));
  // small windows with red shutters
  for (let x = x0 + 6; x < x1 - 6; x += 7) {
    for (const y of [eave + 4, eave + 11]) {
      L.rect(x, y, 2, 3, P.window);
      addWindow(x, y, 2, 3, [P.window]);
      L.vline(x - 1, y, y + 2, P.shutters[2]);
      L.vline(x + 2, y, y + 2, shade(P.shutters[2], -0.2));
      L.hline(x, x + 1, y + 3, P.stoneSun);
    }
  }
  // the water gate and the damp stone at the foot
  const gx = R((x0 + x1) / 2) - 5;
  L.rect(gx, base - 13, 10, 13, P.ink);
  L.hline(gx + 1, gx + 8, base - 14, P.ink);
  L.hline(gx + 3, gx + 6, base - 15, P.ink);
  L.line(gx - 1, base - 13, gx + 2, base - 16, P.stoneSun);
  L.line(gx + 10, base - 13, gx + 7, base - 16, P.stoneShade);
  L.rect(gx + 1, base - 11, 8, 11, P.window);
  for (let x = gx + 2; x < gx + 9; x += 2) L.vline(x, base - 11, base - 1, P.ink);
  L.rect(x0, base - 3, w, 3, (x, y) => mix(hash2(x, y, 3) > 0.5 ? P.stone : P.stoneShade, P.wallWater, 0.55));
  // the great roof, two rows of little dormers
  const ridge = eave - 27;
  L.poly(
    [
      [x0 - 2, eave],
      [x1 + 2, eave],
      [x1 - 16, ridge],
      [x0 + 16, ridge],
    ],
    tileFill(TILES.brown, ridge, eave - 1, 0, 41)
  );
  L.hline(x0 - 2, x1 + 1, eave - 1, P.tileDeep);
  L.hline(x0 + 16, x1 - 17, ridge, P.tileOldLit);
  L.line(x0 - 2, eave - 1, x0 + 16, ridge, P.tileOldLit);
  L.line(x1 + 1, eave - 1, x1 - 17, ridge, P.tileDeep);
  for (const [y, from, to, step] of [
    [eave - 7, x0 + 8, x1 - 8, 9],
    [eave - 17, x0 + 16, x1 - 16, 11],
  ]) {
    for (let x = from; x < to - 2; x += step) {
      L.rect(x, y, 3, 3, P.facades[0]);
      L.px(x + 1, y + 1, P.window);
      L.px(x + 1, y + 2, P.window);
      L.hline(x - 1, x + 3, y - 1, P.tileOldLit);
      L.hline(x - 1, x + 3, y + 3, P.tileDeep);
    }
  }
  L.rect(x0 + 22, ridge - 4, 2, 4, P.stoneLit);
  L.rect(x1 - 24, ridge - 4, 2, 4, P.stoneLit);
  // a flagpole on the gable end; the flag itself is alive (life.js)
  L.vline(x1 - 14, ridge - 9, ridge, P.stoneDark);
  SPOTS.flag = { x: x1 - 13, y: ridge - 9 };
}

// ── the bridge: a flat deck on slim piers, from the far quay towards the drone, out of the picture at the bottom right
function bridge(L) {
  const a = SPOT.bridge - 13;
  const b = SPOT.bridge + 13;
  const zs = [];
  for (let z = 0; z >= -230; z -= 2) zs.push(z);
  // piers first, then the deck over them
  for (const pz of [-60, -125, -190]) {
    const kk = k(pz);
    const px0 = R(sx(a + 4, pz));
    const px1 = R(sx(b - 4, pz));
    const yTop = R(sy(-1, pz));
    const yW = R(HY + (WATER - HY) * kk);
    if (yTop >= H) continue;
    L.rect(px0, yTop, px1 - px0, yW - yTop, (x, y) => (x < px0 + 2 ? P.stoneLit : P.stoneShade));
    L.hline(px0, px1 - 1, yW - 1, P.wallWater);
  }
  for (let i = 0; i < zs.length - 1; i++) {
    const z0 = zs[i];
    const z1 = zs[i + 1];
    const y0 = sy(0, z0);
    const y1 = sy(0, z1);
    const thick = 3.2 * k(z1);
    // the deck's surface
    L.poly(
      [
        [sx(a, z0), y0],
        [sx(b, z0), y0],
        [sx(b, z1), y1],
        [sx(a, z1), y1],
      ],
      (x, y) => {
        const u = (x - sx(a, (z0 + z1) / 2)) / (sx(b, (z0 + z1) / 2) - sx(a, (z0 + z1) / 2));
        if (u < 0.13 || u > 0.87) return P.stone; // footpaths
        if (u > 0.48 && u < 0.52 && i % 4 < 2) return P.stoneLit; // the centre line
        return mix(P.stoneDark, P.slateDark, 0.45);
      }
    );
    // its west edge and fascia, in the sun
    L.poly(
      [
        [sx(a, z0) - 0.01, y0],
        [sx(a, z1) - 0.01, y1],
        [sx(a, z1) - 0.01, y1 + thick],
        [sx(a, z0) - 0.01, y0 + thick * 0.95],
      ],
      P.stoneShade
    );
  }
  // railings along both edges
  for (const X of [a, b]) {
    for (let i = 0; i < zs.length - 1; i += 1) {
      const z = zs[i];
      const kk = k(z);
      const x = sx(X, z);
      const y = sy(0, z);
      const hgt = 4 * kk;
      if (i % 3 === 0) L.vline(R(x), R(y - hgt), R(y), X === a ? P.stoneShade : P.stoneDark);
      L.line(R(x), R(y - hgt), R(sx(X, zs[i + 1])), R(sy(0, zs[i + 1]) - 4 * k(zs[i + 1])), X === a ? P.stoneLit : P.stoneShade);
    }
  }
  // lamps on the railing posts, a pair every so often
  for (const z of [-24, -84, -144, -204]) {
    const kk = k(z);
    for (const X of [a, b]) {
      const x = R(sx(X, z));
      const y = R(sy(0, z));
      const hgt = R(9 * kk);
      L.vline(x, y - hgt, y, P.slateDark);
      L.rect(x - (kk > 1.6 ? 1 : 0), y - hgt - 1, kk > 1.6 ? 3 : 1, kk > 1.6 ? 2 : 1, P.stoneLit);
      LAMPS.push({ x, y: y - hgt, r: 6 + kk * 5, z, bridge: true });
    }
  }
  SPOTS.bridge = { a, b };
}

/** The buildings lit by floodlights at night, painted alone onto L (the night compares them with the finished view to
 *  find which of their pixels are still in sight). */
export function floodlit(L) {
  const windows = WINDOWS.length;
  roundTower(L, SPOT.riedholz.x, SPOT.riedholz.z, 10, 30, 3);
  cathedral(L);
  franciscans(L);
  roundTower(L, SPOT.buristurm.x, SPOT.buristurm.z, 8, 26, 9);
  zytglogge(L);
  palais(L);
  landhaus(L);
  WINDOWS.length = windows;
}

// ── hooks the world calls while it paints, back to front

/** Called before the row at depth z is drawn. */
export function before(L, z) {
  if (z === 118) {
    roundTower(L, SPOT.riedholz.x, SPOT.riedholz.z, 10, 30, 3);
    cathedral(L);
  }
  if (z === 96) {
    franciscans(L);
    roundTower(L, SPOT.buristurm.x, SPOT.buristurm.z, 8, 26, 9);
  }
  if (z === 74) zytglogge(L);
}

let palaisSpan = null;

/** After the quay wall: the Palais stands on it. */
export function onQuay(L) {
  palaisSpan = palais(L);
  palaisArches(L, ...palaisSpan);
}

/** In front of the quay: the Landhaus, which stands in the water. */
export function atWater(L) {
  landhaus(L);
}

/** Over the river: the bridge. */
export function onWater(L) {
  bridge(L);
}

export { VPX };

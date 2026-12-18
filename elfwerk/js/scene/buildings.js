import { P, mix, shade } from "./color.js";
import { addWindow } from "./marks.js";
import { bayer, hash2 } from "./noise.js";

// The old town's houses: plastered fronts in creams, ochres and pinks, shutters, tiled roofs with dormers and chimneys.
// Every house faces the river, so its front is drawn flat; its depth only shows in its roof.

const TILES = {
  red: { sun: P.tileSun, lit: P.tileLit, base: P.tile, dark: P.tileDark, deep: P.tileDeep },
  brown: { sun: P.tileOldLit, lit: P.tileOldLit, base: P.tileOld, dark: shade(P.tileOld, -0.16), deep: P.tileDeep },
  rose: { sun: P.tileSun, lit: shade(P.tileLit, 0.06), base: P.tileLit, dark: P.tile, deep: P.tileDark },
  slate: { sun: P.slateLit, lit: P.slateLit, base: P.slate, dark: P.slateDark, deep: shade(P.slateDark, -0.2) },
};
export { TILES };

const hz = (c, haze) => (haze > 0 ? mix(c, P.haze, haze) : c);

/** Tile texture: courses every second row, weathered tiles here and there, lighter towards the ridge. */
export function tileFill(t, top, bottom, haze, seed = 0) {
  return (x, y) => {
    const fromTop = y - top;
    const span = Math.max(1, bottom - top);
    let c = (bottom - y) % 2 === 0 ? t.dark : t.base;
    if (fromTop < span * 0.35 && (bottom - y) % 2 === 1) c = t.lit;
    const h = hash2(x, y, seed);
    if (h > 0.93) c = t.deep;
    else if (h > 0.86) c = t.lit;
    return hz(c, haze);
  };
}

/** Plaster: flat, with a faint grain of older patches. */
function plaster(wall, haze, seed) {
  const worn = shade(wall, -0.05);
  return (x, y) => hz(hash2(x, y, seed) > 0.92 ? worn : wall, haze);
}

/**
 * One house. h = { x, w, base, fh, rh, roof: "eave" | "hip" | "gable", wall, tiles, shutter, haze, s, dormers,
 * chimneys, arcade, seed }. (x, base) is the front's bottom-left pixel; fh the front's height; rh the roof's.
 */
export function house(L, h) {
  const { x, w, base, fh, rh, haze = 0, s = 1, seed = 0 } = h;
  const t = h.tiles || TILES.red;
  const wall = h.wall;
  const eave = base - fh; // first row of the front
  const lit = hz(shade(wall, 0.14), haze);
  const dim = hz(shade(wall, -0.14), haze);
  const under = hz(shade(wall, -0.3), haze);

  // ── the front
  L.rect(x, eave, w, fh, plaster(wall, haze, seed));
  L.vline(x, eave, base - 1, lit);
  L.vline(x + w - 1, eave, base - 1, dim);
  L.hline(x, x + w - 1, eave, under);
  if (fh > 8) L.hline(x, x + w - 1, eave + 1, hz(shade(wall, -0.16), haze));
  L.hline(x, x + w - 1, base - 1, hz(P.stoneShade, haze));

  windows(L, h, eave, lit);

  // ── the roof
  const ridge = eave - rh;
  if (h.roof === "gable") {
    gableRoof(L, h, eave, t);
  } else {
    const inset = h.roof === "hip" ? Math.max(1, Math.round(rh * 0.75)) : 0;
    const pts = [
      [x - 1, eave],
      [x + w + 1, eave],
      [x + w - inset, ridge],
      [x + inset, ridge],
    ];
    L.poly(pts, tileFill(t, ridge, eave - 1, haze, seed));
    L.hline(x - 1, x + w, eave - 1, hz(t.deep, haze)); // the eave
    L.hline(x + inset, x + w - inset - 1, ridge, hz(t.sun, haze)); // the ridge in the sun
    if (inset > 0) {
      // the hips' edges: the west one catches the sun
      L.line(x - 1, eave - 1, x + inset, ridge, hz(t.lit, haze));
      L.line(x + w, eave - 1, x + w - inset - 1, ridge, hz(t.deep, haze));
    }
    if (h.dormers) dormers(L, h, eave, ridge, inset, t);
  }
  if (h.chimneys) chimneys(L, h, ridge);
}

function windows(L, h, eave, litWall) {
  const { x, w, base, fh, haze = 0, s = 1, seed = 0 } = h;
  const big = s > 0.84;
  const ww = big ? 2 : 1;
  const wh = big ? 3 : 2;
  const floorH = big ? 5 : 4;
  const ground = Math.max(4, Math.round((big ? 7 : 5) * Math.min(1, s * 1.05)));
  const shutter = h.shutter && big ? h.shutter : null;
  const pitch = ww + (shutter ? 2 : 0) + (big ? 2 : 1);
  const n = Math.max(1, Math.floor((w - 2 + (big ? 2 : 1)) / pitch));
  const used = n * pitch - (big ? 2 : 1);
  const left = x + Math.floor((w - used) / 2) + (shutter ? 1 : 0);
  const glass = hz(P.window, haze);
  const sky = hz(P.windowSky, haze);
  const sill = hz(shade(h.wall, 0.22), haze);
  const shut = shutter && hz(shutter, haze);
  const shutDark = shutter && hz(shade(shutter, -0.2), haze);

  // upper floors, from just under the eave down to the ground floor
  for (let fy = eave + 2; fy + wh + 1 <= base - ground; fy += floorH) {
    for (let i = 0; i < n; i++) {
      const wx = left + i * pitch;
      // some windows are open to the sky's reflection
      const pane = hash2(wx, fy, seed) > 0.8 ? sky : glass;
      L.rect(wx, fy, ww, wh, pane);
      if (big) L.px(wx, fy, glass);
      addWindow(wx, fy, ww, wh, [glass, sky]);
      if (big) L.hline(wx, wx + ww - 1, fy + wh, sill);
      if (shut) {
        L.vline(wx - 1, fy, fy + wh - 1, shut);
        L.vline(wx + ww, fy, fy + wh - 1, shutDark);
      }
    }
  }

  // the ground floor: arcades, shop windows and doors
  const gy = base - ground;
  if (h.arcade) {
    const step = big ? 6 : 4;
    const aw = big ? 4 : 2;
    for (let ax = x + 1; ax + aw <= x + w - 1; ax += step) {
      L.rect(ax, gy + 2, aw, ground - 3, glass);
      addWindow(ax, gy + 2, aw, ground - 3, [glass], true);
      if (big) {
        L.px(ax, gy + 2, litWall);
        L.px(ax + aw - 1, gy + 2, litWall);
      }
    }
  } else if (w >= 6) {
    const doors = Math.max(1, Math.floor(w / (big ? 9 : 6)));
    for (let i = 0; i < doors; i++) {
      const dx = x + Math.round(((i + 0.5) * w) / doors) - 1;
      const dw = big && hash2(dx, base, seed) > 0.5 ? 3 : 2;
      L.rect(dx, gy + 2, dw, ground - 3, hash2(dx, 1, seed) > 0.6 ? hz(P.windowSky, haze) : glass);
      addWindow(dx, gy + 2, dw, ground - 3, [glass, hz(P.windowSky, haze)], true);
    }
  }
}

function dormers(L, h, eave, ridge, inset, t) {
  const { x, w, haze = 0, s = 1, seed = 0 } = h;
  const big = s > 0.84;
  const dw = big ? 4 : 3;
  const dh = big ? 4 : 3;
  const n = h.dormers;
  const face = hz(shade(h.wall, 0.06), haze);
  const glass = hz(P.window, haze);
  const span = w - 2 * inset - 4;
  if (span < dw) return;
  for (let i = 0; i < n; i++) {
    const dx = Math.round(x + inset + 2 + ((i + 0.5) * span) / n - dw / 2);
    const dy = eave - 2 - dh; // top of the dormer's front
    if (dy - 2 < ridge) return;
    L.rect(dx, dy, dw, dh, face);
    L.rect(dx + 1, dy + 1, dw - 2, dh - 1, glass);
    addWindow(dx + 1, dy + 1, dw - 2, dh - 1, [glass]);
    L.vline(dx + dw - 1, dy, dy + dh - 1, hz(shade(h.wall, -0.2), haze));
    // its little roof
    L.hline(dx - 1, dx + dw, dy - 1, hz(t.lit, haze));
    L.hline(dx, dx + dw - 1, dy - 2, hz(t.sun, haze));
    L.hline(dx - 1, dx + dw, dy + dh, hz(t.deep, haze)); // where it meets the roof
  }
}

function chimneys(L, h, ridge) {
  const { x, w, haze = 0, seed = 0, s = 1 } = h;
  for (let i = 0; i < h.chimneys; i++) {
    const cx = Math.round(x + w * (0.25 + 0.5 * hash2(i, seed, 9)));
    const ch = s > 0.84 ? 4 : 3;
    const cy = ridge - ch + 2;
    L.rect(cx, cy, 2, ch, hz(P.stoneShade, haze));
    L.vline(cx, cy, cy + ch - 1, hz(P.stoneLit, haze));
    L.hline(cx, cx + 1, cy, hz(P.stoneDark, haze));
  }
}

function gableRoof(L, h, eave, t) {
  const { x, w, rh, haze = 0, seed = 0, s = 1 } = h;
  const cx = x + w / 2;
  const peak = eave - Math.round(w * 0.55);
  const back = Math.max(2, Math.round(rh * 0.55)); // how far the roof runs back, seen from above
  // the gable wall
  L.poly(
    [
      [x, eave + 0.01],
      [x + w, eave + 0.01],
      [cx, peak],
    ],
    plaster(shade(h.wall, -0.04), haze, seed)
  );
  // attic window
  if (w >= 8) {
    L.rect(Math.round(cx) - 1, Math.round((eave + peak) / 2), 2, s > 0.84 ? 2 : 1, hz(P.window, haze));
    addWindow(Math.round(cx) - 1, Math.round((eave + peak) / 2), 2, s > 0.84 ? 2 : 1, [hz(P.window, haze)]);
  }
  // the two pitches, running back from the gable: the west one in the sun
  L.poly(
    [
      [x - 1, eave],
      [cx, peak - 0.5],
      [cx, peak - back],
      [x - 1, eave - back],
    ],
    tileFill({ ...t, base: t.lit, dark: t.base }, peak - back, eave, haze, seed)
  );
  L.poly(
    [
      [cx, peak - 0.5],
      [x + w + 1, eave],
      [x + w + 1, eave - back],
      [cx, peak - back],
    ],
    tileFill({ ...t, base: t.dark, dark: t.deep, lit: t.base }, peak - back, eave, haze, seed + 1)
  );
  // bargeboards and the ridge
  L.line(x - 1, eave, cx - 0.5, peak, hz(t.deep, haze));
  L.line(x + w, eave, cx + 0.5, peak, hz(t.deep, haze));
  L.vline(Math.floor(cx), peak - back, peak - 1, hz(t.sun, haze));
}

/** A broad-leaved tree: a crown of clumps lit from the upper left, on a short trunk. */
export function tree(L, cx, base, r, haze = 0, seed = 0) {
  const trunkH = Math.max(1, Math.round(r * 0.55));
  L.rect(Math.round(cx) - (r > 5 ? 1 : 0), base - trunkH, r > 5 ? 2 : 1, trunkH, hz(P.trunk, haze));
  const cy = base - trunkH - r * 0.85;
  const clumps = [
    [0, 0, 1],
    [-0.55, 0.2, 0.7],
    [0.55, 0.25, 0.7],
    [-0.2, -0.45, 0.65],
    [0.3, -0.35, 0.6],
  ];
  const tones = [P.leafDeep, P.leafDark, P.leaf, P.leafLit, P.leafSun].map((c) => hz(c, haze));
  for (const [ox, oy, sc] of clumps) {
    const bx = cx + ox * r;
    const by = cy + oy * r;
    const br = r * sc;
    L.ellipse(bx, by, br, br * 0.9, (x, y) => {
      const dx = (x + 0.5 - bx) / br;
      const dy = (y + 0.5 - by) / br;
      const light = -dx * 0.6 - dy * 0.8 + (hash2(x, y, seed) - 0.5) * 0.7;
      const v = light + (bayer(x, y) - 0.5) * 0.3;
      return tones[v > 0.75 ? 4 : v > 0.3 ? 3 : v > -0.2 ? 2 : v > -0.6 ? 1 : 0];
    });
  }
}

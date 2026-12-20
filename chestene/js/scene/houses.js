import { P, hex, mix } from "./color.js";
import { FLAG } from "./layer.js";
import { CHIMNEYS, ROOSTS, WINDOWS } from "./marks.js";
import { bayer, hash2 } from "./noise.js";
import { elev, rowAt, scaleAt, viewV, xAt } from "./geometry.js";
import { lambert, tone, toneAt, wallTone } from "./light.js";
import { S, hazeAt } from "./season.js";

// A building as the drone sees it: a box on its footprint, turned as it stands on the map, under its roof, and
// projected face by face, so a house on the Rain shows the wall it turns to the drone, the wall it turns to the sun
// and the slopes of its roof, each in its own light. Only the faces that look towards the drone are painted; walls
// first, then the roof over them.
//
// building(L, b) takes:
//   u, v          the middle of the footprint on the map (metres); e its ground (default: the terrain there)
//   L, S, a       the long side, the short side (metres), and the long side's angle against the line across the view
//   g             how many times larger than life it is drawn
//   wallH         the walls' height to the eaves (metres)
//   roof          "gable", "halfhip", "hip" or "flat"; pitch its slope (degrees), ov the overhang (metres)
//   wall, tiles   colour ramps (shade to sun) for the render and the roof; boards: the share of the length, from the
//                 right end, that is a boarded barn (boarding: its ramp, the brown wood unless given)
//   windows       storeys of windows (0 none), winGap the spacing of the windows (metres), shutters a ramp or null
//   ruendi        the round Ründi board under the gable that faces the drone; solar: panels on the sunny slope
//   chimney, hit, obj, seed
// It returns the building's box on the screen and its eaves' and ridge's rows, for the marks.

const EAVE_SNOW = hex("#4e5470");

/**
 * Where a point of a building (X along its long side, Y across it, Z up, in metres) shows on the screen: proj(X, Y, Z)
 * → [x, y]. At Z = 0 a point stands on the ground under it where that is lower, so walls reach down a slope.
 */
export function framer(b) {
  const g = b.g ?? 1;
  const ca = Math.cos((b.a * Math.PI) / 180);
  const sa = Math.sin((b.a * Math.PI) / 180);
  const e0 = b.e ?? elev(b.u, b.v);
  const s0 = scaleAt(b.u, b.v);
  const ground = new Map();
  return (X, Y, Z) => {
    const u = b.u + (X * ca - Y * sa) * g;
    const v = b.v + (X * sa + Y * ca) * g;
    let e = e0;
    if (Z === 0) {
      const k = X * 1e4 + Y;
      if (!ground.has(k)) ground.set(k, Math.min(e0, elev(u, v)));
      e = ground.get(k);
    }
    return [xAt(u, v), rowAt(u, v, e) - Z * g * s0];
  };
}

/** The colour a face takes: its ramp's middle, in the face's light, and the haze of the distance. */
function faced(ramp, t, x, y, haze, k = 2) {
  const c = toneAt(ramp[k], t, x, y);
  return haze > 0 ? mix(c, S.haze, haze) : c;
}

/**
 * The same for a whole face at once, a flat plane in one clean tone: the nearer of the two tones toneAt() would dither
 * between for this light, hazed (dithered(p, x, y) picks it; only where the light lies close to half-way between
 * two steps does the face keep a dither, so neighbouring faces still differ).
 */
function pair(c, t, haze, how = tone) {
  const f = t * 8;
  const n = Math.floor(f);
  const z = (q) => (haze > 0 ? mix(q, S.haze, haze) : q);
  const up = f - n;
  return { lo: z(how(c, n / 8)), hi: z(how(c, (n + 1) / 8)), k: up < 0.35 ? 1.01 : up > 0.65 ? 0 : 1 - up };
}

/** Tiles in the shade keep their red-brown: darker and only a little cooler, not violet. */
const ROOF_SHADE = hex("#3a2226");
const roofTone = (c, t) => (t >= 0 ? tone(c, t) : mix(mix(c, ROOF_SHADE, -t * 0.42), S.shadow, -t * 0.14));
const dithered = (p, x, y) => (bayer(x, y) >= p.k ? p.hi : p.lo);

export function building(L, b) {
  const g = b.g ?? 1;
  const ca = Math.cos((b.a * Math.PI) / 180);
  const sa = Math.sin((b.a * Math.PI) / 180);
  const s0 = scaleAt(b.u, b.v);
  const w = viewV(b.u, b.v);
  const haze = hazeAt(w);
  const l = b.L / 2;
  const hw = b.S / 2;
  const H = b.wallH;
  const pitch = ((b.pitch ?? 40) * Math.PI) / 180;
  const ov = b.ov ?? 0.6;
  const R = b.roof === "flat" ? 0 : Math.tan(pitch) * hw; // the roof's rise to the ridge
  const He = H - Math.tan(pitch) * ov * (b.roof === "flat" ? 0 : 1);
  const Hr = H + R;
  const snow = S.snow;
  const seed = b.seed ?? 1;

  const proj = framer(b);
  const nrm = (nx, ny) => [nx * ca - ny * sa, nx * sa + ny * ca]; // a local normal on the map
  const front = (pts) => {
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[(i + 1) % pts.length];
      a += x0 * y1 - x1 * y0;
    }
    return a < -0.05;
  };
  const stamp = { depth: Math.max(1, Math.round(w - hw * g)), foot: Math.round(proj(0, -hw, 0)[1]), hit: b.hit || 0, obj: b.obj || 0 };

  const wallRamp = b.wall || P.white;
  const tileRamp = b.tiles || P.terracotta;
  let box = [Infinity, Infinity, -Infinity, -Infinity];
  const grow = (pts) => {
    for (const [x, y] of pts) {
      box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)];
    }
  };

  // ── the walls: four sides, with gable ends where the roof has gables
  const gableTop = b.roof === "gable" ? Hr : b.roof === "halfhip" ? H + R * 0.6 : H;
  const halfAt = b.roof === "halfhip" ? hw * 0.4 : 0; // the half hip cuts the gable's top off here
  const walls = [
    { n: [0, -1], pts: [[-l, -hw, 0], [l, -hw, 0], [l, -hw, H], [-l, -hw, H]], len: b.L, along: [1, 0] },
    { n: [1, 0], pts: gableEnd(l, -hw, hw), len: b.S, along: [0, 1], end: true },
    { n: [0, 1], pts: [[l, hw, 0], [-l, hw, 0], [-l, hw, H], [l, hw, H]], len: b.L, along: [-1, 0] },
    { n: [-1, 0], pts: gableEnd(-l, hw, -hw), len: b.S, along: [0, -1], end: true },
  ];
  function gableEnd(X, y0, y1) {
    const pts = [[X, y0, 0], [X, y1, 0], [X, y1, H]];
    if (gableTop > H) {
      if (halfAt > 0) pts.push([X, halfAt * Math.sign(y1), gableTop], [X, halfAt * Math.sign(y0), gableTop]);
      else pts.push([X, 0, gableTop]);
    }
    pts.push([X, y0, H]);
    return pts;
  }
  for (const wl of walls) {
    const scr = wl.pts.map(([X, Y, Z]) => proj(X, Y, Z));
    if (!front(scr)) continue;
    grow(scr);
    const [nu, nv] = nrm(...wl.n);
    const t = wallTone(nu, nv);
    const boards = b.boards && !wl.end ? b.boards : 0;
    L.stamp({ ...stamp, flags: FLAG.WALL });
    // the render, its grain; the barn's boarding; the plinth
    const [x0] = proj(...wl.pts[0]);
    const [x1] = proj(...wl.pts[1]);
    const span = x1 - x0;
    // under the snow's glare the walls in the shade show their colour a step deeper, so the houses stand apart
    const base = snow && t < 0.3 ? wallRamp[2] : wallRamp[3];
    const render = pair(base, t, haze);
    const patch = pair(base, t - 0.08, haze);
    const wood = b.boarding || P.wood;
    const board = boards ? [pair(wood[2], t, haze), pair(wood[3], t, haze)] : null;
    L.poly(scr, (x, y) => {
      if (boards) {
        const k = span !== 0 ? (x + 0.5 - x0) / span : 0; // 0 at the wall's first corner, 1 at its second
        if (wl.n[1] === -1 ? k > 1 - boards : k < boards) return dithered(board[(x >> 1) & 1], x, y);
      }
      return dithered(hash2(x, y, seed) > 0.94 ? patch : render, x, y);
    });
    // the shadow of the eaves along the wall's top
    if (b.roof !== "flat") {
      const [tx0, ty0] = proj(wl.pts[0][0], wl.pts[0][1], H);
      const [tx1, ty1] = proj(wl.pts[1][0], wl.pts[1][1], H);
      L.line(tx0, ty0 + 1, tx1, ty1 + 1, faced(wallRamp, t - 0.75, tx0, ty0, haze));
    }
    // a plinth line along the foot
    const [bx0, by0] = proj(wl.pts[0][0], wl.pts[0][1], 0);
    const [bx1, by1] = proj(wl.pts[1][0], wl.pts[1][1], 0);
    L.line(bx0, by0 - 1, bx1, by1 - 1, faced(P.stone, t - 0.15, bx0, by0, haze));
    // windows, storey by storey
    if (b.windows) windowsOn(L, b, wl, proj, t, haze, s0, g, boards);
    if (b.ruendi && wl.end && t > -0.5) ruendiOn(L, wl, proj, haze, t);
  }

  // ── the roof
  L.stamp({ ...stamp, flags: FLAG.UP | FLAG.WET });
  const planes = roofPlanes(b.roof, l, hw, ov, He, Hr, H, halfAt, gableTop);
  const ridge = [];
  for (const pl of planes) {
    const scr = pl.pts.map(([X, Y, Z]) => proj(X, Y, Z));
    if (!front(scr)) continue;
    grow(scr);
    const [nu, nv] = nrm(pl.n[0], pl.n[1]);
    const lam = lambert(nu, nv, pl.n[2]);
    const t = Math.max(-1, Math.min(1, (lam - 1) * 0.75));
    const ramp = snow ? P.snow : tileRamp;
    // the tiles: a few darker and lighter ones, and the courses, a shade darker every third row
    const courses = !snow && b.roof !== "flat";
    const how = snow ? tone : roofTone;
    const tiles = [0, -0.14, 0.12].map((d) => [pair(ramp[2], t + d, haze, how), pair(ramp[2], t + d - (courses ? 0.16 : 0), haze, how)]);
    // under snow, a steep roof here and there has shed it in stripes, and many show a strip of tiles at the eaves
    const shed = snow && b.roof !== "flat" && seed !== 401 && hash2(seed, 11, 3) < 0.14 ? pair(mix(tileRamp[2], P.snow[2], 0.35), t - 0.1, haze) : null;
    const strip = snow && b.roof !== "flat" && hash2(seed, 12, 3) < 0.7 && pl.eave ? pair(tileRamp[1], t, haze) : null;
    const eaveY = strip ? Math.min(...pl.eave.map(([X, Y, Z]) => proj(X, Y, Z)[1])) : 0;
    L.poly(scr, (x, y) => {
      if (shed && y % 4 === 0) return dithered(shed, x, y);
      if (strip && y >= eaveY - 1) return dithered(strip, x, y);
      const h = hash2(x, y, seed + 7);
      return dithered(tiles[h > 0.93 ? 1 : h < 0.05 ? 2 : 0][y % 3 === 0 ? 1 : 0], x, y);
    });
    // the eave's shadow edge
    if (pl.eave) {
      const [a0, a1] = pl.eave.map(([X, Y, Z]) => proj(X, Y, Z));
      L.line(a0[0], a0[1], a1[0], a1[1], snow ? mix(EAVE_SNOW, S.haze, haze) : faced(tileRamp, t - 0.5, a0[0], a0[1], haze));
    }
    if (pl.solar && b.solar && !snow) solarOn(L, pl, proj, haze);
    if (pl.ridge && !ridge.length) ridge.push(pl.ridge.map(([X, Y, Z]) => proj(X, Y, Z))); // the ridge, whichever slope shows
    // the verges and hips: the roof's sloping edges, lit on the sunny side and dark on the other
    if (b.roof !== "flat" && scr.length >= 3) {
      for (let k = 0; k < scr.length; k++) {
        const [p0, p1] = [scr[k], scr[(k + 1) % scr.length]];
        const steep = Math.abs(p1[1] - p0[1]) > Math.abs(p1[0] - p0[0]) * 0.35;
        if (!steep) continue;
        const right = (p0[0] + p1[0]) / 2 > (box[0] + box[2]) / 2;
        const edge = (snow ? tone : roofTone)((snow ? P.snow : tileRamp)[2], Math.round((right ? t + 0.35 : t - 0.45) * 8) / 8); // one tone, not dithered
        L.line(p0[0], p0[1], p1[0], p1[1], haze > 0 ? mix(edge, S.haze, haze) : edge);
      }
    }
  }
  // the ridge: a line of light
  for (const [[rx0, ry0], [rx1, ry1]] of ridge) {
    L.line(rx0, ry0, rx1, ry1, faced(snow ? P.snow : tileRamp, 0.9, rx0, ry0, haze));
    ROOSTS.push([Math.round(Math.min(rx0, rx1)), Math.round(Math.min(ry0, ry1)), Math.round(Math.max(rx0, rx1))]);
  }
  if (b.roof === "flat") {
    // a parapet and, mostly, solar panels or gravel on the flat roof
    const top = [[-l, -hw, H], [l, -hw, H], [l, hw, H], [-l, hw, H]].map(([X, Y, Z]) => proj(X, Y, Z));
    L.line(top[0][0], top[0][1], top[1][0], top[1][1], faced(wallRamp, 0.6, top[0][0], top[0][1], haze));
    if (b.solar && !snow) {
      L.stamp({ ...stamp, flags: FLAG.GLASS | FLAG.UP });
      const inset = [[-l * 0.7, -hw * 0.5, H + 0.4], [l * 0.7, -hw * 0.5, H + 0.4], [l * 0.7, hw * 0.6, H + 0.9], [-l * 0.7, hw * 0.6, H + 0.9]].map(([X, Y, Z]) => proj(X, Y, Z));
      L.poly(inset, (x, y) => mix((x + y) % 4 === 0 ? P.solar[2] : P.solar[1], S.haze, haze));
    }
  }
  // the chimney, on the ridge's far half
  if (b.chimney && b.roof !== "flat") {
    const cx = l * (hash2(seed, 3, 9) - 0.5) * 0.9;
    const [px, py] = proj(cx, hw * 0.1, Hr - 0.6);
    const ch = Math.max(2, Math.round(1.4 * g * s0));
    const cw = Math.max(1, Math.round(0.8 * g * s0));
    L.stamp({ ...stamp, flags: FLAG.WALL });
    L.rect(Math.round(px), Math.round(py) - ch, cw, ch, faced(P.white, 0.2, px, py, haze));
    if (cw > 1) L.vline(Math.round(px), Math.round(py) - ch, Math.round(py) - 1, faced(P.white, -0.4, px, py, haze));
    L.hline(Math.round(px), Math.round(px) + cw - 1, Math.round(py) - ch, faced(snow ? P.snow : P.stone, 0.3, px, py, haze));
    CHIMNEYS.push({ x: Math.round(px) + (cw >> 1), y: Math.round(py) - ch - 1, d: stamp.depth });
  }
  return { box: box.map(Math.round), foot: stamp.foot, d: stamp.depth };
}

/** The roof's planes in the building's own frame, each with its outward normal; eave: the edge along its foot. */
function roofPlanes(kind, l, hw, ov, He, Hr, H, halfAt, gableTop) {
  const L0 = l + ov;
  const W0 = hw + ov;
  const sl = (Hr - He) / W0; // the slope, rise over run
  const n = 1 / Math.hypot(1, sl);
  if (kind === "flat") return [{ n: [0, 0, 1], pts: [[-l, -hw, H], [l, -hw, H], [l, hw, H], [-l, hw, H]] }];
  if (kind === "hip") {
    const rx = Math.max(0, l - hw);
    const sx = (Hr - He) / Math.max(0.5, L0 - rx);
    const nx = 1 / Math.hypot(1, sx);
    return [
      { n: [0, -sl * n, n], pts: [[-L0, -W0, He], [L0, -W0, He], [rx, 0, Hr], [-rx, 0, Hr]], eave: [[-L0, -W0, He], [L0, -W0, He]], ridge: [[-rx, 0, Hr], [rx, 0, Hr]], solar: true },
      { n: [0, sl * n, n], pts: [[L0, W0, He], [-L0, W0, He], [-rx, 0, Hr], [rx, 0, Hr]], ridge: [[-rx, 0, Hr], [rx, 0, Hr]] },
      { n: [sx * nx, 0, nx], pts: [[L0, -W0, He], [L0, W0, He], [rx, 0, Hr]], solar: true },
      { n: [-sx * nx, 0, nx], pts: [[-L0, W0, He], [-L0, -W0, He], [-rx, 0, Hr]] },
    ];
  }
  if (kind === "halfhip") {
    const d = hw * 0.3; // how far the little hips run in from the gables
    const kx = L0 - ov * 0.4;
    const sx = (Hr - gableTop) / Math.max(0.3, d + ov * 0.6);
    const nx = 1 / Math.hypot(1, sx);
    return [
      { n: [0, -sl * n, n], pts: [[-L0, -W0, He], [L0, -W0, He], [kx, -halfAt, gableTop], [l - d, 0, Hr], [-(l - d), 0, Hr], [-kx, -halfAt, gableTop]], eave: [[-L0, -W0, He], [L0, -W0, He]], ridge: [[-(l - d), 0, Hr], [l - d, 0, Hr]], solar: true },
      { n: [0, sl * n, n], pts: [[L0, W0, He], [-L0, W0, He], [-kx, halfAt, gableTop], [-(l - d), 0, Hr], [l - d, 0, Hr], [kx, halfAt, gableTop]], ridge: [[-(l - d), 0, Hr], [l - d, 0, Hr]] },
      { n: [sx * nx, 0, nx], pts: [[kx, -halfAt, gableTop], [kx, halfAt, gableTop], [l - d, 0, Hr]] },
      { n: [-sx * nx, 0, nx], pts: [[-kx, halfAt, gableTop], [-kx, -halfAt, gableTop], [-(l - d), 0, Hr]] },
    ];
  }
  // a plain gable, the ridge along the long side, the verges overhanging the gable ends
  return [
    { n: [0, -sl * n, n], pts: [[-L0, -W0, He], [L0, -W0, He], [L0, 0, Hr], [-L0, 0, Hr]], eave: [[-L0, -W0, He], [L0, -W0, He]], ridge: [[-L0, 0, Hr], [L0, 0, Hr]], solar: true },
    { n: [0, sl * n, n], pts: [[L0, W0, He], [-L0, W0, He], [-L0, 0, Hr], [L0, 0, Hr]], ridge: [[-L0, 0, Hr], [L0, 0, Hr]], solar: true },
  ];
}

/** Windows on a wall: rows of small dark panes, a fleck of sky in the lit ones, shutters on the old houses. */
function windowsOn(L, b, wl, proj, t, haze, s0, g, boards) {
  const rows = b.windows;
  const gap = b.winGap ?? 3;
  const n = Math.max(1, Math.floor((wl.len - 1.5) / gap));
  const pxW = Math.max(1, Math.round(1.1 * g * s0 * Math.abs(foreshort(wl, proj))));
  const pxH = Math.max(1, Math.round(1.3 * g * s0));
  if (pxW < 1) return;
  const [A, B] = [wl.pts[0], wl.pts[1]];
  const storey = (b.wallH - 0.6) / rows;
  L.stamp({ flags: FLAG.GLASS | FLAG.WALL });
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      if (boards && (wl.n[1] === -1 ? k > 1 - boards : k < boards)) continue;
      if (hash2(i, r, b.seed) > 0.86) continue; // a blind bay here and there
      const X = A[0] + (B[0] - A[0]) * k;
      const Y = A[1] + (B[1] - A[1]) * k;
      const [x, y] = proj(X, Y, 0.6 + storey * (r + 0.42));
      const wx = Math.round(x - pxW / 2);
      const wy = Math.round(y - pxH / 2);
      const glass = t > 0.2 ? mix(P.glassSky, S.light, 0.2) : P.glass;
      L.rect(wx, wy, pxW, pxH, haze > 0 ? mix(glass, S.haze, haze) : glass);
      if (pxW >= 2 && pxH >= 2) L.px(wx + pxW - 1, wy, mix(P.glassSky, S.haze, haze));
      if (b.shutters && pxW >= 1 && pxH >= 2) {
        const sc = mix(toneAt(b.shutters[1], t, wx, wy), S.haze, haze);
        L.vline(wx - 1, wy, wy + pxH - 1, sc);
        L.vline(wx + pxW, wy, wy + pxH - 1, sc);
      }
      WINDOWS.push({ x: wx, y: wy, w: pxW, h: pxH, d: L.g ? L.g.s.depth : 0 });
    }
  }
  L.stamp({ flags: FLAG.WALL });
}

/** How much of a wall's true width shows across the screen (1 square on, 0 edge on). */
function foreshort(wl, proj) {
  const [x0] = proj(...wl.pts[0]);
  const [x1] = proj(...wl.pts[1]);
  const [x2] = proj(wl.pts[0][0] + wl.along[0], wl.pts[0][1] + wl.along[1], 0);
  const per = Math.abs(x2 - x0);
  return per > 0 ? Math.min(1, Math.abs(x1 - x0) / (per * wl.len)) : 0;
}

/** The Ründi: under the gable that faces the drone, the overhang boarded into a round arch, white on the dark soffit. */
function ruendiOn(L, wl, proj, haze, t) {
  const pts = wl.pts;
  const apex = pts.find((p) => p[2] === Math.max(...pts.map((q) => q[2])));
  const eaveA = pts[2];
  const eaveB = pts[pts.length - 1];
  const steps = 18;
  const board = mix(toneAt(P.trim[3], t + 0.3, 0, 0), S.haze, haze);
  const soffit = mix(P.wood[0], S.haze, haze);
  let prev = null;
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    // the arch from one eave corner up under the gable and down to the other
    const Y = eaveA[1] + (eaveB[1] - eaveA[1]) * k;
    const lift = Math.sin(k * Math.PI) ** 0.6;
    const Z = eaveA[2] + (apex[2] - eaveA[2]) * 0.72 * lift;
    const [x, y] = proj(apex[0], Y, Z);
    if (prev) {
      // the soffit above the arch, up to the verge
      const [, ya] = proj(apex[0], Y, apex[2] - Math.abs(k - 0.5) * 2 * (apex[2] - eaveA[2]));
      for (let yy = Math.round(ya) + 1; yy < Math.round(y); yy++) L.px(Math.round(x), yy, soffit);
      L.line(prev[0], prev[1], x, y, board);
    }
    prev = [x, y];
  }
}

/** Solar panels on a sunny roof slope: a dark blue field inset from the edges, with a pale frame. */
function solarOn(L, pl, proj, haze) {
  const q = pl.pts;
  const [a, bb, c, d] = q.length === 3 ? [q[0], q[1], q[2], q[2]] : q.length === 6 ? [q[0], q[1], q[3], q[4]] : q;
  const lerp = (p, q, k) => p.map((v, i) => v + (q[i] - v) * k);
  const A = lerp(lerp(a, bb, 0.18), lerp(d, c, 0.18), 0.2);
  const B = lerp(lerp(a, bb, 0.72), lerp(d, c, 0.72), 0.2);
  const C = lerp(lerp(a, bb, 0.72), lerp(d, c, 0.72), 0.75);
  const D = lerp(lerp(a, bb, 0.18), lerp(d, c, 0.18), 0.75);
  const scr = [A, B, C, D].map(([X, Y, Z]) => proj(X, Y, Z + 0.15));
  const prev = L.stamp({ flags: FLAG.GLASS | FLAG.UP });
  L.poly(scr, (x, y) => mix((x + 2 * y) % 5 === 0 ? P.solar[2] : P.solar[1], S.haze, haze));
  L.restore(prev);
}

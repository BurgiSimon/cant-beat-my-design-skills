import { P, hex, mix, shade } from "./color.js";
import { FLAG } from "./layer.js";
import { CHIMNEYS, ROOSTS, WINDOWS } from "./marks.js";
import { hash2 } from "./noise.js";
import { VPX, clamp } from "./geometry.js";
import { S, hazeAt } from "./season.js";

// The Gäu farmhouse. Every house in the village faces south-east, towards the drone, so its front is drawn flat and
// its depth shows in its roof and, away from the middle of the view, in one flank. Roofs are big, steep and
// overhanging, two-thirds of a house's height. The signature is the Ründi: under a half-hipped gable, the roof's
// overhang is boarded into a great round arch, white against the dark soffit, the plastered gable inside it.
//
// house(L, h) paints one, by h.kind:
//   ruendi    gable to the front, half-hipped, with the round Ründi arch
//   gable     a steep plain gable to the front: the older stone Gäuerhaus
//   hip       broad and low, eaves to the front, hipped at both ends (often with its barn under the same roof)
//   barn      a barn or a barn wing, eaves to the front, dark vertical boarding and a big threshing-floor door
//   flat      a newer house with a flat roof and solar panels
// Ramps (P.white, P.terracotta, …) run from the shade [0] to the sun [4].

/** A wall's plaster: flat, with a faint grain of older patches. */
const plaster = (c, z, seed) => (x, y) => z(hash2(x, y, seed) > 0.93 ? shade(c, -0.05) : c);

/** Roof tiles: courses every second row, a weathered tile here and there; `lean` slants the courses for side slopes. */
function tiles(ramp, tone, z, seed, slope = 0, y0 = 0) {
  const t = clamp(tone, 1, 4);
  return (x, y) => {
    const course = Math.floor(y - y0 + slope * x);
    let c = course & 1 ? ramp[t] : ramp[t - 1];
    const h = hash2(x, y, seed);
    if (h > 0.95) c = ramp[Math.max(0, t - 2)];
    else if (h > 0.9) c = ramp[Math.min(4, t + 1)];
    return z(c);
  };
}

/** Under the snow, the roof's edge: the tiles' and the boards' thickness, so the roofs do not melt into the fields. */
const EAVE_DARK = hex("#6e625a");

/** Snow on a roof: lit or in shade, the odd dark tile showing where it has slid. */
function snowRoof(tone, z, seed) {
  return (x, y) => {
    const h = hash2(x, y, seed);
    const c = tone >= 3 ? (h > 0.9 ? P.snow[3] : P.snow[4]) : h > 0.9 ? P.snow[1] : P.snow[2];
    return z(c);
  };
}

function setup(h) {
  const d = h.d || 700;
  const haze = h.haze ?? hazeAt(d);
  const z = (c) => (haze > 0 ? mix(c, S.haze, haze) : c);
  const big = h.w >= 22;
  return { d, z, big };
}

/** Windows in rows across a front, with shutters; they go into the marks for the night. */
function windows(L, h, z, x0, x1, top, bottom, opts = {}) {
  const big = opts.big ?? h.w >= 22;
  const ww = big ? 2 : 1;
  const wh = big ? 3 : 2;
  const shut = opts.noShutter ? null : h.shutter;
  const pitch = ww + (shut ? 2 : 0) + 2 + (opts.noShutter ? 0 : h.winPad || 0);
  const span = x1 - x0 + 1;
  const n = Math.max(1, Math.floor((span - 1) / pitch));
  const used = n * pitch - 2;
  const left = x0 + Math.floor((span - used) / 2) + (shut ? 1 : 0);
  const floorH = big ? 5 : 4;
  const glass = z(P.glass);
  const sky = z(P.glassSky);
  const prev = L.stamp({ flags: FLAG.GLASS | FLAG.WALL });
  for (let fy = top; fy + wh <= bottom; fy += floorH) {
    for (let i = 0; i < n; i++) {
      const wx = left + i * pitch;
      if (opts.door && fy + wh + floorH > bottom && i === Math.floor(n / 2)) {
        // the door, on the ground floor
        L.rect(wx, fy, ww, bottom - fy, z(P.door));
        continue;
      }
      if (!opts.noShutter && i === h.winSkip && n > 2) continue; // a blind bay
      L.rect(wx, fy, ww, wh, hash2(wx, fy, h.seed) > 0.78 ? sky : glass);
      if (big) L.px(wx + 1, fy, z(P.glassSky));
      WINDOWS.push({ x: wx, y: fy, w: ww, h: wh, d: Math.round(h.d) });
      if (shut) {
        L.stamp({ flags: FLAG.WALL });
        L.vline(wx - 1, fy, fy + wh - 1, z(shut[1]));
        L.vline(wx + ww, fy, fy + wh - 1, z(shut[0]));
        L.stamp({ flags: FLAG.GLASS | FLAG.WALL });
      }
    }
  }
  L.restore(prev);
}

function chimney(L, x, y, z, d) {
  const prev = L.stamp({ flags: FLAG.WALL });
  L.rect(x, y - 3, 2, 3, z(P.white[2]));
  L.px(x, y - 3, z(P.white[3]));
  L.hline(x, x + 1, y - 4, z(S.snow ? P.snow[4] : P.stone[0]));
  L.restore(prev);
  CHIMNEYS.push({ x: x + 1, y: y - 4, d: Math.round(d) });
}

/** The sloping outline of a gable's verge, from the hip corner (s = 0) to the eave (s = 1), flaring at the foot. */
function verge(cx, halfTop, halfEave, yTop, yEave, flare) {
  const pts = [];
  const n = Math.max(2, Math.round(yEave - yTop));
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    pts.push([halfTop + (halfEave - halfTop) * Math.pow(s, flare), yTop + (yEave - yTop) * s]);
  }
  return pts.map(([hx, y]) => [cx + hx, y]);
}

export function house(L, h) {
  switch (h.kind) {
    case "hip":
      return hipHouse(L, h);
    case "barn":
      return barn(L, h);
    case "flat":
      return flatHouse(L, h);
    default:
      return gableHouse(L, h);
  }
}

/** A gable to the front, with or without the Ründi arch. */
function gableHouse(L, h) {
  const { d, z, big } = setup(h);
  const { x, w, base, fh, rh } = h;
  const wall = h.wall || P.white;
  const ramp = h.tiles || P.terracotta;
  const ruendi = h.kind === "ruendi";
  const ye = base - fh; // the eave
  const cx = x + (w - 1) / 2;
  const ov = Math.max(2, Math.round(w * (ruendi ? 0.14 : 0.08)));
  const halfE = (w - 1) / 2 + ov;
  const hipH = ruendi ? Math.max(2, Math.round(rh * 0.24)) : 0;
  const hipW = ruendi ? Math.max(2, w * 0.2) : 0.5;
  const yp = ye - rh;
  const back = h.back ?? Math.max(3, Math.round(rh * 0.36));
  const lean = clamp(Math.round((VPX - cx) * back * 0.0032), -4, 4);
  const stamp = { depth: Math.round(d), foot: base, hit: h.hit || 0, obj: h.obj || 0 };
  const snow = S.snow;

  // the flank that shows on the side towards the middle of the view (right flanks in shade, left flanks in the sun)
  if (lean !== 0) {
    L.stamp({ ...stamp, flags: FLAG.WALL });
    const fx = lean > 0 ? x + w : x - 1;
    const tone = lean > 0 ? 1 : 2; // the sun is behind the drone and a little to the left: fronts brightest
    const k = Math.abs(lean) * 0.5;
    L.poly([[fx + (lean > 0 ? 0 : 1), ye], [fx + lean + (lean > 0 ? 0 : 1), ye - k], [fx + lean + (lean > 0 ? 0 : 1), base - k], [fx + (lean > 0 ? 0 : 1), base]], z(wall[tone]));
  }

  // the roof, seen from above: the two slopes running back from the gable
  const flare = h.flare ?? (ruendi ? 1.6 : 1);
  const left = verge(cx, -hipW, -halfE, yp + hipH, ye, flare);
  const right = verge(cx, hipW, halfE, yp + hipH, ye, flare);
  const outline = [...left.slice().reverse(), ...right];
  const shifted = outline.map(([px, py]) => [px + lean, py - back]);
  const last = outline[outline.length - 1];
  const band = [...outline, [last[0] + lean, last[1] - back], ...shifted.slice().reverse()];
  L.stamp({ ...stamp, flags: FLAG.UP | FLAG.WET });
  const lit = snow ? snowRoof(4, z, h.seed) : tiles(ramp, 4, z, h.seed, 0.5, yp);
  const dark = snow ? snowRoof(1, z, h.seed + 1) : tiles(ramp, 2, z, h.seed + 1, -0.5, yp);
  const ridgeX = (y) => cx + lean * clamp((yp + hipH - y) / Math.max(1, back), 0, 1);
  L.poly(band, (px, py) => (px < ridgeX(py) ? lit(px, py) : dark(px, py)));
  // the half hip's face at the front, and the ridge running back from it, catching the sun
  if (ruendi) {
    L.poly([[cx - hipW - 0.5, yp + hipH + 0.6], [cx - hipW * 0.35 + lean * 0.4, yp - back * 0.4], [cx + hipW * 0.35 + lean * 0.4, yp - back * 0.4], [cx + hipW + 1.5, yp + hipH + 0.6]], z(snow ? P.snow[3] : ramp[3]));
  }
  L.line(cx + lean * 0.4, yp - back * 0.4, cx + lean, yp + hipH - back, z(snow ? P.snow[4] : ramp[4]));
  ROOSTS.push([Math.round(cx + Math.min(0, lean)), Math.round(yp - back), Math.round(cx + Math.max(0, lean))]);

  // the gable: the soffit under the overhang, the Ründi board, the plastered gable inside the arch
  L.stamp({ ...stamp, flags: FLAG.WALL });
  const archH = ruendi ? Math.max(5, Math.round(rh * 0.66)) : 0;
  const halfW = (w - 1) / 2 + 0.5;
  const board = h.ruendi || P.trim;
  const gable = plaster(wall[3], z, h.seed);
  const face = h.gableFill ? h.gableFill(z, cx, ye) : gable;
  L.poly(outline, (px, py) => {
    if (!ruendi) return face(px, py);
    const ux = (px + 0.5 - cx) / halfW;
    const ay = ux * ux < 1 ? ye - archH * Math.pow(1 - ux * ux, 0.5) : ye + 1;
    const yy = py + 0.5;
    if (yy >= ay + 1) return gable(px, py);
    if (yy >= ay) return z(wall[1]); // the board's shadow on the gable
    if (yy >= ay - 2.2) return z(board[ux < 0.15 ? 4 : 3]);
    return z(P.wood[1]);
  });
  // the verges: the tiles' edge, lit on the left, in shade on the right
  L.stamp({ ...stamp, flags: FLAG.UP | FLAG.EDGE });
  for (let i = 0; i < left.length; i++) {
    const [px, py] = left[i];
    L.px(Math.round(px), Math.round(py), z(snow ? P.snow[4] : ramp[4]));
  }
  for (const [px, py] of right) L.px(Math.round(px), Math.round(py), z(snow ? P.snow[2] : ramp[1]));
  if (snow) {
    // in winter the verge is a white edge over a dark line: the snow's thickness on the tiles
    for (const [px, py] of [...left, ...right]) if (Math.round(py) + 1 < ye) L.px(Math.round(px), Math.round(py) + 1, z(EAVE_DARK));
  }
  // attic windows in the gable
  L.stamp({ ...stamp, flags: FLAG.WALL });
  const attic = ruendi ? ye - Math.round(archH * 0.5) : ye - Math.round(rh * 0.42);
  if (w >= 15) {
    const ax = Math.round(cx);
    windows(L, h, z, ax - (big ? 4 : 3), ax + (big ? 4 : 3), attic, attic + (big ? 3 : 2), { big, noShutter: true });
  } else {
    L.px(Math.round(cx), attic, z(P.glass));
  }

  // the front wall: plaster, lit; its base in a line of shade; windows in two rows and a door
  L.rect(x, ye, w, fh, gable);
  L.vline(x, ye, base - 1, z(wall[4]));
  L.vline(x + w - 1, ye, base - 1, z(wall[2]));
  L.hline(x, x + w - 1, ye, z(wall[1])); // the shadow under the eave
  L.hline(x, x + w - 1, base - 1, z(P.stone[2]));
  windows(L, h, z, x + 1, x + w - 2, ye + 2, base - 1, { big, door: true });

  if (h.chimneys) for (let i = 0; i < h.chimneys; i++) chimney(L, Math.round(cx + lean * 0.7 + (i ? 4 : -3) + (lean < 0 ? 2 : -2)), Math.round(yp - back * 0.7 + 2), z, d);
  return { top: yp - back, cx };
}

/** Broad and low, eaves to the front, hipped at both ends; part of it may be the barn, under the same roof. */
function hipHouse(L, h) {
  const { d, z, big } = setup(h);
  const { x, w, base, fh, rh } = h;
  const wall = h.wall || P.white;
  const ramp = h.tiles || P.redbrown;
  const ye = base - fh;
  const ov = 2;
  const inset = Math.round(rh * (h.halfHip ? 0.35 : 0.8));
  const yr = ye - rh;
  const stamp = { depth: Math.round(d), foot: base, hit: h.hit || 0, obj: h.obj || 0 };
  const barnFrom = h.barn ? x + Math.round(w * (1 - h.barn)) : x + w; // the barn part, on the right

  // walls: the house part in plaster, the barn part in dark boarding with its threshing-floor door
  L.stamp({ ...stamp, flags: FLAG.WALL });
  L.rect(x, ye, barnFrom - x, fh, plaster(wall[3], z, h.seed));
  L.vline(x, ye, base - 1, z(wall[4]));
  if (barnFrom < x + w) boarding(L, barnFrom, ye, x + w - barnFrom, fh, z, h.seed, d);
  L.hline(x, x + w - 1, ye, z(P.darkbrown[1]));
  L.hline(x, barnFrom - 1, base - 1, z(P.stone[2]));
  windows(L, h, z, x + 1, barnFrom - 2, ye + 2, base - 1, { big, door: true });

  // the roof: the front plane, and the hips at both ends (the left one in the sun)
  const snow = S.snow;
  L.stamp({ ...stamp, flags: FLAG.UP | FLAG.WET });
  L.poly([[x - ov, ye + 0.5], [x + w + ov, ye + 0.5], [x + w - inset, yr], [x + inset, yr]], snow ? snowRoof(3, z, h.seed) : tiles(ramp, 3, z, h.seed, 0, yr));
  if (snow) L.poly([[x + w + ov, ye + 0.5], [x + w - inset, yr], [x + w - inset - 3, yr], [x + w + ov - 4, ye + 0.5]], snowRoof(1, z, h.seed + 2)); // the right hip, in shade
  L.hline(x - ov, x + w + ov - 1, ye, z(snow ? EAVE_DARK : ramp[0]));
  L.hline(x + inset, x + w - inset - 1, yr, z(snow ? P.snow[4] : ramp[4]));
  L.line(x - ov, ye, x + inset, yr, z(snow ? P.snow[4] : ramp[4]));
  L.line(x + w + ov - 1, ye, x + w - inset - 1, yr, z(snow ? P.snow[1] : ramp[1]));
  if (h.halfHip) {
    // a half hip: the gable end shows as a little triangle of boarding under the hip
    L.stamp({ ...stamp, flags: FLAG.WALL });
    L.poly([[x - ov + 1, ye], [x + inset - 1, yr + Math.round(rh * 0.35)], [x + 1, ye]], z(P.wood[3]));
  }
  ROOSTS.push([x + inset, yr, x + w - inset - 1]);
  if (h.dormers) {
    L.stamp({ ...stamp, flags: FLAG.WALL });
    for (let i = 0; i < h.dormers; i++) {
      const dx = Math.round(x + w * (0.3 + 0.4 * (i / Math.max(1, h.dormers - 1))) - 2);
      const dy = Math.round(ye - rh * 0.55);
      L.rect(dx, dy, 4, 3, z(wall[3]));
      L.rect(dx + 1, dy + 1, 2, 2, z(P.glass));
      L.hline(dx - 1, dx + 4, dy - 1, z(snow ? P.snow[4] : ramp[4]));
    }
  }
  if (h.chimneys) for (let i = 0; i < h.chimneys; i++) chimney(L, Math.round(x + inset + 2 + i * Math.max(4, (barnFrom - x - inset) * 0.5)), yr + 2, z, d);
  return { top: yr };
}

/** Vertical boarding, weathered: lit on the left of each board, a dark seam on its right. */
function boarding(L, x, y, w, h, z, seed, d) {
  const prev = L.stamp({ flags: FLAG.WALL });
  const wood = P.wood;
  L.rect(x, y, w, h, (px, py) => {
    const seam = (px - x) % 3 === 2;
    const v = hash2(px, py >> 2, seed);
    return z(seam ? wood[1] : v > 0.85 ? wood[2] : wood[3]);
  });
  // the threshing-floor door: a big double door in lighter planks, with its dark gap
  if (w >= 10) {
    const dw = Math.max(5, Math.round(w * 0.38));
    const dx = x + Math.round((w - dw) / 2);
    L.rect(dx, y + Math.max(2, h - 9), dw, Math.min(h - 2, 9), z(wood[4]));
    L.vline(dx + Math.floor(dw / 2), y + Math.max(2, h - 9), y + h - 1, z(wood[1]));
    L.hline(dx, dx + dw - 1, y + Math.max(2, h - 9), z(wood[2]));
  }
  L.restore(prev);
}

/** A barn, or a barn wing: eaves to the front, a half hip at each end. */
function barn(L, h) {
  const { d, z } = setup(h);
  const { x, w, base, fh, rh } = h;
  const ramp = h.tiles || P.mossbrown;
  const ye = base - fh;
  const ov = 2;
  const inset = Math.max(2, Math.round(rh * 0.4));
  const yr = ye - rh;
  const stamp = { depth: Math.round(d), foot: base, hit: h.hit || 0, obj: h.obj || 0 };
  L.stamp({ ...stamp, flags: FLAG.WALL });
  boarding(L, x, ye, w, fh, z, h.seed, d);
  L.hline(x, x + w - 1, ye, z(P.wood[0]));
  L.stamp({ ...stamp, flags: FLAG.UP | FLAG.WET });
  const snow = S.snow;
  L.poly([[x - ov, ye + 0.5], [x + w + ov, ye + 0.5], [x + w - inset, yr], [x + inset, yr]], snow ? snowRoof(3, z, h.seed) : tiles(ramp, 3, z, h.seed, 0, yr));
  if (snow) L.poly([[x + w + ov, ye + 0.5], [x + w - inset, yr], [x + w - inset - 3, yr], [x + w + ov - 4, ye + 0.5]], snowRoof(1, z, h.seed + 2));
  L.hline(x - ov, x + w + ov - 1, ye, z(snow ? EAVE_DARK : ramp[0]));
  L.hline(x + inset, x + w - inset - 1, yr, z(snow ? P.snow[4] : ramp[4]));
  L.line(x - ov, ye, x + inset, yr, z(snow ? P.snow[4] : ramp[4]));
  L.line(x + w + ov - 1, ye, x + w - inset - 1, yr, z(snow ? P.snow[1] : ramp[1]));
  ROOSTS.push([x + inset, yr, x + w - inset - 1]);
  return { top: yr };
}

/** A newer house: white walls, big windows, a flat roof with solar panels. */
function flatHouse(L, h) {
  const { d, z } = setup(h);
  const { x, w, base, fh } = h;
  const ye = base - fh;
  const stamp = { depth: Math.round(d), foot: base, hit: h.hit || 0, obj: h.obj || 0 };
  L.stamp({ ...stamp, flags: FLAG.WALL });
  L.rect(x, ye, w, fh, z(P.white[4]));
  L.vline(x + w - 1, ye, base - 1, z(P.white[2]));
  for (let i = x + 2; i < x + w - 3; i += 5) {
    L.rect(i, ye + 2, 3, 2, z(P.glass));
    L.rect(i, ye + 5, 3, 2, z(P.glassSky));
  }
  L.stamp({ ...stamp, flags: FLAG.UP | FLAG.WET });
  L.rect(x - 1, ye - 3, w + 2, 3, z(S.snow ? P.snow[4] : P.fibre[2]));
  L.hline(x - 1, x + w, ye - 1, z(S.snow ? EAVE_DARK : P.fibre[0]));
  if (!S.snow) for (let i = x + 1; i < x + w - 2; i += 4) L.rect(i, ye - 3, 3, 1, z(P.solar[1]));
  return { top: ye - 3 };
}

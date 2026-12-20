import { P, hex, mix, shade } from "./color.js";
import { FLAG, SHADE } from "./layer.js";
import { CHIMNEYS, HIT, ORCHARD, ROOSTS, ROUTES, SPOTS, hotspot } from "./marks.js";
import { bayer, fbm2, hash2 } from "./noise.js";
import { H, PASTURE, PATH, RAIN_TREES, ROAD, SPOT, W, clamp, distAt, inPoly, pathW, pathX, roadY, uAt } from "./geometry.js";
import { S, hazeAt } from "./season.js";
import { house } from "./houses.js";
import { tree } from "./trees.js";

// The Rain, the gentle slope south of the village the drone hovers over, and everything on it: the meadow below the
// drone (quiet, for the words to stand on), the road up from the village to the Rain farms, the fenced footpath down
// from the church, a pasture with cows, the Rain orchards, a power pole, a fibre-optic marker and, on the slope just
// below the village, the Chestene barn: a long eaves-on barn under a half-hipped roof with a strip of solar panels,
// its threshing-floor gate open and lit, the studio's house at its east end, a Spycher beside it.

const BARN = { x0: 466, x1: 552, base: 470, eave: 457, ridge: 428 };
const GATE = { x0: 494, x1: 508 };
const HOUSE_PART = { x0: 530, x1: 552 };
const SOLAR = { x0: 484, x1: 534, y0: 436, y1: 446 };
const MELT = { x0: 490, x1: 512 }; // the roof over the Tenn, warm from below: no snow stays on it
const ICE = hex("#e4eef8");
const SHADOW = { x: 210, y: 610, rx: 190, ry: 58 }; // a cloud's shadow on the meadow, at 12 per cent (none on the snow)
const WINTER_SHADOW = hex("#6e7fa8"); // the long blue shadows of a low January sun on the snow
const STRAW = { autumn: hex("#a9ad58"), summer: hex("#c9b866") };

const zAt = (d) => {
  const h = hazeAt(d);
  return (c) => (h > 0 ? mix(c, S.haze, h) : c);
};

let cloudShaded = false; // whether the last meadowAt() pixel lay in the cloud's shadow

/** The meadow's colour at a pixel: broad patches, tufts nearer the drone, the season's windrows or flowers. */
function meadowAt(x, y, d) {
  const m = S.meadow;
  const near = clamp((y - 470) / 250, 0, 1);
  // broad, soft swells of the slope: a lighter and a darker green, dithered into each other
  const f = 0.5 + (fbm2(x / 70, y / 30, 71, 3) - 0.5) * 0.9 + (fbm2(x / 13, y / 7, 78, 2) - 0.5) * 0.25;
  const t = f + near * 0.12 + (bayer(x, y) - 0.5) * 0.1;
  if (S.snow) {
    // three centimetres of fresh snow: smooth, a little bluer where the slope turns from the sun, a sparkle here and there
    const v = 0.5 + (f - 0.5) * 0.6 + near * 0.1 + (bayer(x, y) - 0.5) * 0.12;
    return hash2(x, y, 72) > 0.997 ? m[5] : m[v > 0.6 ? 5 : v > 0.4 ? 4 : 3];
  }
  let c = m[t > 0.66 ? 4 : t > 0.46 ? 3 : 2];
  if (inPoly(x, y, PASTURE)) c = S.pasture[t > 0.6 ? 2 : t > 0.42 ? 1 : 0];

  // windrows on the meadow below the drone: rows of cut grass drying, running away towards the Jura
  if ((S.key === "autumn" || S.key === "summer") && y > 548 && x < 360 + (y - 548) * 0.6) {
    const u = uAt(x, d);
    const k = ((u / 9) % 1 + 1) % 1;
    const fade = clamp((y - 548) / 50, 0, 1);
    if (bayer(x, y) < fade) {
      if (k < 0.12) c = mix(STRAW[S.key], m[3], fbm2(x / 5, y / 3, 3, 2) * 0.5);
      else if (k < 0.17) c = m[1];
    }
  }
  // tufts nearer the drone
  const h = hash2(x, y >> 1, 72);
  if (y > 500 && h > 0.93) c = shade(c, 0.12);
  else if (y > 500 && h < 0.04) c = shade(c, -0.12);

  // the cloud shadow, dithered at its edge; no flowers in it, where the words stand
  const sx = (x - SHADOW.x) / SHADOW.rx;
  const sy = (y - SHADOW.y) / SHADOW.ry;
  let inShadow = false;
  cloudShaded = false;
  if (sx * sx + sy * sy < 1.4) {
    const r = sx * sx + sy * sy + (fbm2(x / 30, y / 12, 77, 3) - 0.5) * 0.5;
    if (r < 1.1) inShadow = true;
    if (r < 1 && bayer(x, y) < clamp((1 - r) * 3, 0, 1)) {
      c = shade(c, -0.12);
      cloudShaded = true;
    }
  }
  if (!inShadow) {
    if (S.key === "spring" && y > 480 && hash2(x, y, 73) > 0.992) c = hex("#f2d33a"); // dandelions
    if (S.key === "spring" && y > 480 && hash2(x, y, 74) > 0.995) c = hex("#efe6f2"); // lady's smock
    if (S.key === "autumn" && y > 520 && hash2(x, y, 75) > 0.997) c = hex("#b9a2d6"); // autumn crocus
  }
  return c;
}

/** The ground of the whole slope, from the village's gardens to the bottom of the view. */
function drawGround(L) {
  for (let y = 448; y < H; y++) {
    const d = distAt(y);
    const z = zAt(d);
    L.stamp({ depth: Math.round(d), foot: y, flags: FLAG.UP, hit: HIT.NONE, obj: 0 });
    for (let x = 0; x < W; x++) {
      if (y < 468 && L.get(x, y) !== 0) continue;
      L.px(x, y, z(meadowAt(x, y, d)));
      if (cloudShaded) L.mark(x, y, "shadow", SHADE.CLOUD);
    }
  }
}

/** The road to the Rain, asphalt between a pale verge on its far side and a darker one on its near side. */
function drawRoad(L) {
  const asphalt = S.snow ? P.road[3] : P.road[2];
  const route = [];
  for (let x = ROAD.x0; x < W; x++) {
    const yc = roadY(x);
    const d = distAt(yc);
    const z = zAt(d);
    const t = (x - ROAD.x0) / (ROAD.x1 - ROAD.x0);
    const y0 = Math.round(yc - 0.6 - t * 0.6);
    const y1 = Math.round(yc + 0.6 + t * 0.8);
    L.stamp({ depth: Math.round(d), foot: Math.round(yc), flags: FLAG.UP | FLAG.WET | FLAG.PUDDLE, hit: HIT.NONE, obj: 0 });
    for (let y = y0; y <= y1; y++) L.px(x, y, z(hash2(x, y, 81) > 0.9 ? shade(asphalt, -0.06) : asphalt));
    L.stamp({ flags: FLAG.EDGE });
    L.px(x, y0 - 1, z(S.snow ? P.snow[4] : P.gravel[3]));
    L.px(x, y1 + 1, z(S.snow ? P.snow[2] : P.gravel[1]));
    if (x % 6 === 0) route.push([x, Math.round(yc)]);
  }
  ROUTES.rainRoad = route;
  SPOTS.busRain = { x: 940, y: Math.round(roadY(940)) };
}

/** The footpath, gravel with puddle hollows, and its post-and-rail fence on the left. */
function drawPath(L) {
  const route = [];
  for (let y = PATH.y1; y < H; y++) {
    const d = distAt(y);
    const z = zAt(d);
    const cx = pathX(y);
    const w = pathW(y);
    L.stamp({ depth: Math.round(d), foot: y, flags: FLAG.UP | FLAG.WET | FLAG.PUDDLE, hit: HIT.NONE, obj: 0 });
    for (let x = Math.round(cx - w / 2); x <= Math.round(cx + w / 2); x++) {
      const v = hash2(x, y, 82);
      const ruts = Math.abs(x - cx) > w * 0.18 && Math.abs(x - cx) < w * 0.36;
      let c = S.snow ? P.snow[ruts ? 2 : 4] : ruts ? P.gravel[2] : v > 0.85 ? P.gravel[4] : P.gravel[3];
      if (!S.snow && Math.abs(x - cx) < w * 0.12 && y > 520 && fbm2(x / 3, y / 2, 5) > 0.62) c = S.meadow[2]; // grass down the middle
      L.px(x, y, z(c));
    }
    if (y % 8 === 0) route.push([Math.round(cx), y]);
  }
  route.reverse();
  ROUTES.footpath = route;

  // the fence: posts that grow taller towards the drone, two rails
  let last = null;
  for (let y = PATH.y1 + 4; y < H + 20; ) {
    const d = distAt(Math.min(H - 1, y));
    const z = zAt(d);
    const s = (H - PATH.y1) / Math.max(40, H - y + 40); // nearness
    const x = Math.round(pathX(y) - pathW(y) / 2 - 2 - s * 1.5);
    const hgt = Math.round(4 + s * 3.2);
    L.stamp({ depth: Math.round(d), foot: y, flags: FLAG.EDGE, hit: HIT.NONE, obj: 0 });
    L.vline(x, y - hgt, y, z(P.woodGrey[3]));
    if (s > 1.6) L.vline(x + 1, y - hgt, y, z(P.woodGrey[1]));
    L.px(x, y - hgt, z(S.snow ? P.snow[4] : P.woodGrey[4]));
    if (last) {
      L.line(last.x, last.y - last.h + 1, x, y - hgt + 1, z(P.woodGrey[2]));
      L.line(last.x, last.y - Math.round(last.h * 0.45), x, y - Math.round(hgt * 0.45), z(P.woodGrey[2]));
    }
    last = { x, y, h: hgt };
    y += Math.round(6 + s * 7);
  }
}

/** A gravel yard from the path to the barn's gate, and the warm light spilling out of the gate onto it. */
function drawYard(L) {
  for (let y = BARN.base - 1; y < 486; y++) {
    const d = distAt(y);
    const z = zAt(d);
    const t = (y - BARN.base) / 16;
    const x0 = Math.round(GATE.x0 - 4 + t * 30);
    const x1 = Math.round(GATE.x1 + 6 + t * 80);
    L.stamp({ depth: Math.round(d), foot: y, flags: FLAG.UP | FLAG.PUDDLE, hit: HIT.NONE, obj: 0 });
    for (let x = x0; x <= Math.min(x1, Math.round(pathX(y))); x++) {
      let c = S.snow ? P.snow[3] : hash2(x, y, 83) > 0.8 ? P.gravel[2] : P.gravel[3];
      const g = 1 - Math.abs(x - (GATE.x0 + GATE.x1) / 2 - t * 4) / 12 - t * 1.1;
      if (g > 0 && bayer(x, y) < g) c = mix(c, P.glassWarm, 0.22);
      L.px(x, y, z(c));
    }
  }
}

/** The Chestene barn. */
function drawBarn(L) {
  const { x0, x1, base, eave, ridge } = BARN;
  const d = distAt(base);
  const z = zAt(d);
  const snow = S.snow;
  L.stamp({ depth: Math.round(d), foot: base, flags: FLAG.WALL, hit: HIT.BARN, obj: 1 });

  // the walls: dark vertical boarding on the barn, white plaster on the studio's house at the east end
  for (let x = x0; x <= x1; x++) {
    for (let y = eave + 1; y < base; y++) {
      let c;
      if (x >= HOUSE_PART.x0) c = hash2(x, y, 91) > 0.95 ? P.white[2] : P.white[3];
      else {
        const board = Math.floor((x - x0) / 2);
        c = (x - x0) % 2 === 0 ? P.wood[2] : P.wood[(board & 1) === 0 ? 3 : 4];
        if (hash2(board, y >> 2, 92) > 0.9) c = P.wood[2];
      }
      L.px(x, y, z(c));
    }
  }
  L.hline(x0, x1, base - 1, z(P.stone[2])); // the plinth
  L.hline(x0, x1, eave + 1, z(P.wood[0])); // the shade under the eaves
  L.hline(x0, x1, eave + 2, z(P.wood[1]));
  L.vline(HOUSE_PART.x0 - 1, eave + 1, base - 1, z(P.wood[1]));

  // the threshing-floor gate, open: warm light inside, the studio's long table, its screens and a lamp
  L.stamp({ flags: FLAG.GLASS | FLAG.WALL });
  L.rect(GATE.x0 - 1, eave + 2, GATE.x1 - GATE.x0 + 3, base - eave - 2, z(P.wood[0]));
  for (let y = eave + 3; y < base; y++) {
    for (let x = GATE.x0; x <= GATE.x1; x++) {
      const v = (y - eave) / (base - eave);
      L.px(x, y, z(v < 0.3 ? P.glassWarm : mix(P.glassWarmLit, P.glassWarm, Math.abs(x - GATE.x0 - 5) / 10)));
    }
  }
  L.vline(GATE.x0 + 5, eave + 3, eave + 4, z(P.wood[1])); // the lamp's cord, and the lamp
  L.px(GATE.x0 + 5, eave + 5, z(P.glassWarmLit));
  L.hline(GATE.x0, GATE.x1, base - 3, z(P.wood[2])); // the long table
  L.rect(GATE.x0 + 1, base - 5, 3, 2, z(P.solar[1])); // screens on it
  L.rect(GATE.x0 + 8, base - 5, 2, 2, z(P.solar[1]));
  L.px(GATE.x0 + 1, base - 5, z(P.solar[3]));
  L.rect(GATE.x1 - 2, base - 6, 2, 3, z(P.darkbrown[1])); // someone at the end of the table
  L.px(GATE.x1 - 2, base - 7, z(P.darkbrown[2]));
  // the gate's leaves, folded back against the boarding
  L.rect(GATE.x0 - 4, eave + 3, 3, base - eave - 3, z(P.wood[1]));
  L.rect(GATE.x1 + 2, eave + 3, 3, base - eave - 3, z(P.wood[3]));
  L.vline(GATE.x1 + 4, eave + 3, base - 1, z(P.wood[1]));

  // the studio's windows, with green shutters, and its door
  L.stamp({ flags: FLAG.GLASS | FLAG.WALL });
  for (const wx of [533, 541]) {
    L.rect(wx, 461, 2, 3, z(P.glass));
    L.px(wx, 461, z(P.glassSky));
    L.vline(wx - 1, 461, 463, z(P.shutterGreen[1]));
    L.vline(wx + 2, 461, 463, z(P.shutterGreen[0]));
    SPOTS.barnWindows = (SPOTS.barnWindows || []).concat([{ x: wx, y: 461, w: 2, h: 3 }]);
  }
  L.rect(548, 461, 2, base - 462, z(P.door));
  L.stamp({ flags: FLAG.WALL });
  L.vline(x0 + 2, eave + 4, eave + 8, z(P.wood[1])); // a small hatch in the boarding

  // the roof: eaves to the front, half-hipped at both ends, overhanging
  const ov = 4;
  const hipH = 12; // how far down the half-hips come
  const outline = [
    [x0 - ov, eave + 1],
    [x0 - ov, eave - 1],
    [x0 - ov + 2, ridge + hipH],
    [x0 + 12, ridge],
    [x1 - 12, ridge],
    [x1 + ov - 2, ridge + hipH],
    [x1 + ov, eave - 1],
    [x1 + ov, eave + 1],
  ];
  L.stamp({ flags: FLAG.UP | FLAG.WET, hit: HIT.BARN });
  const ramp = P.terracotta;
  // the roof over the heated Tenn, where the snow does not stay: a patch between the tile courses, above and below the
  // solar strip, its sides stepping in and out with the courses; its edge is wet and dark
  const melt = (x, y) => {
    if (y <= ridge + 2 || y > eave) return false;
    const k = Math.floor((y - ridge) / 3) & 1;
    return x >= MELT.x0 + k && x <= MELT.x1 - k;
  };
  const warm = (x, y) => melt(x, y) && melt(x - 1, y) && melt(x + 1, y) && melt(x, y - 1);
  L.poly(outline, (x, y) => {
    const course = (y - ridge) % 3;
    const joint = (x + (Math.floor((y - ridge) / 3) & 1) * 2) % 4 === 0;
    let c = course === 0 ? ramp[2] : joint ? ramp[3] : ramp[4];
    if (y - ridge > 20) c = course === 0 ? ramp[2] : ramp[3]; // the lower roof, a little steeper and darker
    const moss = fbm2(x / 9, y / 4, 93);
    if (moss > 0.66 && course !== 0) c = mix(c, P.mossbrown[3], 0.55);
    if (hash2(x, y, 94) > 0.96) c = ramp[1];
    if (snow && !melt(x, y)) c = course === 0 ? P.snow[3] : P.snow[4];
    else if (snow && !warm(x, y)) c = ramp[1];
    // the hip faces, a tone darker on the right
    if (y < ridge + hipH && (x < x0 + 12 - ((y - ridge) * 14) / hipH + 14 || x > x1 - 12 + ((y - ridge) * 14) / hipH - 14)) {
      if (x > (x0 + x1) / 2) c = snow ? P.snow[2] : ramp[1];
    }
    return z(c);
  });
  // the ridge, and the verges of the hips
  L.hline(x0 + 12, x1 - 12, ridge, z(snow ? P.snow[4] : ramp[4]));
  L.line(x0 - ov + 2, ridge + hipH, x0 + 12, ridge, z(snow ? P.snow[4] : ramp[4]));
  L.line(x1 + ov - 2, ridge + hipH, x1 - 12, ridge, z(snow ? P.snow[2] : ramp[1]));
  L.hline(x0 - ov, x1 + ov, eave + 1, z(snow ? P.snow[2] : ramp[0])); // the eave's edge
  if (snow) {
    // under the melt, the eave is bare, and the water has frozen into icicles
    L.hline(MELT.x0 + 1, MELT.x1 - 1, eave + 1, z(ramp[0]));
    for (const [ix, len] of [[MELT.x0 + 1, 2], [MELT.x0 + 11, 1], [MELT.x1 - 1, 3]]) L.vline(ix, eave + 2, eave + 1 + len, z(ICE));
  }
  ROOSTS.push([x0 + 12, ridge, x1 - 12]);

  // the solar strip: two rows of panels, the sky in them, never snowed in for long
  L.stamp({ flags: FLAG.GLASS | FLAG.UP, hit: HIT.BARN, obj: 2 });
  for (let y = SOLAR.y0; y <= SOLAR.y1; y++) {
    for (let x = SOLAR.x0; x <= SOLAR.x1; x++) {
      const row = y - SOLAR.y0 < 5 ? 0 : 1;
      const frame = y === SOLAR.y0 || y === SOLAR.y0 + 5 || (x - SOLAR.x0) % 7 === 0;
      const sky = (x - SOLAR.x0) / (SOLAR.x1 - SOLAR.x0) + (y - SOLAR.y0) / 12;
      let c = frame ? P.solar[3] : sky < 0.5 - row * 0.1 ? P.solar[2] : P.solar[1];
      if (!frame && (x + y) % 9 === 0 && sky < 0.7) c = P.solar[3];
      L.px(x, y, z(c));
    }
  }
  L.hline(SOLAR.x0, SOLAR.x1, SOLAR.y1 + 1, z(P.solar[0]));

  // the drone's pad by the ridge: a small grey deck with a yellow ring
  const pad = { x: 510, y: 432 };
  L.stamp({ flags: FLAG.UP, hit: HIT.BARN, obj: 3 });
  L.rect(pad.x - 5, pad.y - 1, 11, 3, z(P.stone[3]));
  L.hline(pad.x - 5, pad.x + 5, pad.y + 2, z(P.stone[1]));
  for (const [dx, dy] of [[-2, 0], [2, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) L.px(pad.x + dx, pad.y + dy, z(P.butter[4]));

  // a flue on the studio's roof, and a vent on the Spycher side
  L.stamp({ flags: FLAG.WALL, hit: HIT.BARN, obj: 1 });
  L.rect(544, 433, 2, 5, z(P.road[3]));
  L.px(544, 432, z(P.road[1]));
  L.px(545, 432, z(P.road[1]));
  CHIMNEYS.push({ x: 545, y: 431, d: Math.round(d) });

  SPOTS.barn = {
    x: (x0 + x1) / 2,
    y: base,
    d: Math.round(d),
    tenn: [GATE.x0, eave + 3, GATE.x1, base - 1],
    pad,
    vent: { x: 458, y: 462 },
    solar: [[SOLAR.x0, SOLAR.y0], [SOLAR.x1, SOLAR.y0], [SOLAR.x1, SOLAR.y1], [SOLAR.x0, SOLAR.y1]],
    warmRoof: [[MELT.x0, ridge + 3], [MELT.x1, ridge + 3], [MELT.x1, eave], [MELT.x0, eave]],
    roof: outline,
  };
  hotspot("barn", HIT.BARN, "The Chestene barn", [x0 - ov - 14, ridge - 2, x1 + ov, base + 2], { x: (GATE.x0 + GATE.x1) / 2, y: eave + 6 });
}

/** The Spycher: a small granary on stone legs beside the barn, under its own little Ründi. */
function drawSpycher(L) {
  const x = 449;
  const w = 15;
  const base = 470;
  const d = distAt(base) + 4;
  const z = zAt(d);
  house(L, { kind: "ruendi", x, w, base: base - 4, fh: 9, rh: 13, wall: P.wood, tiles: P.redbrown, d, seed: 460, back: 5, hit: HIT.BARN, obj: 4, ruendi: P.cream });
  L.stamp({ depth: Math.round(d), foot: base, flags: FLAG.WALL, hit: HIT.BARN, obj: 4 });
  // the boarding over the front, and its little door
  for (let xx = x; xx < x + w; xx++) for (let y = base - 13; y < base - 4; y++) L.px(xx, y, z(P.wood[(xx - x) % 2 === 0 ? 3 : 4]));
  L.rect(x + 6, base - 11, 3, 6, z(P.wood[1]));
  L.px(x + 7, base - 9, z(P.goldDark));
  L.hline(x, x + w - 1, base - 13, z(P.wood[0]));
  // the stone legs, and the shade under the floor
  L.rect(x, base - 4, w, 4, z(S.snow ? P.snow[2] : S.meadow[1]));
  for (const lx of [x + 1, x + w - 3]) {
    L.rect(lx, base - 4, 2, 4, z(P.stone[3]));
    L.px(lx, base - 4, z(P.stone[4]));
  }
  L.hline(x, x + w - 1, base - 4, z(P.wood[0]));
}

/**
 * The Rain orchards (RAIN_TREES in geometry.js): loose rows of Hochstamm trees on the slope between the barn and the
 * chestnut, either side of the path, and round the pasture. None on the meadow below the drone, where the words stand,
 * and none in the corner below the chestnut, where the almanac and the fallen nuts are.
 */
function drawOrchard(L) {
  RAIN_TREES.forEach(([x, base, r, species], i) => drawRainTree(L, x, base, r, species, 500 + i));
}

/**
 * A tree's shadow on the grass, falling away from the sun: up the slope and to the right. In January the sun is low
 * and the shadow long and blue on the snow; the rest of the year a pool under the crown.
 */
export function treeShadow(L, x, base, r, height) {
  const winter = S.snow;
  const len = winter ? height * 1.5 : 0;
  const sh = winter ? { x: x + len * 0.62, y: base - len * 0.36, rx: Math.max(r * 1.05, len * 0.5), ry: r * 0.36 } : { x: x + r * 0.9, y: base - r * 0.7, rx: r * 1.1, ry: r * 0.42 };
  // the long axis leans up to the right in winter
  const ax = winter ? Math.cos(-0.5) : 1;
  const ay = winter ? Math.sin(-0.5) : 0;
  const reach = Math.ceil(sh.rx + 2);
  for (let y = Math.floor(sh.y - reach); y <= Math.ceil(sh.y + reach); y++) {
    for (let xx = Math.floor(sh.x - reach); xx <= Math.ceil(sh.x + reach); xx++) {
      const dx = xx + 0.5 - sh.x;
      const dy = y + 0.5 - sh.y;
      const ex = (dx * ax + dy * ay) / sh.rx;
      const ey = (-dx * ay + dy * ax) / sh.ry;
      if (ex * ex + ey * ey > 1 || bayer(xx, y) > (winter ? 0.62 : 0.75)) continue;
      const c = L.get(xx, y);
      if (!c) continue;
      L.px(xx, y, winter ? mix(c, WINTER_SHADOW, 0.42) : shade(c, -0.22));
      L.mark(xx, y, "shadow", SHADE.CAST);
    }
  }
  if (winter) {
    // the trunk's own shadow, a thin line from its foot towards the crown's
    for (let k = 0; k < len * 0.45; k++) {
      const px = Math.round(x + 1 + k * 0.88);
      const py = Math.round(base - k * 0.48);
      const c = L.get(px, py);
      if (c) L.px(px, py, mix(c, WINTER_SHADOW, 0.5));
    }
  }
}

function drawRainTree(L, x, base, r, species, id) {
  const d = distAt(base);
  L.stamp({ depth: Math.round(d), foot: base, flags: FLAG.UP, hit: HIT.NONE, obj: 0 });
  treeShadow(L, x, base, r, r * 2.9);
  L.stamp({ depth: Math.round(d), foot: base, flags: FLAG.LEAF, hit: HIT.ORCHARD, obj: id });
  const crown = tree(L, x, base, r, { species, seed: id, d, trunk: Math.round(r * 1.05), shadow: false });
  ORCHARD.push({ id, x, y: base, r, species, d: Math.round(d), crown });
}

/** A farm of the Rain at the right edge, and a Stöckli at the left. */
function drawRainFarms(L) {
  const fd = distAt(502);
  house(L, { kind: "barn", x: 1004, w: 40, base: 501, fh: 16, rh: 22, tiles: P.redbrown, d: fd + 4, seed: 610, obj: 1400 });
  house(L, { kind: "ruendi", x: 958, w: 42, base: 502, fh: 17, rh: 26, wall: P.white, tiles: P.terracotta, shutter: P.shutterGreen, d: fd, seed: 611, chimneys: 1, back: 9, obj: 1401 });
  const sd = distAt(488);
  house(L, { kind: "gable", x: 2, w: 26, base: 488, fh: 14, rh: 18, wall: P.cream, tiles: P.redbrown, shutter: P.shutterBrown, d: sd, seed: 612, chimneys: 1, back: 7, obj: 1402 });
}

/** The pasture's fence: thin posts and a white tape, and a trough. */
function drawPastureFence(L) {
  for (let i = 0; i < PASTURE.length; i++) {
    const [ax, ay] = PASTURE[i];
    const [bx, by] = PASTURE[(i + 1) % PASTURE.length];
    const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 9));
    let prev = null;
    for (let k = 0; k <= n; k++) {
      const x = Math.round(ax + ((bx - ax) * k) / n);
      const y = Math.round(ay + ((by - ay) * k) / n);
      const d = distAt(y);
      const z = zAt(d);
      const h = y > 540 ? 5 : 4;
      L.stamp({ depth: Math.round(d), foot: y, flags: FLAG.EDGE, hit: HIT.NONE, obj: 0 });
      L.vline(x, y - h, y, z(P.woodGrey[2]));
      if (prev) L.line(prev[0], prev[1] - prev[2] + 1, x, y - h + 1, z(mix(P.trim[2], S.pasture[1], 0.55)));
      prev = [x, y, h];
    }
  }
  const tx = 928;
  const ty = 546;
  const d = distAt(ty);
  const z = zAt(d);
  L.stamp({ depth: Math.round(d), foot: ty, flags: FLAG.WALL, hit: HIT.NONE, obj: 0 });
  L.rect(tx, ty - 3, 10, 3, z(P.stone[3]));
  L.hline(tx + 1, tx + 8, ty - 3, z(S.snow ? P.snow[3] : P.glass));
  SPOTS.pasture = { poly: PASTURE, trough: { x: tx + 5, y: ty - 2 } };
}

/**
 * The power pole beside the path below the church: the last of a line that comes over the Rain from the east, so its
 * wire leads away to the right, behind the chestnut, towards the farms at the village's edge. Thin and light, a perch.
 */
function drawPole(L) {
  const { x, top, y } = SPOT.pole;
  const d = distAt(y);
  const z = zAt(d);
  L.stamp({ depth: Math.round(d), foot: y, flags: FLAG.EDGE, hit: HIT.NONE, obj: 0 });
  L.rect(x - 1, top, 2, y - top, z(P.woodGrey[2]));
  L.vline(x - 1, top, y - 1, z(P.woodGrey[3]));
  L.hline(x - 1, x, y - 1, z(P.woodGrey[0]));
  // the crossarm and its insulators
  L.hline(x - 6, x + 6, top + 3, z(P.woodGrey[1]));
  const ins = [x - 5, x + 5];
  for (const ix of ins) {
    L.px(ix, top + 2, z(P.trim[4]));
    L.px(ix, top + 1, z(P.trim[3]));
  }
  // the wires, sagging away to the right and behind the chestnut's trunk (painted after them), so they never end in the
  // air, leafy crown or bare. The near one solid, the far one in every other pixel: thin lines, lighter than the pole.
  const wire = z(mix(P.ink, P.road[2], 0.45));
  const spans = ins.map((ix, k) => {
    const pts = [];
    const [bx, by] = [SPOT.chestnut.x - 2, top + 2 + k * 3];
    const n = bx - ix;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const q = [Math.round(ix + (bx - ix) * t), Math.round(top + 1 + (by - top - 1) * t + 6 * 4 * t * (1 - t))];
      if (!pts.length || pts[pts.length - 1][1] !== q[1] || pts[pts.length - 1][0] !== q[0]) pts.push(q);
    }
    return pts;
  });
  L.stamp({ depth: Math.round(d) - 10, foot: y, flags: 0, hit: HIT.NONE, obj: 0 });
  spans.forEach((pts, k) => pts.forEach(([qx, qy], i) => (k === 0 || i % 2 === 0) && L.px(qx, qy, wire)));
  SPOTS.pole = { x, top, y, d: Math.round(d), insulators: ins.map((ix) => ({ x: ix, y: top + 1 })) };
  ROUTES.wires = spans;
  ROOSTS.push([x - 6, top + 3, x + 6]); // the crossarm
}

/** The fibre-optic marker by the path: a short orange post with a white band. */
function drawMarker(L) {
  const x = 586;
  const y = 642;
  const d = distAt(y);
  const z = zAt(d);
  L.stamp({ depth: Math.round(d), foot: y, flags: FLAG.WALL, hit: HIT.NONE, obj: 0 });
  L.rect(x, y - 9, 3, 9, z(P.orange[3]));
  L.vline(x, y - 9, y - 1, z(P.orange[4]));
  L.vline(x + 2, y - 9, y - 1, z(P.orange[1]));
  L.hline(x, x + 2, y - 7, z(P.trim[4]));
  L.hline(x, x + 2, y - 10, z(P.orange[2]));
  L.hline(x, x + 2, y, z(shade(S.meadow[1], -0.1)));
  SPOTS.marker = { x: x + 1, y: y - 10, d: Math.round(d) };
}

export function drawRain(L) {
  drawGround(L);
  drawRoad(L);
  drawPath(L);
  drawYard(L);
  drawSpycher(L);
  drawBarn(L);
  drawRainFarms(L);
  drawPastureFence(L);
  // the orchard trees, the pole and the marker, back to front
  drawOrchard(L);
  drawPole(L);
  drawMarker(L);
  SPOTS.meadow = { x0: 0, y0: 500, x1: 470, y1: H, shadow: S.snow ? null : SHADOW };
}

export { BARN };

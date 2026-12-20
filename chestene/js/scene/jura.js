import { P, hex, mix } from "./color.js";
import { FLAG } from "./layer.js";
import { HIT, ROUTES, SPOTS, hotspot } from "./marks.js";
import { bayer, fbm1, fbm2, hash2, noise2, rng } from "./noise.js";
import { F, HY, W, clamp } from "./geometry.js";
import { S, hazeAt } from "./season.js";

// The first chain of the Jura closes the view, nearer and higher than behind Solothurn. From the left: the chain west
// of the Klus with its big pale cliff band; the Klus itself, a deep notch with a bluer ridge showing through; Schloss
// Neu-Bechburg on its wooded spur; the long Roggen rising to the Roggenflue, the highest point, with a cliff line
// under its crest; then a gentle fall towards Oberbuchsiten. At its foot, Oensingen at the mouth of the Klus.
//
// The forest is painted as a canopy: small crowns, each lit on its upper left, in broad patches of beech and fir,
// with spurs and gullies running down the face, their left sides in the sun and their right sides in shade.

export const FOOT = 358; // where the slopes meet the plain

// The skyline, left to right, in world pixels.
const CREST = [
  [-20, 294], [40, 291], [100, 287], [160, 285], [220, 284], [270, 286], [310, 290], [350, 296], [380, 304],
  [398, 315], [410, 328], [420, 340], [428, 332], [436, 322], [446, 311], [458, 301], [472, 291], [488, 280],
  [502, 272], [512, 268], [520, 266], [530, 267], [546, 271], [570, 276], [610, 281], [660, 285], [720, 290],
  [800, 296], [880, 302], [960, 308], [1044, 313],
];

function lerpTable(table, x) {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    if (x <= table[i][0]) {
      const [x0, y0] = table[i - 1];
      const [x1, y1] = table[i];
      const t = (x - x0) / (x1 - x0);
      const s = t * t * (3 - 2 * t); // eased, so the ridge has no kinks
      return y0 + (y1 - y0) * (0.35 * t + 0.65 * s);
    }
  }
  return table[table.length - 1][1];
}

/** The crest's row at x: the ridge line, with a little of the forest's roughness on it (none in the Klus). */
export function crestY(x) {
  const base = lerpTable(CREST, x);
  const notch = clamp(Math.abs(x - 420) / 30, 0, 1);
  const rough = (fbm1(x / 22, 5) - 0.5) * 4 + (fbm1(x / 5, 9) - 0.5) * 1.2;
  return base + rough * notch;
}

// How far away the ridge is (metres), for its haze and its height above the sea.
const RIDGE_DIST = [[0, 5200], [400, 5000], [440, 3800], [520, 4100], [700, 3700], [1024, 3300]];
const ridgeDist = (x) => lerpTable(RIDGE_DIST, x);
const FOOT_ELEV = 470;

/** Height above the sea of the crest at x: the drawn height, undone of the Jura's 1.8-times stretch. */
export function crestElev(x) {
  return 650 + ((HY - crestY(x)) / 1.8) * (ridgeDist(x) / F);
}

/** Height above the sea of a pixel on the Jura's face. */
export function faceElev(x, y) {
  const top = crestY(x);
  const s = clamp((FOOT - y) / Math.max(1, FOOT - top), 0, 1);
  return FOOT_ELEV + (crestElev(x) - FOOT_ELEV) * s;
}

/**
 * The contour table the weather will need: for every column, the row at each 100 m from 500 m to 1000 m (or -1 where
 * the ridge is lower), so a fog lid or a snow line is a lookup.
 */
export function contours() {
  const levels = [500, 600, 700, 800, 900, 1000];
  const rows = levels.map(() => new Int16Array(W));
  for (let x = 0; x < W; x++) {
    const top = crestY(x);
    const ce = crestElev(x);
    levels.forEach((e, i) => {
      rows[i][x] = e > ce ? -1 : Math.round(FOOT - ((e - FOOT_ELEV) / (ce - FOOT_ELEV)) * (FOOT - top));
    });
  }
  return { levels, rows };
}

// Spurs and gullies: where each leaves the crest and how it leans on its way down. Each spur keeps the wobble of
// its line row by row, and each column the few spurs near it, so the face's light is a short lookup per pixel.
const SPURS = (() => {
  const r = rng(907);
  const list = [];
  for (let x = -30; x < W + 40; x += r.range(16, 34)) {
    const s = { x, lean: r.range(-0.7, 0.2), lit: r.range(4, 9), dark: r.range(3, 7), reach: r.range(0.5, 1), wob: new Float32Array(FOOT + 1) };
    for (let y = 0; y <= FOOT; y++) s.wob[y] = (fbm1(y / 6, x) - 0.5) * 3;
    list.push(s);
  }
  return list;
})();
const NEAR_SPURS = Array.from({ length: W }, (_, x) => SPURS.filter((s) => Math.abs(s.x - x) <= 60));

/** -1 … 1: how a pixel of the face is lit by the spurs around it (left sides lit, right sides shaded). */
function spurLight(x, y, top) {
  const depth = (y - top) / (FOOT - top);
  let best = 0;
  for (const s of NEAR_SPURS[x] || SPURS) {
    if (depth > s.reach) continue;
    const rx = s.x + s.lean * (y - top) + s.wob[y];
    const d = x - rx;
    const fade = Math.min(1, depth * 4) * (1 - depth / s.reach) ** 0.6;
    if (d <= 0 && d > -s.lit) best = Math.max(best, (1 - -d / s.lit) * fade);
    else if (d > 0 && d < s.dark) best = Math.min(best, -(1 - d / s.dark) * fade);
  }
  return best;
}

// Limestone: the cliff band west of the Klus, the east jaw of the Klus, the Roggenflue under the crest and a few
// smaller outcrops. [x0, x1, row of the top (relative to the crest, or absolute), depth, seed, absolute?]
const CLIFFS = [
  { x0: 292, x1: 386, top: 297, depth: 14, seed: 1, abs: true },
  { x0: 424, x1: 442, top: 320, depth: 12, seed: 2, abs: true, shaded: true },
  { x0: 497, x1: 556, top: 3, depth: 7, seed: 3 },
  { x0: 150, x1: 196, top: 6, depth: 5, seed: 4 },
  { x0: 640, x1: 668, top: 4, depth: 4, seed: 5 },
];

function cliffAt(x, y, top) {
  for (const c of CLIFFS) {
    if (x < c.x0 || x > c.x1) continue;
    const ramp = Math.min(1, Math.min(x - c.x0, c.x1 - x) / 10);
    const t0 = c.abs ? c.top + (fbm1(x / 7, c.seed * 13) - 0.5) * 5 : top + c.top;
    const d = c.depth * ramp * clamp(fbm1(x / 11, c.seed * 11) * 1.7 - 0.25, 0, 1.2);
    if (y >= t0 && y < t0 + d) {
      // vertical ribs of rock: lit on the left, a crack of shade on the right, ledges of grass here and there
      const rib = (x + Math.round(fbm1(y / 4, c.seed) * 3)) % 5;
      const ledge = hash2(x >> 1, y, c.seed) > 0.9;
      const tone = c.shaded ? 1 : rib === 0 ? 3 : rib === 4 ? 1 : 2;
      return { tone: ledge ? -1 : y === Math.floor(t0) ? Math.max(tone, 2) : tone, rock: tone, top: Math.floor(t0), depth: (y - t0) / Math.max(1, d) };
    }
  }
  return null;
}

// Pasture clearings on the shoulders: [x, y, half-width, half-height, seed]
const CLEARINGS = [
  [470, 313, 11, 3, 1], // the Oensinger Roggen farm and inn
  [600, 297, 9, 2.5, 2],
  [760, 305, 13, 3, 3],
  [200, 300, 10, 3, 4],
  [905, 318, 9, 3, 5],
  [96, 304, 7, 2.5, 6],
];

function clearingAt(x, y) {
  for (const [cx, cy, rx, ry, s] of CLEARINGS) {
    if (Math.abs(x - cx) > rx * 1.4 || Math.abs(y - cy) > ry) continue;
    const dx = (x - cx) / (rx * (0.8 + fbm1(y / 3, s) * 0.5));
    const dy = (y - cy) / ry;
    if (dx * dx + dy * dy < 1) return s;
  }
  return 0;
}

/**
 * The forest's colour ramp for a crown, by season, height, the light on the face and chance. Colours come in patches
 * stretched along the contours, the way a turning beech wood or the green climbing a slope looks from a distance.
 *   autumn  the beech just turning: a few broad stands of rust and gold, high up and on the sunny spurs; the lower
 *           slopes and the gullies still green
 *   spring  the green climbing the slope: fresh lime below, a band of breaking buds, bare violet-brown beech above
 *   winter  see winterFace()
 */
function crownRamp(cell, elev, x, y, light) {
  const f = S.forest;
  const fir = cell < 0.05 || fbm2(x / 16, y / 7, 71) > 0.67;
  if (fir) return { ramp: f.conifer, fir: true };
  if (S.key === "autumn") {
    const high = clamp((elev - 660) / 240, 0, 1);
    const cover = high * 0.6 + Math.max(0, light) * 0.3 - Math.max(0, -light) * 0.5;
    const stand = fbm2(x / 44, y / 9, 91, 3) * 0.88 + fbm2(x / 11, y / 4, 92, 2) * 0.12;
    if (cover > 0.08 && stand > 0.74 - cover * 0.3 && cell < 0.94) return { ramp: fbm2(x / 52, y / 14, 93, 2) > 0.48 ? f.gold : f.rust, turned: true };
  }
  if (S.key === "spring") {
    const line = f.greenUp + (fbm1(x / 30, 17) - 0.5) * 80 + (fbm2(x / 34, y / 4, 19) - 0.5) * 70 + light * 40;
    const e = elev + (bayer(x, y) - 0.5) * 16;
    if (e > line) return { ramp: f.high, bare: true };
    if (e > line - 40) return { ramp: f.buds, bare: true, buds: (line - e) / 40 };
  }
  return { ramp: f.low };
}

// ── Winter. After a light snowfall the face is white above the snow line and keeps its relief: the sunny sides of the
// spurs clean white, the gullies a bluer white, the bare beech showing through the snow as soft grey clusters and the
// firs as dark ones with a cap of snow, gathered in the gullies. Below the line the bare beech is purple-grey, in
// clusters with frost on their tops. Every texture here is a cluster of a few pixels stretched along the contours,
// never a single pixel, so the face reads at any magnification.
const FROST = hex("#dde4e6");
const SNOW_SHADE = hex("#b9c6dc"); // snow turned from the sun: a little bluer
const LEDGE_SHADE = hex("#8f9cb4"); // the blue shade under a ledge of limestone

/** 0 … 1: how strongly a pixel belongs to a cluster of the field `seed` (clusters about 4 × 2 pixels). */
const cluster = (x, y, seed) => noise2(x / 3.4, y / 1.6, seed) * 0.72 + noise2(x / 9, y / 3.5, seed + 1) * 0.28;

/** A fir stand: dark clusters, in the fir patches and more of them in the gullies. */
function firAt(x, y, light) {
  const zone = fbm2(x / 16, y / 7, 71, 3) + Math.max(0, -light) * 0.22;
  return zone > 0.6 && cluster(x, y, 311) > 0.6 - (zone - 0.6) * 0.5;
}

function winterFace(x, y, top, s, elev, light) {
  const f = S.forest;
  const broad = fbm2(x / 40, y / 14, 21, 3) - 0.5;
  const line = f.snowLine + (fbm1(x / 30, 3) - 0.5) * 90 + light * 70; // tongues of snow down the shaded gullies
  const snowy = elev + (bayer(x, y) - 0.5) * 14 > line;
  const fir = firAt(x, y, light);
  const firAbove = firAt(x, y - 1, light);
  const firBelow = firAt(x, y + 1, light);
  if (snowy) {
    if (fir) return firAbove ? (firBelow ? f.conifer[1] : f.conifer[0]) : P.snow[3]; // a cap of snow on its top
    const v = 0.56 + light * 0.55 + broad * 0.3 + (bayer(x, y) - 0.5) * 0.1;
    let c = v > 0.62 ? P.snow[4] : v > 0.42 ? P.snow[3] : v > 0.24 ? SNOW_SHADE : P.snow[1];
    // the bare beech through the snow: grey clusters, fewer on the sunny faces
    const k = cluster(x, y, 301);
    const want = 0.7 + Math.max(0, light) * 0.16 - Math.max(0, -light) * 0.1;
    if (k > want) c = cluster(x, y + 1, 301) > want ? mix(f.low[3], P.snow[2], 0.35) : f.low[2];
    return c;
  }
  if (fir) return firAbove ? (firBelow ? f.conifer[1] : f.conifer[0]) : mix(f.conifer[2], FROST, 0.45);
  // bare beech: broad shading from the spurs, clusters of crowns a tone lighter with frost on their tops
  const v = 0.5 + light * 0.55 + broad * 0.35 - (1 - s) * 0.1 + (bayer(x, y) - 0.5) * 0.08;
  let i = clamp(Math.floor(v * 4), 0, 3);
  const k = cluster(x, y, 321);
  if (k > 0.6) {
    i = Math.min(4, i + 1);
    // frost on the tops of the crowns, where the sun is on the spurs
    if (light > 0.2 && cluster(x, y - 1, 321) <= 0.6) return mix(f.low[i], FROST, 0.45);
  } else if (k < 0.34) i = Math.max(0, i - 1);
  return f.low[i];
}

/** Winter limestone: clean pale rock in ledges, each with a shelf of snow on top and a blue shade under it. */
function winterRock(x, y, cliff) {
  const step = Math.floor(fbm1(x / 9, 41) * 4); // the ledges step up and down along the band
  const k = (((y - cliff.top + step) % 3) + 3) % 3;
  if (y === cliff.top || k === 0) return P.snow[4];
  if (k === 1) return LEDGE_SHADE;
  return cliff.rock >= 2 ? P.stone[4] : P.stone[3];
}

export function drawJura(L) {
  const haze = S.haze;
  const hk = S.key === "summer" ? 0.85 : 1.08; // how strongly the face hazes with its distance
  const snow = S.snow;

  // ── the far ridge, seen through the Klus: paler and bluer, with a little snow on it in winter
  const farTone = mix(S.key === "winter" ? P.snow[2] : S.forest.low[1], haze, 0.62);
  const farShade = mix(S.forest.low[0], haze, 0.55);
  L.stamp({ depth: 9000, foot: FOOT, flags: 0, hit: HIT.KLUS, obj: 0 });
  for (let x = 380; x < 470; x++) {
    const top = Math.round(323 + (fbm1(x / 14, 23) - 0.5) * 6 - Math.exp(-(((x - 410) / 24) ** 2)) * 3);
    for (let y = top; y < 346; y++) {
      // its lit upper face, then its shaded foot, dithered into each other over a few rows only
      const v = (y - top) / 14 + (fbm2(x / 8, y / 4, 29) - 0.5) * 0.5 - 0.5;
      L.px(x, y, bayer(x, y) < clamp(v * 3 + 0.5, 0, 1) ? farShade : farTone);
    }
  }

  // ── the first chain
  for (let x = 0; x < W; x++) {
    const top = Math.round(crestY(x));
    const dCrest = ridgeDist(x);
    const ce = crestElev(x);
    for (let y = top; y < FOOT; y++) {
      const s = clamp((FOOT - y) / Math.max(1, FOOT - top), 0, 1);
      const elev = FOOT_ELEV + (ce - FOOT_ELEV) * s;
      const d = 3200 + (dCrest - 3200) * s;
      L.stamp({ depth: Math.round(d), foot: FOOT, flags: FLAG.LEAF, hit: Math.abs(x - 420) < 30 ? HIT.KLUS : HIT.NONE, obj: 0 });
      const light = spurLight(x, y, top);
      let c;
      let turned = false;

      if (snow) c = winterFace(x, y, top, s, elev, light);
      else {
        // the canopy: crowns three pixels wide and two high, every other row shifted
        const cy = y >> 1;
        const off = cy & 1 ? 1 : 0;
        const cx = Math.floor((x + off) / 3);
        const lx = x + off - cx * 3;
        const ly = y & 1;
        const cell = hash2(cx, cy, 77);
        const crown = crownRamp(cell, elev, x, y, light);
        const { ramp, fir } = crown;
        turned = !!crown.turned;
        let v = 0.52 + light * 0.62 + (fbm2(x / 40, y / 16, 21) - 0.5) * 0.36 + (cell - 0.5) * 0.12;
        // each crown lit on its upper left, a little shade at its lower right; bare crowns show their twigs instead
        if (crown.bare) v += lx === 1 && ly === 0 ? 0.08 : lx === 2 ? -0.1 : hash2(x, y, 79) > 0.72 ? 0.07 : 0;
        else if (lx === 0 && ly === 0) v += 0.09;
        else if (lx === 2 && ly === 1) v -= 0.12;
        v += (bayer(x, y) - 0.5) * 0.08;
        v -= (1 - s) * 0.08; // the foot lies in the shade of the plain's haze
        c = ramp[clamp(Math.floor(v * ramp.length), 0, ramp.length - 1)];
        // breaking buds: a haze of lime over the bare crowns, thicker lower down
        if (crown.buds !== undefined && hash2(cx, y, 83) < 0.2 + crown.buds * 0.65) c = mix(c, S.forest.lime, 0.45 + crown.buds * 0.35);
        // the crest: a thin, broken line of lighter trees against the sky
        if (y === top && !fir) c = ramp[Math.min(ramp.length - 1, 3)];
      }

      // pasture clearings on the shoulders, and the meadows climbing the lowest slopes
      const clear = clearingAt(x, y);
      const lowMeadow = s < 0.16 && fbm2(x / 14, y / 5, 33) > 0.56;
      if (clear || lowMeadow) {
        if (snow) c = light > 0.15 || (light > -0.2 && bayer(x, y) < 0.5) ? P.snow[4] : P.snow[3];
        else {
          const v = 0.52 + light * 0.62 + (fbm2(x / 40, y / 16, 21) - 0.5) * 0.36;
          c = hash2(x, y, 7) > 0.96 ? S.forest.low[1] : S.pasture[clamp(Math.floor(v * 3), 0, 2)];
        }
        turned = false;
        L.stamp({ flags: FLAG.UP });
      }

      // limestone
      const cliff = cliffAt(x, y, top);
      if (cliff) {
        const rock = [P.stone[1], P.stone[2], P.stone[3], P.stone[4]];
        c = snow ? winterRock(x, y, cliff) : cliff.tone < 0 ? S.forest.low[1] : rock[cliff.tone];
        turned = false;
      }

      // the haze of the distance; the turning beech keeps more of its colour than the green, as the eye sees it
      const h = (hazeAt(d) * hk + (1 - s) * 0.06 + s * 0.04) * (turned ? 0.66 : 1);
      L.px(x, y, mix(c, haze, h));
    }
  }

  drawBechburg(L);
  drawRoggenInn(L);
  SPOTS.roggenflue = { x: 520, y: Math.round(crestY(520)), elev: 998 };
  SPOTS.klus = { x: 420, y: 340 };
}

/** Schloss Neu-Bechburg: white walls along a rocky spur, a square tower on the left, one round tower on the right. */
function drawBechburg(L) {
  const X = 446;
  const Y = 322;
  const h = hazeAt(3600) * 0.85;
  const z = (c) => mix(c, S.haze, h);
  const wall = z(P.white[4]);
  const wallMid = z(P.white[3]);
  const wallShade = z(P.white[2]);
  const roof = z(P.redbrown[2]);
  const rock = z(P.stone[2]);
  L.stamp({ depth: 3600, foot: Y + 4, flags: FLAG.WALL, hit: HIT.KLUS, obj: 0 });
  // the spur of rock it stands on
  L.poly([[X - 8, Y + 4], [X + 9, Y + 4], [X + 6, Y + 7], [X - 4, Y + 7]], (x, y) => (bayer(x, y) > 0.6 ? z(P.stone[1]) : rock));
  // curtain wall and the residential wing
  L.rect(X - 6, Y, 12, 4, wall);
  L.hline(X - 6, X + 5, Y + 3, wallMid);
  L.rect(X - 1, Y - 2, 6, 2, wall); // the wing, under its roof
  L.hline(X - 2, X + 5, Y - 3, roof);
  L.hline(X - 1, X + 4, Y - 4, z(P.redbrown[3]));
  for (const wx of [X, X + 2, X + 4]) L.px(wx, Y - 1, z(P.shutterRed[1]));
  // the square tower on the left
  L.rect(X - 7, Y - 4, 3, 7, wall);
  L.vline(X - 5, Y - 4, Y + 2, wallShade);
  L.hline(X - 7, X - 5, Y - 5, roof);
  // the round tower on the right, with its crenels and its painted shield
  L.rect(X + 5, Y - 9, 4, 12, wall);
  L.vline(X + 5, Y - 9, Y + 2, z(P.trim[4]));
  L.vline(X + 8, Y - 9, Y + 2, wallShade);
  L.px(X + 5, Y - 10, wall);
  L.px(X + 7, Y - 10, wall);
  L.px(X + 6, Y - 6, z(P.flagRed));
  L.px(X + 7, Y - 6, z(P.flagWhite));
  // the flag on the round tower
  L.vline(X + 6, Y - 14, Y - 10, z(P.stone[1]));
  L.px(X + 7, Y - 14, P.flagRed);
  L.px(X + 8, Y - 14, P.flagRed);
  L.px(X + 7, Y - 13, P.flagRed);
  SPOTS.flag = { x: X + 6, y: Y - 14, d: 3600 };
  SPOTS.bechburg = { x: X, y: Y };
}

/** The Oensinger Roggen farm and inn, a white speck with a red roof in its clearing. */
function drawRoggenInn(L) {
  const x = 468;
  const y = 313;
  const h = hazeAt(3900) * 0.85;
  L.stamp({ depth: 3900, foot: y, flags: FLAG.WALL, hit: 0, obj: 0 });
  L.rect(x, y - 1, 4, 2, mix(P.white[4], S.haze, h));
  L.hline(x - 1, x + 4, y - 2, mix(P.terracotta[3], S.haze, h));
  L.rect(x + 5, y - 1, 3, 2, mix(P.wood[3], S.haze, h));
  L.hline(x + 5, x + 7, y - 2, mix(P.redbrown[3], S.haze, h));
  SPOTS.roggenInn = { x, y };
}

/**
 * The foot of the Jura: Oensingen at the mouth of the Klus with its spire, the long pale halls in the plain, the
 * railway and the main road along the mountains, villages strung along the foot towards Oberbuchsiten.
 */
export function drawFoot(L) {
  const r = rng(4703);
  const haze = S.haze;
  const z = (c, d) => mix(c, haze, hazeAt(d) * 0.9);

  // the strip of fields between the foot and the railway
  for (let y = FOOT - 2; y < 368; y++) {
    for (let x = 0; x < W; x++) {
      if (y < FOOT && L.get(x, y) !== 0) continue;
      const f = fbm2(x / 26, y / 2, 3);
      const c = S.snow ? (f > 0.5 ? P.snow[3] : P.snow[2]) : f > 0.62 ? S.pasture[2] : f > 0.42 ? S.pasture[1] : S.meadow[2];
      L.stamp({ depth: 3000, foot: y, flags: FLAG.UP, hit: 0, obj: 0 });
      L.px(x, y, z(c, 3000));
    }
  }

  // villages strung along the foot, towards Oberbuchsiten
  for (let x = 560; x < W; x++) {
    if (fbm1(x / 30, 17) < 0.55 || hash2(x, 1, 17) > 0.5) continue;
    const y = 356 + Math.round(hash2(x, 2, 17) * 3);
    L.stamp({ depth: 3100, foot: y + 1, flags: FLAG.WALL, hit: 0, obj: 0 });
    L.px(x, y, z(hash2(x, 3) > 0.45 ? P.white[4] : P.terracotta[3], 3100));
    if (hash2(x, 4) > 0.5) L.px(x, y - 1, z(S.snow ? P.snow[4] : P.terracotta[2], 3100));
  }

  // the pale halls of Oensingen's industry, out in the plain
  const halls = [[222, 352, 28, 6], [254, 354, 18, 6], [276, 351, 30, 7], [310, 355, 20, 5]];
  for (const [x, y, w, h] of halls) {
    const d = 3300;
    L.stamp({ depth: d, foot: y + h, flags: FLAG.WALL, hit: 0, obj: 0 });
    L.rect(x, y + 2, w, h - 2, z(P.fibre[3], d));
    L.stamp({ flags: FLAG.UP | FLAG.WET });
    L.rect(x, y, w, 2, z(S.snow ? P.snow[4] : P.fibre[4], d));
    L.hline(x, x + w - 1, y + 2, z(P.fibre[1], d));
    for (let i = x + 3; i < x + w - 2; i += 5) L.px(i, y + 3, z(P.glass, d));
  }

  // Oensingen: roofs crowded round the mouth of the Klus, older and redder near the church
  for (let i = 0; i < 150; i++) {
    const x = Math.round(r.range(330, 482));
    const near = 1 - Math.min(1, Math.abs(x - 404) / 80);
    const y = Math.round(r.range(344, 359) + (1 - near) * 2);
    if (y < 352 && Math.abs(x - 420) > 36) continue;
    const w = r.int(2, 4);
    const d = 3400;
    const roof = r() < 0.55 + near * 0.3 ? P.terracotta[r.int(2, 4)] : r() > 0.5 ? P.fibre[3] : P.mossbrown[3];
    const wall = r() > 0.25 ? P.white[4] : P.cream[3];
    const end = r() > 0.6;
    L.stamp({ depth: d, foot: y + 2, flags: FLAG.UP | FLAG.WET, hit: HIT.KLUS, obj: 0 });
    if (S.snow) {
      // under snow the roofs are white blocks, and the dark row under their eaves keeps the town apart
      L.hline(x, x + w - 1, y, z(P.snow[4], d));
      L.stamp({ flags: FLAG.WALL });
      L.hline(x, x + w - 1, y + 1, z(P.mossbrown[1], d));
      if (end) L.px(x + w - 1, y + 1, z(P.white[2], d));
      continue;
    }
    L.hline(x, x + w - 1, y, z(roof, d));
    L.stamp({ flags: FLAG.WALL });
    L.hline(x, x + w - 1, y + 1, z(wall, d));
    if (end) L.px(x + w - 1, y + 1, z(P.white[2], d));
  }
  // the church spire of Oensingen
  {
    const x = 404;
    const d = 3400;
    L.stamp({ depth: d, foot: 352, flags: FLAG.WALL, hit: HIT.KLUS, obj: 0 });
    L.rect(x - 1, 342, 3, 10, z(P.white[4], d));
    L.vline(x + 1, 342, 351, z(P.white[2], d));
    L.vline(x, 337, 341, z(P.copperDark[1], d));
    L.vline(x - 1, 340, 341, z(P.copperDark[2], d));
    L.vline(x + 1, 340, 341, z(P.copperDark[0], d));
    L.px(x, 336, z(P.gold, d));
    L.px(x, 344, z(P.glass, d));
  }

  // the railway and the main road along the foot, with the overhead line's masts
  const rail = [];
  for (let x = 300; x < W; x++) {
    const d = 3000;
    L.stamp({ depth: d, foot: 361, flags: FLAG.EDGE, hit: HIT.KLUS, obj: 0 });
    L.px(x, 361, z(P.road[0], d));
    if (x % 12 === 4) L.px(x, 360, z(P.road[1], d));
    L.stamp({ flags: FLAG.WET | FLAG.EDGE });
    L.px(x, 363, z(S.snow ? P.road[2] : P.road[3], d));
  }
  rail.push([300, 361], [W, 361]);
  ROUTES.rail = rail;
  ROUTES.klusLine = [[380, 361], [404, 356], [420, 352]];
  SPOTS.station = { x: 380, y: 361 };
  hotspot("klus", HIT.KLUS, "The Klus, and the railway along the Jura", [396, 300, 452, 364], { x: 420, y: 340 });
}

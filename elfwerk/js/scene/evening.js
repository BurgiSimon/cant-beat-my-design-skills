import { P, blue, green, hex, mix, pack, red } from "./color.js";
import { Layer } from "./layer.js";
import { bayer, hash2 } from "./noise.js";
import { H, HY, W, WATER } from "./geometry.js";
import { ridge } from "./jura.js";
import { CLOUDS, cloudField } from "./sky.js";
import { addGlow } from "./night.js";
import { EVENING, River } from "./water.js";
import { drawBoat, drawFlag, drawRiders, drawStrollers, drawSwans, drawSwifts } from "./life.js";

// The same view on a summer evening, twenty minutes before the sun goes down behind the Jura, made from the day's
// layers like the night (night.js) rather than painted again. The sky is laid anew in dithered bands, indigo overhead
// through violet and rose to gold on the ridge, warmest round the sun and cooler to the east, and the clouds are lit
// again, from below. The Jura turns into a blue-violet silhouette, darkest where it stands against the sun, with a
// gold rim along its crest, and its foot and the far plain melt into the glow. The town is split-toned: whatever the
// low sun reaches turns amber and gold, whatever it does not turns violet-blue, so the stone of St. Ursen glows while
// the lanes go cool; its copper dome and the spires keep their own cool green. A few windows and the lamps along the
// quay and on the bridge are already on, but no floodlights yet. The Aare takes the violet of the sky, the sun lays a
// glitter path down it, brightest by the quay, more people are out on the quay, and the swifts race round the towers.
//
// The view looks north, so the west is on the left: the sun stands just above the Weissenstein, between its mast and
// the lantern on St. Ursen's dome.

export const SUN = { x: 520, y: 289, r: 7 };
const FOOT = HY + 4; // where the Jura meets the plain
const PLAIN = 396; // where the plain ends and the town begins
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lum = (c) => (0.3 * red(c) + 0.59 * green(c) + 0.11 * blue(c)) / 255;
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// the sky, zenith to the ridge, and then on into the halo round the sun
const SKY = ["#1b1d48", "#212253", "#28275c", "#302c65", "#3a316d", "#453674", "#523b79", "#61417d", "#71467f", "#834c80", "#96527f", "#aa597d", "#bd6279", "#cd6d74", "#db7b6f", "#e68c6a", "#ee9f66", "#f4b363", "#f7c665", "#f9d27a", "#fbdd92"].map(hex);
const SUN_CORE = hex("#fffef6");
const SUN_BODY = hex("#fff8e0");
const SUN_RIM = hex("#fff0c4");
const SUN_LOW = hex("#ffdc96");
// the clouds, from their violet-grey tops to their gold-lit bellies
const CLOUD = ["#4b4570", "#5f5582", "#80638e", "#a56d8c", "#cb7c84", "#e8957a", "#f6b576", "#fdd48a", "#ffe9b4"].map(hex);
const JURA = ["#2e2b57", "#36325f", "#3e3966", "#47416e"].map(hex);
const FAR = ["#5b4f80", "#655887"].map(hex);
const RIM_NEAR = hex("#ffd27a");
const RIM_FAR = hex("#e48466");
const GLOW = hex("#ffc47e");
const DUSK = hex("#3a2f5c"); // the plain sinks a little towards it
// the haze over the plain: rose to the west, mauve to the east, peach and gold under the sun
const HAZE_WEST = hex("#c4857e");
const HAZE_EAST = hex("#a87488");
const HAZE_SUN = hex("#eea47a");
const RELIEF = 1.6; // how strongly the town's lit faces are told from its shaded ones
const LAND_TOP = 256; // no land stands above this row (the crosses on the towers reach row 266), nor below WATER
const WINDOW_LIGHT = ["#ffd98c", "#ffcf7a", "#ffe2a2"].map(hex);
// St. Ursen's dome and the spires keep the cool green of their copper, deepened, so it never warms into khaki
const COPPER = new Map(
  [
    ["copperSun", "#86a38c"],
    ["copperLit", "#5f8478"],
    ["copper", "#4b6a6a"],
    ["copperDark", "#3a5059"],
    ["copperDeep", "#2c3c4c"],
  ].map(([k, c]) => [P[k], hex(c)])
);

/** 1 under the sun, less to the east (and a little less far to the west): how warm the light falls at column x. */
const warmAt = (x) => (x >= SUN.x ? 1 - 0.62 * Math.min(1, (x - SUN.x) / 520) : 1 - 0.2 * ((SUN.x - x) / SUN.x));

/**
 * The evening light on a colour painted by day: split-toned, so what was lit turns amber and gold (rose further from
 * the sun) and what was in shade turns violet-blue. `warm` is warmAt(x); `lift` counts a pixel as more lit (or less)
 * than its own lightness says, for faces lighter or darker than the land around them (relief).
 */
function eveningLight(c, warm = 1, lift = 0) {
  if (!(c >>> 24)) return c;
  const r = red(c);
  const g = green(c);
  const b = blue(c);
  const s = smooth(0.3, 0.92, lum(c) + lift);
  // the shade: lit only by the violet sky
  const sr = r * 0.44 + 14;
  const sg = g * 0.4 + 8;
  const sb = b * 0.58 + 46;
  // the light: the low sun, gold under it and rose to the east
  const lr = r + 10;
  const lg = g * (0.66 + 0.12 * warm) + 4;
  const lb = b * (0.52 + 0.12 * (1 - warm)) + 4;
  return pack(clamp(sr + (lr - sr) * s), clamp(sg + (lg - sg) * s), clamp(sb + (lb - sb) * s));
}

const TOP = SKY.length - 4; // the band on the ridge, away from the sun
const BY_ROW = Float32Array.from({ length: HY + 12 }, (_, y) => TOP * Math.pow(y / HY, 2.4));

/** The sky as a band index at (x, y), y a whole row: bands by height, raised round the sun, lowered to the east. */
function skyIndex(x, y) {
  let t = BY_ROW[y];
  const dx = x - SUN.x;
  const dy = y - SUN.y;
  if (dx > -380 && dx < 380 && dy > -120 && dy < 120) {
    const bx = dx / 380;
    const by = dy / 120;
    const broad = 1 - Math.sqrt(bx * bx + by * by);
    if (broad > 0) t += broad * broad * 2.4;
    if (dx > -46 && dx < 46 && dy > -37 && dy < 37) {
      const halo = 1 - Math.sqrt(dx * dx + dy * dy * 1.56) / 46;
      if (halo > 0) t += Math.pow(halo, 2.2) * 6;
    }
  }
  if (dx > 0) t -= (dx / (W - SUN.x)) * (1.2 + (2.2 * t) / TOP);
  else t += (dx / SUN.x) * 0.8;
  return t < 0 ? 0 : t > SKY.length - 1 ? SKY.length - 1 : t;
}

const band = (x, y, t) => {
  const i = Math.min(SKY.length - 2, Math.floor(t));
  const edge = clamp01((t - i - 0.7) * 5 + 0.5);
  return bayer(x, y) < edge ? SKY[i + 1] : SKY[i];
};

/** The evening sky, and the sun on it. */
function eveningSky() {
  const L = new Layer(W, H);
  for (let y = 0; y < HY + 12; y++) {
    for (let x = 0; x < W; x++) L.d[y * W + x] = band(x, y, skyIndex(x, y));
  }
  // the sun: a disc a little flattened by the thick air low down, whitest in the middle and redder at its foot
  const { x: cx, y: cy, r } = SUN;
  for (let y = cy - r - 1; y <= cy + r + 1; y++) {
    for (let x = cx - r - 1; x <= cx + r + 1; x++) {
      const dx = (x + 0.5 - cx) / r;
      const dy = (y + 0.5 - cy) / (r * 0.9);
      const d = dx * dx + dy * dy;
      if (d > 1) continue;
      let c = d < 0.4 ? SUN_CORE : d < 0.78 ? SUN_BODY : SUN_RIM;
      if (dy > 0.62 && d > 0.45) c = SUN_LOW;
      L.d[y * W + x] = c;
    }
  }
  return L;
}

/**
 * How much lighter each pixel of a layer is than the opaque pixels round it (within r): a face turned to the light
 * stands out from its shaded neighbours, whatever its colour, so the light can be told from the paint. Only rows
 * top … bottom − 1 are looked at; the result is indexed from row `top`.
 */
function relief(d, r, top, bottom) {
  const rows = bottom - top;
  const n = W * rows;
  const l = new Float32Array(n); // lightness, where there is land
  const o = new Float32Array(n); // 1 where there is land
  d = d.subarray(top * W, bottom * W);
  for (let i = 0; i < n; i++) {
    if (d[i] >>> 24) {
      l[i] = lum(d[i]);
      o[i] = 1;
    }
  }
  // sums over a square, as a running sum along each row and then down each column
  const rl = new Float32Array(n);
  const ro = new Float32Array(n);
  for (let y = 0; y < rows; y++) {
    const row = y * W;
    let a = 0;
    let b = 0;
    for (let x = -r; x < W; x++) {
      if (x + r < W) {
        a += l[row + x + r];
        b += o[row + x + r];
      }
      if (x - r > 0) {
        a -= l[row + x - r - 1];
        b -= o[row + x - r - 1];
      }
      if (x >= 0) {
        rl[row + x] = a;
        ro[row + x] = b;
      }
    }
  }
  const out = new Float32Array(n);
  const al = new Float64Array(W);
  const ao = new Float64Array(W);
  for (let y = -r; y < rows; y++) {
    if (y + r < rows) {
      for (let x = 0, i = (y + r) * W; x < W; x++, i++) {
        al[x] += rl[i];
        ao[x] += ro[i];
      }
    }
    if (y - r > 0) {
      for (let x = 0, i = (y - r - 1) * W; x < W; x++, i++) {
        al[x] -= rl[i];
        ao[x] -= ro[i];
      }
    }
    if (y < 0) continue;
    for (let x = 0, i = y * W; x < W; x++, i++) if (o[i]) out[i] = l[i] - al[x] / ao[x];
  }
  return out;
}

/** The day's clouds lit again by the low sun: gold and rose underneath, violet-grey on top, brightest near the sun. */
function eveningClouds(day) {
  return day.clouds.map((sprite, n) => {
    const c = CLOUDS[n];
    const { base, density } = cloudField(c);
    const L = new Layer(sprite.L.w, sprite.L.h);
    const side = Math.sign(c.x + c.w / 2 - SUN.x); // which way the sun is
    for (let j = 0; j < L.h; j++) {
      const y = sprite.y + j;
      for (let i = 0; i < L.w; i++) {
        if (!(sprite.L.d[j * L.w + i] >>> 24)) continue;
        const x = sprite.x + i;
        density(x, y);
        const b = density.blob;
        if (!b) continue;
        const nx = (x + 0.5 - b.x) / b.rx;
        const ny = (y + 0.5 - b.y) / b.ry;
        const under = clamp01(1 - (base - y) / (c.h * 1.1));
        const lit = under * 0.7 + ny * 0.3 - nx * side * 0.2 + (bayer(x, y) - 0.5) * 0.16;
        const near = Math.max(0, 1 - Math.sqrt(((x - SUN.x) / 520) ** 2 + ((y - SUN.y) / 200) ** 2));
        let k = Math.floor(clamp01(lit) * (3.6 + near * 4.4) + 0.35);
        k = Math.max(0, Math.min(CLOUD.length - 1, k));
        let col = CLOUD[k];
        // low down, the haze between takes them towards the colour of the sky behind
        const haze = clamp01((y - 210) / 160) * 0.5;
        if (haze > 0) col = mix(col, SKY[Math.round(skyIndex(x, y))], haze);
        L.d[j * L.w + i] = col;
      }
    }
    return { ...sprite, L };
  });
}

/**
 * Make the evening layers from the day's. `day` is what paintWorld() returns. Also returns `tint`, the evening light
 * for the people and boats (life.js).
 */
export function eveningWorld(day) {
  const sky = eveningSky();
  const clouds = eveningClouds(day);

  // per column: the crest of the Weissenstein, how warm the light is, and the colour of the haze over the plain
  const crest = new Int16Array(W);
  const warm = new Float32Array(W);
  const haze = new Uint32Array(W);
  const rim = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    crest[x] = Math.round(HY - ridge(x));
    warm[x] = warmAt(x);
    const near = Math.max(0, 1 - Math.abs(x - SUN.x) / 420);
    haze[x] = mix(x > SUN.x ? HAZE_EAST : HAZE_WEST, HAZE_SUN, near * near);
    rim[x] = Math.pow(Math.max(0, 1 - Math.abs(x - SUN.x) / 300), 1.3);
  }
  const { inn, mast } = day.spots;
  const building = (x, y) =>
    (inn && x >= inn.x - 3 && x <= inn.x + 2 && y >= inn.y - 3 && y <= inn.y) ||
    (mast && x === mast.x && y >= mast.y && y <= mast.y + 8);

  const land = new Layer(W, H);
  const dl = day.land.d;
  const rel = relief(dl, 3, LAND_TOP, WATER);
  const pl = day.plain.d;
  const ld = land.d;
  for (let y = LAND_TOP; y < WATER; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const c = dl[i];
      if (!(c >>> 24)) continue;
      let out;
      if (y < FOOT && c === pl[i]) {
        // the Jura: a silhouette against the light, in a few close tones, hazier towards its foot
        const l = lum(c);
        if (building(x, y)) out = JURA[0];
        else if (y < crest[x]) out = FAR[l > 0.72 ? 1 : 0];
        else {
          const depth = (y - crest[x]) / (FOOT - crest[x]);
          out = y - crest[x] < 2 ? JURA[1] : JURA[Math.max(0, Math.min(3, Math.round((l - 0.46) / 0.07)))];
          out = mix(out, haze[x], Math.pow(depth, 2.2) * 0.8 + (depth > 0.8 ? (bayer(x, y) - 0.5) * 0.12 : 0));
        }
      } else if (y < PLAIN && c === pl[i]) {
        // the plain: lit low and warm, and the farther the hazier, until it melts into the glow at the foot of the Jura
        const far = 1 - (y - FOOT) / (PLAIN - FOOT);
        out = mix(mix(eveningLight(c, warm[x]), DUSK, 0.22), haze[x], 0.08 + Math.pow(far, 2) * 0.62);
      } else out = COPPER.get(c) ?? eveningLight(c, warm[x], rel[i - LAND_TOP * W] * RELIEF);
      // the glow round the low sun, veiling the hazy plain near it and, a little, the town; not the Jura, which
      // stands dark against the light
      const dx = (x - SUN.x) / 240;
      const dy = (y - SUN.y) / 80;
      const g = dy < 1 && dx < 1 && dx > -1 && !(y < FOOT && c === pl[i]) ? 1 - Math.sqrt(dx * dx + dy * dy) : 0;
      if (g > 0) {
        const a = g * g * (c === pl[i] ? 0.45 : 0.16) + (bayer(x, y) - 0.5) * 0.04;
        if (a > 0) out = mix(out, GLOW, a);
      }
      ld[i] = out;
    }
  }

  // a gold rim along the crest near the sun, broken where the trees on it stand against the light
  for (let x = 0; x < W; x++) {
    if (rim[x] <= 0) continue;
    for (let y = LAND_TOP; y < FOOT; y++) {
      const i = y * W + x;
      if (!(ld[i] >>> 24)) continue;
      if (building(x, y) || dl[i] !== pl[i]) break;
      const rc = mix(RIM_FAR, RIM_NEAR, rim[x]);
      if (hash2(x, 3, 77) > 0.07) ld[i] = mix(ld[i], rc, 0.9 * rim[x]);
      if (y + 1 < FOOT && hash2(x, 4, 77) > 0.5) ld[i + W] = mix(ld[i + W], rc, 0.3 * rim[x]);
      break;
    }
  }
  // the light on the mast is already on, and so are two windows of the summit inn
  if (mast) ld[mast.y * W + mast.x] = hex("#d0483c");
  if (inn) {
    ld[(inn.y - 1) * W + inn.x - 2] = WINDOW_LIGHT[0];
    ld[(inn.y - 1) * W + inn.x + 1] = WINDOW_LIGHT[1];
  }

  // a few windows already lit, all of them among those lit at night; more of the shops
  for (const w of day.windows) {
    const h = hash2(w.x, w.y, 313);
    if (h > (w.shop ? 0.16 : 0.07)) continue;
    const light = WINDOW_LIGHT[Math.floor(hash2(w.x, w.y, 314) * WINDOW_LIGHT.length)];
    for (let y = w.y; y < w.y + w.h; y++) {
      for (let x = w.x; x < w.x + w.w; x++) {
        const i = y * W + x;
        if (!w.panes.includes(dl[i])) continue;
        let c = y === w.y + w.h - 1 && w.h > 2 ? mix(light, hex("#b2683a"), 0.3) : light;
        if (w.y < 372) c = mix(c, ld[i], 0.4); // farther off, fainter
        ld[i] = c;
      }
    }
  }

  // the bridge in the same light, and the lamps on the quay and the bridge just come on
  const over = new Layer(W, H);
  const od = day.over.d;
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i++) if (od[i] >>> 24) over.d[i] = eveningLight(od[i], warm[x]);
  }
  for (const l of day.lamps) {
    const target = l.bridge ? over : land;
    const only = l.bridge ? null : (x, y) => y < WATER;
    addGlow(target, l.x, l.y + (l.bridge ? 3 : 4), l.r * 0.6, l.bridge ? 0.24 : 0.3, only);
    target.d[l.y * W + l.x] = hex("#fff0c4");
  }

  // the people and boats: one warm light for all of them, worked out once per colour
  const memo = new Map();
  const tint = (c) => {
    let v = memo.get(c);
    if (v === undefined) memo.set(c, (v = eveningLight(c, 0.85)));
    return v;
  };

  return { sky, clouds, land, over, tint };
}

/**
 * Over the frame each tick, round the sun: a cloud drifting past it is lit from behind, the more the nearer it comes,
 * and where it crosses the disc the sun shows through.
 */
function drawSunlitClouds(f, eve) {
  const R = 54;
  const sky = eve.sky.d;
  const land = eve.land.d;
  for (let y = Math.max(0, SUN.y - 40); y < SUN.y + 12; y++) {
    for (let x = SUN.x - R; x <= SUN.x + R; x++) {
      const i = y * W + x;
      if (land[i] >>> 24) continue;
      const c = f.d[i];
      if (c === sky[i]) continue; // open sky: the sun and its halo are painted in it already
      const dx = x + 0.5 - SUN.x;
      const dy = (y + 0.5 - SUN.y) * 1.2;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d <= SUN.r) f.d[i] = mix(c, sky[i], 0.6);
      else if (d < SUN.r + 1.5) f.d[i] = mix(c, SUN_LOW, 0.7);
      else if (d < R) f.d[i] = mix(c, GLOW, Math.pow(1 - d / R, 2) * 0.75 + (bayer(x, y) - 0.5) * 0.08);
    }
  }
}

/**
 * Everything a Stage needs for the evening but its framing: the layers, the river and the sun's path on it, and what
 * lives in it. `day` is what paintWorld() returns.
 */
export function eveningParts(day) {
  const eve = eveningWorld(day);
  const spots = day.spots;
  const light = { tint: eve.tint, more: true };
  const swift = eve.tint(hex("#2a2236"));
  return {
    sky: eve.sky,
    clouds: eve.clouds,
    land: eve.land,
    over: eve.over,
    river: new River(EVENING),
    path: { x: SUN.x, w: 9, c: hex("#ffeebb"), sheen: 0.55 },
    still: 60,
    onLand(f, t) {
      drawSunlitClouds(f, eve);
      drawSwifts(f, t, swift);
      drawStrollers(f, t, light);
      drawFlag(f, t, spots.flag, light);
    },
    onWater(f, t) {
      drawSwans(f, t, light);
      drawBoat(f, t, light);
    },
    onTop(f, t) {
      drawRiders(f, t, spots.bridge, light);
    },
  };
}

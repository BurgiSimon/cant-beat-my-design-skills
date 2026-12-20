import { hex, mix } from "../scene/color.js";
import { FLAG, Layer, SHADE } from "../scene/layer.js";
import { HIT } from "../scene/marks.js";
import { bayer, hash2, noise1, tnoise2 } from "../scene/noise.js";
import { EX, G, H, HG, HY, K, PLAIN, VPX, W, vp } from "../scene/geometry.js";
import { S } from "../scene/season.js";
import { cloudSprite, drawSky } from "../scene/sky.js";
import { ABOVE, F0 } from "../stage.js";
import { DE } from "../lang.js";

// The weather, made from what the painters left, never painted again: every pixel of the land knows how far away it
// is, where it stands on the ground, whether it faces the sky, can look wet, is a wall, leaves or glass, whether a cast
// shadow lies on it, and a fixed noise byte (scene/layer.js). From those a weather re-resolves the land once, when it
// comes (a grade: shadows lifted under a grey sky, the light flattened, the far hills hidden in the lid or in the
// rain, roofs and roads darkened and shining, the fog laid in the fields), paints its own sky and clouds, and adds
// what moves on top, every frame: the shadows of the clouds, the rain and the snow in three depth bands, the fog's
// wisps, the lightning. A new season is a new paint (the sun moves); a new weather is not.
//
// Which weathers a season offers, in the order a click on the sky goes through them, and what the almanac says.

export const OFFERED = {
  spring: ["clear", "rain", "bise", "foehn"],
  summer: ["clear", "storm", "rain", "bise"],
  autumn: ["clear", "fog", "hochnebel", "rain", "bise", "foehn"],
  winter: ["clear", "snow", "hochnebel", "fog", "bise", "foehn"],
};

export const NAMES = DE
  ? {
      clear: "klar",
      fog: "Bodennebel",
      hochnebel: "Hochnebel, der graue Deckel",
      bise: "Bise, der kalte Nordostwind",
      rain: "Regen",
      storm: "ein Gewitter über dem Oberland",
      after: "Aufhellung nach dem Gewitter",
      snow: "Schnee",
      foehn: "Föhn, der warme Wind aus den Alpen",
    }
  : {
  clear: "clear",
  fog: "ground fog",
  hochnebel: "Hochnebel, the grey lid of fog",
  bise: "Bise, the cold north-east wind",
  rain: "rain",
  storm: "a thunderstorm over the Oberland",
  after: "clearing after the storm",
  snow: "snow",
  foehn: "Föhn, the warm wind from the Alps",
};

/** What the almanac's weather line says, by season and weather (and on the German page, in German). */
const LINES_DE = {
  spring: { clear: "Schauer im Osten · Bise 0 · 16 °C", rain: "Regen 3 mm · Westwind · 11 °C", bise: "Bise 3 · Klar · 12 °C", foehn: "Föhn · Alpen nah · 21 °C" },
  summer: { clear: "Nebel keiner · Bise 0 · 28 °C", storm: "Gewitter · Oberland · 26 °C", after: "Aufhellung · 21 °C", rain: "Regen 6 mm · Westwind · 19 °C", bise: "Bise 2 · Klar · 25 °C" },
  autumn: { clear: "Nebel keiner · Bise 0 · 17 °C", fog: "Nebel bis 460 m · Windstill · 11 °C", hochnebel: "Nebel bis 820 m · Bise 1 · 8 °C", rain: "Regen 4 mm · Westwind · 12 °C", bise: "Bise 3 · Klar · 13 °C", foehn: "Föhn · Alpen nah · 22 °C" },
  winter: { clear: "Schnee 20 cm · Bise 1 · −2 °C", snow: "Schnee 20 cm · Es schneit · −3 °C", hochnebel: "Nebel bis 820 m · Schnee 20 cm · −4 °C", fog: "Nebel bis 460 m · Schnee 20 cm · −6 °C", bise: "Bise 4 · Schnee 20 cm · −7 °C", foehn: "Föhn · Schnee 18 cm · 9 °C" },
};
const LINES_EN = {
  spring: { clear: "Showers east · Bise 0 · 16 °C", rain: "Rain 3 mm · West wind · 11 °C", bise: "Bise 3 · Clear · 12 °C", foehn: "Föhn · Alps near · 21 °C" },
  summer: { clear: "Fog none · Bise 0 · 28 °C", storm: "Thunder · Oberland · 26 °C", after: "Clearing · 21 °C", rain: "Rain 6 mm · West wind · 19 °C", bise: "Bise 2 · Clear · 25 °C" },
  autumn: { clear: "Fog none · Bise 0 · 17 °C", fog: "Fog top 460 m · Calm · 11 °C", hochnebel: "Fog top 820 m · Bise 1 · 8 °C", rain: "Rain 4 mm · West wind · 12 °C", bise: "Bise 3 · Clear · 13 °C", foehn: "Föhn · Alps near · 22 °C" },
  winter: { clear: "Snow 20 cm · Bise 1 · −2 °C", snow: "Snow 20 cm · Falling · −3 °C", hochnebel: "Fog top 820 m · Snow 20 cm · −4 °C", fog: "Fog top 460 m · Snow 20 cm · −6 °C", bise: "Bise 4 · Snow 20 cm · −7 °C", foehn: "Föhn · Snow 18 cm · 9 °C" },
};
const LINES = DE ? LINES_DE : LINES_EN;
export const lineFor = (season, key) => LINES[season]?.[key] || LINES[season]?.clear || "";

/** The weathers a season offers (`after` only follows a storm). */
export const offered = (season) => OFFERED[season] || OFFERED.autumn;
export const fits = (season, key) => offered(season).includes(key) || (key === "after" && season === "summer");
export function nextWeather(season, key) {
  const list = offered(season);
  const i = list.indexOf(key === "after" ? "storm" : key);
  return list[(i + 1) % list.length];
}

/**
 * The air: how far smoke leans (pixels sideways per row up; to the right is the Bise, from the north-east behind the
 * drone; to the left the westerlies), how fast clouds and their shadows drift (pixels and metres a second), and how
 * gusty it is (the chestnut's crown, the flag).
 */
export function windOf(season, key) {
  const calm = { lean: 0.04, drift: -0.35, gust: 0.1, flag: 0 };
  const W = {
    clear: { spring: { lean: -0.25, drift: -1, gust: 0.35, flag: -0.5 }, summer: { lean: -0.06, drift: -0.6, gust: 0.15, flag: -0.2 }, autumn: calm, winter: { lean: 0.42, drift: 0.8, gust: 0.35, flag: 0.5 } }[season] || calm,
    fog: { lean: 0, drift: 0.15, gust: 0, flag: 0 },
    hochnebel: { lean: 0.15, drift: 0.2, gust: 0.1, flag: 0.2 },
    bise: { lean: 0.85, drift: 1.6, gust: 0.8, flag: 1 },
    rain: { lean: -0.6, drift: -2.4, gust: 0.6, flag: -0.8 },
    storm: { lean: -0.3, drift: -0.25, gust: 0.7, flag: -0.6 },
    after: { lean: -0.12, drift: -0.9, gust: 0.25, flag: -0.3 },
    snow: { lean: 0.22, drift: 0.3, gust: 0.25, flag: 0.3 },
    foehn: { lean: -0.5, drift: -0.15, gust: 0.9, flag: -0.9 },
  };
  return W[key] || calm;
}

/** Whether the sun reaches the ground (cast shadows on the people, clouds' shadows on the fields). */
export const sunny = (key) => !["hochnebel", "rain", "snow"].includes(key);

const C = hex;
const LID = C("#b9bdbf");
const RAIN_GREY = C("#9aa2ab");
const SNOW_SKY = C("#cdd2d9");
const STORM = C("#3e4a5e");
const FOG = C("#eef1f0");
const ramp = (stops, n = 16) => {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    let k = 0;
    while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const [t0, c0] = stops[k];
    const [t1, c1] = stops[k + 1];
    out.push(mix(C(c0), C(c1), Math.max(0, Math.min(1, (t - t0) / (t1 - t0)))));
  }
  return out;
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// vp() for every distance the near land can have, so a pixel's distance turns into its place on the map cheaply
const VP = new Float32Array(4097);
for (let d = 0; d <= 4096; d++) VP[d] = vp(d);
const vpOf = (d) => (d <= 4096 ? VP[d] : vp(d));

// ── The skies

/** The sky a weather paints: a W × H buffer (clear and fog keep the season's own). */
export function skyFor(world, key) {
  if (key === "clear" || key === "fog") return world.sky.d;
  const L = new Layer(W, H);
  const glowK = { spring: 0.5, summer: 0.45, autumn: 0.7, winter: 0.75 }[S.key] ?? 0.6;
  switch (key) {
    case "bise":
      drawSky(L, ramp([[0, "#1d52a4"], [0.3, "#2a63b4"], [0.62, "#5b92d0"], [0.84, "#9bc1e2"], [1, "#cadeeb"]]), S.glow, glowK * 0.55);
      break;
    case "foehn":
      drawSky(L, ramp([[0, "#1b4a98"], [0.3, "#2860b0"], [0.6, "#5992d0"], [0.84, "#93bee3"], [1, "#c7deec"]]), C("#ffd79a"), Math.min(1, glowK + 0.25));
      break;
    case "after":
      drawSky(L, ramp([[0, "#2a5fae"], [0.3, "#3a71bb"], [0.6, "#74a6d6"], [0.84, "#b8d3e4"], [1, "#e4ecea"]]), C("#ffe2b0"), glowK);
      break;
    case "rain":
      drawSky(L, ramp([[0, "#6b7480"], [0.4, "#7d8794"], [0.75, "#949da8"], [1, "#a9b0b6"]]), C("#b8bcbe"), 0.25);
      break;
    case "snow":
      drawSky(L, ramp([[0, "#99a2b0"], [0.5, "#b5bcc7"], [0.85, "#cbd0d8"], [1, "#d6dadf"]]), C("#dcdcdc"), 0.15);
      break;
    case "hochnebel":
      drawSky(L, ramp([[0, "#a4a9ad"], [0.5, "#b0b4b7"], [0.85, "#babec0"], [1, "#c1c4c4"]]), C("#d6d3cb"), 0.3);
      lidTexture(L);
      break;
    case "storm":
      drawSky(L, S.sky, S.glow, glowK);
      stormSky(L);
      break;
    default:
      return world.sky.d;
  }
  return L.d;
}

/** The underside of the lid: soft long bands a shade darker or lighter, in clean dithered steps. */
function lidTexture(L) {
  const lo = C("#a2a6aa");
  const hi = C("#c6c8c7");
  for (let y = 0; y < 300; y++) {
    for (let x = 0; x < W; x++) {
      const n = tnoise2(x / 120, y / 9, 71) - 0.5 + (bayer(x, y) - 0.5) * 0.12;
      const i = y * W + x;
      if (n > 0.2) L.d[i] = mix(L.d[i], hi, 0.5);
      else if (n < -0.22) L.d[i] = mix(L.d[i], lo, 0.45);
    }
  }
}

/** A summer sky going dark over the Oberland, on the right: in six dithered steps towards slate. */
function stormSky(L) {
  for (let y = 0; y < 320; y++) {
    for (let x = 0; x < W; x++) {
      const k = smooth(380, 860, x) * (0.62 + 0.38 * clamp01(1 - y / 260));
      const s = Math.floor((k * 6 + bayer(x, y) - 0.5) + 0.5) / 6;
      if (s > 0) L.d[y * W + x] = mix(L.d[y * W + x], STORM, Math.min(0.92, s));
    }
  }
}

// ── The clouds

/** A weather's clouds, as sprites, each with its drift (world pixels a second). */
export function cloudsFor(world, key, wind) {
  const tones = (list) => list.map(C);
  switch (key) {
    case "clear":
    case "fog":
    case "after":
      return world.clouds.map((c) => ({ ...c, speed: key === "fog" ? c.speed * 0.3 : c.speed }));
    case "bise": {
      // cloud streets: rows of small heaps, driven across the view by the wind from the north-east
      const out = [];
      const rows = [[158, 0.62], [184, 0.8], [206, 1]];
      rows.forEach(([y, s], r) => {
        for (let k = 0; k < 6; k++) {
          const w = Math.round((26 + hash2(k, r, 31) * 26) * s);
          const c = cloudSprite({ x: k * 190 + r * 70 + hash2(k, r, 32) * 40, y, w, h: Math.round(w * 0.34), blobs: 4 + (k % 3), seed: 300 + r * 10 + k });
          c.speed = wind.drift * (0.7 + s * 0.4);
          out.push(c);
        }
      });
      return out;
    }
    case "foehn": {
      // lenticulars over the Alps, standing still in the wave of the wind; a long flat one higher up
      const lens = tones(["#b7a9a2", "#d3c6bc", "#eee3d4", "#f9f0e2", "#fffaf0"]);
      const list = [
        { x: 640, y: 204, w: 120, h: 6, blobs: 7, seed: 401, kind: "flat" },
        { x: 820, y: 197, w: 150, h: 7, blobs: 8, seed: 402, kind: "flat" },
        { x: 900, y: 184, w: 90, h: 5, blobs: 6, seed: 403, kind: "flat" },
        { x: 120, y: 132, w: 200, h: 7, blobs: 9, seed: 404, kind: "flat" },
      ];
      return list.map((c, i) => {
        const s = cloudSprite(c, lens);
        s.speed = i === 3 ? -0.08 : 0.01;
        return s;
      });
    }
    case "rain": {
      // ragged scud under the grey deck, drifting left on the west wind: torn, darker below, thinning at its ends
      const out = [];
      for (let k = 0; k < 6; k++) {
        const s = scud(k * 190 + hash2(k, 5, 41) * 80, 120 + (k % 3) * 30 + Math.round(hash2(k, 6, 42) * 14), 150 + Math.round(hash2(k, 7, 43) * 110), 16 + (k % 2) * 6, 500 + k);
        s.speed = wind.drift * (0.8 + (k % 3) * 0.2);
        out.push(s);
      }
      return out;
    }
    case "storm": {
      // the anvil: a cumulonimbus towering over the Oberland, slate below, lit warm on its top by the low sun
      const cb = tones(["#2c3646", "#3e4a5e", "#56627a", "#8790a3", "#e6d6bc"]);
      const tower = cloudSprite({ x: 690, y: 112, w: 210, h: 124, blobs: 9, seed: 611, kind: "tower" }, cb);
      const anvil = cloudSprite({ x: 560, y: 70, w: 450, h: 26, blobs: 13, seed: 612, kind: "flat" }, cb);
      const heap = cloudSprite({ x: 380, y: 214, w: 60, h: 18, blobs: 5, seed: 613 }, tones(["#7b8597", "#9aa3b3", "#c4cad4", "#e6e8ec", "#fbf7ef"]));
      anvil.speed = 0.06;
      tower.speed = 0.04;
      heap.speed = -0.3;
      return [anvil, tower, heap];
    }
    default:
      return [];
  }
}

/** A torn rag of scud: noise in a long lens, in four greys, darker on its underside, dithered at its edges. */
function scud(x, y, w, h, seed) {
  const L = new Layer(w, h);
  const tones = ["#646c77", "#6f7883", "#7c8590", "#89919b"].map(C);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const ex = (i + 0.5 - w / 2) / (w / 2);
      const ey = (j + 0.5 - h * 0.55) / (h * 0.5);
      const lens = 1 - ex * ex - ey * ey * (ey > 0 ? 2.2 : 1);
      const n = tnoise2(i / 22, j / 4.5, seed) * 0.7 + tnoise2(i / 7, j / 2.2, seed + 9) * 0.3;
      const v = lens * 0.9 + n - 0.78 + (bayer(i, j) - 0.5) * 0.18;
      if (v <= 0) continue;
      const below = j / h;
      const k = Math.max(0, Math.min(3, Math.round(3 - below * 2.6 + (n - 0.5) * 1.6 + (bayer(i, j) - 0.5) * 0.6)));
      L.d[j * w + i] = tones[k];
    }
  }
  return { L, x: Math.round(x), y: Math.round(y), speed: 0, kind: "scud" };
}

// ── The land, re-resolved for a weather

/**
 * The grade a weather lays on every pixel of the land: grade(c, i) gives pixel i's colour c (as painted) as the
 * weather shows it, from the land's planes at i. Also used for the sprites cut out of the land (the tower's top, the
 * flag) and, at the chestnut's place, for its crown.
 */
export function grader(world, key, fogA = null) {
  const { land } = world;
  const g = land.g;
  const { depth, flags, shadow, noise, foot, hit } = g;
  const p = PARAMS[key] || null;
  if (!p) return null;
  const sr = S.shadow & 255;
  const sg = (S.shadow >>> 8) & 255;
  const sb = (S.shadow >>> 16) & 255;
  const hz = [S.haze & 255, (S.haze >>> 8) & 255, (S.haze >>> 16) & 255];
  const kShadow = S.snow ? 0.34 : 0.36;
  const soft = world.softShadow || null; // the chestnut's shadow's lighter edge (scene/chestnut.js)
  const far = p.far ?? null;
  const fr = far ? [far & 255, (far >>> 8) & 255, (far >>> 16) & 255] : null;
  const sheen = p.sheen ?? RAIN_GREY;
  const sh = [sheen & 255, (sheen >>> 8) & 255, (sheen >>> 16) & 255];
  const tint = p.tint || null;
  return (c, i, D = depth[i], fl = flags[i], shd = shadow[i], y = (i / W) | 0, ft = foot[i], ht = hit[i]) => {
    let r = c & 255;
    let gg = (c >>> 8) & 255;
    let b = (c >>> 16) & 255;
    const x = i - y * W;
    // the cast shadows, lifted under a grey sky (the shadow was a mix towards the season's shade: undone)
    if (p.unshadow && shd === SHADE.CAST) {
      const k = soft && soft[i] ? 0.209 : kShadow;
      const r0 = (r - k * sr) / (1 - k);
      const g0 = (gg - k * sg) / (1 - k);
      const b0 = (b - k * sb) / (1 - k);
      r += (r0 - r) * p.unshadow;
      gg += (g0 - gg) * p.unshadow;
      b += (b0 - b) * p.unshadow;
    }
    // far away: the haze undone, so the Alps and the hills stand crisp (the Bise, the Föhn)
    if (p.stretch && D > 900) {
      const f = 1 + p.stretch * clamp01((D - 900) / 14000) * (D > 20000 && y < 251 ? 1 : 0.5); // the Alps most
      r = hz[0] + (r - hz[0]) * f;
      gg = hz[1] + (gg - hz[1]) * f;
      b = hz[2] + (b - hz[2]) * f;
    }
    // the light under a grey sky: flatter, a little paler in colour
    if (p.flat || p.desat) {
      const l = 0.3 * r + 0.59 * gg + 0.11 * b;
      const d = 1 - (p.desat || 0);
      r = l + (r - l) * d;
      gg = l + (gg - l) * d;
      b = l + (b - l) * d;
      if (p.flat) {
        const m = p.mid ?? 140;
        const f = 1 - p.flat;
        r = m + (r - m) * f;
        gg = m + (gg - m) * f;
        b = m + (b - m) * f;
      }
    }
    if (p.sat) {
      const l = 0.3 * r + 0.59 * gg + 0.11 * b;
      r = l + (r - l) * (1 + p.sat);
      gg = l + (gg - l) * (1 + p.sat);
      b = l + (b - l) * (1 + p.sat);
    }
    if (tint) {
      r *= tint[0];
      gg *= tint[1];
      b *= tint[2];
    }
    // wet: roofs, roads and tracks darker, their upper edge catching the sky; the meadows a little deeper
    if (p.wet) {
      if (fl & FLAG.WET) {
        const k = 1 - 0.22 * p.wet;
        r *= k;
        gg *= k;
        b *= k;
        if (y > 0 && !(flags[i - W] & FLAG.WET)) {
          const s = 0.38 * p.wet;
          r += (sh[0] - r) * s;
          gg += (sh[1] - gg) * s;
          b += (sh[2] - b) * s;
        }
        if (p.puddles && fl & FLAG.PUDDLE && noise[i] < 90) {
          // a puddle in the ruts, mirroring the grey sky
          r += (sh[0] + 22 - r) * 0.7;
          gg += (sh[1] + 22 - gg) * 0.7;
          b += (sh[2] + 24 - b) * 0.7;
        }
      } else if (p.wet > 0.7 && fl & FLAG.UP && D < 1500) {
        r *= 0.93;
        gg *= 0.96;
        b *= 0.92;
      }
    }
    // the fog in the fields: thick at the pitch's level, thin where we look down through it near the drone, gone a
    // few metres up, so the roofs, the trees and the church tower stand out of it, and the Rain's top above it
    if (p.fog && D > 0 && D < 4000 && ht !== HIT.ALPS) {
      const v = vpOf(D);
      const e = (K - (ft + 0.5 - HY) * v) / (G * EX); // the ground's height above the plain, where it stands
      const up = ((ft - y) * v) / (G * HG); // and the pixel's above the ground
      const z = e + up;
      const a = (1 - Math.exp(-(9 * Math.sqrt(1 + (D / 112) ** 2)) / 44)) * clamp01((9.5 - z) / 6);
      const q = Math.floor(a * 4 + bayer(x, y) - 0.25) / 4;
      if (q > 0) {
        const k = Math.min(0.92, q * 0.92);
        const fw = FOG;
        r += ((fw & 255) - r) * k;
        gg += (((fw >>> 8) & 255) - gg) * k;
        b += (((fw >>> 16) & 255) - b) * k;
        if (fogA) fogA[i] = Math.round(k * 255);
      }
    }
    // the far land: into the lid of fog, the rain, the falling snow; the Alps first
    if (fr && D > 1200) {
      let k = p.farK(D, y, x);
      if (k > 0) {
        k = Math.floor(k * 6 + bayer(x, y) - 0.5 + 0.5) / 6;
        if (k > 0) {
          k = Math.min(1, k);
          r += (fr[0] - r) * k;
          gg += (fr[1] - gg) * k;
          b += (fr[2] - b) * k;
        }
      }
    }
    if (p.haze && D > 0) {
      const k = p.haze(D);
      if (k > 0.01) {
        r += (p.hazeC[0] - r) * k;
        gg += (p.hazeC[1] - gg) * k;
        b += (p.hazeC[2] - b) * k;
      }
    }
    r = r < 0 ? 0 : r > 255 ? 255 : r;
    gg = gg < 0 ? 0 : gg > 255 ? 255 : gg;
    b = b < 0 ? 0 : b > 255 ? 255 : b;
    return ((255 << 24) | ((b + 0.5) << 16) | ((gg + 0.5) << 8) | (r + 0.5)) >>> 0;
  };
}

const rgb = (c) => [c & 255, (c >>> 8) & 255, (c >>> 16) & 255];
/** How much of the far land the lid, the rain or the snow takes: the Alps (above the far horizon) all of it. */
const farFade = (span, most) => (D, y) => (y < 251 && D > 20000 ? 1 : most * smooth(1200, 1200 + span, D));

const PARAMS = {
  clear: null,
  fog: { fog: true },
  bise: { stretch: 0.8, sat: 0.06, tint: [0.99, 1, 1.02] },
  foehn: { stretch: 1.3, sat: 0.12, tint: [1.05, 1.0, 0.93] },
  after: { wet: 0.45, stretch: 0.45, sat: 0.08, sheen: C("#c4d6e6") },
  hochnebel: {
    unshadow: 0.85,
    flat: 0.3,
    desat: 0.38,
    mid: 150,
    tint: [0.97, 0.99, 1.02],
    far: LID,
    farK: farFade(9000, 0.97),
    haze: (D) => 0.42 * smooth(250, 3200, D),
    hazeC: rgb(LID),
  },
  rain: {
    unshadow: 0.9,
    flat: 0.24,
    desat: 0.3,
    mid: 128,
    tint: [0.94, 0.97, 1.02],
    wet: 1,
    puddles: true,
    far: RAIN_GREY,
    farK: farFade(6000, 0.95),
    haze: (D) => 0.5 * smooth(220, 2600, D),
    hazeC: rgb(RAIN_GREY),
  },
  snow: {
    unshadow: 0.85,
    flat: 0.2,
    desat: 0.25,
    mid: 170,
    tint: [0.98, 0.99, 1.03],
    far: SNOW_SKY,
    farK: farFade(5000, 0.97),
    haze: (D) => 0.55 * smooth(200, 2300, D),
    hazeC: rgb(SNOW_SKY),
    sheen: C("#e8edf3"),
  },
  storm: {
    far: STORM,
    farK: (D, y, x) => (D > 4000 ? smooth(520, 760, x) * (y < 251 ? 0.62 : 0.42) : 0),
    sat: 0.06,
  },
};

/**
 * The land as the weather shows it: a new W × H buffer, graded from the land as painted (`from`, which the tractor's
 * work may have changed), and the fog's strength per pixel where there is fog (for its wisps).
 */
export function gradeLand(world, key, from = world.land.d) {
  const out = new Uint32Array(from.length);
  const p = PARAMS[key];
  const fogA = p && p.fog ? new Uint8Array(from.length) : null;
  const g = grader(world, key, fogA);
  if (!g) {
    out.set(from);
    return { land: out, grade: null, fogA: null };
  }
  const { depth, flags, shadow, foot, hit } = world.land.g;
  for (let i = 0, y = 0, x = 0; i < from.length; i++) {
    const c = from[i];
    if (c >>> 24) out[i] = g(c, i, depth[i], flags[i], shadow[i], y, foot[i], hit[i]);
    if (++x === W) {
      x = 0;
      y++;
    }
  }
  return { land: out, grade: grader(world, key), fogA };
}

/**
 * The weather's light and air for what moves (the people, the cars, the birds, the smoke, what falls from the tree):
 * the grey day's flat, paler light, the haze of the rain or the lid by the thing's own distance d, and the fog of the
 * pixel it is drawn over. (colour, pixel, distance) → colour; null for a clear day.
 */
export function airFor(key, fogA = null) {
  const p = PARAMS[key];
  if (!p) return null;
  const light = p.flat || p.desat || p.sat || p.tint || p.haze;
  const memo = new Map();
  const fw = [FOG & 255, (FOG >>> 8) & 255, (FOG >>> 16) & 255];
  const lit = (c, d) => {
    let r = c & 255;
    let g = (c >>> 8) & 255;
    let b = (c >>> 16) & 255;
    if (p.flat || p.desat) {
      const l = 0.3 * r + 0.59 * g + 0.11 * b;
      const k = 1 - (p.desat || 0);
      r = l + (r - l) * k;
      g = l + (g - l) * k;
      b = l + (b - l) * k;
      if (p.flat) {
        const m = p.mid ?? 140;
        const f = 1 - p.flat;
        r = m + (r - m) * f;
        g = m + (g - m) * f;
        b = m + (b - m) * f;
      }
    }
    if (p.sat) {
      const l = 0.3 * r + 0.59 * g + 0.11 * b;
      r = l + (r - l) * (1 + p.sat);
      g = l + (g - l) * (1 + p.sat);
      b = l + (b - l) * (1 + p.sat);
    }
    if (p.tint) {
      r *= p.tint[0];
      g *= p.tint[1];
      b *= p.tint[2];
    }
    if (p.haze && d > 0) {
      const k = p.haze(d);
      r += (p.hazeC[0] - r) * k;
      g += (p.hazeC[1] - g) * k;
      b += (p.hazeC[2] - b) * k;
    }
    const q = (v) => (v < 0 ? 0 : v > 255 ? 255 : (v + 0.5) | 0);
    return ((255 << 24) | (q(b) << 16) | (q(g) << 8) | q(r)) >>> 0;
  };
  return (c, i, d = 0) => {
    if (light) {
      const k = c + Math.min(255, d >> 6) * 4294967296;
      let v = memo.get(k);
      if (v === undefined) {
        v = lit(c, d);
        if (memo.size > 4096) memo.clear();
        memo.set(k, v);
      }
      c = v;
    }
    if (fogA && fogA[i]) {
      const k = fogA[i] / 255;
      c = ((255 << 24) | ((((c >>> 16) & 255) + (fw[2] - ((c >>> 16) & 255)) * k) << 16) | ((((c >>> 8) & 255) + (fw[1] - ((c >>> 8) & 255)) * k) << 8) | ((c & 255) + (fw[0] - (c & 255)) * k)) >>> 0;
    }
    return c;
  };
}

// ── What moves: passes for the stage

/**
 * The shadows of clouds out of sight overhead, drifting over the fields with the wind: soft-edged blots on the map,
 * worked out per pixel from its distance and column, so they lie on the ground as it runs away from the drone and
 * climb the Rain. Only where no cast shadow already lies.
 */
export function cloudShadows(stage, world, wind) {
  const { depth, shadow, noise } = world.land.g;
  const F = stage.F;
  const sr = S.shadow & 255;
  const sg = (S.shadow >>> 8) & 255;
  const sb = (S.shadow >>> 16) & 255;
  const k = S.snow ? 0.2 : 0.3;
  // the blots: across (P, packed metres) and ahead (w, view metres), their radii; the first lies over the fields
  // under the words, as the concept has it
  const blots = [
    { P: -260, w: 255, rp: 150, rw: 38 },
    { P: 120, w: 340, rp: 110, rw: 46 },
    { P: 420, w: 520, rp: 170, rw: 80 },
    { P: -150, w: 820, rp: 210, rw: 120 },
    { P: 300, w: 1150, rp: 260, rw: 160 },
  ];
  const speed = wind.drift * 6; // metres a second across the view
  return (t, r) => {
    for (const b of blots) {
      const P = wrap(b.P + speed * t, -760, 760);
      // the blot's rows: from its far edge to its near edge on the level, and up the Rain's slope behind
      const yFar = Math.floor(HY + K / vp(b.w + b.rw)) - (b.w + b.rw > 650 ? 70 : 2);
      const yNear = Math.ceil(HY + K / vp(Math.max(200, b.w - b.rw))) + 1;
      const y0 = Math.max(r.y0, 0, yFar);
      const y1 = Math.min(r.y1, H, yNear);
      for (let y = y0; y < y1; y++) {
        const row = y * W;
        const v = HY + K / (y + 0.5 - HY); // rough: the level's vp at this row, for the columns
        const span = ((b.rp * 1.15 * G) / Math.max(150, v)) | 0;
        const cx = VPX + (P * G) / Math.max(150, v);
        const xa = Math.max(r.x0, Math.floor(cx - span - 40));
        const xb = Math.min(r.x1, Math.ceil(cx + span + 40));
        for (let x = xa; x < xb; x++) {
          const i = row + x;
          const D = depth[i];
          if (D === 0 || D > 3800 || shadow[i]) continue;
          const dw = (D - b.w) / b.rw;
          if (dw > 1 || dw < -1) continue;
          const dp = ((x + 0.5 - VPX) * vpOf(D)) / G - P;
          const q = (dp / b.rp) ** 2 + dw * dw + (noise[i] / 255 - 0.5) * 0.3;
          if (q >= 1) continue;
          const c = F[F0 + i];
          const kk = q > 0.82 ? k * 0.5 : k;
          const rr = c & 255;
          const gg = (c >>> 8) & 255;
          const bb = (c >>> 16) & 255;
          F[F0 + i] = ((255 << 24) | ((bb + (sb - bb) * kk) << 16) | ((gg + (sg - gg) * kk) << 8) | (rr + (sr - rr) * kk)) >>> 0;
        }
      }
    }
  };
}

const wrap = (v, a, b) => a + ((((v - a) % (b - a)) + (b - a)) % (b - a));

/**
 * The fog's wisps: slow banks of brighter mist drifting through the fog, where it is thick enough to carry them.
 * A seamless band of noise, read at a moving offset.
 */
export function fogWisps(stage, fogA, tone = null) {
  const P = 512;
  const mask = new Uint8Array(P * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < P; x++) {
      const a = tnoise2(x / 46, y / 2.4, 131);
      const b = tnoise2((x - P) / 46, y / 2.4, 131);
      const n = a * (1 - x / P) + b * (x / P);
      mask[y * P + x] = n > 0.64 ? 2 : n > 0.56 ? 1 : 0;
    }
  }
  const list = [];
  for (let i = 0; i < fogA.length; i++) if (fogA[i] > 70) list.push(i);
  const idx = Int32Array.from(list);
  const F = stage.F;
  const fw = FOG;
  // at night the mist takes the light where it drifts: moonlight, or a lamp's (tone(i): its colour at pixel i), worked
  // out where a wisp first passes
  const tones = tone ? new Uint32Array(idx.length) : null;
  return (t, r) => {
    const shift = Math.floor(t * 1.4);
    for (let n = 0; n < idx.length; n++) {
      const i = idx[n];
      const y = (i / W) | 0;
      if (y < r.y0 || y >= r.y1) continue;
      const x = i - y * W;
      if (x < r.x0 || x >= r.x1) continue;
      const m = mask[y * P + ((x - shift) & (P - 1))];
      if (!m || (m === 1 && bayer(x, y) < 0.5)) continue;
      F[F0 + i] = mix(F[F0 + i], tones ? tones[n] || (tones[n] = tone(i)) : fw, 0.55);
    }
  };
}

/**
 * Rain or snow, falling in three depth bands: each band hidden behind whatever stands nearer than it, so the far
 * curtains fall behind the village and the near ones in front of everything. Rain falls in streaks slanted by the
 * wind, in curtains that travel with it; snow drifts down in flakes. At night (`halo`: the lights' glow, scene/night.js)
 * the drops and the flakes are dark against the sky and catch the light where they fall past a lamp.
 */
export function precipitation(stage, world, kind, wind, halo = null) {
  const { depth } = world.land.g;
  const F = stage.F;
  const rain = kind === "rain";
  const night = !!halo;
  const bands = night
    ? rain
      ? [
          { d: 2600, n: 1300, vy: 150, len: 2, c: C("#3c4558"), skip: 2, curtain: 0.38 },
          { d: 900, n: 1000, vy: 210, len: 3, c: C("#4a5468"), skip: 1, curtain: 0.32 },
          { d: 260, n: 620, vy: 300, len: 5, c: C("#5c677d"), skip: 0, curtain: 0.22 },
        ]
      : [
          { d: 2400, n: 1500, vy: 7, size: 1, c: C("#7d8399"), sway: 0.6 },
          { d: 800, n: 900, vy: 12, size: 1, c: C("#9aa0b5"), sway: 1 },
          { d: 240, n: 380, vy: 21, size: 2, c: C("#b5bacb"), sway: 1.6 },
        ]
    : rain
    ? [
        { d: 2600, n: 1300, vy: 150, len: 2, c: C("#a3acb7"), skip: 2, curtain: 0.38 },
        { d: 900, n: 1000, vy: 210, len: 3, c: C("#b3bbc5"), skip: 1, curtain: 0.32 },
        { d: 260, n: 620, vy: 300, len: 5, c: C("#c9d0d8"), skip: 0, curtain: 0.22 },
      ]
    : [
        { d: 2400, n: 1500, vy: 7, size: 1, c: C("#e6ebf1"), sway: 0.6 },
        { d: 800, n: 900, vy: 12, size: 1, c: C("#f1f4f8"), sway: 1 },
        { d: 240, n: 380, vy: 21, size: 2, c: C("#fbfcfe"), sway: 1.6 },
      ];
  const slant = rain ? Math.max(-0.5, Math.min(0.5, wind.drift * 0.12)) : 0;
  const HS = H + ABOVE;
  const seeds = bands.map((b, k) => {
    const s = new Float32Array(b.n * 3);
    for (let j = 0; j < b.n; j++) {
      s[j * 3] = hash2(j, k, 701);
      s[j * 3 + 1] = hash2(j, k, 702);
      s[j * 3 + 2] = hash2(j, k, 703);
    }
    return s;
  });
  return (t, r) => {
    bands.forEach((b, k) => {
      const s = seeds[k];
      const vx = rain ? b.vy * slant : wind.drift * (4 + k * 3);
      for (let j = 0; j < b.n; j++) {
        const v = 0.8 + s[j * 3 + 2] * 0.4;
        let x = (s[j * 3] * W + vx * t * v) % W;
        if (x < 0) x += W;
        let y = ((s[j * 3 + 1] * HS + b.vy * v * t) % HS) - ABOVE;
        if (!rain) x += Math.sin(t * 1.3 + j) * b.sway * 2;
        x |= 0;
        y |= 0;
        if (rain && noise1((x - wind.drift * 22 * t) / 140 + k * 3.7, 760 + k) < b.curtain) continue; // between curtains
        const len = rain ? b.len : b.size;
        for (let q = 0; q < len; q++) {
          const X = rain ? x + Math.round(q * slant) : x + (q & 1);
          const Y = rain ? y + q : y + (q >> 1);
          if (X < r.x0 || X >= r.x1 || Y < r.y0 || Y >= r.y1) continue;
          if (rain && b.skip && (q + j) % (b.skip + 1)) continue;
          if (Y >= 0) {
            const D = depth[Y * W + X];
            if (D !== 0 && D < b.d) continue;
          }
          F[F0 + Y * W + X] = night && Y >= 0 && halo[Y * W + X] ? lit(b.c, halo[Y * W + X]) : b.c;
        }
        if (!rain && b.size === 2) {
          // the near flakes: two pixels across, two down
          for (const [dx, dy] of [[1, 0], [0, 1], [1, 1]]) {
            const X = x + dx;
            const Y = y + dy;
            if (X < r.x0 || X >= r.x1 || Y < r.y0 || Y >= r.y1) continue;
            if (Y >= 0) {
              const D = depth[Y * W + X];
              if (D !== 0 && D < b.d) continue;
            }
            const c = dy && dx ? (night ? C("#a3a9bd") : C("#dfe5ee")) : b.c;
            F[F0 + Y * W + X] = night && Y >= 0 && halo[Y * W + X] ? lit(c, halo[Y * W + X]) : c;
          }
        }
      }
    });
  };
}

/** A drop or a flake passing a lamp: lit by its glow, the more the nearer the lamp (glow h, packed as a colour). */
const lit = (c, h) => {
  const q = (v) => (v > 255 ? 255 : v | 0);
  return ((255 << 24) | (q(((c >>> 16) & 255) + ((h >>> 16) & 255) * 1.6) << 16) | (q(((c >>> 8) & 255) + ((h >>> 8) & 255) * 1.6) << 8) | q((c & 255) + (h & 255) * 1.6)) >>> 0;
};

/** Rings on the puddles: a pixel here and there flicking pale as a drop falls in. */
export function puddleRings(stage, world, ring = C("#dde3ea")) {
  const { flags, noise } = world.land.g;
  const list = [];
  for (let i = 0; i < flags.length; i++) if (flags[i] & FLAG.PUDDLE && noise[i] < 90) list.push(i);
  const F = stage.F;
  return (t, r) => {
    if (!list.length) return;
    const f = Math.floor(t * 15);
    for (let k = 0; k < 14; k++) {
      const i = list[Math.floor(hash2(f, k, 777) * list.length)];
      const y = (i / W) | 0;
      const x = i - y * W;
      if (x < r.x0 || x >= r.x1 || y < r.y0 || y >= r.y1) continue;
      F[F0 + i] = ring;
    }
  };
}

/**
 * Snow settling: pixel by pixel, each when the snow's depth passes its own noise threshold, on whatever faces the
 * sky (roofs, roads, the fields' crops, the trees' tops) but never on the hedges, the tracks' edges and the eaves,
 * so the parcels and the streets still show; the pitch's trodden lines go last. `amount(t)` runs from 0 to 1. At night
 * `paint(c, i)` puts the snow's colour in the night's light at pixel i.
 */
export function snowSettling(stage, world, landNow, amount, paint = null) {
  const { d } = world.land;
  const { flags, noise, hit } = world.land.g;
  const lineC = C("#6f7c9a");
  const buckets = Array.from({ length: 256 }, () => []);
  for (let i = W; i < d.length; i++) {
    const c = d[i];
    if (!(c >>> 24)) continue;
    const fl = flags[i];
    if (fl & FLAG.EDGE) continue;
    const top = fl & FLAG.LEAF && !(flags[i - W] & FLAG.LEAF); // the top of a crown
    if (!(fl & FLAG.UP) && !top) continue;
    const r = c & 255;
    const g = (c >>> 8) & 255;
    const b = (c >>> 16) & 255;
    if (r > 205 && g > 210 && b > 215) continue; // white already
    let th = noise[i];
    if (hit[i] === HIT.PITCH && c === lineC) th = 215 + (th >> 3);
    else if (fl & FLAG.WET && !(fl & FLAG.PUDDLE) && hit[i] === HIT.NONE) th = 120 + (th >> 1); // the cleared roads later
    buckets[th].push(i);
  }
  const order = [];
  const start = new Int32Array(257);
  buckets.forEach((list, k) => {
    start[k] = order.length;
    for (const i of list) order.push(i);
  });
  start[256] = order.length;
  const snow = [C("#a9b6ca"), C("#c9d3e2"), C("#e3e9f1"), C("#f4f6f9")];
  let done = 0;
  return (t) => {
    const T = Math.min(256, Math.floor(amount(t) * 256));
    if (start[T] <= done) return;
    for (let n = done; n < start[T]; n++) {
      const i = order[n];
      const c = d[i];
      const l = 0.3 * (c & 255) + 0.59 * ((c >>> 8) & 255) + 0.11 * ((c >>> 16) & 255);
      const k = l < 70 ? 1 : l < 130 ? 2 : 3;
      const c2 = snow[Math.max(1, k - (noise[i] & 1))];
      landNow[i] = paint ? paint(c2, i) : c2;
      stage.landAt(i);
    }
    done = start[T];
  };
}

/**
 * Lightning over the Oberland: now and then (never more often than every three seconds) a bolt from the anvil's base
 * down to the Alps, held two frames with a second flicker, the sky behind lit for a frame. `from` is when the storm
 * began; `end` when it stops striking. At night the flash lights the whole picture for a frame.
 */
export function lightning(stage, from, end, night = false) {
  const F = stage.F;
  const bolt = C("#fff8e2");
  const glow = C("#c9d2ff");
  const strikes = [];
  for (let t = 3.2, k = 0; t < end - from; k++) {
    strikes.push({ t, x: 690 + Math.round(hash2(k, 1, 881) * 260), seed: k });
    t += 3.4 + hash2(k, 2, 882) * 4.2;
  }
  const path = (s) => {
    const pts = [];
    let x = s.x;
    for (let y = 214; y <= 248; y++) {
      if (y % 3 === 0) x += Math.round((hash2(s.seed, y, 883) - 0.5) * 4);
      pts.push([x, y]);
    }
    const fork = [];
    let fx = pts[10][0];
    for (let y = 224; y < 238; y++) {
      fx += hash2(s.seed, y, 884) > 0.4 ? 1 : 0;
      fork.push([fx, y]);
    }
    return [...pts, ...fork];
  };
  return (t, r) => {
    const tt = t - from;
    for (const s of strikes) {
      const a = tt - s.t;
      const on = (a >= 0 && a < 0.14) || (a >= 0.27 && a < 0.34);
      if (!on) continue;
      if (a < 0.07) {
        // the flash: the sky, for one frame, a step brighter (at night all of the picture, and more)
        for (let y = Math.max(r.y0, night ? -ABOVE : 0); y < Math.min(r.y1, night ? H : 252); y++) {
          for (let x = r.x0; x < r.x1; x++) {
            const i = F0 + y * W + x;
            F[i] = mix(F[i], C("#e8ecff"), night ? (y < 252 ? 0.34 : 0.2) : 0.14);
          }
        }
      }
      for (const [x, y] of path(s)) {
        if (x < r.x0 || x >= r.x1 || y < r.y0 || y >= r.y1) continue;
        F[F0 + y * W + x] = bolt;
        if (x + 1 < r.x1) F[F0 + y * W + x + 1] = mix(F[F0 + y * W + x + 1], glow, 0.6);
      }
    }
  };
}

/** A grey shaft of rain under the anvil, far off over the Oberland: dithered streaks sliding down. */
export function rainShaft(stage, world, c = C("#56627a")) {
  const F = stage.F;
  const { depth } = world.land.g;
  return (t, r) => {
    const s = Math.floor(t * 30);
    for (let y = Math.max(r.y0, 214); y < Math.min(r.y1, 256); y++) {
      for (let x = Math.max(r.x0, 760); x < Math.min(r.x1, 920); x++) {
        const D = y >= 0 ? depth[y * W + x] : 0;
        if (D !== 0 && D < 8000) continue;
        const edge = Math.min(x - 760, 920 - x) / 30;
        if ((x + ((y - s) >> 1)) % 3 !== 0 || bayer(x, y - s) > Math.min(0.7, edge) * (1 - (y - 214) / 60)) continue;
        F[F0 + y * W + x] = mix(F[F0 + y * W + x], c, 0.55);
      }
    }
  };
}

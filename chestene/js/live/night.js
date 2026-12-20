import { hex, mix } from "../scene/color.js";
import { Layer } from "../scene/layer.js";
import { bayer, hash2, tnoise2 } from "../scene/noise.js";
import { W } from "../scene/geometry.js";
import { nightPost, nightSkyLayer } from "../scene/night.js";
import { F0 } from "../stage.js";

// The night on the page: the scene/night.js lights and grade, and what the stage adds each frame after dark. The
// weather goes on at night, so each weather has its night sky (the clear ones starry, with the moon; the lid of fog lit
// dull amber from below by the village; the rain and the snow low and dark), its clouds in moonlight, and the air its
// lights glow in (faint on a clear night, wide in the fog). The moon stands wherever main.js finds a clear patch of
// sky for the screen (clear of the bar and the words), to the right where it can, as a moon of the evening would be:
// a waxing gibbous, lit from the right, with a halo, silvering the clouds near it.

/** Which weathers show the stars and the moon. */
export const starry = (key) => ["clear", "fog", "bise", "foehn", "after"].includes(key);

/** How much the air shows the lights' glow, by weather; and how far it veils the lights far off. */
const HALO = { clear: 0.3, bise: 0.2, foehn: 0.22, after: 0.45, fog: 0.6, hochnebel: 0.55, rain: 0.7, storm: 0.5, snow: 0.8 };
const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const VEIL = {
  hochnebel: (D) => 0.15 * smooth(1500, 6000, D),
  rain: (D) => 0.55 * smooth(500, 3000, D),
  storm: (D) => 0.25 * smooth(800, 4000, D),
  snow: (D) => 0.6 * smooth(400, 2600, D),
};

/** Under a lid of cloud there is no moon: only the village's and the towns' light, greyer and warmer. */
const SKYLIGHT = {
  hochnebel: { moon: 0.35, amb: [1.06, 0.98, 0.8] },
  rain: { moon: 0.2, amb: [0.92, 0.92, 0.88] },
  snow: { moon: 0.55, amb: [1.06, 0.97, 0.88] },
  storm: { moon: 0.6, amb: [0.95, 0.95, 1] },
};
const WET = { rain: 1, after: 0.45 };

/** The options of the night grade for a weather (fogA: the ground fog's strength per pixel, where there is fog). */
export function nightOpts(key, fogA = null) {
  return { halo: HALO[key] ?? 0.3, fogA, veil: VEIL[key] || null, wet: WET[key] || 0, ...(SKYLIGHT[key] || {}) };
}

/** The night's light and air for what moves: the day's (weather) air, then moonlight and whatever light falls there. */
export function nightAir(world, night, key, fogA, dayAir) {
  const post = nightPost(world, night, nightOpts(key, fogA));
  return (c, i, d = 0) => post(dayAir ? dayAir(c, i, d) : c, i, d, 0, 0, 0, 0, -2);
}

// ── Skies

/** The night sky a weather shows: a W × H buffer. */
export function nightSkyFor(world, night, key) {
  const season = night.season;
  switch (key) {
    case "clear":
    case "fog":
      return night.sky;
    case "bise":
      // crisp: deeper overhead, the horizon clean
      return nightSkyLayer(season, ["#070b22", "#0c1330", "#141e48", "#1f2a58", "#323a68"], "#40406a", 0.2).d;
    case "foehn":
      // the Föhn's clear warm air: the Alps sharp under a sky a touch warmer at the horizon
      return nightSkyLayer(season, ["#0a1030", "#111a3e", "#1c2752", "#2c3460", "#4a4268"], "#6a4e66", 0.38).d;
    case "after":
      return nightSkyLayer(season, ["#0c1330", "#131c3e", "#1e2a52", "#2c3862", "#43486e"], "#4f4a6c", 0.3).d;
    case "hochnebel": {
      // the lid of fog, lit from below by the village and the towns: dull grey, warmer towards the horizon
      const L = nightSkyLayer(season, ["#1c1c24", "#23222a", "#2c2a31", "#373339", "#433c40"], "#54463f", 0.35);
      lid(L, hex("#19191f"), hex("#3b3639"));
      return L.d;
    }
    case "rain":
      return nightSkyLayer(season, ["#10131b", "#151924", "#1c212d", "#252b38", "#2e3543"], "#3a3a44", 0.25).d;
    case "snow":
      // snow cloud, low, glowing faintly violet with the village's light
      return nightSkyLayer(season, ["#1c1a28", "#23202f", "#2d2939", "#393446", "#463f52"], "#54485e", 0.3).d;
    case "storm": {
      const L = nightSkyLayer(season, ["#0b0f1c", "#101523", "#161c2c", "#1e2535", "#283040"], "#3a3644", 0.25);
      for (let y = 0; y < 320; y++) {
        for (let x = 0; x < W; x++) {
          const k = smooth(380, 860, x) * (0.62 + 0.38 * Math.max(0, 1 - y / 260));
          const s = Math.floor(k * 6 + bayer(x, y)) / 6;
          if (s > 0) L.d[y * W + x] = mix(L.d[y * W + x], hex("#06080f"), Math.min(0.85, s));
        }
      }
      return L.d;
    }
    default:
      return night.sky;
  }
}

function lid(L, lo, hi) {
  for (let y = 0; y < 300; y++) {
    for (let x = 0; x < W; x++) {
      const n = tnoise2(x / 120, y / 9, 71) - 0.5 + (bayer(x, y) - 0.5) * 0.12;
      const i = y * W + x;
      if (n > 0.2) L.d[i] = mix(L.d[i], hi, 0.4);
      else if (n < -0.22) L.d[i] = mix(L.d[i], lo, 0.45);
    }
  }
}

/**
 * The weather's clouds in moonlight: their day's shading kept, turned into the night's greys (a clear night's blue, the
 * rain's slate, the snow's violet), their bright tops catching the moon.
 */
export function nightClouds(clouds, key) {
  const [lo, hi] = {
    rain: ["#141a24", "#3a4252"],
    storm: ["#0e131e", "#3c4458"],
    hochnebel: ["#1c1c23", "#3e3b42"],
    snow: ["#1f1d2b", "#4a4558"],
  }[key] || ["#161d3c", "#6e77a0"];
  const a = hex(lo);
  const b = hex(hi);
  return clouds.map((c) => {
    const L = new Layer(c.L.w, c.L.h);
    for (let i = 0; i < c.L.d.length; i++) {
      const v = c.L.d[i];
      if (!(v >>> 24)) continue;
      const l = (0.3 * (v & 255) + 0.59 * ((v >>> 8) & 255) + 0.11 * ((v >>> 16) & 255)) / 255;
      L.d[i] = mix(a, b, Math.max(0, Math.min(1, (l - 0.35) / 0.65)) ** 1.6);
    }
    return { ...c, L };
  });
}

// ── What the stage adds each frame

/**
 * The stars and the moon, over the sky only (behind the clouds and the land). The stars twinkle a little; near the
 * moon they fade into its halo. `moon()` gives where main.js has put it ({ x, y } in world pixels, or null). Run first
 * of the passes, so what it reads in the frame is still the sky, the clouds and the land.
 */
export function skyPass(stage, world, night, moon) {
  const F = stage.F;
  const { depth } = world.land.g;
  const stars = night.stars;
  const STAR = [hex("#8e97c8"), hex("#c9cdef"), hex("#f2f0e6"), hex("#ffffff")];
  const R = 5;
  const HALO = 30;
  const halo = hex("#7c86b8");
  const lit = hex("#f3eed9");
  const sea = hex("#d2cab0");
  const dark = hex("#27305a");
  const silver = hex("#a9b1d6");
  return (t, r) => {
    const sky = stage.sky;
    const base = stage.base;
    // the sky, not a cloud and not the land (over the world's top there is only sky)
    const clear = (x, y) => y < 0 || (depth[y * W + x] === 0 && base[y * W + x] === sky[y * W + x]);
    const m = moon();
    const tick = Math.floor(t * 2);
    for (let k = 0; k < stars.length; k += 3) {
      const x = stars[k];
      const y = stars[k + 1];
      if (x < r.x0 || x >= r.x1 || y < r.y0 || y >= r.y1) continue;
      if (m) {
        const dx = x - m.x;
        const dy = y - m.y;
        if (dx * dx + dy * dy < (HALO * 0.8) ** 2) continue;
      }
      if (!clear(x, y)) continue;
      const lv = stars[k + 2];
      const tw = lv < 3 && hash2(k, tick, 61) > 0.86 ? 1 : 0;
      const i = F0 + y * W + x;
      F[i] = mix(F[i], STAR[lv - tw], lv === 1 ? 0.5 : lv === 2 ? 0.78 : 0.95);
      if (lv === 3 && !tw) {
        // the brightest: a small cross
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X = x + dx;
          const Y = y + dy;
          if (X >= r.x0 && X < r.x1 && Y >= r.y0 && Y < r.y1 && clear(X, Y)) F[F0 + Y * W + X] = mix(F[F0 + Y * W + X], STAR[1], 0.35);
        }
      }
    }
    if (!m) return;
    // the halo: dithered steps of paler sky; the clouds near it silvered
    const y0 = Math.max(r.y0, m.y - HALO);
    const y1 = Math.min(r.y1, m.y + HALO + 1);
    const x0 = Math.max(r.x0, m.x - HALO);
    const x1 = Math.min(r.x1, m.x + HALO + 1);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const dx = x + 0.5 - m.x;
        const dy = (y + 0.5 - m.y) * 1.05;
        const d = Math.sqrt(dx * dx + dy * dy) / HALO;
        if (d >= 1) continue;
        if (y >= 0 && depth[y * W + x] !== 0) continue;
        const cloud = !clear(x, y);
        const a = (1 - d) ** 2.2 * (cloud ? 0.5 : 0.34);
        const q = Math.floor(a * 10 + bayer(x, y) - 0.25) / 10;
        const i = F0 + y * W + x;
        if (q > 0) F[i] = mix(F[i], cloud ? silver : halo, q);
      }
    }
    // the moon: a waxing gibbous, lit from the right, its dark part faintly there, a few seas; hidden behind the hills
    // and the land, glowing through a cloud
    for (let y = m.y - R - 1; y <= m.y + R + 1; y++) {
      if (y < r.y0 || y >= r.y1) continue;
      for (let x = m.x - R - 1; x <= m.x + R + 1; x++) {
        if (x < r.x0 || x >= r.x1) continue;
        const dx = (x + 0.5 - m.x) / R;
        const dy = (y + 0.5 - m.y) / R;
        if (dx * dx + dy * dy > 1.02) continue;
        if (y >= 0 && depth[y * W + x] !== 0) continue;
        const i = F0 + y * W + x;
        if (!clear(x, y)) {
          F[i] = mix(F[i], silver, 0.45);
          continue;
        }
        const shade = dx < -0.45 * Math.sqrt(Math.max(0, 1 - dy * dy)); // the terminator, bulging into the dark limb
        let c = lit;
        if (hash2(Math.floor((x - m.x + 9) / 2), Math.floor((y - m.y + 9) / 2), 77) > 0.72) c = sea;
        if (dx > 0.5 && dy > 0.15) c = mix(c, sea, 0.5);
        F[i] = shade ? dark : c;
      }
    }
  };
}

/** The small lights that live: the televisions flickering, the Spycher's LED with its heartbeat, the grave lights. */
export function lightsPass(stage, night, landNow) {
  const F = stage.F;
  const tvs = night.tv || [];
  const led = night.led;
  const graves = night.graves || [];
  const bright = hex("#6dff8e");
  const flame = hex("#ffb066");
  const scale = (c, f) => {
    const q = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
    return ((255 << 24) | (q((c >>> 16) & 255) << 16) | (q((c >>> 8) & 255) << 8) | q(c & 255)) >>> 0;
  };
  const inside = (i, r) => {
    const y = Math.floor(i / W);
    const x = i - y * W;
    return x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1;
  };
  return (t, r) => {
    const tick = Math.floor(t * 4);
    tvs.forEach((px, k) => {
      const f = [0.62, 0.8, 1, 1.12, 0.9][Math.floor(hash2(k, tick, 87) * 5)];
      for (let n = 0; n < px.length; n++) {
        const i = px[n];
        if (inside(i, r)) F[F0 + i] = scale(landNow[i], f);
      }
    });
    if (led && inside(led.i, r)) {
      // on, with a short dark beat every two seconds and a flicker of work now and then
      const a = t % 2;
      const busy = hash2(Math.floor(t * 6), 3, 89) > 0.8;
      if (a < 1.8 && !busy) F[F0 + led.i] = bright;
    }
    for (let n = 0; n < graves.length; n++) {
      const i = graves[n];
      if (!inside(i, r)) continue;
      F[F0 + i] = mix(landNow[i], flame, hash2(n, Math.floor(t * 5), 91) * 0.45);
    }
  };
}

/** The almanac's lines at night: the same weather, a few degrees colder (the Föhn keeps its warmth). */
export function nightLine(season, key, line) {
  const drop = key === "foehn" ? 3 : { spring: 6, summer: 7, autumn: 6, winter: 4 }[season] ?? 5;
  return line.replace(/(−?-?\d+) °C/, (_, n) => `${String(Number(n.replace("−", "-")) - drop).replace("-", "−")} °C`);
}


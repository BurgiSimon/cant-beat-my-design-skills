import { blue, green, hex, mix, pack, red } from "./color.js";
import { Layer } from "./layer.js";
import { bayer, hash2 } from "./noise.js";
import { GROUND, H, HY, W, WATER, k } from "./geometry.js";

// The same view after dark, made from the day's layers rather than painted again: every pixel is moved into moonlight,
// a share of the windows light up, floodlights pick out St. Ursen, the Zytglogge, the towers, the Palais and the
// Landhaus, lamps glow along the quay and on the bridge, and the villages on the plain show as specks of light.
// The moon stands over the Jura east of St. Ursen's bell tower, clear of the page's top bar at every framing, and lays
// a broken streak on the river.

export const MOON = { x: 615, y: 274, r: 6 };
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
const lum = (c) => (0.3 * red(c) + 0.59 * green(c) + 0.11 * blue(c)) / 255;

/** Moonlight: dark, cool, a little blue lifted in the lights. */
export function dusk(c) {
  if (!(c >>> 24)) return c;
  const r = red(c);
  const g = green(c);
  const b = blue(c);
  const l = 0.3 * r + 0.59 * g + 0.11 * b;
  return pack(clamp(0.12 * r + 0.06 * l + 8), clamp(0.14 * g + 0.09 * l + 12), clamp(0.2 * b + 0.16 * l + 30));
}

/** Floodlight from below: warm, strongest at the foot of a wall. */
function flood(c, y) {
  const f = 0.58 + 0.42 * Math.max(0, Math.min(1, (y - 262) / 150));
  const lit = pack(clamp(red(c) * 0.98 * f + 6), clamp(green(c) * 0.86 * f + 6), clamp(blue(c) * 0.64 * f + 14));
  // stone and plaster take the light; tiled roofs and dark openings only catch its edge
  const hi = Math.max(red(c), green(c), blue(c));
  const sat = hi ? (hi - Math.min(red(c), green(c), blue(c))) / hi : 0;
  return lum(c) > 0.42 && sat < 0.45 ? lit : mix(dusk(c), lit, 0.26);
}

const SKY = ["#060b20", "#08102a", "#0b1533", "#0f1b3d", "#132147", "#182851", "#1d2e5a", "#233562", "#2a3b69", "#31416e", "#394672", "#424a73", "#4b4c70"].map(hex);
const WINDOW_LIGHT = ["#ffd27a", "#ffc562", "#f7b452", "#ffe09a", "#ffcf88"].map(hex);
const WARM = [255, 214, 150];

/** Warm lamplight added round (x0, y0), fading over `radius`; `only(x, y)`, if given, says which pixels it may reach. */
export function addGlow(L, x0, y0, radius, strength, only = null) {
  const r = Math.ceil(radius);
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const x = x0 + dx;
      const y = y0 + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const d = Math.sqrt(dx * dx + dy * dy * 1.6) / radius;
      if (d >= 1) continue;
      const i = y * W + x;
      const c = L.d[i];
      if (!(c >>> 24) || (only && !only(x, y))) continue;
      const a = (1 - d) * (1 - d) * strength + (bayer(x, y) - 0.5) * 0.06;
      if (a <= 0) continue;
      L.d[i] = pack(clamp(red(c) + WARM[0] * a * 0.75), clamp(green(c) + WARM[1] * a * 0.7), clamp(blue(c) + WARM[2] * a * 0.45));
    }
  }
}

/** The night sky: a deep gradient, stars, and the moon with a halo. Returns the layer and the stars that twinkle. */
function nightSky() {
  const L = new Layer(W, H);
  const stars = [];
  const bottom = HY + 12;
  for (let y = 0; y < bottom; y++) {
    const ty = Math.pow(y / (HY + 4), 1.6);
    for (let x = 0; x < W; x++) {
      const idx = Math.min(1, ty) * (SKY.length - 1);
      const i = Math.min(SKY.length - 2, Math.floor(idx));
      const f = idx - i;
      const edge = Math.max(0, Math.min(1, (f - 0.7) * 5 + 0.5));
      let c = bayer(x, y) < edge ? SKY[i + 1] : SKY[i];
      // the halo round the moon
      const dx = x - MOON.x;
      const dy = (y - MOON.y) * 1.1;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 60) c = mix(c, hex("#8091b8"), Math.pow(1 - d / 60, 2.4) * 0.5 + (bayer(x, y) - 0.5) * 0.04);
      L.d[y * W + x] = c;
      // stars, thinner towards the horizon and round the moon
      const h = hash2(x, y, 501);
      if (d > 26 && h > 0.9965 - (1 - ty) * 0.0045 && y < HY - 10) {
        const bright = hash2(x, y, 502);
        L.d[y * W + x] = mix(c, hex("#f4f1e4"), bright > 0.7 ? 0.95 : 0.55);
        if (bright > 0.55) stars.push({ x, y, base: L.d[y * W + x], sky: c, seed: Math.floor(bright * 9999) });
      }
    }
  }
  // the moon: a waning gibbous, lit from the right, with a few seas
  for (let y = MOON.y - MOON.r - 1; y <= MOON.y + MOON.r + 1; y++) {
    for (let x = MOON.x - MOON.r - 1; x <= MOON.x + MOON.r + 1; x++) {
      const dx = (x + 0.5 - MOON.x) / MOON.r;
      const dy = (y + 0.5 - MOON.y) / MOON.r;
      if (dx * dx + dy * dy > 1) continue;
      const shadow = (dx + 0.95) * (dx + 0.95) + dy * dy * 0.9 < 0.62;
      let c = hex("#f6efd6");
      if (hash2(Math.floor(x / 2), Math.floor(y / 2), 77) > 0.72) c = hex("#dcd3b6");
      if (dx > 0.55 || dy > 0.6) c = mix(c, hex("#cfc6a8"), 0.5);
      if (shadow) c = hex("#33406a");
      L.d[y * W + x] = c;
    }
  }
  return { L, stars };
}

/**
 * Make the night layers from the day's. `day` is what paintWorld() returns.
 */
export function nightWorld(day) {
  const { L: sky, stars } = nightSky();

  const clouds = day.clouds.map((c) => {
    const L = new Layer(c.L.w, c.L.h);
    for (let i = 0; i < c.L.d.length; i++) {
      const v = c.L.d[i];
      if (!(v >>> 24)) continue;
      // moonlit from above: the tops a little paler than the bellies
      L.d[i] = mix(v, hex("#121a36"), lum(v) > 0.9 ? 0.72 : 0.8);
    }
    return { ...c, L };
  });

  // the land in moonlight, with the floodlit landmarks
  const land = new Layer(W, H);
  const dl = day.land.d;
  const fl = day.flood.d;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const c = dl[i];
      if (!(c >>> 24)) continue;
      land.d[i] = fl[i] && fl[i] === c && y > 200 ? flood(c, y) : dusk(c);
    }
  }

  // windows: about a third of them lit, more of the shops on the ground floors
  for (const w of day.windows) {
    const h = hash2(w.x, w.y, 313);
    if (h > (w.shop ? 0.5 : 0.3)) continue;
    let light = WINDOW_LIGHT[Math.floor(hash2(w.x, w.y, 314) * WINDOW_LIGHT.length)];
    if (w.y < 372) light = mix(light, hex("#5a4a52"), 0.35); // farther off, dimmer
    for (let y = w.y; y < w.y + w.h; y++) {
      for (let x = w.x; x < w.x + w.w; x++) {
        const i = y * W + x;
        if (w.panes.includes(dl[i])) land.d[i] = y === w.y + w.h - 1 && w.h > 2 ? mix(light, hex("#b2683a"), 0.3) : light;
      }
    }
  }

  // the villages on the plain: specks of light where their roofs were
  const pl = day.plain.d;
  for (let y = HY; y < HY + 70; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const c = pl[i];
      if (!(c >>> 24) || c !== dl[i]) continue;
      const roof = red(c) > green(c) + 25 && red(c) > 120;
      const h = hash2(x, y, 909);
      if ((roof && h > 0.55) || h > 0.9975) land.d[i] = mix(WINDOW_LIGHT[Math.floor(h * 97) % 5], hex("#3a3550"), 0.25 + (1 - (y - HY) / 70) * 0.3);
    }
  }

  // the summit inn on the Weissenstein keeps a light on
  const inn = day.spots.inn;
  if (inn) {
    land.d[(inn.y - 1) * W + inn.x - 2] = WINDOW_LIGHT[0];
    land.d[(inn.y - 1) * W + inn.x + 1] = WINDOW_LIGHT[2];
  }

  // the bridge, and the lamps on the quay and the bridge
  const over = new Layer(W, H);
  for (let i = 0; i < day.over.d.length; i++) over.d[i] = dusk(day.over.d[i]);
  for (const l of day.lamps) {
    const target = l.bridge ? over : land;
    addGlow(target, l.x, l.y + (l.bridge ? 3 : 4), l.r, l.bridge ? 0.5 : 0.62, l.bridge ? null : (x, y) => y < WATER);
    target.d[l.y * W + l.x] = hex("#fff3c9");
  }

  return { sky, clouds, land, over, stars };
}

/** Twinkling stars and the blinking light on the Weissenstein's mast, drawn over the frame each tick. */
export function drawNightSky(f, t, night, mast) {
  const tick = Math.floor(t * 2);
  for (const s of night.stars) {
    const i = s.y * W + s.x;
    if (f.d[i] !== s.base) continue; // behind a cloud
    if (hash2(s.seed, tick, 61) > 0.82) f.d[i] = mix(s.base, s.sky, 0.7);
  }
  if (mast && Math.floor(t * 0.9) % 2 === 0) {
    f.d[mast.y * W + mast.x] = hex("#ff5a4a");
    f.d[mast.y * W + mast.x - 1] = mix(f.d[mast.y * W + mast.x - 1], hex("#ff5a4a"), 0.35);
    f.d[mast.y * W + mast.x + 1] = mix(f.d[mast.y * W + mast.x + 1], hex("#ff5a4a"), 0.35);
  }
}

/** The bridge lamps' reflections: short broken streaks of light on the water under each. */
export function drawLampWater(f, t, lamps) {
  for (const l of lamps) {
    if (!l.bridge) continue;
    const surface = Math.round(HY + (WATER - HY) * k(l.z));
    const deck = Math.round(HY + (GROUND - HY) * k(l.z));
    const len = Math.round((surface - deck) * 1.6 + 6);
    for (let j = 1; j < len; j++) {
      const y = surface + j;
      if (y >= H) break;
      const wob = Math.round(Math.sin(j * 1.3 + t * 3 + l.x) * (1 + j * 0.08));
      if (hash2(j, Math.floor(t * 6) + l.x, 17) < 0.35) continue;
      const x = l.x + wob;
      if (x < 0 || x >= W) continue;
      f.d[y * W + x] = mix(f.d[y * W + x], hex("#f7d58e"), 0.75 - (j / len) * 0.5);
    }
  }
}

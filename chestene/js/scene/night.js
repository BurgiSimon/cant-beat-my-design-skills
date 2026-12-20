import { hex, mix } from "./color.js";
import { FLAG, Layer } from "./layer.js";
import { HIT } from "./marks.js";
import { hash2 } from "./noise.js";
import { CHURCH, CLUBHOUSE, G, HG, PITCH, ROADS, VPX, W, along, at, pack as packU, polyLength, viewV, vp } from "./geometry.js";
import { drawSky } from "./sky.js";

// The same view after dark: not painted again, but made from what the day's painters left (the land's colours and
// its planes, the marks). The night is a grade over the day: every pixel moved into moonlight (dark and cool, the
// palest things, the snow, the white walls, the Alps, keeping the most), and on top of it the lights of the village,
// worked out once here, in the paint worker, after the day:
//
// - the windows: about two in five, warm, a few the flickering blue of a television; the clubhouse's all lit after the
//   training, the school dark;
// - street lamps along the Gäustrasse (warm white) and up the Rain's streets (the older amber ones), each a head and a
//   pool of light on the street and the walls beside it, one at the car park and one over the clubhouse's door;
// - the church floodlit from its foot, the light fading up the tower;
// - the pitch under its four floodlights: a pool of cool white light the training goes on in;
// - the barn's threshing-floor gate glowing on the crest, where one of the five keeps watch, and the Spycher's green
//   LED; red lights on a few graves in the churchyard.
//
// Three planes hold them (W × H, packed like colours): `lamp`, the light falling on a pixel (its colour, and in the
// alpha how much of the moonlight it replaces); `emit`, what shines by itself (a window, a lamp's head); `halo`, the
// glow round the bright ones, which the air carries (faint on a clear night, wide in the fog and the rain). The night
// grade (nightPost) puts them together for any weather; the clear night's land, its sky and the stars are made here
// too, so turning the page to dark has nothing left to paint.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Each season's night (its hour is the almanac's `night`, scene/season.js): the sky's bands from the zenith to the horizon, how the snow glows. */
export const NIGHTS = {
  spring: {
    sky: ["#0b112c", "#121a3a", "#1b2554", "#29335f", "#3d406a"],
    glow: "#54496a",
    snow: 0,
  },
  summer: {
    // a short night: the sky not quite black, a little twilight still in it
    sky: ["#0f1838", "#172349", "#22305e", "#33406f", "#4b4e78"],
    glow: "#5c4f70",
    snow: 0,
  },
  autumn: {
    sky: ["#0a0f2a", "#101736", "#182250", "#252e5e", "#3a3d6a"],
    glow: "#4f4566",
    snow: 0,
  },
  winter: {
    // crisp and deep: the snow glows under the moon
    sky: ["#080c24", "#0e1532", "#16204a", "#222c58", "#353a66"],
    glow: "#4a4264",
    snow: 1,
  },
};

const ramp = (stops, n = 16) => {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * (stops.length - 1);
    const k = Math.min(stops.length - 2, Math.floor(t));
    out.push(mix(hex(stops[k]), hex(stops[k + 1]), t - k));
  }
  return out;
};

/** A night sky: the season's bands (or a weather's), a faint glow of the towns low on the right, deeper behind the Alps. */
export function nightSkyLayer(season, stops = null, glow = null, strength = 0.32) {
  const N = NIGHTS[season] || NIGHTS.autumn;
  const L = new Layer(W, 720);
  drawSky(L, ramp(stops || N.sky), hex(glow || N.glow), strength);
  return L;
}

// ── The light, as the night grade takes it

export const LIGHT = {
  led: hex("#ffe2b4"), // the Gäustrasse's warm white LEDs
  amber: hex("#ffb45a"), // the Rain's older lamps
  road: hex("#ffe8c8"), // the St. Peterstrasse, the car park
  flood: hex("#eef3ff"), // the pitch's floodlights
  church: hex("#fff0d4"), // the church's
  barn: hex("#ffcf78"), // the threshing floor's gate
};
const WARM = ["#ffd27a", "#ffc864", "#f7b652", "#ffe09c", "#ffcf88", "#ffd9a0"].map(hex);
const TV = [hex("#8fb2ff"), hex("#a9c6ff"), hex("#7f9cf0")];

/**
 * The lights of a painted world (the day's land with its planes, and its marks): { lamp, emit, halo, tv, heads, led,
 * graves }. tv: the television windows' pixels with their window; heads: the lamps' heads (for the bats); led: the
 * Spycher's LED; graves: the grave lights.
 */
export function lightsOf(world) {
  const land = world.land;
  const N = land.d.length;
  const Hh = N / W;
  const { depth, foot, flags, hit, obj } = land.g;
  const marks = world.marks;
  const spots = marks.spots;
  const LA = new Float32Array(N);
  const LC = new Float32Array(N * 3);
  const HC = new Float32Array(N * 3);
  const emit = new Uint32Array(N);

  const light = (i, a, c) => {
    if (a <= 0) return;
    LA[i] += a;
    LC[i * 3] += a * (c & 255);
    LC[i * 3 + 1] += a * ((c >>> 8) & 255);
    LC[i * 3 + 2] += a * ((c >>> 16) & 255);
  };
  /** A glow round (x, y): `a` at the centre, fading over `r` pixels (a little flattened, as the air near the ground). */
  const glowAt = (x, y, r, a, c) => {
    const R = Math.ceil(r);
    for (let dy = -R; dy <= R; dy++) {
      const yy = Math.round(y) + dy;
      if (yy < 0 || yy >= Hh) continue;
      for (let dx = -R; dx <= R; dx++) {
        const xx = Math.round(x) + dx;
        if (xx < 0 || xx >= W) continue;
        const d = Math.sqrt(dx * dx + dy * dy * 1.4) / r;
        if (d >= 1) continue;
        const k = (1 - d) * (1 - d) * a;
        const i = (yy * W + xx) * 3;
        HC[i] += k * (c & 255);
        HC[i + 1] += k * ((c >>> 8) & 255);
        HC[i + 2] += k * ((c >>> 16) & 255);
      }
    }
  };
  const shine = (x, y, c, d = 0) => {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= W || y >= Hh) return false;
    const i = y * W + x;
    if (d && depth[i] !== 0 && depth[i] < d - 3) return false; // behind something nearer
    emit[i] = c;
    return true;
  };

  // ── a pool of light from a lamp at map (u, v), its head h metres up: the ground and the walls round it, by distance
  // in the view's own metres (across, packed as the picture packs it; ahead, the view's distance), less above its head
  const pool = (u, v, h, r, a, c) => {
    const dl = viewV(u, v);
    const pu = packU(u);
    const p = at(u, v);
    const s = p.s;
    const head = h * HG * s;
    const far = at(u, v + r);
    const near = at(u, Math.max(1, v - r));
    const y0 = Math.max(0, Math.floor(Math.min(far.y, p.y) - head - 2));
    const y1 = Math.min(Hh - 1, Math.ceil(Math.max(near.y, p.y) + 2));
    const half = r * s * 1.3 + 3;
    const x0 = Math.max(0, Math.floor(p.x - half));
    const x1 = Math.min(W - 1, Math.ceil(p.x + half));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * W + x;
        const D = depth[i];
        if (!D) continue;
        const dv = D - dl;
        if (dv > r || dv < -r) continue;
        const du = ((x + 0.5 - VPX) * vp(D)) / G - pu;
        const q = (du * du + dv * dv) / (r * r);
        if (q >= 1) continue;
        let k = Math.pow(1 - Math.sqrt(q), 1.5) * a;
        const up = (foot[i] - y) / (s * HG); // metres above its ground
        if (up > h + 0.5) k *= 0.2; // above the lamp: barely
        else if (flags[i] & FLAG.WALL) k *= 1.15;
        light(i, k, c);
      }
    }
    return { x: p.x, y: p.y - head, d: dl, s };
  };

  // ── street lamps along the streets: a head and a pool each
  const heads = [];
  const lampsAlong = (id, gap, h, r, a, c, from = 0, to = Infinity) => {
    const road = ROADS.find((q) => q.id === id);
    if (!road) return;
    const len = Math.min(to, polyLength(road.pts));
    let side = 1;
    for (let d = from + gap * 0.4; d < len; d += gap) {
      const p = along(road.pts, d);
      const off = (road.w / 2 + 0.8) * side;
      side = -side;
      const u = p.u + p.dv * off;
      const v = p.v - p.du * off;
      if (v < 60) continue;
      const lamp = pool(u, v, h, r, a, c);
      if (shine(lamp.x, lamp.y, mix(c, hex("#ffffff"), 0.55), lamp.d)) {
        if (lamp.s > 0.9) shine(lamp.x, lamp.y + 1, mix(c, hex("#ffffff"), 0.2), lamp.d);
        glowAt(lamp.x, lamp.y, Math.max(2.5, 7 * lamp.s), 0.55, c);
        heads.push({ x: Math.round(lamp.x), y: Math.round(lamp.y), d: Math.round(lamp.d) });
      }
    }
  };
  lampsAlong("gaeustrasse", 34, 6.5, 12, 0.72, LIGHT.led);
  lampsAlong("peterstrasse", 38, 6, 10, 0.6, LIGHT.road, 650);
  for (const id of ["rainstrasse", "rainweg", "hoehenweg", "kirchbannstrasse", "oberdorf"]) lampsAlong(id, 40, 5.5, 10, 0.62, LIGHT.amber);
  // the car park's lamp, and the light over the clubhouse's door
  {
    const lamp = pool(-63, 408, 6, 11, 0.62, LIGHT.road);
    if (shine(lamp.x, lamp.y, hex("#fff6e4"), lamp.d)) glowAt(lamp.x, lamp.y, 6, 0.5, LIGHT.road);
    pool(CLUBHOUSE.u, CLUBHOUSE.v - 6, 3.2, 7, 0.5, LIGHT.barn);
  }

  // ── the church, floodlit from its foot: the walls most, fading up the tower; the roofs catch a little
  const box = (spots.church && spots.church.box) || [515, 284, 606, 412];
  const top = Math.max(0, (spots.tower ? spots.tower.top : box[1]) - 4);
  for (let y = top; y <= Math.min(Hh - 1, box[3] + 4); y++) {
    for (let x = Math.max(0, box[0] - 6); x <= Math.min(W - 1, box[2] + 6); x++) {
      const i = y * W + x;
      const h = hit[i];
      if (h !== HIT.CHURCH && h !== HIT.TOWER) continue;
      if (h === HIT.CHURCH && obj[i] === 4) {
        if (foot[i] === y && !(flags[i] & FLAG.WALL)) light(i, 0.16, LIGHT.church); // the churchyard
        continue;
      }
      const fl = flags[i];
      let k;
      if (fl & FLAG.GLASS) k = 0.04;
      else if (fl & FLAG.WALL) k = 0.92 - 0.42 * smooth(0, 120, foot[i] - y);
      else k = 0.26;
      light(i, k, LIGHT.church);
    }
  }
  if (spots.church) {
    // the lamps at its foot glow a little in the air
    for (const dx of [-30, -6, 18]) glowAt(spots.church.x + dx, box[3] - 2, 9, 0.22, LIGHT.church);
  }

  // ── the pitch under its floodlights: a pool over the pitch and a margin round it, the lamp banks blazing
  {
    const M = 15;
    const corners = [at(PITCH.u0 - M, PITCH.v0 - M), at(PITCH.u1 + M, PITCH.v0 - M), at(PITCH.u1 + M, PITCH.v1 + M), at(PITCH.u0 - M, PITCH.v1 + M)];
    const x0 = Math.max(0, Math.floor(Math.min(...corners.map((p) => p.x))) - 2);
    const x1 = Math.min(W - 1, Math.ceil(Math.max(...corners.map((p) => p.x))) + 2);
    const y0 = Math.max(0, Math.floor(Math.min(...corners.map((p) => p.y))) - 60);
    const y1 = Math.min(Hh - 1, Math.ceil(Math.max(...corners.map((p) => p.y))) + 2);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * W + x;
        const D = depth[i];
        if (!D || D < PITCH.v0 - M || D > PITCH.v1 + M) continue;
        const u = ((x + 0.5 - VPX) * vp(D)) / G;
        const out = Math.max(0, u - PITCH.u1, PITCH.u0 - u, D - PITCH.v1, PITCH.v0 - D);
        if (out >= M) continue;
        let k = 0.84 * (1 - smooth(0, M, out));
        const up = (foot[i] - y) / (vp(D) > 0 ? (G / vp(D)) * HG : 1);
        if (up > 18) k *= 0.3;
        light(i, k, LIGHT.flood);
      }
    }
    for (let n = 1; n <= 4; n++) {
      const f = spots[`flood${n}`];
      if (!f) continue;
      const top0 = f.y + 1; // the mast's top row (the lamp bank stands on it)
      const dir = f.x > VPX ? -1 : 1;
      const hx = f.x - 2;
      for (let k = 0; k < 3; k++) {
        shine(hx + 1 + k + (dir > 0 ? 1 : 0), top0 - 2, hex("#ffffff"));
        shine(hx + 1 + k, top0 - 1, hex("#f2f7ff"));
      }
      glowAt(hx + 2, top0 - 1.5, 15, 0.9, LIGHT.flood);
      glowAt(hx + 2, top0 - 1.5, 5, 0.6, hex("#ffffff"));
      heads.push({ x: hx + 2, y: top0 - 2, d: f.d, flood: true });
    }
  }

  // ── the windows: about two in five lit, whole houses dark here and there; the clubhouse's all; the school's dark
  const tv = [];
  for (const w of marks.windows) {
    const i0 = w.y * W + w.x;
    if (i0 < 0 || i0 >= N) continue;
    const h = hit[i0];
    const o = obj[i0];
    if (h === HIT.CHURCH || h === HIT.TOWER || h === HIT.CHAPEL) continue;
    let chance = 0.4;
    if (h === HIT.SCHOOL) chance = o === 1 && hash2(w.x, w.y, 404) > 0.9 ? 1 : 0; // the caretaker's
    else if (h === HIT.CLUBHOUSE) chance = 0.95;
    else if (h === HIT.BARN) chance = 0.5;
    else if (hash2(o, 7, 401) < 0.2) chance = 0; // away, or asleep already
    else if (hash2(o, 8, 401) > 0.8) chance = 0.75; // a busy house
    if (hash2(w.x, w.y, 402) >= chance) continue;
    const isTv = h === HIT.HOUSE && w.d < 1900 && hash2(w.x, w.y, 403) < 0.11;
    let c = isTv ? TV[0] : WARM[Math.floor(hash2(w.x, w.y, 405) * WARM.length)];
    c = mix(c, hex("#7a5236"), smooth(450, 2400, w.d) * 0.42); // further off, dimmer
    const px = [];
    for (let y = w.y; y < w.y + w.h; y++) {
      for (let x = w.x; x < w.x + w.w; x++) {
        if (x < 0 || y < 0 || x >= W || y >= Hh) continue;
        const i = y * W + x;
        if ((flags[i] & (FLAG.GLASS | FLAG.WALL)) !== (FLAG.GLASS | FLAG.WALL) || Math.abs(depth[i] - w.d) > 3) continue;
        emit[i] = y === w.y + w.h - 1 && w.h > 2 ? mix(c, hex("#b2683a"), 0.3) : c;
        px.push(i);
      }
    }
    if (!px.length) continue;
    if (isTv) tv.push(px);
    glowAt(w.x + (w.w - 1) / 2, w.y + (w.h - 1) / 2, 2.2 + Math.min(w.w, w.h) * 0.6, 0.2, c);
  }

  // ── the barn: the threshing floor's gate glowing, where one of us keeps watch; a pool on the meadow before it
  let led = null;
  const barn = spots.barn;
  if (barn && barn.tenn) {
    const [x0, yt, x1, yb] = barn.tenn;
    for (let y = yt; y <= yb; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * W + x;
        if (hit[i] !== HIT.BARN) continue;
        const c = land.d[i];
        const l = 0.3 * (c & 255) + 0.59 * ((c >>> 8) & 255) + 0.11 * ((c >>> 16) & 255);
        emit[i] = l > 150 ? (l > 215 ? hex("#fff4cc") : hex("#ffd47e")) : mix(c, hex("#ffcf78"), 0.35);
      }
    }
    const gx = (x0 + x1) / 2;
    glowAt(gx, (yt + yb) / 2, 7, 0.7, LIGHT.barn);
    for (let y = yb + 1; y <= Math.min(Hh - 1, yb + 6); y++) {
      for (let x = Math.floor(gx - 9); x <= Math.ceil(gx + 9); x++) {
        const i = y * W + x;
        if (!depth[i] || Math.abs(depth[i] - barn.d) > 40) continue;
        const q = ((x - gx) / 9) ** 2 + ((y - yb) / 6) ** 2;
        if (q < 1) light(i, (1 - q) * 0.5, LIGHT.barn);
      }
    }
    // the Spycher's LED, low on its front: green, steady but for its heartbeat (the stage blinks it)
    let bx0 = W;
    let bx1 = 0;
    let by1 = 0;
    for (let y = Math.max(0, barn.box[1] - 10); y < Math.min(Hh, barn.box[3] + 6); y++) {
      for (let x = Math.max(0, barn.box[0] - 50); x < barn.box[0] + 10; x++) {
        const i = y * W + x;
        if (hit[i] === HIT.BARN && obj[i] === 3 && flags[i] & FLAG.WALL) {
          bx0 = Math.min(bx0, x);
          bx1 = Math.max(bx1, x);
          by1 = Math.max(by1, y);
        }
      }
    }
    if (bx1 >= bx0) {
      const x = Math.round(bx0 + (bx1 - bx0) * 0.62);
      const y = by1 - 2;
      led = { x, y, i: y * W + x };
      emit[led.i] = hex("#2fae4c");
      glowAt(x, y, 2.5, 0.35, hex("#3cff6a"));
    }
  }

  // ── red lights on a few graves (the cemetery's rows, as church.js lays them)
  const graves = [];
  for (let v = CHURCH.v + 18; v < CHURCH.v + 70; v += 4.5) {
    for (let u = CHURCH.u + 20; u < CHURCH.u + 62; u += 3) {
      const ru = Math.round(u);
      const rv = Math.round(v);
      if (hash2(ru, rv, 451) > 0.8 || hash2(ru, rv, 456) > 0.32) continue;
      const p = at(u, v);
      const x = Math.round(p.x) + 1;
      const y = Math.round(p.y);
      if (shine(x, y, hex("#ff6a3a"), Math.round(viewV(u, v)))) {
        graves.push(y * W + x);
        glowAt(x, y, 2, 0.25, hex("#ff7a3a"));
      }
    }
  }

  // ── packed: the light's colour scaled so that 200 is "as the day", its amount in the alpha; the halo as it adds
  const lamp = new Uint32Array(N);
  const halo = new Uint32Array(N);
  for (let i = 0; i < N; i++) {
    const a = LA[i];
    if (a > 0.004) {
      const r = Math.min(255, (LC[i * 3] / 255) * 200);
      const g = Math.min(255, (LC[i * 3 + 1] / 255) * 200);
      const b = Math.min(255, (LC[i * 3 + 2] / 255) * 200);
      lamp[i] = ((Math.min(255, Math.round(Math.min(1, a) * 255)) << 24) | (b << 16) | (g << 8) | r) >>> 0;
    }
    const hr = HC[i * 3];
    const hg = HC[i * 3 + 1];
    const hb = HC[i * 3 + 2];
    if (hr + hg + hb > 2) halo[i] = ((255 << 24) | (Math.min(255, hb) << 16) | (Math.min(255, hg) << 8) | Math.min(255, hr)) >>> 0;
  }
  return { lamp, emit, halo, tv, heads, led, graves };
}

// ── The night grade

/**
 * The night's grade of a pixel: `c` (the day's colour, or the weather's grade of it) in moonlight, under whatever
 * light falls there, or shining. Its arguments are the weather grader's (js/live/weather.js), so the two compose:
 * (c, i, depth, flags, shadow, row, foot, hit). The pixel's own lights apply only where `hit` is the land's (not for a
 * sprite such as the chestnut's crown, graded at the land's place); `hit` -2 is what moves over the land (a player
 * under the floodlights takes their light, never a window's). opts: halo (how much of the glow the air shows), fogA
 * (the ground fog's strength per pixel: lights glow wide in it), veil (depth → how far the weather veils what shines
 * far off), wet (wet roads and roofs shine under the lamps), moon (how much moonlight: none under a lid of cloud, where
 * the snow glows only with the village's own light), amb (the night's cast, as multipliers: a clear night is blue, a
 * night under cloud greyer and warmer with the towns' light).
 */
export function nightPost(world, night, opts = {}) {
  const { lamp, emit, halo } = night;
  const g = world.land.g;
  const { depth, flags, hit } = g;
  const N = NIGHTS[typeof world.season === "string" ? world.season : world.season && world.season.key] || NIGHTS.autumn;
  const glow = N.snow ? 66 : 40;
  const haloK = opts.halo ?? 0.3;
  const fogA = opts.fogA || null;
  const veil = opts.veil || null;
  const wet = opts.wet || 0;
  const moon = opts.moon ?? 1;
  const [ar, ag, ab] = opts.amb || [1, 1, 1];
  return (c, i, D = depth[i], fl = flags[i], shd = 0, y = 0, ft = 0, ht = hit[i]) => {
    const r0 = c & 255;
    const g0 = (c >>> 8) & 255;
    const b0 = (c >>> 16) & 255;
    const l = 0.3 * r0 + 0.59 * g0 + 0.11 * b0;
    // moonlight: dark and cool; the palest things keep the most (the snow glows, the Alps stand pale)
    let k = (l / 255) ** 3 * glow * moon;
    if (ht === HIT.ALPS && D > 12000) k += 26 * moon;
    let r = (0.1 * r0 + 0.05 * l + 6 + k * 0.76) * ar;
    let gg = (0.12 * g0 + 0.08 * l + 10 + k * 0.88) * ag;
    let b = (0.18 * b0 + 0.14 * l + 26 + k * 1.1) * ab;
    const own = ht === hit[i];
    // something in front of the land (the crown, a walker) takes the light and the glow there only if it stands
    // about as far off as the land it is drawn over: the windows behind the chestnut don't glow through its leaves
    const there = own || ((ht === -2 || ht === HIT.CHESTNUT) && D >= depth[i] - 25);
    const L = there ? lamp[i] : 0;
    if (L) {
      let a = (L >>> 24) / 255;
      let s = 1;
      if (wet && fl & FLAG.WET) s += 0.35 * wet; // a wet street shines under its lamp
      const lr = ((L & 255) / 200) * s;
      const lg = (((L >>> 8) & 255) / 200) * s;
      const lb = (((L >>> 16) & 255) / 200) * s;
      a = Math.min(1, a);
      r = r * (1 - a) + r0 * lr;
      gg = gg * (1 - a) + g0 * lg;
      b = b * (1 - a) + b0 * lb;
    }
    if (own) {
      const e = emit[i];
      if (e) {
        let er = e & 255;
        let eg = (e >>> 8) & 255;
        let eb = (e >>> 16) & 255;
        const v = veil ? veil(D) : 0;
        if (v > 0) {
          er += (r - er) * v;
          eg += (gg - eg) * v;
          eb += (b - eb) * v;
        }
        r = er;
        gg = eg;
        b = eb;
      }
    }
    const h = there ? halo[i] : 0;
    if (h) {
      let kh = haloK;
      if (fogA && fogA[i]) kh += (fogA[i] / 255) * 1.1;
      r += (h & 255) * kh;
      gg += ((h >>> 8) & 255) * kh;
      b += ((h >>> 16) & 255) * kh;
    }
    r = r < 0 ? 0 : r > 255 ? 255 : r;
    gg = gg < 0 ? 0 : gg > 255 ? 255 : gg;
    b = b < 0 ? 0 : b > 255 ? 255 : b;
    return ((255 << 24) | ((b + 0.5) << 16) | ((gg + 0.5) << 8) | (r + 0.5)) >>> 0;
  };
}

/** The stars: [x, y, level] flat, from 180 rows over the world's top down to the hills; thinner towards the horizon. */
export function starField() {
  const out = [];
  for (let y = -180; y < 236; y++) {
    const t = clamp((y + 180) / 416, 0, 1);
    const p = 0.0024 * (1 - t) ** 1.3 + 0.00035;
    for (let x = 0; x < W; x++) {
      const h = hash2(x, y, 501);
      if (h > p) continue;
      const b = hash2(x, y, 502);
      out.push(x, y, b > 0.96 ? 3 : b > 0.75 ? 2 : 1);
    }
  }
  return Int16Array.from(out);
}

/**
 * The night of a painted world, all of it: the lights, the clear night's land (graded here, so the page has nothing
 * left to do), its sky and the stars. Everything typed, so it can cross from the worker without a copy.
 */
export function nightOf(world) {
  const started = performance.now();
  const lights = lightsOf(world);
  const post = nightPost(world, lights, { halo: 0.3 });
  const from = world.land.d;
  const { depth, flags, hit } = world.land.g;
  const land = new Uint32Array(from.length);
  for (let i = 0; i < from.length; i++) {
    const c = from[i];
    if (c >>> 24) land[i] = post(c, i, depth[i], flags[i], 0, 0, 0, hit[i]);
  }
  const season = typeof world.season === "string" ? world.season : world.season.key;
  const sky = nightSkyLayer(season).d;
  return {
    season,
    land,
    sky,
    stars: starField(),
    lamp: lights.lamp,
    emit: lights.emit,
    halo: lights.halo,
    tv: lights.tv.map((px) => Int32Array.from(px)),
    heads: lights.heads,
    led: lights.led,
    graves: Int32Array.from(lights.graves),
    ms: Math.round(performance.now() - started),
  };
}

/** What crosses from the worker: the night's typed arrays, transferred. */
export function nightTransfer(n) {
  return [n.land.buffer, n.sky.buffer, n.stars.buffer, n.lamp.buffer, n.emit.buffer, n.halo.buffer, n.graves.buffer, ...n.tv.map((a) => a.buffer)];
}


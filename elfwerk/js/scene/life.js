import { P, hex, mix } from "./color.js";
import { rng } from "./noise.js";
import { HY, W, WATER, k, sx, sy } from "./geometry.js";

// Everything in the view that moves on its own: people strolling on the quay, riders on the bridge, swans and a
// Weidling (the Aare's flat-bottomed boat) on the river, birds, and the flag on the Landhaus. Each is a pure function
// of the time t in seconds, so any moment can be drawn on its own: a still frame is just t held.
//
// Most of them take the light they are seen in: false by day, as painted; true at night, when fewer people are out,
// their colours sink into the dark and the bikes have their lights on; or a light of another hour, { tint, more },
// where tint(colour) gives every colour drawn its new tone and `more` brings more people out (evening.js).

const R = Math.round;
const mod = (a, n) => ((a % n) + n) % n;
/** Back and forth between a and b at speed v: [position, direction]. */
function pingPong(a, b, v, t, phase) {
  const span = b - a;
  const u = mod(phase + v * t, span * 2);
  return u < span ? [a + u, 1] : [b - (u - span), -1];
}

const SKIN = ["#f1c9a5", "#e0b089", "#c58c63", "#8d5a3c"].map(hex);
const COATS = [P.flagRed, P.white, hex("#2f5aa0"), hex("#e0b04a"), hex("#3d3d4a"), hex("#6a8f5e"), hex("#b5562f"), hex("#8a6fb0"), hex("#24435f")];
const HAIR = ["#3b2a20", "#6b4a2f", "#c9a36a", "#2a2a2e", "#a3a19c"].map(hex);

function put(f, x, y, c) {
  x |= 0;
  y |= 0;
  if (x < 0 || y < 0 || x >= W || y >= f.h) return;
  f.d[y * W + x] = c;
}

function blend(f, x, y, c, a) {
  x |= 0;
  y |= 0;
  if (x < 0 || y < 0 || x >= W || y >= f.h) return;
  f.d[y * W + x] = mix(f.d[y * W + x], c, a);
}

/** Draw a sprite given as rows of characters, keyed into colours; '.' is empty. flip mirrors it left to right. */
function sprite(f, x, y, rows, keys, flip = false) {
  for (let j = 0; j < rows.length; j++) {
    const row = rows[j];
    for (let i = 0; i < row.length; i++) {
      const ch = row[flip ? row.length - 1 - i : i];
      if (ch !== ".") put(f, x + i, y + j, keys[ch]);
    }
  }
}

// ── the quay: people walking both ways under the plane trees, between the Landhaus and the east edge of the world
const QUAY_A = 358;
const QUAY_B = 1090;
const STROLL_Z = 4;
function crowd(seed, count, dogAt) {
  const r = rng(seed);
  const list = [];
  for (let i = 0; i < count; i++) {
    const p = {
      at: r.range(0, QUAY_B - QUAY_A),
      dir: r() < 0.5 ? -1 : 1,
      v: r.range(1.1, 2.3),
      coat: r.pick(COATS),
      skin: r.pick(SKIN),
      hair: r.pick(HAIR),
      step: r.range(0, 2),
      dog: i === dogAt,
    };
    list.push(p);
    // now and then two walk together
    if (r() < 0.3) list.push({ ...p, at: p.at + 3, coat: r.pick(COATS), skin: r.pick(SKIN), hair: r.pick(HAIR), step: p.step + 1, dog: false });
  }
  return list;
}
const strollers = crowd(99, 13, 3);
// on a summer evening half the town walks down to the Aare
const evening = [...strollers, ...crowd(4711, 9, 5)];

const NIGHT_INK = hex("#151a33");
const dark = (c, night) => (night ? mix(c, NIGHT_INK, 0.6) : c);
const same = (c) => c;
/** The tint of a light of another hour, or null by day and at night. */
const tintOf = (light) => (light && light !== true && light.tint) || null;

export function drawStrollers(f, t, light = false) {
  const night = light === true;
  const tint = tintOf(light);
  const ink = tint ? tint(P.ink) : P.ink;
  const dog = tint || same;
  const y = R(sy(0, STROLL_Z)) - 1;
  for (const [n, p0] of (tint && light.more ? evening : strollers).entries()) {
    if (night && n % 2) continue; // fewer out after dark
    const p = night
      ? { ...p0, coat: dark(p0.coat, 1), skin: dark(p0.skin, 1), hair: dark(p0.hair, 1) }
      : tint
        ? { ...p0, coat: tint(p0.coat), skin: tint(p0.skin), hair: tint(p0.hair) }
        : p0;
    const X = QUAY_A + mod(p.at + p.dir * p.v * t, QUAY_B - QUAY_A);
    const x = R(sx(X, STROLL_Z));
    const stride = Math.floor(t * 3.2 + p.step) & 1;
    put(f, x, y - 3, p.skin);
    put(f, x - p.dir, y - 3, p.hair);
    put(f, x, y - 2, p.coat);
    put(f, x, y - 1, p.coat);
    if (stride) {
      put(f, x - 1, y, ink);
      put(f, x + 1, y, ink);
    } else put(f, x, y, ink);
    if (p.dog) {
      const dx = x + p.dir * 3;
      put(f, dx, y - 1, dog(hex("#7a5236")));
      put(f, dx + p.dir, y - 1, dog(hex("#7a5236")));
      put(f, dx + p.dir * 2, y - 2, dog(hex("#7a5236")));
      put(f, dx, y, stride ? ink : dog(hex("#5a3c28")));
      put(f, dx + p.dir, y, stride ? dog(hex("#5a3c28")) : ink);
    }
  }
}

// ── the bridge: bikes and people crossing, growing as they come towards the drone
const RIDERS = [
  { lane: 0.78, away: true, v: 17, bike: true, coat: P.flagRed, at: 40 },
  { lane: 0.26, away: false, v: 14, bike: true, coat: hex("#2f5aa0"), at: 130 },
  { lane: 0.72, away: true, v: 15, bike: true, coat: hex("#e0b04a"), at: 200 },
  { lane: 0.08, away: false, v: 4.2, bike: false, coat: P.white, at: 60 },
  { lane: 0.92, away: true, v: 3.6, bike: false, coat: hex("#6a8f5e"), at: 160 },
  { lane: 0.1, away: true, v: 3.9, bike: false, coat: hex("#3d3d4a"), at: 230 },
];
const DECK = [-262, 0]; // from beyond the bottom of the picture to the far quay

export function drawRiders(f, t, bridge, light = false) {
  if (!bridge) return;
  const night = light === true;
  const tint = tintOf(light);
  const ink = tint ? tint(P.ink) : P.ink;
  const body = tint || ((c) => dark(c, night));
  const { a, b } = bridge;
  const len = DECK[1] - DECK[0];
  for (const p of RIDERS) {
    const u = mod(p.at + p.v * t, len);
    const z = p.away ? DECK[0] + u : DECK[1] - u;
    const kk = k(z);
    const s = Math.max(1, R(kk));
    const x = R(sx(a + (b - a) * p.lane, z));
    const y = R(sy(0, z));
    if (y - 6 * s >= f.h) continue;
    const beat = Math.floor(t * (p.bike ? 5 : 3.2) + p.at) & 1;
    const block = (dx, dy, w, h, c) => {
      for (let j = 0; j < h * s; j++) for (let i = 0; i < w * s; i++) put(f, x + dx * s + i, y + dy * s + j, c);
    };
    if (p.bike) {
      block(0, -1, 1, 1, ink); // the wheel, end on
      block(beat ? -1 : 1, -2, 1, 1, ink); // a pedalling leg
      block(0, -2, 1, 1, ink);
      block(0, -4, 1, 2, body(p.coat));
      block(0, -5, 1, 1, body(SKIN[1]));
      if (s > 1) block(0, -5, 1, 0.5, ink); // a helmet, once there is room for one
      // after dark: a red light going away, a white one coming
      if (night) block(0, -2, 1, 1, p.away ? hex("#ff4b3e") : hex("#fff6d8"));
    } else {
      block(beat ? -1 : 0, -1, 1, 1, ink);
      block(beat ? 1 : 0, -1, 1, 1, ink);
      block(0, -3, 1, 2, body(p.coat));
      block(0, -4, 1, 1, body(SKIN[0]));
    }
  }
}

// ── the river: two swans close under the quay, and a Weidling poled slowly downstream mid-river
const waterAt = (z) => R(HY + (WATER - HY) * k(z));

const SWAN = ["....Wo", "...W..", "WWWWW.", ".wwww."];
const SWANS = [
  { z: -9, a: 372, b: 684, v: 1.4, phase: 120 },
  { z: -21, a: 470, b: 690, v: 1.1, phase: 300 },
];

export function drawSwans(f, t, light = false) {
  const tone = tintOf(light) || same;
  const keys = { W: tone(P.white), w: tone(P.cloudMid), o: tone(hex("#e8742c")) };
  for (const s of SWANS) {
    const [X, dir] = pingPong(s.a, s.b, s.v, t, s.phase);
    const y = waterAt(s.z);
    const x = R(sx(X, s.z)) - 3;
    sprite(f, x, y - 4, SWAN, keys, dir < 0);
    // its reflection, and a little wake spreading behind it
    for (let i = 0; i < 5; i++) blend(f, x + i + (dir < 0 ? 1 : 0), y, keys.W, 0.28);
    for (let i = 1; i < 6; i++) {
      const wx = dir > 0 ? x - i : x + 6 + i;
      if ((i + Math.floor(t * 2)) % 3) blend(f, wx, y - 1 + (i >> 1), tone(P.aareFoam), 0.4 - i * 0.05);
    }
  }
}

const BOAT = [
  "....h............",
  "....s............",
  "....c...........b",
  "....c..........bb",
  "...ccc........bb.",
  "bbbbbbbbbbbbbbbb.",
  ".dddddddddddddd..",
];
const BOAT_Z = -56;

export function drawBoat(f, t, light = false) {
  const tone = tintOf(light) || same;
  const span = W + 120;
  const X = -60 + mod(330 + 4.2 * t, span);
  const x = R(X);
  const y = waterAt(BOAT_Z) - BOAT.length + 1;
  const keys = {
    h: tone(HAIR[0]),
    s: tone(SKIN[0]),
    c: tone(hex("#c8553a")),
    b: tone(hex("#9a6a43")),
    d: tone(hex("#5b3d29")),
  };
  // the pole, set into the riverbed behind the boat and pushed
  const push = (Math.floor(t * 1.4) & 3) / 3;
  const pole = tone(hex("#7a5536"));
  const wl = y + BOAT.length - 1;
  const bx = x + 5 - R(push * 4);
  for (let j = -7; j <= 2; j++) put(f, bx + R(j * -0.45), wl + j - 3, pole);
  sprite(f, x, y, BOAT, keys);
  // reflection of the hull, and a wake opening out behind
  for (let i = 1; i < 15; i++) blend(f, x + i, wl + 1, keys.d, 0.45);
  for (let i = 2; i < 13; i++) blend(f, x + i, wl + 2, keys.d, 0.2);
  const foam = tone(P.aareFoam);
  for (let i = 1; i < 12; i++) {
    if ((i + Math.floor(t * 3)) % 4 === 0) continue;
    blend(f, x - i, wl + (i >> 2), foam, 0.45 - i * 0.03);
    blend(f, x - i, wl - (i >> 3), foam, 0.25 - i * 0.02);
  }
}

// ── birds: a small flock crossing the sky now and then
const FLOCK = [
  [0, 0],
  [-6, 3],
  [-11, -2],
  [-16, 5],
  [-21, 1],
];

export function drawBirds(f, t) {
  const period = 75;
  const n = Math.floor(t / period);
  const u = t - n * period;
  const y0 = 170 + ((n * 37) % 80);
  const x0 = -40 + u * 19;
  if (x0 > W + 40) return;
  const c = hex("#2d3448");
  FLOCK.forEach(([dx, dy], i) => {
    const x = R(x0 + dx);
    const y = R(y0 + dy + Math.sin(t * 0.7 + i) * 1.2);
    const up = Math.floor(t * 5 + i * 1.7) & 1;
    put(f, x, y, c);
    put(f, x - 1, y - up, c);
    put(f, x + 1, y - up, c);
  });
}

// ── swifts: on a summer evening they race in screaming parties round the towers and over the roofs, a few quick wing
// beats, then a glide on swept-back wings. Each party flies a wide figure of eight, each bird a moment behind the one
// ahead of it and a little off its line.
const PARTIES = [
  { x: 586, y: 258, ax: 72, ay: 22, w: 0.52, n: 5, phase: 0 },
  { x: 470, y: 212, ax: 112, ay: 28, w: 0.37, n: 4, phase: 2.1 },
  { x: 728, y: 236, ax: 92, ay: 24, w: 0.45, n: 4, phase: 4.4 },
];

export function drawSwifts(f, t, c = hex("#2a2236")) {
  for (const p of PARTIES) {
    for (let k = 0; k < p.n; k++) {
      const u = (t - k * 0.34) * p.w + p.phase;
      const x = R(p.x + Math.sin(u) * p.ax + Math.sin(u * 3.1 + k) * 4);
      const y = R(p.y + Math.sin(u * 2) * p.ay + Math.cos(u * 1.7 + k * 2) * 3);
      const beating = (t * 1.3 + k * 0.37 + p.phase) % 1 < 0.45;
      const down = beating && Math.floor(t * 12 + k) & 1;
      put(f, x, y, c);
      put(f, x - 1, y, c);
      put(f, x + 1, y, c);
      put(f, x - 2, down ? y + 1 : y - 1, c);
      put(f, x + 2, down ? y + 1 : y - 1, c);
    }
  }
}

// ── the flag on the Landhaus gable: Solothurn's, red over white, lifting and falling in the breeze
const FLAP = [
  [0, 0, 0, 0, 0],
  [0, 0, 0, 1, 1],
  [0, 0, 1, 1, 0],
  [0, 1, 1, 0, 0],
  [0, 0, 1, 0, 1],
];

export function drawFlag(f, t, at, light = false) {
  if (!at) return;
  const night = light === true;
  const tone = tintOf(light) || same;
  const fr = FLAP[Math.floor(t * 3.5) % FLAP.length];
  const red = night ? mix(P.flagRed, hex("#151a33"), 0.55) : tone(P.flagRed);
  const white = night ? mix(P.white, hex("#151a33"), 0.6) : tone(P.white);
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 4; j++) put(f, at.x + i, at.y + j + fr[i], j < 2 ? red : white);
  }
}

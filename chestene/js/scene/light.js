import { mix } from "./color.js";
import { CAM } from "./geometry.js";
import { bayer } from "./noise.js";
import { S } from "./season.js";

// The afternoon sun, in the drone's frame, and the one way every painter shades with it. The sun stands in the
// south-west to west, on the right of the view: what faces right is in the sun, what faces the drone is in a soft
// shade lit by the sky, what faces left is in the shadow, and cast shadows fall to the left: straight to the left in
// September, a little away from the drone in April and July (the sun a little behind it), a little towards it in
// January (the sun a little ahead). S.light and S.shadow are the season's colours of the two.

let cache = null;

/** The direction towards the sun: u (to the right), v (ahead), z (up), and the sun's height in radians. */
export function sun() {
  if (cache && cache.key === S.key) return cache;
  const rel = ((S.sun.az - CAM.heading) * Math.PI) / 180;
  const alt = (S.sun.alt * Math.PI) / 180;
  const c = Math.cos(alt);
  cache = { key: S.key, u: Math.sin(rel) * c, v: Math.cos(rel) * c, z: Math.sin(alt), alt };
  return cache;
}

/** How long a shadow is, in metres on flat ground, per metre of height; and which way it falls (unit u, v). */
export function shadowDir() {
  const s = sun();
  const h = Math.hypot(s.u, s.v);
  return { u: -s.u / h, v: -s.v / h, len: h / s.z };
}

/** The light on a surface with the normal (nu, nv, nz), against flat ground: 1 on the level, more facing the sun. */
export function lambert(nu, nv, nz) {
  const s = sun();
  const n = Math.hypot(nu, nv, nz) || 1;
  return Math.max(0, (nu * s.u + nv * s.v + nz * s.z) / n) / s.z;
}

/** The tone a wall facing (nu, nv) takes, from -1 (deep shade) to 1 (full sun): the drone's side is a soft shade. */
export function wallTone(nu, nv) {
  const s = sun();
  const h = Math.hypot(s.u, s.v);
  const k = (nu * s.u + nv * s.v) / h; // -1 turned away from the sun, 1 square on to it
  return k > 0 ? -0.12 + k * 1.05 : -0.12 + k * 0.5;
}

/** A colour in the light (t > 0, towards the season's sunlight) or in the shade (t < 0, towards its blue). */
export function tone(c, t) {
  if (t >= 0) return mix(c, S.light, Math.min(1, t) * 0.5);
  return mix(c, S.shadow, Math.min(1, -t) * 0.58);
}

/** The same, in eight steps, dithered between them, so broad surfaces shade in clean pixel bands. */
export function toneAt(c, t, x, y) {
  const q = t * 8 + bayer(x, y) - 0.5;
  return tone(c, Math.round(q) / 8);
}

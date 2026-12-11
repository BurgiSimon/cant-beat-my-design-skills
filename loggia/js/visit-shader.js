// Loggia — Visit: the night's own shader code, spliced into the engine's plane shader (see the brief, "hook").
//   every plane:     night. The day's colours go down and over to blue (reds first, as eyes see at night); what is
//                    white catches the moonlight; the land is lit a little more as the moon fills
//   plane 0, sky:    the painted crescent is taken off and the moon drawn again in the same place, waxed to the
//                    visitor's time inside (its lit part a lune whose terminator is an ellipse; the dark part shows by
//                    earthshine); its halo widens as it fills; a few stars, fewer near the moon and fewer as it fills
//   the insert:      the wordmark, a flat cut from board and hung on two wires between the sky and the arch: painted
//                    the colour of the arch's stone, lit by the moon from the upper left
//   plane 1, arch:   always open: the lamp is on inside the door, and its light catches the jambs
//   plane 3, hill:   the door's light on the top step
// The scene's petals are left out of this view (the Diorama is made with particles: false): red petals in a night sky
// read as sparks.
import { SCENES } from "./scenes.js";

const ARCH = SCENES.arch;

/** How much of the moon is lit when the visitor arrives (the painted crescent). */
export const BASE = 0.24;

// the night grade, in JS too: the band above the painting is the colour of its sky
const SKY = [2 / 255, 48 / 255, 183 / 255]; // the painted sky (flat)
const luma = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
export function night(c) {
  const l = luma(c);
  const a = [0.3, 0.36, 0.58];
  const b = [0.42, 0.5, 0.78];
  const h = [0.62, 0.7, 0.92];
  const hl = Math.pow(l, 2.6) * 0.3;
  return c.map((v, i) => 0.5 * v * a[i] + 0.5 * l * b[i] + h[i] * hl);
}
/** The sky's exposure: a fuller moon lights the sky a little. */
export const skyLight = (k) => 0.97 + 0.16 * (k - BASE);
/** The night sky's colour at a phase (0..1), as a CSS rgb(). */
export function skyColour(k) {
  const n = night(SKY).map((v) => Math.round(Math.min(1, v * skyLight(k)) * 255));
  return `rgb(${n[0]} ${n[1]} ${n[2]})`;
}

export const HOOK = /* glsl */ `
uniform vec3 uMoon;      // the moon: centre (frame uv), radius (frame heights)
uniform float uPhase;    // how much of it is lit: 0 new .. 1 full
uniform vec2 uSun;       // toward its lit limb (frame, y down)
uniform vec4 uDoor;      // the door: centre x, springing y, threshold y (frame uv), radius (frame heights)
uniform float uLamp;     // the lamp inside the door: 0 off .. 1 on

const vec3 LAMP = vec3(1.0, 0.8, 0.52);
const vec3 MOONLIGHT = vec3(0.62, 0.7, 0.92);

vec3 night(vec3 c) {
  float l = luma(c);
  vec3 n = mix(c * vec3(0.3, 0.36, 0.58), l * vec3(0.42, 0.5, 0.78), 0.5);
  return n + MOONLIGHT * pow(l, 2.6) * 0.3;
}
// signed distance to the door's opening (frame heights, negative inside)
float doorSd(vec2 f) {
  vec2 p = vec2((f.x - uDoor.x) * uAspect, f.y);
  float r = uDoor.w;
  float mid = 0.5 * (uDoor.y + uDoor.z), hh = 0.5 * (uDoor.z - uDoor.y);
  vec2 q = abs(p - vec2(0.0, mid)) - vec2(r, hh);
  float box = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  float disc = length(p - vec2(0.0, uDoor.y)) - r;
  return min(box, disc);
}

vec4 hook(vec4 c, vec2 f, vec2 uv) {
  float k = uPhase;
  vec2 mr = (f - uMoon.xy) * vec2(uAspect, 1.0);
  float r = length(mr);

  if (uFx == 19) {
    // the wordmark: the canvas holds the board's own colour (its face, the edge in its own shadow, a lit rim); the
    // moon lights it from the upper left, more where it is nearer the moon, and more as the moon fills
    float lit = (0.54 + 0.28 * k) * (1.0 + 0.22 * exp(-dot(mr, mr) / 0.16) * (0.5 + 0.5 * k));
    vec3 col = c.rgb * MOONLIGHT * 1.12 * lit;
    col *= 0.95 + 0.05 * noise(f * vec2(uAspect, 1.0) * 420.0); // the paint on the board
    // it hangs far back, between the sky and the arch: a little of the night's air in front of it
    col = mix(col, night(vec3(0.008, 0.188, 0.718)), 0.1);
    return vec4(col, c.a);
  }

  if (uLayer == 0) {
    // the painted crescent and the engine's glow come off: this moon is drawn here
    float g = exp(-dot(mr, mr) / 0.0011) * (0.16 + 0.05 * sin(uTime * 0.6));
    c.rgb -= vec3(0.55, 0.65, 1.0) * g;
    float paint = 1.0 - smoothstep(uMoon.z * 1.3, uMoon.z * 2.0, r);
    c.rgb = mix(c.rgb, tex(uv + vec2(uMoon.z * 3.8 / uAspect, 0.0)).rgb, paint);
    vec3 col = night(c.rgb) * (0.97 + 0.16 * (k - ${BASE.toFixed(2)}));

    // stars: fewer near the moon, fewer near the hill's haze, and fewer as the moon fills
    vec2 sp = f * vec2(uAspect, 1.0) * 96.0;
    vec2 id = floor(sp);
    float h = hash(id + 11.0);
    if (h > 0.986) {
      vec2 at = vec2(hash(id + 3.1), hash(id + 7.7)) * 0.7 + 0.15;
      vec2 dq = fract(sp) - at;
      float px = max(fwidth(sp.x), 1e-4);
      float rs = max(0.05, px * 0.75);
      float s = exp(-dot(dq, dq) / (rs * rs)) * min(1.0, (0.05 * 0.05) / (rs * rs) * 2.5);
      float tw = 0.75 + 0.25 * sin(uTime * (0.7 + h * 9.0) + h * 40.0);
      float keep = smoothstep(0.06, 0.32, r) * (1.0 - smoothstep(0.38, 0.62, f.y)) * (1.0 - 0.75 * k);
      col += vec3(0.82, 0.88, 1.0) * s * tw * keep * (0.35 + 0.65 * fract(h * 71.0));
    }

    // the halo widens and brightens as the moon fills
    float R = uMoon.z;
    col += MOONLIGHT * ((0.03 + 0.1 * k) * exp(-r / (R * 2.6)) + (0.012 + 0.05 * k) * exp(-r / (R * 11.0)));

    // the disc: lit where it faces the sun; the terminator is half an ellipse, from a thin lune to the full round
    vec2 p = mr / R;
    float d = length(p);
    float aa = max(fwidth(r) / R, 1e-3);
    float disc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);
    if (disc > 0.0) {
      float a = dot(p, uSun);
      float b = dot(p, vec2(-uSun.y, uSun.x));
      float term = a - (1.0 - 2.0 * k) * sqrt(max(0.0, 1.0 - b * b));
      float lit = smoothstep(-aa * 1.3 - 0.05, aa * 1.3 + 0.05, term); // the terminator is soft: the moon's hills
      vec3 surf = vec3(0.98, 0.95, 0.85) * (0.82 + 0.18 * fbm(p * 1.6 + 4.0)); // the seas
      surf *= 0.8 + 0.2 * sqrt(max(0.0, 1.0 - d * d)); // the limb is darker
      vec3 shade = col * 1.06 + vec3(0.02, 0.028, 0.056); // earthshine
      col = mix(col, mix(shade, surf, lit), disc);
    }
    return vec4(col, c.a);
  }

  // the land, lit by the moon
  vec3 col = night(c.rgb) * (0.84 + 0.3 * k);

  if (uLayer == 1) {
    // always open: the lamp is on inside the door
    float sd = doorSd(f);
    col += LAMP * exp(-max(sd, 0.0) / 0.005) * step(0.0, sd) * 0.3 * uLamp; // on the jambs and the soffit
    float aa = max(fwidth(sd), 1e-5);
    float inside = (1.0 - smoothstep(-aa, aa, max(sd - 0.004, f.y - uDoor.z))) * uLamp;
    if (inside > 0.0) {
      float top = uDoor.y - uDoor.w;
      float y = clamp((f.y - top) / (uDoor.z - top), 0.0, 1.0);
      // a lit room seen from the dark: brightest low down, where the lamp falls on the floor; the reveal shades its edge
      vec3 room = LAMP * (0.72 + 0.5 * y * y) * mix(0.58, 1.0, smoothstep(0.0, 0.012, -sd));
      room += vec3(1.0, 0.95, 0.85) * 0.12 * exp(-pow((y - 0.92) / 0.12, 2.0)); // the floor
      room = min(room, vec3(1.0));
      float outA = c.a + inside * (1.0 - c.a);
      col = (col * c.a + room * inside * (1.0 - c.a)) / max(outA, 1e-4);
      c.a = outA;
    }
  } else if (uLayer == 3) {
    // the door's light on the top step
    vec2 tp = (f - vec2(uDoor.x, uDoor.z)) * vec2(uAspect, 1.0) / vec2(0.06, 0.02);
    col += LAMP * exp(-dot(tp, tp)) * 0.22 * uLamp;
  }
  return vec4(col, c.a);
}`;

/** Toward the moon's lit limb (frame, y down): the painted crescent is lit from the upper left. */
const SUN = [-0.8, -0.6];
/** The same, as the angle an SVG moon drawn lit from the left (−x) is turned by: rotate(SUN_DEG). */
export const SUN_DEG = (Math.atan2(SUN[1], SUN[0]) * 180) / Math.PI + 180;

/** The lit part of a moon of radius 1 lit from the left, at phase k (0 new .. 1 full), as an SVG path: the limb on the
 *  sun's side, then the terminator back across, half an ellipse that bulges toward the sun while the moon is a
 *  crescent and away from it once it is past half (the shader's own terminator, below). Turn it by SUN_DEG. */
export function moonPath(k) {
  const q = Math.min(1, Math.max(0, k));
  const rx = Math.abs(1 - 2 * q).toFixed(3);
  return `M0 -1A1 1 0 0 0 0 1A${rx} 1 0 0 ${q < 0.5 ? 1 : 0} 0 -1Z`;
}


/** The colour of the air between the planes when they are parted (the night sky's own, so they stay night). */
export const NIGHT = night(SKY);

/** The uniforms' starting values. */
export function uniforms() {
  const D = ARCH.door;
  const s = Math.hypot(SUN[0], SUN[1]);
  return {
    uMoon: [ARCH.moon[0], ARCH.moon[1], 0.0114],
    uPhase: BASE,
    uSun: [SUN[0] / s, SUN[1] / s],
    uDoor: [D.cx, D.spring, D.bottom, D.r],
    uLamp: 1,
  };
}

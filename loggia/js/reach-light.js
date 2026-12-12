// Room IV — the light's arithmetic and its shader. The engine already relights the figure's relief from wherever the
// light is (fx "relief"); what it cannot know is the wall behind him. This hook, spliced into every plane, does the
// rest: on the wall it lays down the candle's light and takes away exactly the part his plane stands in front of — a
// cast shadow worked out from the real gap between the planes — and on both planes it caps the brightening, lets the
// eye adapt to the dark, and dithers (the dark WebP has few levels to spare: any smooth ramp laid over it bands).
import { SCENES } from "./scenes.js";

const D = 5; // the camera's rest distance in front of z = 0, as in diorama.js
const scale = (z) => (D - z) / D; // how much larger than the frame a plane at depth z is hung, to compose from the camera

const [WALL, FIGURE] = SCENES.figure.layers;
/** The gap between the planes, in painting-heights (the figure's plane is one painting tall). */
export const GAP = FIGURE.z - WALL.z;
/** His plane's crop in the frame: no part of him lies outside it (the hook's uHim). */
export const HIM = [...FIGURE.box];

/** A flame about 2 cm across, if the painting were a metre tall: it sets how soft his shadow's edge is. */
const FLAME = 0.02;

/**
 * Where his shadow falls for a light zL in front of his plane (world units = painting-heights).
 * A point f of the wall (frame uv) is in his shadow if the ray from it to the light crosses his plane where he is
 * opaque. Every plane is hung at its own scale, so in frame uv that crossing is linear in f and in the light's own
 * frame position l:   g = 0.5 + A (f − 0.5) + k (l − 0.5).
 * M = 1/A is how much larger than him his shadow is; foot is where on the wall the light stands nearest (scaled from
 * l about the centre); h its distance from the wall; blur the penumbra measured back on his plane.
 */
export function cast(zL) {
  const zW = WALL.z, zF = FIGURE.z;
  const tau = (zF - zW) / (zL - zW); // how far along the ray from the wall to the flame his plane stands
  const sW = scale(zW), sF = scale(zF), sL = scale(zL);
  const A = ((1 - tau) * sW) / sF;
  return { A, k: (tau * sL) / sF, M: 1 / A, foot: sL / sW, sW, h: zL - zW, blur: (FLAME * tau) / sF };
}

// GLSL, spliced in at top level of the plane shader (see the brief: c is the plane's straight colour after its fx,
// f the frame uv, uv the plane's own crop uv). uLight is the engine's eased light: xy in frame uv, z its presence.
export const HOOK = /* glsl */ `
uniform vec4 uCast;   // the shadow's projection (A, k), its penumbra (frame heights, on his plane), the flame's flicker
uniform vec4 uPool;   // the candle's foot on the wall (scale from the centre), the wall's scale, the light's distance
                      // from the wall, how hard the light falls off across it
uniform vec4 uFlame;  // the flame's wander (frame uv), its distance in front of his plane (painting-heights)
uniform float uEye;   // dark adaptation: 0 just in from the lit rooms, 1 adjusted
uniform float uShut;  // how much of the painted window's light the candle takes over (0..1)
uniform vec4 uHim;    // his plane's crop in the frame (x, y, w, h)

const vec3 CANDLE = vec3(1.0, 0.8, 0.56);   // its colour against the painter's light: warm, never white
const float CAP = 1.6;                       // no paint is ever lifted more than this: the WebP's few dark levels would show

// how much of the candle his plane keeps from this point of the wall: a disc of taps across the flame's penumbra,
// turned per pixel so the softness reads as a fine grain, never as steps
float shadowAt(vec2 f, vec2 l) {
  vec2 g = 0.5 + uCast.x * (f - 0.5) + uCast.y * (l - 0.5);
  g.y = min(g.y, 0.997); // he goes on below the frame; so does his shadow
  // the disc is only worth its twelve taps across the penumbra, a narrow band of the wall. Where the whole disc lies
  // outside his crop, nothing of him can fall there; where it lies wholly inside, one coarse look answers for it
  // wherever it finds him wholly there or wholly absent (at a mip bias of 7.5 it averages him over at least 32 texels
  // a side, on every tier and screen: twice the disc and its taps' own blur)
  vec2 rr = vec2(uCast.z / uAspect, uCast.z);
  vec2 lo = uHim.xy, hi = uHim.xy + uHim.zw;
  if (any(lessThan(g + rr, lo)) || any(greaterThan(g - rr, hi))) return 0.0;
  if (all(greaterThan(g - rr, lo)) && all(lessThan(g + rr, hi))) {
    float coarse = nextAlpha(g, 7.5);
    if (coarse < 0.001 || coarse > 0.999) return coarse;
  }
  // interleaved gradient noise: neighbouring pixels turn the disc by very different amounts, so the taps' grain
  // averages out to the eye far sooner than white noise does
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
  float s = 0.0;
  for (int i = 0; i < 12; i++) {
    float r = sqrt((float(i) + 0.5) / 12.0) * uCast.z;
    float a = turn + float(i) * 2.39996;
    s += nextAlpha(g + vec2(cos(a) / uAspect, sin(a)) * r, 2.0);
  }
  return s / 12.0;
}

// the candle on the wall: Lambert and the inverse square from the point nearest the flame (cos³), pressed a little
// harder, as painters do, so the light pools where the flame is
float poolAt(vec2 f, vec2 l) {
  vec2 foot = 0.5 + uPool.x * (l - 0.5);
  float r = length((f - foot) * vec2(uAspect, 1.0)) * uPool.y;
  float h2 = uPool.z * uPool.z;
  return pow(h2 / (h2 + r * r), uPool.w);
}

// his form, which the paint's own relief can't give: the silhouette, blurred, read as a height — a body turns away
// toward its edges — and lit by the candle with Lambert and the inverse square, so the side toward the flame comes up
// and the far side rolls into the dark
float formAt(vec2 f, vec2 uv, vec2 l) {
  vec2 e = 0.022 / vec2(uBox.z * uAspect, uBox.w); // about 2% of the frame, in his crop's uv
  float gx = texture(uTex, uv + vec2(e.x, 0.0), 4.5).a - texture(uTex, uv - vec2(e.x, 0.0), 4.5).a;
  float gy = texture(uTex, uv + vec2(0.0, e.y), 4.5).a - texture(uTex, uv - vec2(0.0, e.y), 4.5).a;
  vec3 n = normalize(vec3(-gx, gy, 0.4));
  vec2 d = (l - f) * vec2(uAspect, -1.0);
  float z = uFlame.z;
  float fall = pow(z * z / (z * z + dot(d, d)), 3.0); // cos³ over the square, pressed harder, as on the wall
  return max(dot(n, normalize(vec3(d, z))), 0.0) * fall;
}

vec4 hook(vec4 c, vec2 f, vec2 uv) {
  vec3 paint = tex(uv).rgb;
  vec3 rgb = c.rgb;
  float on = uLight.z;
  vec2 l = uLight.xy + uFlame.xy;
  if (uLayer == 0) {
    if (on > 0.002) {
      float lit = poolAt(f, l) * (1.0 - shadowAt(f, l)) * uCast.w;
      float shut = 1.0 - 0.48 * uShut;
      vec3 gain = vec3(shut) + (CAP - shut) * lit * CANDLE;
      rgb *= mix(vec3(1.0), gain, on);
    }
  } else if (on > 0.002) {
    float lit = formAt(f, uv, l) * uCast.w; // the flame breathes on him too
    vec3 gain = vec3(0.64) + 0.86 * lit * mix(vec3(1.0), CANDLE, 0.45);
    rgb *= mix(vec3(1.0), gain, on);
  }
  // the cap: the relief, the shaft's breath and the candle together never lift the paint past 1.6x (a little warm
  // air allowed on top: the halo round the flame). Scaled as a whole, so a clipped red never turns the warm light olive
  vec3 cap = paint * CAP + vec3(0.04, 0.03, 0.02) * on;
  vec3 over = cap / max(rgb, vec3(1e-4));
  rgb *= min(1.0, min(over.r, min(over.g, over.b)));
  // eyes just in from the lit rooms see the darks closed; they open as the pupils do
  vec3 closed = pow(max(rgb, vec3(0.0)), vec3(1.4)) * 0.9;
  rgb = mix(closed, rgb, uEye);
  // ±1/255, triangular: the smooth ramps (pool, penumbra, adaptation) land between the 8-bit steps without banding
  vec2 p = gl_FragCoord.xy;
  rgb += (hash(p) + hash(p + vec2(41.7, 17.3)) - 1.0) / 255.0;
  return vec4(rgb, c.a);
}`;

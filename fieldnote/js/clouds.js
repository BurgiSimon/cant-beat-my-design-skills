// p. 030 — A cloud atlas for the impatient. Dr Amelia Fenwick's ten genera, from the ground up, each drawn live in one
// WebGL2 canvas (raw: a program per genus, one viewport and scissor per visible plate), lit as the cover is by a low
// warm sun on the left, the wind carrying every plate to the right.
//   desktop:   the plates pinned in a horizontal climb; an altitude rail rolls from the ground to 13 km, the sky
//              deepens as you climb; drag the plates, or pick a cloud by its symbol (arrow keys step them)
//   < 1000px:  a native scroll-snap row (the canvas rides in the row's own content, so it never lags the scroll)
//   calm:      every plate drawn once, as a still; no pin, no loop
//   no WebGL:  the plates keep their painted gradients
//   print:     the ten genera in words, two to a row (CSS); the mode in use is kept while the page prints
// Nothing is compiled while the page loads: the shaders are built when the plates come within two screens, or (for
// plates drawn live) once the cover is live, the intro is over and the page is idle, whichever is first; stills wait
// for the plates to come near. The plate the reader meets first comes first, compiled off the main thread where the
// browser can (KHR_parallel_shader_compile), else one to an idle moment.
// Until its program is ready a plate shows its painting; then the drawn plate fades in over it.
// On the climb the masthead's bar takes the deepening sky just under it. When a gust goes down the page, the plates on
// screen feel it: the clouds the canvas draws run on with it for a moment; a painted plate lifts its free corner.
import { $, $$, html, calm, gsap, ScrollTrigger, loopWhileVisible, onScreen, on, emit, places, clamp, lerp, damp, lenis } from "./core.js";

// the climb, card by card (km): inside each genus's own band, rising all the way
const CLIMB = [0.3, 1.1, 1.7, 2.6, 3.4, 4.6, 5.6, 7.8, 9.6, 11.8];
const TOP = 13;

// ── the plates' shader ──────────────────────────────────────────────────────────────────────────────────────────
const VERT = /* glsl */ `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

// One program per genus: GENUS (0 St, 1 Sc, 2 Cu, 3 Cb, 4 Ns, 5 As, 6 Ac, 7 Cs, 8 Cc, 9 Ci) is defined on the line after
// #version (fragFor below), and each program holds only its own genus's code and the helpers that genus calls. One
// program for all ten, picked by a uniform, made a shader that some drivers take many seconds to compile (Direct3D
// unrolls and inlines all of it), long enough to freeze the browser on a first visit.
// @frag-start
const FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform vec2 uRes;      // the plate, in device px
uniform vec2 uOrigin;   // its lower-left corner in the canvas, device px
uniform float uTime;
uniform float uFlash;   // lightning in the cumulonimbus, 0..1
uniform vec2 uFlashAt;  // where, in plate uv
uniform float uFade;    // the plate's opacity (a plate fading as it passes under the rail)
out vec4 outColor;

vec2 uv; vec2 p; float asp; float t; float px;

vec2 hash22(vec2 q) {
  vec3 p3 = fract(vec3(q.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float hash12(vec2 q) {
  vec3 p3 = fract(vec3(q.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
// gradient noise, about -1..1
float gnoise(vec2 q) {
  vec2 i = floor(q), f = fract(q);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(hash22(i) * 2.0 - 1.0, f);
  float b = dot(hash22(i + vec2(1.0, 0.0)) * 2.0 - 1.0, f - vec2(1.0, 0.0));
  float c = dot(hash22(i + vec2(0.0, 1.0)) * 2.0 - 1.0, f - vec2(0.0, 1.0));
  float d = dot(hash22(i + vec2(1.0, 1.0)) * 2.0 - 1.0, f - vec2(1.0, 1.0));
  return 1.4 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
const mat2 ROT = mat2(0.8, -0.6, 0.6, 0.8);
float fbm(vec2 q, int oct) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 7; i++) {
    if (i >= oct) break;
    s += a * gnoise(q);
    q = ROT * q * 2.03 + vec2(3.7, 1.9);
    a *= 0.5;
  }
  return s;
}
#if GENUS == 2 || GENUS == 3 || GENUS == 4
// billows: rounded bumps (cauliflower), 0..1
float billow(vec2 q, int oct) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 6; i++) {
    if (i >= oct) break;
    s += a * (1.0 - abs(gnoise(q)));
    q = ROT * q * 2.1 + vec2(1.3, 7.1);
    a *= 0.5;
  }
  return s;
}
#endif
#if GENUS == 2 || GENUS == 3
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
#endif
#if GENUS == 8
// distance to the nearest of a jittered grid of points (cells: lumps, cloudlets, grains)
float worley(vec2 q) {
  vec2 i = floor(q), f = fract(q);
  float d = 8.0;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 r = g + hash22(i + g) * 0.7 + 0.15 - f;
      d = min(d, dot(r, r));
    }
  return sqrt(d);
}
#endif

#if GENUS == 1 || GENUS == 6
// the same, smoothed: no creases where two cells meet (k: how round)
float worleyS(vec2 q, float k) {
  vec2 i = floor(q), f = fract(q);
  float s = 0.0;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 r = g + hash22(i + g) * 0.7 + 0.15 - f;
      s += exp(-k * length(r));
    }
  return -log(s) / k;
}
#endif

// the light of the cover: low and warm, from the left
const vec3 SUN = vec3(1.0, 0.74, 0.46);
const vec3 WARMWHITE = vec3(1.0, 0.91, 0.8);

#if GENUS == 1 || GENUS == 2 || GENUS == 3 || GENUS == 6 || GENUS == 8 || GENUS == 9
vec3 sky(vec3 zen, vec3 hor, vec2 sun, float warm) {
  vec3 c = mix(hor, zen, smoothstep(-0.05, 1.0, uv.y));
  vec2 d = p - vec2(sun.x * asp, sun.y);
  float r = length(d * vec2(0.7, 1.3));
  return c + warm * SUN * (0.45 * exp(-r * 2.0) + 0.3 * exp(-r * 7.0));
}
#endif

#if GENUS >= 1 && GENUS <= 6
// the land: a far ridge of moor in the haze; the near field near-black, its top edge warm where the sun reaches it
vec3 land(vec3 col, float hz, float rise, vec3 hazeCol, float seed) {
  float x = uv.x * asp;
  float ridge = hz + rise * (0.55 + 0.6 * fbm(vec2(x * 1.2 + seed, seed), 4));
  float near = hz * 0.5 + 0.012 * fbm(vec2(x * 2.6 + seed * 2.0, 3.0), 3);
  float aFar = smoothstep(ridge + px, ridge - px, uv.y);
  vec3 farCol = mix(hazeCol, vec3(0.16, 0.19, 0.2), 0.5 + 0.4 * smoothstep(ridge, hz * 0.5, uv.y));
  farCol += SUN * 0.12 * smoothstep(ridge - 0.015, ridge, uv.y) * smoothstep(0.9, 0.0, uv.x);
  col = mix(col, farCol, aFar);
  // the near field: hay, near-black green, a little warmth on its crest
  float grass = gnoise(vec2(x * 220.0, uv.y * 14.0));
  float crest = near + 0.004 * grass;
  float aNear = smoothstep(crest + px, crest - px, uv.y);
  vec3 nearCol = mix(vec3(0.035, 0.042, 0.034), vec3(0.11, 0.1, 0.07) + SUN * 0.06 * smoothstep(0.8, 0.0, uv.x), smoothstep(near - 0.03, near, uv.y));
  return mix(col, nearCol, aNear);
}
#endif

#if GENUS == 1 || GENUS == 6 || GENUS == 8
// a deck of cloud seen from under it: screen -> the deck's plane (x across, z away), with perspective
vec2 deck(float hz, float h, float cx) {
  float dz = max(uv.y - hz, 0.002);
  float z = h / dz;
  return vec2((uv.x - cx) * asp * z, z);
}
#endif

#if GENUS == 0
// ── 0 Stratus: one grey layer with no shape to it, low enough to hide the hilltops; drizzle under it ──
vec3 stratus() {
  float x = uv.x * asp;
  float base = 0.4 + 0.025 * fbm(vec2(x * 2.0 - t * 0.03, 1.0), 4);
  // under the deck: grey distance, a little warm on the left where the sun gets in under it
  vec3 col = mix(vec3(0.6, 0.6, 0.59), vec3(0.55, 0.57, 0.58), smoothstep(0.1, base, uv.y));
  col += SUN * 0.2 * exp(-length((p - vec2(-0.1, 0.17)) * vec2(0.5, 3.5)) * 2.2);
  // the moor: a long ridge climbing to the right, into the cloud (the callout points where it goes in)
  float hill = 0.13 + 0.3 * smoothstep(0.32, 0.9, uv.x) + 0.03 * smoothstep(0.0, 0.3, uv.x) * smoothstep(0.45, 0.25, uv.x) + 0.022 * fbm(vec2(x * 3.0, 2.0), 4);
  float aHill = smoothstep(hill + px, hill - px, uv.y);
  vec3 hillCol = mix(vec3(0.2, 0.22, 0.21), vec3(0.42, 0.44, 0.45), smoothstep(0.12, base + 0.02, uv.y));
  col = mix(col, hillCol, aHill);
  float near = 0.075 + 0.01 * fbm(vec2(x * 3.0, 5.0), 3);
  col = mix(col, vec3(0.05, 0.058, 0.05), smoothstep(near + px, near - px, uv.y));
  // the deck: uniform, darker overhead, big soft undulations drifting right
  float tex = fbm(vec2(x * 1.3 - t * 0.03, uv.y * 2.8), 5);
  vec3 deckCol = mix(vec3(0.47, 0.49, 0.51), vec3(0.29, 0.32, 0.35), smoothstep(base, 1.05, uv.y)) + tex * 0.05;
  float soft = 0.025 + 0.02 * fbm(vec2(x * 3.5 - t * 0.05, 9.0), 3);
  float a = smoothstep(base - soft, base + soft, uv.y + 0.04 * tex);
  // ragged wisps under the base, and the cloud lying down over the hill
  float wisp = smoothstep(0.1, 0.45, fbm(vec2(x * 3.0 - t * 0.06, uv.y * 9.0), 4)) * smoothstep(base - 0.12, base, uv.y);
  a = max(a, wisp * 0.55);
  a = max(a, aHill * smoothstep(base - 0.1, base + 0.03, uv.y) * (0.7 + 0.3 * tex));
  col = mix(col, deckCol, a);
  // drizzle: fine, faint, slanting with the wind
  float dz = gnoise(vec2((x - uv.y * 0.12) * 190.0, uv.y * 4.0 + t * 3.5));
  col -= 0.03 * smoothstep(0.45, 0.95, dz) * smoothstep(base, base - 0.25, uv.y) * smoothstep(near, near + 0.1, uv.y);
  return col;
}
#endif

#if GENUS == 1
// ── 1 Stratocumulus: grey and white lumps in a sheet and in rolls, with gaps of sky between ──
float scD(vec2 q) {
  float w = worleyS(q * vec2(0.75, 1.0), 7.0) + 0.12;
  float big = fbm(q * 0.2 + 3.0, 3);
  return smoothstep(0.86, 0.22, w + 0.26 * fbm(q * 1.5, 4) - big * 0.4);
}
vec3 strato() {
  float hz = 0.13;
  vec3 col = sky(vec3(0.42, 0.52, 0.62), vec3(0.82, 0.73, 0.62), vec2(-0.1, 0.22), 0.6);
  vec2 q = deck(hz, 0.42, 0.42) * 4.6;
  q -= vec2(0.9, 0.4) * t * 0.16;
  float far = smoothstep(0.0, 0.25, uv.y - hz);
  float d = scD(q);
  float e = 1.5 / uRes.y;
  // shading in screen space: the side toward the low sun is lit, the far side and the thick middles are grey
  vec2 keep = uv;
  uv.x -= e * 3.0; uv.y -= e;
  vec2 ql = deck(hz, 0.42, 0.42) * 4.6 - vec2(0.9, 0.4) * t * 0.16;
  uv = keep;
  float dl = scD(ql);
  float lit = clamp((d - dl) * 5.0 + 0.45, 0.0, 1.0);
  vec3 body = mix(vec3(0.66, 0.66, 0.67), vec3(0.33, 0.36, 0.41), smoothstep(0.25, 1.0, d));
  vec3 cl = mix(body * 0.85, body + SUN * 0.35 * (0.4 + 0.6 * smoothstep(0.7, 0.0, uv.x)), lit);
  cl = mix(cl, vec3(0.68, 0.66, 0.64), smoothstep(0.3, 0.0, uv.y - hz) * 0.75); // distance
  col = mix(col, cl, smoothstep(0.12, 0.42, d) * far);
  return land(col, hz, 0.03, vec3(0.6, 0.56, 0.52), 3.0);
}
#endif

#if GENUS == 2
// ── 2 Cumulus: separate heaps, bright where the sun catches them, flat bases all at one height ──
float heapSd(vec2 q, float seed, float cut, int oct) {
  float h1 = hash12(vec2(seed, 1.0)), h2 = hash12(vec2(seed, 2.0));
  float d = length(q - vec2(0.0, 0.42)) - 0.5;
  d = smin(d, length(q - vec2(-0.52, 0.28)) - 0.33 - 0.05 * h1, 0.14);
  d = smin(d, length(q - vec2(0.54, 0.3)) - 0.34, 0.14);
  d = smin(d, length(q - vec2(-0.22, 0.8)) - 0.36, 0.12);
  d = smin(d, length(q - vec2(0.24, 0.84)) - 0.34 - 0.05 * h2, 0.12);
  d = smin(d, length(q - vec2(0.02, 1.1)) - 0.27, 0.12);
  d = smin(d, length(q - vec2(-0.86, 0.14)) - 0.2, 0.12);
  d = smin(d, length(q - vec2(0.9, 0.15)) - 0.21, 0.12);
  d -= 0.1 * (billow(q * 3.3 + vec2(seed * 7.0, -t * 0.05), oct) - 0.55);
  return mix(d, max(d, -q.y), cut);
}
// all the heaps: .x the nearest surface (negative inside), drifting right
float cuSd(vec2 at, float cut, int oct) {
  float span = asp + 1.4;
  float base = 0.34;
  float d = 1.0;
  vec3 hs[3] = vec3[3](vec3(0.44, 0.31, 1.0), vec3(1.1, 0.17, 7.0), vec3(0.08, 0.09, 13.0));
  for (int i = 0; i < 3; i++) {
    float cx = mod(hs[i].x * asp + t * 0.008 + 0.7, span) - 0.7;
    vec2 q = (at - vec2(cx, base)) / hs[i].y;
    if (abs(q.x) < 1.3 && q.y < 1.5 && q.y > -0.1) d = min(d, heapSd(q, hs[i].z, cut, oct) * hs[i].y);
  }
  return d;
}
vec3 cumulus() {
  float hz = 0.16;
  vec3 col = sky(vec3(0.33, 0.46, 0.6), vec3(0.82, 0.71, 0.58), vec2(-0.15, 0.22), 0.7);
  float a = smoothstep(0.004, -0.008, cuSd(p, 1.0, 4));
  if (a > 0.001) {
    float d = cuSd(p, 0.0, 4);
    // how much heap lies between here and the sun (up and to the left), marched toward it
    vec2 L = normalize(vec2(-1.0, 0.55));
    float tau = 0.0;
    for (int i = 1; i <= 5; i++) tau += clamp(-cuSd(p + L * 0.022 * float(i), 0.0, 2) * 12.0, 0.0, 1.0);
    float light = exp(-tau * 0.5);
    float e = 0.005;
    vec2 g = vec2(cuSd(p + vec2(e, 0.0), 0.0, 2) - d, cuSd(p + vec2(0.0, e), 0.0, 2) - d) / e;
    float lam = clamp(dot(normalize(vec3(g, 0.7)), normalize(vec3(-1.0, 0.55, 0.5))) * 0.5 + 0.5, 0.0, 1.0);
    float edge = smoothstep(-0.03, 0.0, d);
    float hgt = smoothstep(0.34, 0.62, p.y);
    vec3 shade = mix(vec3(0.36, 0.39, 0.46), vec3(0.56, 0.61, 0.7), hgt);
    float l = clamp(light * mix(0.7, 1.2, lam) + edge * 0.15 * lam, 0.0, 1.0);
    vec3 cl = mix(shade, WARMWHITE, l);
    cl = mix(cl, vec3(0.42, 0.43, 0.47), smoothstep(0.39, 0.34, p.y) * 0.65); // the flat base, in its own shade
    col = mix(col, cl, a);
  }
  return land(col, hz, 0.035, vec3(0.64, 0.6, 0.55), 5.0);
}
#endif

#if GENUS == 3
// ── 3 Cumulonimbus: a mountain of cloud on a broad, dark, flat base; its turrets lit gold on the side toward the low
// sun, the rest in its own slate shade; its top frozen into an anvil of ice, flat along the ceiling of the weather and
// combed out downwind; a shaft of rain under it; lightning inside ──
const float CB_BASE = 0.27; // the flat base
float cbX() { return max(0.3 * asp + 0.03, 0.29); }
// the turrets of the tower: x from its middle, y up the plate, radius
const vec3 CB_TURRETS[16] = vec3[16](
  vec3(-0.13, 0.36, 0.11), vec3(0.0, 0.37, 0.14), vec3(0.14, 0.35, 0.1), vec3(-0.225, 0.31, 0.055),
  vec3(0.225, 0.305, 0.06), vec3(-0.09, 0.5, 0.11), vec3(0.07, 0.49, 0.12), vec3(-0.175, 0.45, 0.06),
  vec3(0.185, 0.44, 0.065), vec3(-0.04, 0.62, 0.1), vec3(0.09, 0.63, 0.085), vec3(-0.125, 0.585, 0.055),
  vec3(0.0, 0.73, 0.08), vec3(0.1, 0.745, 0.065), vec3(-0.075, 0.71, 0.05), vec3(0.05, 0.81, 0.065));
float cbTowerSd(vec2 q, int oct) {
  vec2 r = q - vec2(cbX(), 0.0);
  float v = clamp((q.y - CB_BASE) / 0.55, 0.0, 1.0);
  r.x -= 0.05 * v * v; // leaning a little downwind as it climbs
  float d = 1.0;
  for (int i = 0; i < 16; i++) d = smin(d, length(r - CB_TURRETS[i].xy) - CB_TURRETS[i].z, 0.028);
  // a broad flat shelf for it all to stand on
  vec2 sb = abs(r - vec2(0.0, CB_BASE + 0.03)) - vec2(0.21, 0.035);
  d = smin(d, length(max(sb, 0.0)) + min(max(sb.x, sb.y), 0.0) - 0.035, 0.04);
  // cauliflower at two sizes: rounded heads, sharp creases between them
  float tz = smoothstep(CB_BASE + 0.01, CB_BASE + 0.1, q.y);
  d += tz * 0.045 * (billow(q * 6.0 + vec2(2.0, -t * 0.012), oct) - 0.55);
  d += tz * 0.014 * (billow(q * 21.0 + vec2(7.0, -t * 0.02), max(oct - 2, 1)) - 0.55);
  return d;
}
// the anvil: thickest where the tower punches into it, its top flat, its underside rising and thinning downwind to the
// edge of the plate; a short blunt overhang upwind
float cbAnvilSd(vec2 q) {
  float cx = cbX() + 0.04;
  float dx = q.x - cx;
  float run = clamp(dx / max(asp - cx, 0.35), 0.0, 1.3);
  float hump = exp(-dx * dx / 0.012);
  float top = 0.925 + 0.03 * hump - 0.015 * run + 0.006 * fbm(vec2(q.x * 7.0 - t * 0.02, 4.0), 3);
  float under = 0.8 - 0.04 * hump + 0.075 * smoothstep(-0.05, 1.0, run) + 0.012 * fbm(vec2(q.x * 4.0 - t * 0.015, 8.0), 3);
  float mid = (top + under) * 0.5;
  float hh = max((top - under) * 0.5, 0.004);
  float R = min(hh, 0.05);
  vec2 b = vec2(cx - 0.21 - q.x, abs(q.y - mid) - hh) + R;
  float d = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - R;
  // lumpy where it is new, near the tower; smooth and fibrous where it has run out
  return d + 0.02 * (1.0 - smoothstep(0.0, 0.6, run)) * (billow(q * 9.0 + vec2(-t * 0.01, 3.0), 3) - 0.55);
}
float cbSd(vec2 q, int oct) {
  return smin(cbTowerSd(q, oct), cbAnvilSd(q), 0.06);
}
// the tower seen as a hill of light: a dome over its outline, turrets on the dome
float cbHeight(vec2 q, int oct) {
  return 0.28 * sqrt(max(-cbSd(q, oct), 0.0));
}
vec3 cumulonimbus() {
  float hz = 0.15;
  vec3 col = sky(vec3(0.21, 0.26, 0.32), vec3(0.78, 0.61, 0.45), vec2(-0.12, 0.17), 0.95);
  float cx = cbX();
  // the rain: a dark shaft under the base, carried a little downwind as it falls, in streaks, thinning to the ground
  float rx = p.x - cx - 0.02 - (CB_BASE - p.y) * 0.4;
  float shaft = smoothstep(0.19, 0.06, abs(rx + 0.03 * gnoise(vec2(p.y * 6.0, 2.0)))) * step(p.y, CB_BASE + 0.02);
  shaft *= smoothstep(hz * 0.6, hz + 0.03, p.y);
  float streak = 0.62 + 0.38 * gnoise(vec2((rx - p.y * 0.1) * 70.0, p.y * 1.5 + t * 1.6));
  col = mix(col, mix(vec3(0.24, 0.26, 0.3), vec3(0.15, 0.17, 0.2), smoothstep(CB_BASE - 0.06, CB_BASE, p.y)), shaft * streak * 0.85);
  vec2 fp = vec2(uFlashAt.x * asp, uFlashAt.y);
  float glow = exp(-length((p - fp) * vec2(1.0, 0.75)) * 7.0);
  // (only near the tower, or up at the anvil, is there any cloud to work out)
  bool near = (abs(p.x - cx) < 0.4 && p.y > CB_BASE - 0.02) || p.y > 0.72;
  float d = near ? cbSd(p, 5) : 1.0;
  float inAnvil = smoothstep(0.79, 0.88, p.y + 0.02 * smoothstep(cx, cx + 0.3, p.x));
  float a = smoothstep(px * 1.2, -px * 1.5, d) * smoothstep(CB_BASE - px, CB_BASE + px, p.y + 0.0015 * gnoise(vec2(p.x * 30.0, 1.0)));
  if (a > 0.001) {
    // how much cloud lies between here and the low sun on the left, marched toward it
    vec2 L = normalize(vec2(-1.0, 0.2));
    float tau = 0.0;
    for (int i = 1; i <= 6; i++) tau += clamp(-cbSd(p + L * 0.024 * float(i), 2) * 12.0, 0.0, 1.0);
    float light = exp(-tau * 0.3);
    // the turrets, each lit on its sunward side
    float e = 0.004;
    float h0 = cbHeight(p, 4);
    vec2 g = vec2(cbHeight(p + vec2(e, 0.0), 4) - h0, cbHeight(p + vec2(0.0, e), 4) - h0) / e;
    vec3 n = normalize(vec3(-g, 0.55));
    float lam = clamp(dot(n, normalize(vec3(-1.0, 0.3, 0.45))), 0.0, 1.0);
    float hgt = smoothstep(CB_BASE, 0.85, p.y);
    vec3 shade = mix(vec3(0.2, 0.22, 0.27), vec3(0.4, 0.43, 0.5), hgt);
    vec3 lit = mix(SUN * 0.98, WARMWHITE, hgt);
    float l = clamp(light * (0.12 + 1.0 * lam) + 0.1 * lam, 0.0, 1.0);
    vec3 cl = mix(shade, lit, l);
    // the anvil is ice: lit warm on its top and upwind end, shaded under, cooling and thinning as it runs downwind
    float down = smoothstep(cx, asp + 0.05, p.x);
    float lift = smoothstep(0.82, 0.95, p.y);
    float fib = fbm(vec2(p.x * 1.4 - t * 0.015, p.y * 34.0), 4);
    vec3 under = mix(vec3(0.3, 0.32, 0.38), vec3(0.5, 0.52, 0.58), down);
    vec3 top = mix(vec3(1.0, 0.85, 0.68), vec3(0.8, 0.81, 0.86), down);
    vec3 ice = mix(under, top, lift * lift * (0.75 + 0.25 * lam)) * (1.0 + 0.1 * fib);
    cl = mix(cl, ice, inAnvil);
    a *= 1.0 - inAnvil * smoothstep(0.4, 1.15, down + 0.3 * fib) * 0.75;
    // the base, dark over the rain
    cl = mix(cl, vec3(0.13, 0.145, 0.17), smoothstep(CB_BASE + 0.1, CB_BASE + 0.005, p.y) * 0.85);
    cl += vec3(0.7, 0.77, 1.0) * uFlash * (glow * 1.5 + 0.1) * smoothstep(0.02, -0.08, d) * (1.0 - inAnvil * 0.5);
    col = mix(col, cl, a);
  }
  col = land(col, hz, 0.03, vec3(0.52, 0.46, 0.4), 11.0);
  return col * (1.0 + uFlash * 0.06);
}
#endif

#if GENUS == 4
// ── 4 Nimbostratus: thick, dark, ragged underneath, no sun anywhere; steady rain ──
vec3 nimbo() {
  float x = uv.x * asp;
  vec3 col = mix(vec3(0.5, 0.52, 0.53), vec3(0.45, 0.47, 0.49), smoothstep(0.1, 0.42, uv.y));
  col = land(col, 0.13, 0.06, vec3(0.24, 0.26, 0.27), 17.0);
  // rain: grey curtains of it over the land, slanting right, heavier in places
  float rx = x - (0.46 - uv.y) * 0.22;
  float curtain = smoothstep(-0.15, 0.35, fbm(vec2(rx * 1.5 - t * 0.04, 1.0), 3));
  float r1 = 0.5 + 0.5 * gnoise(vec2(rx * 90.0, uv.y * 1.6 + t * 5.0));
  float r2 = smoothstep(0.2, 0.9, gnoise(vec2(rx * 300.0 + 9.0, uv.y * 3.0 + t * 9.5)));
  float veil = (0.35 + 0.45 * curtain) * smoothstep(0.47, 0.2, uv.y);
  veil *= mix(0.45, 1.0, smoothstep(0.03, 0.1, uv.y));
  col = mix(col, vec3(0.5, 0.52, 0.54), veil * 0.8);
  col += (r1 * 0.05 + r2 * 0.05) * (0.4 + 0.6 * curtain) * smoothstep(0.03, 0.12, uv.y) * smoothstep(0.5, 0.35, uv.y);
  // the deck: dark, mottled, sagging
  float base = 0.45 + 0.05 * fbm(vec2(x * 1.6 - t * 0.04, 4.0), 5);
  float tex = 1.5 * fbm(vec2(x * 1.2 - t * 0.03, uv.y * 2.2), 5);
  float mot = billow(vec2(x * 2.2 - t * 0.035, uv.y * 4.0), 4);
  vec3 deckCol = mix(vec3(0.32, 0.34, 0.37), vec3(0.22, 0.24, 0.27), smoothstep(base, 1.1, uv.y)) + tex * 0.05 - (mot - 0.5) * 0.05;
  float a = smoothstep(base - 0.03, base + 0.035, uv.y + tex * 0.06);
  col = mix(col, deckCol, a);
  // scud: torn, darker fragments under the base, faster than the deck
  float sc = fbm(vec2(x * 1.6 - t * 0.1, uv.y * 4.0), 5);
  float scud = 0.6 * smoothstep(0.12, 0.4, sc) * smoothstep(0.27, 0.36, uv.y) * smoothstep(base + 0.03, base - 0.07, uv.y);
  col = mix(col, vec3(0.22, 0.24, 0.26), scud * 0.9);
  return col;
}
#endif

#if GENUS == 5
// ── 5 Altostratus: a grey or bluish sheet; the sun as through ground glass, and no halo ──
vec3 altostratus() {
  float x = uv.x * asp;
  vec2 sp = vec2(0.36 * asp, 0.6);
  vec3 col = mix(vec3(0.62, 0.64, 0.66), vec3(0.4, 0.47, 0.56), smoothstep(0.0, 1.0, uv.y));
  float thick = 0.5 + 0.5 * fbm(vec2(x * 1.1 - t * 0.02, uv.y * 1.5), 4);
  float fib = fbm(vec2(x * 1.2 - t * 0.025, uv.y * 8.5), 5);
  col += fib * 0.035 - thick * 0.06;
  // the sun: a blurred, watery disc whose edge you cannot find; it brightens and dims as the sheet thins and thickens
  float r = length(p - sp);
  float pass = 1.2 - thick * 0.8;
  col += vec3(1.0, 0.96, 0.86) * pass * (0.55 * exp(-r * r / 0.004) + 0.22 * exp(-r * r / 0.03) + 0.07 * exp(-r * 3.0));
  col += SUN * 0.08 * exp(-length(p - vec2(-0.1, 0.1)) * 2.0);
  return land(col, 0.06, 0.018, vec3(0.56, 0.57, 0.58), 23.0);
}
#endif

#if GENUS == 6
// ── 6 Altocumulus: patches and rolls of rounded cloudlets, each with a shaded side ──
float acD(vec2 q) {
  float rows = 0.5 + 0.5 * sin(q.y * 1.15 + fbm(q * 0.3, 2) * 2.5);
  float w = worleyS(q, 9.0) + 0.1;
  float patchy = smoothstep(-0.3, 0.15, fbm(q * 0.12 + 5.0, 3));
  float r = 0.34 + 0.14 * rows;
  return smoothstep(r + 0.16, r - 0.2, w + 0.16 * fbm(q * 2.2, 4)) * patchy;
}
vec2 acQ() { return deck(0.05, 0.5, 0.5) * vec2(10.0, 12.0) - vec2(0.9, 0.4) * t * 0.35; }
vec3 altocumulus() {
  float hz = 0.05;
  vec3 col = sky(vec3(0.29, 0.43, 0.6), vec3(0.8, 0.7, 0.6), vec2(-0.12, 0.18), 0.6);
  float far = smoothstep(0.08, 0.42, uv.y - hz);
  float d = acD(acQ());
  // shading from the density's slope in screen space: lit toward the sun (left), shaded away from it
  float e = 2.0 / uRes.y;
  vec2 keep = uv;
  uv.x += e; float dx = acD(acQ());
  uv = keep; uv.y += e; float dy = acD(acQ());
  uv = keep;
  vec3 n = normalize(vec3((dx - d) * 3.0, (dy - d) * 3.0, 0.6));
  float lam = clamp(dot(n, normalize(vec3(-1.0, 0.35, 0.55))), 0.0, 1.0);
  vec3 cl = mix(vec3(0.44, 0.49, 0.58), WARMWHITE, smoothstep(0.15, 0.95, lam));
  cl = mix(cl, vec3(0.78, 0.74, 0.7), smoothstep(0.35, 0.0, uv.y - hz) * 0.65);
  col = mix(col, mix(cl, vec3(0.76, 0.73, 0.7), 1.0 - far), smoothstep(0.05, 0.6, mix(0.35, d, far)) * smoothstep(0.0, 0.1, uv.y - hz));
  return land(col, hz, 0.014, vec3(0.62, 0.58, 0.55), 29.0);
}
#endif

#if GENUS == 7
// ── 7 Cirrostratus: a thin, milky veil; a 22° halo round the sun (to scale: each plate is a 74° wide view) ──
vec3 cirrostratus() {
  float x = uv.x * asp;
  vec2 sp = vec2(0.5 * asp, 0.48);
  vec3 col = mix(vec3(0.6, 0.67, 0.75), vec3(0.28, 0.44, 0.65), smoothstep(-0.1, 1.1, uv.y));
  float veil = 0.5 + 0.5 * fbm(vec2(x * 0.9 - t * 0.02, uv.y * 3.6), 5);
  float fib = fbm(vec2(x * 1.6 - t * 0.025, uv.y * 13.0), 4);
  float r = length(p - sp);
  float R = 0.268 * asp;
  // inside 22° no light is bent toward you: the sky within the ring is a shade darker
  col *= 1.0 - 0.035 * smoothstep(R, R * 0.5, r) * smoothstep(R * 0.15, R * 0.45, r);
  col = mix(col, vec3(0.86, 0.88, 0.91), clamp(veil * 0.42 + fib * 0.12, 0.0, 1.0));
  // the ring: a sharp, faintly red inner edge fading out to white, brighter where the veil is thicker
  float ring = smoothstep(R - 0.007, R + 0.004, r) * exp(-max(r - R, 0.0) / (0.06 * asp));
  vec3 ringCol = mix(vec3(1.0, 0.7, 0.52), vec3(0.95, 0.97, 1.0), smoothstep(R, R + 0.03 * asp, r));
  col += ringCol * ring * (0.04 + 0.2 * veil * veil);
  // the sun through the veil
  col += vec3(1.0, 0.97, 0.9) * (exp(-r * r / 0.0005) * 1.2 + exp(-r * 10.0) * 0.35 + exp(-r * 2.6) * 0.14);
  return col;
}
#endif

#if GENUS == 8
// ── 8 Cirrocumulus: tiny grains and ripples in rows, no shading at all (a mackerel sky) ──
vec3 cirrocumulus() {
  vec3 col = sky(vec3(0.24, 0.39, 0.62), vec3(0.72, 0.71, 0.7), vec2(-0.15, 0.08), 0.55);
  float hz = -0.45;
  vec2 q = deck(hz, 0.9, 0.5);
  float z = q.y;
  q -= vec2(0.9, 0.4) * t * 0.02;
  float patchy = smoothstep(-0.2, 0.18, fbm(q * vec2(1.0, 1.4) + 2.0, 4));
  float f = 90.0;
  float wave = sin((q.y * 1.7 + q.x * 0.45 + 0.45 * fbm(q * 1.4, 3)) * f * 0.42);
  vec2 gq = q * vec2(f, f * 1.15);
  float g = worley(gq);
  // how many pixels one grain covers here: below about three, keep only their average
  float pxg = uRes.x / (asp * z * f);
  float sharp = smoothstep(2.0, 5.0, pxg);
  // grains, uneven in size and brightness; the rows fray at their edges
  float size = 0.46 + 0.1 * gnoise(gq * 0.23);
  float dots = smoothstep(size, size - 0.28, g) * (0.7 + 0.3 * gnoise(gq * 0.41 + 3.0));
  float band = smoothstep(-0.5, 0.5, wave * sharp + (1.0 - sharp) * 0.3 + 0.35 * gnoise(gq * 0.15));
  float grains = mix(0.32, dots, sharp) * band;
  float a = grains * patchy;
  col = mix(col, vec3(0.84, 0.85, 0.87), patchy * (0.08 + 0.08 * band));
  col = mix(col, vec3(0.98, 0.93, 0.87), clamp(a, 0.0, 1.0) * 0.85);
  return col;
}
#endif

#if GENUS == 9
// ── 9 Cirrus: fine filaments, hooks and streaks of ice; mares' tails ──
// one hook: a tuft on the right (downwind), its fall streak trailing back and down, then out level
float hook(vec2 head, float L, float H, float w) {
  float u = (head.x - p.x) / L;
  if (u < -0.12 || u > 1.05) return 0.0;
  float uc = clamp(u, 0.0, 1.0);
  float yc = head.y - H * (1.0 - (1.0 - uc) * (1.0 - uc)) + 0.012 * smoothstep(0.0, -0.1, u);
  float slope = 2.0 * H * (1.0 - uc) / L;
  float dd = (p.y - yc) / sqrt(1.0 + slope * slope);
  float width = mix(w * 2.4, w * 0.7, uc);
  float fibres = smoothstep(-0.35, 0.8, gnoise(vec2(uc * 3.0 + head.x * 9.0, dd / width * 2.6)));
  float breakup = 0.55 + 0.45 * gnoise(vec2(uc * 7.0 + head.y * 13.0, 1.0));
  return exp(-dd * dd / (width * width)) * pow(1.0 - uc, 1.1) * fibres * breakup * smoothstep(-0.12, 0.02, u);
}
vec3 cirrus() {
  vec3 col = sky(vec3(0.16, 0.29, 0.52), vec3(0.63, 0.68, 0.73), vec2(-0.2, 0.05), 0.55);
  vec2 q = vec2(p.x - t * 0.012, p.y);
  float warp = fbm(q * vec2(0.6, 1.5), 3);
  vec2 s = q + vec2(0.0, warp * 0.2);
  float fibre = pow(1.0 - abs(gnoise(vec2(s.x * 1.6, s.y * 34.0))), 6.0);
  float fibre2 = pow(1.0 - abs(gnoise(vec2(s.x * 2.4 + 5.0, s.y * 61.0))), 8.0);
  float streak = smoothstep(-0.04, 0.36, fbm(vec2(s.x * 0.75, s.y * 4.2), 4));
  float d = streak * (0.14 + 0.5 * fibre + 0.4 * fibre2) * smoothstep(0.02, 0.3, uv.y);
  float span = asp + 0.7;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float hx = mod(hash12(vec2(fi, 3.0)) * span + t * 0.014, span) - 0.05;
    float hy = 0.5 + 0.42 * hash12(vec2(fi, 7.0));
    float L = 0.22 + 0.2 * hash12(vec2(fi, 11.0));
    float H = 0.06 + 0.1 * hash12(vec2(fi, 13.0));
    d += hook(vec2(hx, hy), L, H, 0.008) * 0.6;
  }
  col = mix(col, vec3(0.97, 0.95, 0.92), clamp(d, 0.0, 1.0) * 0.85);
  return col;
}
#endif

void main() {
  vec2 frag = gl_FragCoord.xy - uOrigin;
  uv = frag / uRes;
  asp = uRes.x / uRes.y;
  p = vec2(uv.x * asp, uv.y);
  px = 1.2 / uRes.y;
  t = uTime;
#if GENUS == 0
  vec3 col = stratus();
#elif GENUS == 1
  vec3 col = strato();
#elif GENUS == 2
  vec3 col = cumulus();
#elif GENUS == 3
  vec3 col = cumulonimbus();
#elif GENUS == 4
  vec3 col = nimbo();
#elif GENUS == 5
  vec3 col = altostratus();
#elif GENUS == 6
  vec3 col = altocumulus();
#elif GENUS == 7
  vec3 col = cirrostratus();
#elif GENUS == 8
  vec3 col = cirrocumulus();
#else
  vec3 col = cirrus();
#endif
  // a print's grade: a soft shoulder, a little warmth in the lights, the corners down
  col = max(col, 0.0);
  col = col / (1.0 + col * 0.18) * 1.1;
  col = mix(col, col * vec3(1.03, 1.0, 0.96), smoothstep(0.5, 1.0, dot(col, vec3(0.33))));
  vec2 v = uv - 0.5;
  col *= 1.0 - 0.28 * dot(v * vec2(0.9, 1.1), v * vec2(0.9, 1.1));
  col += (hash12(gl_FragCoord.xy + fract(uTime * 7.0) * 97.0) - 0.5) * (2.0 / 255.0);
  outColor = vec4(col * uFade, uFade);
}`;
// @frag-end

// ── the module ──────────────────────────────────────────────────────────────────────────────────────────────────
const STILL = 12; // the moment every plate was composed at: stills are drawn here, and the live clock starts here
// each genus's band of sky, km: [lo, hi] solid, then [lo, hi] dashed where it reaches past its level
const BANDS = [[0, 2], [0, 2], [0, 2, 2, 13], [0, 13], [2, 7, 0, 2], [2, 7], [2, 7], [5, 13], [5, 13], [5, 13]];
// the scroll's staircase: every plate stands still in front of you for HOLD of its step, then the next comes in (eased
// in and out); the first and last stand a little longer (LEAD of a step more), as the climb begins and ends
const HOLD = 0.44;
const LEAD = 0.3;
const STEPS = 9 + 2 * LEAD;
const stairs = (u) => {
  const i = Math.floor(u);
  const k = clamp((u - i - HOLD / 2) / (1 - HOLD));
  return clamp(i + k * k * (3 - 2 * k), 0, 9);
};
const uAt = (progress) => clamp(progress) * STEPS - LEAD; // the pin's progress, in plates
const smooth01 = (v) => {
  const k = clamp(v);
  return k * k * (3 - 2 * k);
};
const progressAt = (i) => (i + LEAD) / STEPS; // where plate i stands still in the middle of its step
// a plate that has gone by fades out over this much of a step, before the window's soft left edge can cut it
const GONE = 0.2;
const altAt = (pos) => {
  const i = clamp(Math.floor(pos), 0, CLIMB.length - 2);
  return lerp(CLIMB[i], CLIMB[i + 1], clamp(pos - i, 0, 1));
};
// the ICAO standard atmosphere: 15 °C and 1013.25 hPa at sea level, 6.5 °C colder each km to 11 km, then level
function isa(km) {
  const h = km * 1000;
  if (h <= 11000) {
    const T = 288.15 - 0.0065 * h;
    return { t: T - 273.15, p: 1013.25 * Math.pow(T / 288.15, 5.25588) };
  }
  return { t: -56.5, p: 226.32 * Math.exp(-(h - 11000) / 6341.62) };
}
// where water boils at that pressure (Antoine's equation, good from 1 to 100 °C)
const boil = (hPa) => 1730.63 / (8.07131 - Math.log10(hPa * 0.750062)) - 233.426;
const minus = (v, d = 1) => (v < -0.05 ? "\u2212" : "") + Math.abs(v).toFixed(d);
const hex = (v) => {
  const m = /#([0-9a-f]{6})/i.exec(v || "");
  const n = m ? parseInt(m[1], 16) : 0;
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
// a printout is laid out at the paper's width before scripts hear of it: while printing, nothing changes its mode or
// measures itself again, so the page that was counted is the page that prints
const printing = matchMedia("print");

export default function init(root) {
  const pin = $("[data-clouds-pin]", root);
  const view = $("[data-clouds-view]", root);
  const track = $("[data-clouds-track]", root);
  const canvas = $("[data-clouds-gl]", root);
  const cards = $$(".clouds__card", root);
  const plates = cards.map((c) => $(".clouds__plate", c));
  const cells = $$("[data-go]", root);
  if (!pin || !view || !track || !canvas || cards.length !== 10 || plates.some((p) => !p)) return;
  const names = cards.map((c) => $(".clouds__name", c)?.textContent.trim() || "");
  const ui = {
    sky: $("[data-clouds-sky]", root),
    gauge: $("[data-clouds-gauge]", root),
    scale: $(".clouds__scale", root),
    mark: $("[data-clouds-mark]", root),
    band: $("[data-clouds-band]", root),
    reels: Object.fromEntries($$("[data-reel]", root).map((r) => [r.dataset.reel, r])),
    temp: $("[data-clouds-temp]", root),
    hpa: $("[data-clouds-hpa]", root),
    boil: $("[data-clouds-boil]", root),
    prog: $("[data-clouds-prog]", root),
    status: $("[data-clouds-status]", root),
  };

  // WebGL is made when the plates are first wanted (want(), below): until then nothing touches the GPU from here
  let G = null;
  let canGL = !!window.WebGL2RenderingContext; // false too once a context could not be had
  let glOk = canGL; // ...and while the context is lost
  let stale = false; // a context came back while every plate was a still: its programs are built again when needed
  let quiet = false; // the page has had its quiet moment after the intro: a mode that draws live may build now
  let mode = ""; // "journey" (pinned climb) | "row" (swipe) | "grid" (an atlas at rest)
  let live = false; // plates drawn every frame (journey, row) rather than once as stills
  let st = null; // the pin
  let pos = 0; // the plate in front of you, fractional (0..9), as shown
  let target = 0;
  let cur = -1; // the whole plate in front
  let x = 0; // the track's offset (journey)
  let clock = STILL;
  let quality = 1;
  let slow = 0;
  let slowN = 0;
  let lastNow = 0;
  let stopLoop = null;
  let dirty = false; // draw on the next frame, whatever else (a plate's program has just become ready)
  const shown = cards.map(() => false); // the plate shows what WebGL drew (or baked); its painting has stepped aside
  const seen = cards.map(() => false); // ...and has done so before, since its program was built: no crossfade again
  const fading = [];
  const geo = { rects: [], pitch: 1, vw: 0, vh: 0, cw: 0, ch: 0, scale: 1, slot: 0, fade: 0, railH: 0, readH: 0, scaleW: 0 };
  const fades = cards.map(() => 1);
  const flash = { next: STILL + 3, at: 0, x: 0.36, y: 0.55 };
  let drift = 0; // the time a gust has added to the clouds' own (they run on with it)
  const gust = { at: -9, s: 0 };

  // ── measuring: where every plate sits in the canvas (transform-free), and the canvas's own size ──
  function measure() {
    if (printing.matches) return;
    // the climb: every text block as tall as the tallest, so the plates above them all stand the same height
    root.style.removeProperty("--cl-txt");
    if (mode === "journey") {
      const tallest = Math.max(...cards.map((c) => $(".clouds__txt", c)?.offsetHeight || 0));
      if (tallest) root.style.setProperty("--cl-txt", `${Math.ceil(tallest)}px`);
    }
    const tr = track.getBoundingClientRect();
    const vr = view.getBoundingClientRect();
    geo.rects = plates.map((pl) => {
      const r = pl.getBoundingClientRect();
      return { x: r.left - tr.left, y: r.top - vr.top + (mode === "journey" ? 0 : view.scrollTop), w: r.width, h: r.height };
    });
    geo.pitch = pitchNow();
    geo.vw = view.clientWidth;
    geo.vh = view.clientHeight;
    if (mode === "journey") {
      geo.slot = geo.rects[0].x; // the track's left padding: where the plate in front stands
      geo.fade = geo.slot - 40; // where the view's mask has hidden a plate that has gone by
      geo.cw = geo.vw;
    } else geo.cw = track.offsetWidth;
    geo.ch = geo.vh;
    geo.railH = ui.gauge?.clientHeight || 0;
    geo.readH = ui.mark?.offsetHeight || 0;
    geo.scaleW = ui.scale?.clientWidth || 0;
    lastPos = NaN; // the plates may have moved under the same reading: place them again
    if (live) sizeCanvas();
  }
  const pitchNow = () => Math.max(1, cards[1].getBoundingClientRect().left - cards[0].getBoundingClientRect().left);
  function sizeCanvas() {
    let s = Math.min(window.devicePixelRatio || 1, 1.5) * quality;
    s = Math.min(s, 4000 / Math.max(1, geo.cw), 4000 / Math.max(1, geo.ch)); // a row's canvas spans all ten plates
    geo.scale = s;
    const w = Math.max(1, Math.round(geo.cw * s));
    const h = Math.max(1, Math.round(geo.ch * s));
    canvas.style.width = `${geo.cw}px`;
    canvas.style.height = `${geo.ch}px`;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  // ── drawing ──
  // lightning in the cumulonimbus, every five to thirteen seconds
  function scheduleFlash() {
    if (clock <= flash.next) return;
    flash.at = clock;
    flash.next = clock + 5 + Math.random() * 8;
    flash.x = 0.28 + Math.random() * 0.1;
    flash.y = 0.42 + Math.random() * 0.24;
  }
  function flashLevel() {
    if (calm) return 0;
    const k = clock - flash.at;
    if (k < 0 || k > 1.2) return 0;
    // a stroke, and the return stroke a beat later, both dying fast
    return Math.min(1, Math.exp(-k * 18) + (k > 0.12 ? 0.75 * Math.exp(-(k - 0.12) * 13) : 0));
  }
  // a plate changes over from its painting to what WebGL drew: the first time since its program was built, with a short
  // crossfade (a plain swap under reduced motion); after that (a new mode, a new still) at once, as it always did
  function show(i, fade) {
    if (shown[i]) return;
    shown[i] = true;
    const c = cards[i];
    if (fade && !seen[i] && !calm && inView(plates[i])) {
      c.classList.add("is-fading");
      clearTimeout(fading[i]);
      fading[i] = setTimeout(() => c.classList.remove("is-fading"), 900);
    }
    seen[i] = true;
    c.classList.add("is-drawn");
  }
  // (a plate out of sight changes over at once: no one is there to see it)
  const inView = (el) => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };
  function unshow(i) {
    shown[i] = false;
    cards[i].classList.remove("is-drawn", "is-fading");
  }
  function render() {
    if (!G || !glOk) return;
    const gl = G.gl;
    const s = geo.scale;
    const H = canvas.height;
    let lo = -Infinity;
    let hi = Infinity;
    if (mode === "journey") {
      G.clear();
      lo = geo.fade;
      hi = geo.vw;
    } else {
      lo = view.scrollLeft - geo.pitch;
      hi = view.scrollLeft + geo.vw + geo.pitch;
    }
    let drew = 0;
    for (let i = 0; i < 10; i++) {
      const r = geo.rects[i];
      if (!r) continue;
      const left = r.x + (mode === "journey" ? x : 0);
      if (left + r.w < lo || left > hi) {
        // out of the climb's window: no one sees the change, and the plate is drawn on the frame it comes back in
        if (mode === "journey" && G.ready(i)) show(i, false);
        continue;
      }
      const X = Math.round(left * s);
      const W = Math.round(r.w * s);
      const Hh = Math.round(r.h * s);
      const Y = Math.round(H - r.y * s - Hh);
      const f = i === 3 ? flashLevel() : 0;
      // (a plate whose program is not ready yet is not drawn: it keeps its painting)
      if (G.draw(i, X, Y, W, Hh, clock + drift, f, flash.x, flash.y, fades[i])) drew |= 1 << i;
    }
    gl.flush();
    if (!drew) return;
    for (let i = 0; i < 10; i++) if (drew & (1 << i)) show(i, true);
    root.classList.add("is-gl");
  }
  // stills: each plate drawn once at the composed moment, kept as a picture (reduced motion; the atlas at rest). A plate
  // whose program is not ready yet keeps its painting, and is baked when it is (ready(), below). One plate a frame; the
  // picture is encoded by the browser in its own time (toBlob), not in the frame that drew it
  const owed = new Set(); // plates whose still is wanted (missing, or out of date) and not yet baked
  const stills = []; // per plate: the object URL of its still
  let baking = false;
  function setStill(i, url) {
    const style = plates[i].style;
    if (url) {
      style.backgroundImage = `url(${url})`;
      style.backgroundSize = "cover";
      style.backgroundRepeat = "no-repeat";
    } else style.backgroundImage = style.backgroundSize = style.backgroundRepeat = "";
    if (stills[i] && stills[i] !== url) URL.revokeObjectURL(stills[i]);
    stills[i] = url || null;
  }
  const encode = () => new Promise((ok) => (canvas.toBlob ? canvas.toBlob(ok, "image/jpeg", 0.9) : ok(null)));
  const plateSize = () => `${plates[0].offsetWidth}x${plates[0].offsetHeight}`;
  let bakedSize = ""; // the plates' size when all of them were last asked for
  async function bake(only) {
    if (only == null) bakedSize = plateSize();
    if (!G || live) return;
    if (only == null) for (let i = 0; i < 10; i++) owed.add(i);
    else owed.add(only);
    if (!glOk) return; // when the context is back
    // the context came back while every plate kept its still: its programs are built now, and each plate is baked
    // again as its own is ready
    if (stale) {
      stale = false;
      G.restore();
    }
    if (baking) return;
    baking = true;
    while (G && glOk && !live) {
      const i = [...owed].find((k) => G.ready(k));
      if (i == null) break;
      owed.delete(i);
      const r = plates[i].getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const s = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.round(r.width * s);
      const h = Math.round(r.height * s);
      canvas.width = w;
      canvas.height = h;
      G.clear();
      G.draw(i, 0, 0, w, h, STILL, 0, 0.36, 0.55, 1);
      await G.settled();
      let blob = null;
      // (the plates went live meanwhile, or the context went, or the canvas was sized anew: drawn again later)
      if (G && glOk && !live && canvas.width === w && canvas.height === h) {
        try {
          blob = await encode();
        } catch {}
      }
      if (blob && G && glOk && !live) {
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.src = url;
        await img.decode().catch(() => {}); // decoded before it is shown: the still changes over in one frame
        if (G && glOk && !live) {
          setStill(i, url);
          show(i, true);
        } else URL.revokeObjectURL(url);
      }
      if (!glOk && !live) owed.add(i); // lost on the way: baked when the context is back
      await new Promise((ok) => requestAnimationFrame(ok));
    }
    baking = false;
    if (!live) canvas.width = canvas.height = 1;
  }

  // ── the reading: the rail, the sky, the index ──
  let shownTemp = "";
  let shownHpa = "";
  let shownBoil = "";
  function read(p) {
    const alt = altAt(p);
    // the odometer: tenths always turning, units and tens only as the tenths pass nine
    const t10 = (alt * 10) % 10;
    const roll = Math.max(0, t10 - 9);
    const units = Math.floor(alt) % 10;
    ui.reels.tenths?.style.setProperty("--r", t10.toFixed(3));
    ui.reels.units?.style.setProperty("--r", (units + roll).toFixed(3));
    ui.reels.tens?.style.setProperty("--r", (Math.floor(alt / 10) + (units === 9 ? roll : 0)).toFixed(3));
    const a = isa(alt);
    const temp = `${minus(a.t)}\u00a0°C`;
    const hpa = `${Math.round(a.p)}\u00a0hPa`;
    const bp = `${Math.round(boil(a.p))}\u00a0°C`;
    if (temp !== shownTemp && ui.temp) ui.temp.textContent = shownTemp = temp;
    if (hpa !== shownHpa && ui.hpa) ui.hpa.textContent = shownHpa = hpa;
    if (bp !== shownBoil && ui.boil) ui.boil.textContent = shownBoil = bp;
    if (mode === "journey") {
      const y = (1 - alt / TOP) * geo.railH;
      const my = clamp(y - 22, 0, Math.max(0, geo.railH - geo.readH));
      ui.mark?.style.setProperty("--my", `${my.toFixed(1)}px`);
      ui.mark?.style.setProperty("--py", `${(y - my).toFixed(1)}px`);
      if (ui.prog) ui.prog.style.transform = `scaleX(${(p / 9).toFixed(4)})`;
    } else {
      ui.scale?.style.setProperty("--mx", `${((alt / TOP) * geo.scaleW).toFixed(1)}px`);
    }
    if (p > 0.35) root.classList.add("is-moved");
    setCurrent(front(p));
  }
  // the plate in front of you: on the climb, the first that has not yet faded as it went by (a plate gone half way
  // out is no longer the one you are reading; the next is on its way into its place); in a row, the nearest
  function front(p) {
    if (mode !== "journey") return clamp(Math.round(p), 0, 9);
    return clamp(Math.ceil(p - GONE / 2 - 1e-6), 0, 9);
  }
  function setCurrent(i) {
    if (i === cur) return;
    cur = i;
    cards.forEach((c, k) => c.classList.toggle("is-on", mode === "grid" || k === i));
    const inIndex = cells.includes(document.activeElement);
    cells.forEach((b, k) => {
      if (k === i) b.setAttribute("aria-current", "true");
      else b.removeAttribute("aria-current");
      if (!inIndex) b.tabIndex = k === i ? 0 : -1;
    });
    const band = BANDS[i];
    if (ui.band && band) {
      const [lo, hi, elo, ehi] = band;
      ui.band.style.setProperty("--lo", lo);
      ui.band.style.setProperty("--hi", hi);
      const span = hi - lo;
      ui.band.style.setProperty("--ext-lo", elo == null ? 0 : ((elo - lo) / span).toFixed(3));
      ui.band.style.setProperty("--ext-h", elo == null ? 0 : ((ehi - elo) / span).toFixed(3));
    }
  }

  // ── the sky on the climb: the slate deepens toward a colder blue with the height you are at, and the masthead's bar
  // takes the sky just under it, so the two meet without a band. Both follow the scroll itself (read before the
  // masthead reads its colour, on the same scroll); reset when the climb ends ──
  const rootCss = getComputedStyle(root);
  const SLATE = hex(rootCss.getPropertyValue("--storm"));
  const DEEP = ["--cl-deep", "--cl-deep-2", "--cl-deep-3"].map((k) => hex(rootCss.getPropertyValue(k))); // .clouds__sky's stops: 0, 70%, 100%
  let near = false;
  onScreen(root, (v) => (near = v), "200px 0px");
  function sky() {
    if (mode !== "journey" || !st || !ui.sky || printing.matches) return;
    const span = st.end - st.start;
    const u = uAt(span > 0 ? (window.scrollY - st.start) / span : 0);
    const o = Math.pow(clamp(altAt(drag?.on ? clamp(u, 0, 9) : stairs(u)) / 12), 1.15);
    const r = root.getBoundingClientRect();
    const f = clamp((parseFloat(rootCss.getPropertyValue("--header-h")) - r.top) / Math.max(1, r.height));
    const deep = f < 0.7 ? mix(DEEP[0], DEEP[1], f / 0.7) : mix(DEEP[1], DEEP[2], (f - 0.7) / 0.3);
    ui.sky.style.opacity = o.toFixed(3);
    root.style.setProperty("--header-bg", `rgb(${mix(SLATE, deep, o).map(Math.round).join(" ")})`);
  }
  // (capture: on the window, before the masthead's own listener, so it never reads last frame's sky)
  addEventListener("scroll", () => near && sky(), { capture: true, passive: true });

  // ── the loop: only while the plates are on screen ──
  let tick = 0;
  let lastPos = NaN;
  let lastTarget = 0; // where the climb was going at the last frame
  // The page jumped (a deep link landing, the place kept after a measure: main.js says scroll:jump once it has moved;
  // a glide says it before it sets off, from where it still is). A jump of more than a plate or so is not swept
  // through on the climb: the plate it lands on is simply there.
  on("scroll:jump", () => {
    if (mode !== "journey" || !st || drag?.on || st.end <= st.start) return;
    const now = lenis ? lenis.scroll : window.scrollY;
    const to = stairs(uAt((now - st.start) / (st.end - st.start)));
    if (Math.abs(to - lastTarget) > 1.5) pos = target = lastTarget = to;
  });
  function frame(t, dt) {
    clock += dt;
    // a gust: the clouds run on with it, easing back to their own drift within the second
    const g = performance.now() / 1000 - gust.at;
    const gusting = g >= 0 && g < 0.9;
    if (gusting) drift += dt * 24 * gust.s * smooth01(g / 0.09) * Math.pow(1 - g / 0.9, 3);
    if (mode === "journey") {
      lastTarget = target;
      pos = damp(pos, target, 9, dt);
      if (Math.abs(pos - target) < 0.0004) pos = target;
      x = -pos * geo.pitch;
      if (pos !== lastPos) track.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
      // a plate that has gone by fades as it slides out of its place, and has gone before the window's soft edge
      for (let i = 0; i < 10; i++) {
        const gone = geo.slot - (geo.rects[i].x + x);
        let f = gone > 0 ? clamp(1 - gone / (geo.pitch * GONE)) : 1;
        f = Math.round(f * f * (3 - 2 * f) * 100) / 100;
        if (f !== fades[i]) {
          fades[i] = f;
          cards[i].style.opacity = f === 1 ? "" : f;
        }
      }
    } else {
      pos = clamp(view.scrollLeft / geo.pitch, 0, 9);
    }
    const moving = pos !== lastPos;
    if (moving) read(pos);
    lastPos = pos;
    // the clouds drift slowly: at rest the plates are drawn every other frame; on the move, and in a flash, every one
    scheduleFlash();
    if (dirty || (moving && mode === "journey") || gusting || clock - flash.at < 1.3 || !(tick++ & 1)) {
      dirty = false;
      render();
    }
    // a slow machine: draw the plates a little coarser, rather than stutter
    const now = performance.now();
    if (live && quality > 0.6 && lastNow && now - lastNow < 500) {
      slow += now - lastNow;
      slowN++;
      if (slowN >= 45) {
        if (slow / slowN > 26) {
          quality = Math.max(0.6, quality - 0.2);
          sizeCanvas();
          render(); // a new size clears the canvas: draw it again at once, so no frame shows it empty
        }
        slow = slowN = 0;
      }
    }
    lastNow = now;
  }

  // ── moving to a plate: the index, the arrow keys, a click on a plate, the end of a drag ──
  const scrollNow = () => (lenis ? lenis.targetScroll ?? lenis.scroll : window.scrollY);
  function setScroll(y, opts = {}) {
    if (lenis) lenis.scrollTo(y, { immediate: !!opts.immediate, force: true, duration: opts.duration ?? 1.2 });
    else window.scrollTo({ top: y, behavior: opts.immediate || calm ? "auto" : "smooth" });
  }
  // where on the climb plate i stands in front of you (the middle of its step), document y
  const climbY = (i) => st.start + progressAt(i) * (st.end - st.start);
  // a link to a card (a deep link, a new tab, an in-page link) arrives where that card stands in front on the climb, not
  // where its box lies in the track; laid flat, or in a row, the page's own rule (core.js arrival())
  places.set(root, (el) => {
    const i = cards.indexOf(el.closest(".clouds__card"));
    return i >= 0 && mode === "journey" && st && st.end > st.start ? climbY(i) : null;
  });
  // (arrive: the index, on its way to the plate the reader picked, brings the masthead along; anything else that glides
  // the page here, a key or a click on a plate or the end of a drag, only keeps it from tucking away on the way)
  function go(i, { say = true, duration, arrive = false } = {}) {
    i = clamp(Math.round(i), 0, 9);
    if (mode === "journey" && st) {
      emit("scroll:jump", arrive ? { arrive } : undefined);
      setScroll(climbY(i), { duration: duration ?? clamp(0.7 + Math.abs(i - pos) * 0.14, 0.7, 2) });
    } else if (mode === "row") {
      const r = geo.rects[i];
      const pad = parseFloat(getComputedStyle(view).scrollPaddingLeft) || 0;
      if (r) view.scrollTo({ left: Math.max(0, r.x - pad), behavior: calm ? "auto" : "smooth" });
      if (calm) setCurrent(i);
    } else {
      const top = cards[i].getBoundingClientRect().top + window.scrollY - 96;
      emit("scroll:jump", arrive ? { arrive } : undefined);
      setScroll(top);
    }
    if (say && ui.status) ui.status.textContent = `${names[i]}, plate\u00a0${i + 1} of 10`;
  }
  // (the cells are links to the cards, which is all they are without scripts; here they bring the plate in front)
  cells.forEach((b, i) => {
    b.addEventListener("click", (e) => {
      if (e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      go(i, { arrive: true });
    });
    b.addEventListener("keydown", (e) => {
      if (e.key === " ") {
        e.preventDefault();
        go(i, { arrive: true });
        return;
      }
      const k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: 9 }[e.key];
      if (k == null) return;
      e.preventDefault();
      const n = clamp(k, 0, 9);
      cells.forEach((c, j) => (c.tabIndex = j === n ? 0 : -1));
      cells[n].focus();
      go(n, { arrive: true });
    });
  });
  view.addEventListener("keydown", (e) => {
    if (mode === "grid" || e.target !== view) return;
    const base = cur >= 0 ? cur : Math.round(pos);
    const k = { ArrowRight: base + 1, ArrowLeft: base - 1, Home: 0, End: 9 }[e.key];
    if (k == null) return;
    e.preventDefault();
    go(k);
  });
  // a click on a plate further along brings it in front of you
  view.addEventListener("click", (e) => {
    if (mode !== "journey" || moved) return;
    const card = e.target.closest?.(".clouds__card");
    const i = cards.indexOf(card);
    if (i >= 0 && i !== cur) go(i);
  });

  // ── drag (the climb): the plates follow the hand, and the page's scroll follows them ──
  let drag = null;
  let moved = false;
  const perPx = () => (st ? (st.end - st.start) / (STEPS * geo.pitch) : 0);
  view.addEventListener("pointerdown", (e) => {
    moved = false;
    if (mode !== "journey" || !st || (e.pointerType === "mouse" && e.button !== 0)) return;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, s0: scrollNow(), on: false, lx: e.clientX, lt: performance.now(), v: 0 };
  });
  view.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0;
    const dy = e.clientY - drag.y0;
    if (!drag.on) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
        drag = null;
        return;
      }
      if (Math.abs(dx) < 6) return;
      drag.on = moved = true;
      try {
        view.setPointerCapture(e.pointerId);
      } catch {}
      root.classList.add("is-dragging");
    }
    const lo = st.start;
    const hi = st.end;
    setScroll(clamp(drag.s0 - dx * perPx(), lo, hi), { immediate: true });
    const now = performance.now();
    drag.v = lerp(drag.v, (e.clientX - drag.lx) / Math.max(1, now - drag.lt), 0.35);
    drag.lx = e.clientX;
    drag.lt = now;
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.on && st) {
      root.classList.remove("is-dragging");
      // let it run on a little with the hand's speed (a flick turns at most one more plate), then settle
      const at = uAt((scrollNow() - st.start) / (st.end - st.start));
      go(Math.round(at + clamp((-drag.v * 240) / geo.pitch, -0.6, 0.6)), { say: false, duration: 0.9 });
    }
    drag = null;
  };
  view.addEventListener("pointerup", endDrag);
  view.addEventListener("pointercancel", endDrag);
  view.addEventListener("dragstart", (e) => e.preventDefault());

  // ── WebGL can go away (a lost context): the dead canvas is put away and each plate shows what it had before the
  // canvas drew there (its still, if it was baked; else its painted gradient); when the context comes back, the
  // programs are built again as they were the first time (lazily, off the main thread where it can), and each plate
  // fades back in as its own is ready. At rest, with every plate's still kept and none owed, nothing needs the canvas:
  // the programs wait until something does (a new size or mode bakes again, or the plates go live) ──
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    glOk = false;
    G?.lose(); // (a bake in progress stops; what it still owed is baked when the context is back)
    cards.forEach((c, i) => {
      seen[i] = false;
      if (!stills[i]) unshow(i);
    });
    root.classList.remove("is-gl");
    root.classList.add("is-lost");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    if (!G) return;
    glOk = true;
    root.classList.remove("is-lost");
    lastPos = NaN;
    if (!live && !owed.size && stills.filter(Boolean).length === 10) {
      stale = true;
      return;
    }
    stale = false;
    if (live) sizeCanvas();
    G.restore();
  });

  // ── the modes ──
  function enter(next) {
    leave();
    mode = next;
    root.classList.toggle("is-journey", mode === "journey");
    live = canGL && !calm && mode !== "grid";
    root.classList.toggle("is-live", live);
    if (mode === "journey" && fineDrag) view.dataset.cursor = "Drag";
    else delete view.dataset.cursor;
    view.tabIndex = mode === "grid" ? -1 : 0; // laid flat, there is nothing in it to move
    cur = -1;
    lastPos = NaN;
    measure();
    if (live) {
      owed.clear();
      plates.forEach((p, i) => {
        setStill(i, null);
        unshow(i); // until the canvas draws it again (the next frame, for a plate whose program is ready)
      });
      sizeCanvas();
      dirty = true;
      if (stale && G && glOk) {
        stale = false;
        G.restore();
      }
      if (quiet) want(); // (after the page's quiet moment, a mode that draws live does not wait to be near)
    } else {
      plates.forEach((p, i) => !stills[i] && unshow(i));
      bake();
    }
    // the climb always runs (it moves the plates, drawn or painted); a row only when it has plates to draw
    if (live || mode === "journey") stopLoop = loopWhileVisible(view, frame, "200px 0px");
    if (mode === "journey" && gsap && ScrollTrigger) {
      st = ScrollTrigger.create({
        trigger: pin,
        pin,
        start: "top top",
        end: () => "+=" + Math.round(STEPS * Math.max(innerHeight * 0.5, pitchNow() * 0.9)),
        pinSpacing: true,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onUpdate: (self) => (target = drag?.on ? clamp(uAt(self.progress), 0, 9) : stairs(uAt(self.progress))),
        onRefresh: (self) => {
          if (printing.matches) return;
          measure();
          target = stairs(uAt(self.progress));
          sky();
        },
      });
      pos = target = stairs(uAt(st.progress));
    } else pos = target = 0;
    lastTarget = target;
    read(pos);
    sky();
  }
  function leave() {
    stopLoop?.();
    stopLoop = null;
    if (st) {
      st.kill(true);
      st = null;
    }
    track.style.transform = "";
    cards.forEach((c, i) => {
      c.style.opacity = "";
      fades[i] = 1;
    });
    lastNow = 0;
    root.style.removeProperty("--cl-txt");
    root.style.removeProperty("--header-bg");
    if (ui.sky) ui.sky.style.opacity = "";
    root.classList.remove("is-journey", "is-live", "is-dragging", "is-gl");
  }
  const fineDrag = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const wide = matchMedia("(min-width: 1000px)");
  const tall = matchMedia("(min-height: 680px)"); // below that, the atlas is laid flat: a pinned card would be all text
  const pick = () => (wide.matches ? (!calm && tall.matches && gsap && ScrollTrigger ? "journey" : "grid") : "row");
  enter(pick());
  const repick = () => {
    if (printing.matches) return;
    const next = pick();
    if (next !== mode) {
      enter(next);
      ScrollTrigger?.refresh();
    }
  };
  wide.addEventListener("change", repick);
  tall.addEventListener("change", repick);
  printing.addEventListener("change", repick); // back from print: the window may have changed size meanwhile

  // the row and the atlas measure themselves again when they change size (the pin does so on refresh)
  let rt = 0;
  new ResizeObserver(() => {
    if (mode === "journey" || printing.matches) return;
    clearTimeout(rt);
    rt = setTimeout(() => {
      measure();
      if (live) read(pos);
      else if (plateSize() !== bakedSize) bake(); // (stills only again when the plates are a new size)
    }, live ? 60 : 300);
  }).observe(track);
  // ── the shaders are built only when the plates are wanted, never while the page loads (the cover compiles its own
  // then, and the intro plays): when the section comes within two screens (a deep link, or a page restored inside it,
  // is there at once), or, for plates drawn live, once the cover is live, the intro is over and the page has a quiet
  // moment; whichever is first. Stills (reduced motion, the atlas at rest) wait for the plates to come near: each is a
  // picture read back from the GPU, and none is wanted by a reader still at the cover ──
  let wanted = false;
  function want() {
    if (wanted) return;
    wanted = true;
    offNear();
    if (!canGL) return;
    G = makeGL(canvas, { first: inFront, ready });
    if (G) G.want();
    else noGL();
  }
  // the plate the reader meets first, built first: the one in front (on the climb, the one it is going to)
  function inFront() {
    if (mode === "journey") return clamp(Math.round(target), 0, 9);
    if (mode === "row") return clamp(Math.round(view.scrollLeft / geo.pitch), 0, 9);
    return Math.max(0, middle(false));
  }
  // a plate's program is ready: drawn on the next frame, and the plate fades over to it; at rest, its still is baked
  function ready(i) {
    if (live) dirty = true;
    else if (owed.has(i) || !stills[i]) bake(i);
  }
  // no WebGL after all (no context to be had): the plates keep their paintings
  function noGL() {
    canGL = glOk = false;
    if (!live) return;
    live = false;
    root.classList.remove("is-live");
    if (mode !== "journey") {
      stopLoop?.();
      stopLoop = null;
    }
  }
  // (a deep link passes the plates on its way to a section below them: only where it lands counts, page:landed. A
  // notice of being near can come late, after a boot that held the page, so where the plates are is asked again.)
  const within = () => {
    const r = root.getBoundingClientRect();
    return r.bottom > -2 * innerHeight && r.top < 3 * innerHeight;
  };
  const offNear = onScreen(root, (v) => v && !html.classList.contains("is-landing") && within() && want(), "200% 0px");
  on("page:landed", () => within() && want());
  const introOver = new Promise((ok) => {
    if (html.classList.contains("is-ready") && !html.classList.contains("is-intro")) return ok();
    on("intro:done", ok);
    // (an intro that never says so: the page's own fallback shows the page; the sweep is given its moment)
    const mo = new MutationObserver(() => html.classList.contains("is-ready") && (mo.disconnect(), setTimeout(ok, 2500)));
    mo.observe(html, { attributes: true, attributeFilter: ["class"] });
  });
  // (the cover's module is loaded already; if it could not be, there is no cover to wait for)
  const coverLive = $('[data-module~="hero"] [data-scene]') ? import("./hero.js").then((m) => m.hero.ready, () => null) : Promise.resolve();
  Promise.all([coverLive, introOver]).then(() =>
    idle(
      () => {
        quiet = true;
        if (live) want();
      },
      2000,
      1000,
    ),
  );

  // the plate nearest the middle of the screen (whole: only one wholly in view, below the masthead)
  function middle(whole) {
    let i = -1;
    let best = Infinity;
    const top = parseFloat(rootCss.getPropertyValue("--header-h")) || 72;
    plates.forEach((p, k) => {
      const r = p.getBoundingClientRect();
      const d = Math.abs(r.top + r.height / 2 - innerHeight / 2);
      if ((!whole || (r.top >= top && r.bottom <= innerHeight)) && d < best) [best, i] = [d, k];
    });
    return i;
  }

  // ── a gust down the page, while the plates are on screen (and never under reduced motion): the clouds the canvas draws
  // run on with it (frame); a plate that is painted, or baked into a still, is a print taped at its top corner, and
  // lifts its free one, then lies flat again. One plate's worth, under a second ──
  let viewOn = false;
  onScreen(view, (v) => (viewOn = v), "0px");
  on("wind:gust", ({ strength = 0.6 } = {}) => {
    if (calm || !viewOn || document.hidden) return;
    const s = clamp(strength, 0.3, 1);
    // the plate in front of you (in the atlas laid flat, the one nearest the middle of the screen)
    const i = mode === "grid" ? middle(true) : cur;
    // drawn live: the clouds run on with the gust (every drawn plate in view, as one picture)
    if (live && glOk && stopLoop && shown[i] && G?.ready(i)) {
      gust.at = performance.now() / 1000;
      gust.s = s;
      return;
    }
    // painted (its program is not ready yet, or there is no WebGL), or baked into a still: its free corner lifts
    const plate = plates[i];
    if (!plate?.animate) return;
    const a = 2.5 + 3.5 * s; // degrees, about the line through the taped corner
    const k = (deg, offset) => ({ transform: `perspective(1200px) rotate3d(1, -1, 0, ${deg.toFixed(2)}deg)`, offset });
    plate.animate([k(0, 0), k(a, 0.24), k(-0.2 * a, 0.58), k(0.06 * a, 0.8), k(0, 1)], { duration: 880, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  });

  // the row under reduced motion has no loop: its index follows the scroll by itself
  view.addEventListener(
    "scroll",
    () => {
      if (mode === "row" && !stopLoop) read(clamp(view.scrollLeft / geo.pitch, 0, 9));
      if (mode === "row" && view.scrollLeft > 24) root.classList.add("is-moved");
    },
    { passive: true },
  );
}

// ── one WebGL2 context, a program per genus; a plate is a viewport and a scissor ──
const UNIFORMS = ["uRes", "uOrigin", "uTime", "uFlash", "uFlashAt", "uFade"];
const fragFor = (genus) => FRAG.replace("#version 300 es\n", `#version 300 es\n#define GENUS ${genus}\n`);
// a quiet moment: requestIdleCallback, at the latest after `timeout` ms (Safari has none: a short wait instead)
const idle = (fn, timeout, wait = 150) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout }) : setTimeout(fn, wait));

// Made when the plates are first wanted, not before. want() starts building the programs, the plate in front first
// (hooks.first()), then outwards. With KHR_parallel_shader_compile the browser compiles them off the main thread: a few
// are started together, and each is asked whether it has finished at most once a frame (a timer while the tab is
// hidden); nothing that would wait for the compiler touches a program before it says so. Without it, compiling blocks:
// one program to an idle moment, each on its own. hooks.ready(i) when genus i can be drawn.
function makeGL(canvas, hooks) {
  let gl = null;
  try {
    gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true, // a row redraws only the plates in view; the rest keep their last picture
      powerPreference: "high-performance",
    });
  } catch {
    gl = null;
  }
  if (!gl) return null;
  const ext = gl.getExtension("KHR_parallel_shader_compile");
  const BUSY = ext ? clamp((navigator.hardwareConcurrency || 2) - 1, 1, 3) : 1; // programs compiling at once
  let vs = null; // the vertex shader the ten share, with the triangle they draw: made with the first program
  let progs = []; // per genus: { prog, fs, u, state: 1 compiling, 2 ready, 3 failed }
  let using = -1;
  let wanted = false;
  let wait = 0; // the callback on its way (a poll, an idle build); 0: none. Only that one may run
  let seq = 0;
  let waitFrame = false;

  function begin(i) {
    if (!vs) {
      vs = gl.createShader(gl.VERTEX_SHADER);
      gl.shaderSource(vs, VERT);
      gl.compileShader(vs);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.enable(gl.SCISSOR_TEST);
    }
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, fragFor(i));
    gl.compileShader(fs);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, "aPos");
    gl.linkProgram(prog);
    progs[i] = { prog, fs, u: null, state: 1 };
  }
  // (only once the compiler has finished with it, or without the extension, where this is where it waits)
  function finish(i) {
    const P = progs[i];
    if (!gl.getProgramParameter(P.prog, gl.LINK_STATUS)) {
      P.state = 3; // this plate keeps its painting
      if (gl.isContextLost()) return;
      console.warn(`[fieldnote] clouds: plate ${i + 1}'s shader did not build`, gl.getShaderInfoLog(P.fs) || gl.getProgramInfoLog(P.prog));
      return;
    }
    P.u = Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(P.prog, n)]));
    P.state = 2;
    hooks.ready(i);
  }
  // the next to build: of those not started, the nearest to the plate in front (on a tie, the one above it)
  function next() {
    const f = hooks.first();
    let best = -1;
    let bd = Infinity;
    for (let i = 0; i < 10; i++) {
      if (progs[i]) continue;
      const d = Math.abs(i - f) * 2 - (i > f ? 1 : 0);
      if (d < bd) [bd, best] = [d, i];
    }
    return best;
  }
  function queue(fn, frame) {
    const k = (wait = ++seq);
    waitFrame = frame;
    const run = () => {
      if (k !== wait) return;
      wait = 0;
      fn();
    };
    if (!frame) idle(run, 800);
    else if (document.hidden) setTimeout(run, 100);
    else requestAnimationFrame(run);
  }
  function pump() {
    if (!wanted || wait || gl.isContextLost()) return;
    if (ext) {
      let n = progs.filter((P) => P?.state === 1).length;
      for (let i = next(); i >= 0 && n < BUSY; i = next()) {
        begin(i);
        n++;
      }
      if (n) queue(poll, true);
    } else if (next() >= 0) {
      queue(() => {
        const i = next(); // (asked again: the reader may have moved meanwhile)
        if (i >= 0 && !gl.isContextLost()) {
          begin(i);
          finish(i);
        }
        pump();
      }, false);
    }
  }
  function poll() {
    if (gl.isContextLost()) return;
    progs.forEach((P, i) => P?.state === 1 && gl.getProgramParameter(P.prog, ext.COMPLETION_STATUS_KHR) && finish(i));
    pump();
  }
  // a poll waiting on a frame that a hidden tab will not draw goes by the timer instead
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && wait && waitFrame) queue(poll, true);
  });

  return {
    gl,
    want() {
      wanted = true;
      pump();
    },
    ready: (i) => progs[i]?.state === 2,
    // the context is lost: every program with it. restore() builds them again, the same way, if they were wanted
    lose() {
      wait = 0;
      progs = [];
      vs = null;
      using = -1;
    },
    restore() {
      pump();
    },
    // once the GPU has done what it has been given (a fence, asked after once a frame), so that a readback after it
    // does not stand and wait for the drawing (a still: the plate is drawn, then read)
    settled() {
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) return Promise.resolve();
      return new Promise((ok) => {
        let n = 0;
        const check = () => {
          const lost = gl.isContextLost();
          if (lost || n++ >= 90 || gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED) {
            if (!lost) gl.deleteSync(sync);
            ok();
          } else if (document.hidden) setTimeout(check, 50);
          else requestAnimationFrame(check);
        };
        if (document.hidden) setTimeout(check, 50);
        else requestAnimationFrame(check);
      });
    },
    clear() {
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.SCISSOR_TEST);
    },
    // false (nothing drawn) while the genus's program is not ready
    draw(genus, X, Y, W, H, time, flash, fx, fy, fade) {
      const P = progs[genus];
      if (P?.state !== 2) return false;
      if (using !== genus) {
        gl.useProgram(P.prog);
        using = genus;
      }
      const u = P.u;
      gl.viewport(X, Y, W, H);
      gl.scissor(X, Y, W, H);
      gl.uniform2f(u.uRes, W, H);
      gl.uniform2f(u.uOrigin, X, Y);
      gl.uniform1f(u.uTime, time);
      gl.uniform1f(u.uFlash, flash);
      gl.uniform2f(u.uFlashAt, fx, fy);
      gl.uniform1f(u.uFade, fade);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    },
  };
}

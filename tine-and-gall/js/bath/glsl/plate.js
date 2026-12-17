// The plate pass (SPEC 5.4): one plate into an MRT target at bath resolution.
//   o0 = (albedo.rgb linear, rho; -1 on a spirit eye)      o1 = (house idx / 15, fresh, near (CSS px, <= 64; + 128 on a stone), clear coverage)
// Per pixel: the loupe (print only) magnifies about its centre (the walk is simply asked about nearer points, so the
// magnified veins stay crisp; a slight barrel at its edge, as a real lens has); the permanent stirring D moves the
// point (the elastic hover wake E is applied later, by the display, so hovering never re-walks a plate); then the
// walk: the user row, then (YOURS only) the saved field, then the plate row.
// Edge AA: after the walk (uniform control flow) a pixel whose quad straddles two pigments, or which sits within a
// pixel of its own disc's rim, takes 3 more rotated-grid samples; albedo averages the pigment samples, the clear
// share goes to o1.w. Colour is resampled later only under the hover wake's warp.
// Plate B (incoming, during a lift) is walked only where the lift front has reached (or its mirror, when dry), and
// counter-zoomed 1.03 -> 1 about the edge the sheet leaves from.
//
// STRIP_FRAG: the edge-dip atlas for Pl. VI's index rows (SPEC 5.7.7): one 14 px strip per row, each row's plate at
// its final T, y compressed x3, 4 rotated-grid samples (the compressed veins are finer than a pixel).
import { HEAD, COORDS, MATH, NOISE, FRONT } from "./common.js";
import { EVALUATE } from "./evaluate.js";

export const PLATE_FRAG = /* glsl */ `${HEAD}
${COORDS}
${MATH}
${NOISE}
${FRONT}
${EVALUATE}

uniform int uRow;
uniform int uCount;
uniform int uURow;
uniform int uUCount;
uniform int uU2Row;          // a second user row, walked after the first (the finale on YOURS: YOURS's drops, retimed)
uniform int uU2Count;
uniform float uT;
uniform float uClock;
uniform int uGround;
uniform vec3 uPal[8];        // slot colours, linear (lerped by setPalette)
uniform float uPalIdx[8];    // slot -> house pigment index
uniform vec3 uHouse[9];      // house pigments, linear
uniform float uAA;           // 1: edge AA on
uniform vec4 uMask;          // x: lift progress (< 0: no mask), y: front time, z: 1 = also where the mirror needs it
uniform vec3 uZoom;          // centre (q), factor
uniform sampler2D uStylus;   // RG = D (permanent), BA = E (elastic) backward offsets in tray units
uniform float uStylusOn;
uniform sampler2D uField2;   // a saved D (YOURS)
uniform vec4 uField2On;      // mode (0 off, 1 before the user row, 2 between the two user rows), aspect, scale, amount
uniform vec4 uLoupe;         // centre (CSS px, in the target's own frame), radius (CSS px), magnification (1: off)

layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;

vec3 slotColour(int s) {
  if (s < 8) return uPal[s];
  if (s >= 16) return uHouse[clamp(s - 16, 0, 8)];
  return vec3(0.0);
}
float houseIdx(int s) {
  if (s < 8) return uPalIdx[s];
  if (s >= 16) return float(s - 16);
  return 15.0;
}
vec2 field2(vec2 q) {
  float k = uField2On.z;
  return texture(uField2, q / k / vec2(uField2On.y, 1.0)).rg * k * uField2On.w;
}
// newest first: the live user row, then (behind the saved stirring) YOURS's drops, then the plate
Hit walkAll(vec2 q, int ucount, int u2count, int count) {
  Hit h = hit0(uGround);
  if (uField2On.x > 0.5 && uField2On.x < 1.5) q += field2(q);
  if (ucount > 0 && walkRow(q, uURow, ucount, uT, uClock, h)) return h;
  if (uField2On.x > 1.5) q += field2(q);
  if (u2count > 0 && walkRow(q, uU2Row, u2count, uT, uClock, h)) return h;
  if (walkRow(q, uRow, count, uT, uClock, h)) return h;
  return groundHit(h, uGround);
}
// a hit's colour (cssQ: CSS px per tray unit here, for the eye's band)
vec3 hitColour(Hit h, float cssQ) {
  vec3 c = slotColour(h.idx);
  if (h.veil > 0.0) {
    // a spirit eye: one flat, pale film of the colour it opened in, and a crisp band of it a shade denser just inside
    // its rim (1-2 px); nothing outside it, no shading across it. Over clear size it is its own pale pigment
    if (h.under < 0 || h.under == 15) return c;
    float band = 1.0 - ss(1.55, 1.95, h.rho * cssQ);
    return eyeTint(c, slotColour(h.under), h.veil, band);
  }
  if (h.idx == 15) return c;
  // every drop's film is its own: a stone a shade lighter or darker than its neighbours (+-4 %), mottled inside
  return c * (1.0 + (h.stone > 0.5 ? 0.1 : 0.05) * (h.tone - 0.5));
}

void main() {
  vec2 p = cssPx();

  // plate B is needed only behind the lift front (and, on the print, behind its mirror image)
  int count = uCount;
  int ucount = uUCount, u2count = uU2Count;
  if (uMask.x >= 0.0) {
    vec2 uv = trayUV(p);
    float e = uMask.x * (1.0 + 2.0 * PLATE_W) - PLATE_W - plateTheta(uv, uMask.y);
    if (uMask.z > 0.5) e = max(e, uMask.x * (1.0 + 2.0 * PLATE_W) - PLATE_W - plateTheta(vec2(1.0 - uv.x, uv.y), uMask.y));
    if (e < -0.02) { count = 0; ucount = 0; u2count = 0; }
  }
  // nothing outside the tray is ever read (the slate rim covers it): no walk there
  vec2 io = min(p - uTray.xy, uTray.xy + uTray.zw - p);
  if (min(io.x, io.y) < -3.0) { count = 0; ucount = 0; u2count = 0; }
  // the loupe: x2.5 about its centre, easing a little towards its rim (a slight barrel)
  float zoom = 1.0;
  if (uLoupe.w > 1.0) {
    vec2 d = p - uLoupe.xy;
    float rr = dot(d, d) / (uLoupe.z * uLoupe.z);
    if (rr < 1.0) { float b = 1.0 + 0.08 * rr; p = uLoupe.xy + d * b / uLoupe.w; zoom = uLoupe.w / b; }
  }
  vec2 q = trayQ(p);
  q = uZoom.xy + (q - uZoom.xy) / uZoom.z;
  // the permanent stirring (D) is walked; the elastic hover wake (E) is a warp the display applies to this target
  if (uStylusOn > 0.5) q += texture(uStylus, q / vec2(trayAspect(), 1.0)).rg;

  Hit h = walkAll(q, ucount, u2count, count);

  // derivatives before any branch on them
  float fi = float(h.idx);
  float fw = fwidth(fi);
  float rhoPx = h.rho / max(fwidth(h.rho), 1e-7);
  // the pressed ring outside the newest drop that pushed this colour, in CSS px (the gradient is bounded, so a
  // neighbour across a boundary never fakes a ring)
  float u1 = 1.0 / (uScale * uTray.w * zoom * uZoom.z);
  float gN = clamp(length(vec2(dFdx(h.near), dFdy(h.near))), 0.3 * u1, 4.0 * u1);
  float nearPx = h.near >= 0.99 ? 64.0 : min(h.near / gN / uScale, 64.0);

  bool clr = h.idx == 15;
  float cssQ = uTray.w * zoom * uZoom.z;
  vec3 acc = clr ? vec3(0.0) : hitColour(h, cssQ);
  float nClear = clr ? 1.0 : 0.0;
  float n = 1.0;
  if (uAA > 0.5 && (fw > 0.0 || rhoPx < 1.25)) {
    vec2 offs[3] = vec2[3](vec2(0.375, 0.25), vec2(-0.25, 0.375), vec2(-0.125, -0.375));
    for (int k = 0; k < 3; k++) {
      Hit hk = walkAll(q + offs[k] * u1, ucount, u2count, count);
      if (hk.idx == 15) nClear += 1.0; else acc += hitColour(hk, cssQ);
    }
    n = 4.0;
  }
  vec3 albedo = acc / max(n - nClear, 1.0);
  // rho is read in screen terms by the display (pooled rims): under the loupe they are magnified with the veins.
  // Where the stylus (or a drop's own frame) stretches the water, rho grows slower than the screen does: never let a
  // rim be wider than it would be on still water (rho measured in screen px), or a stirred drop's edge reads as a blur
  float rhoScreen = min(rhoPx / (uScale * uTray.w), 1.0);
  // a spirit eye is flat: its band is drawn here, so the display pools no rim and lifts no meniscus on it (a dome).
  // It is flagged by rho -1 (the display reads that as far from any rim, and knows the pixel for an eye)
  o0 = vec4(min(albedo, vec3(0.98)), h.veil > 0.0 ? -1.0 : max(h.rho * zoom, rhoScreen));
  // a stone (a sprinkle's) is flagged by +128 on near (the display pools its rims less). A spirit eye over a colour
  // is a pale film of that colour, not bare size: it is reported (so printed and isolated) as its host
  int oi = h.veil > 0.0 && h.under >= 0 && h.under != 15 ? h.under : h.idx;
  o1 = vec4(houseIdx(oi) / 15.0, h.fresh, nearPx + 128.0 * h.stone, nClear / n);
}
`;

export const STRIP_FRAG = /* glsl */ `${HEAD}
${COORDS}
${MATH}
${NOISE}
${EVALUATE}

uniform vec4 uStrip[8];      // per strip: x (CSS px), plate row, op count, user row count (YOURS)
uniform vec4 uStripB[8];     // per strip: T, ground, palette row, field2 on
uniform float uStripH;       // target px per strip slot
uniform float uStripCss;     // CSS px per strip (14)
uniform sampler2D uPalTex;   // 8 x 16: rgb linear, a = house idx; one row per plate (9 = YOURS)
uniform vec3 uHouse[9];
uniform sampler2D uField2;
uniform vec4 uField2On;      // -, aspect, scale
uniform int uURowY;          // the YOURS user row
out vec4 o;

vec3 slotCol(int s, int prow) {
  if (s < 8) return texelFetch(uPalTex, ivec2(s, prow), 0).rgb;
  if (s >= 16) return uHouse[clamp(s - 16, 0, 8)];
  return vec3(0.0);
}

void main() {
  int k = int(gl_FragCoord.y / uStripH);
  vec4 A = uStrip[k], B = uStripB[k];
  float yIn = (gl_FragCoord.y - float(k) * uStripH) / uStripH;      // 0 at the strip's top, 1 at its bottom
  float x = A.x + gl_FragCoord.x / uScale;
  int row = int(A.y + 0.5), count = int(A.z + 0.5), ucount = int(A.w + 0.5), prow = int(B.z + 0.5);
  int ground = int(B.y + 0.5);
  // the plate's middle band, compressed x3 vertically (the pattern as it reads on a book's fore-edge)
  vec2 q = vec2((x - uTray.x) / uTray.w, 0.5 + (yIn - 0.5) * uStripCss * 3.0 / uTray.w);
  float u = 1.0 / (uScale * uTray.w);
  vec2 offs[4] = vec2[4](vec2(0.375, 0.125), vec2(-0.125, 0.375), vec2(-0.375, -0.125), vec2(0.125, -0.375));
  vec3 acc = vec3(0.0);
  float nClear = 0.0;
  for (int j = 0; j < 4; j++) {
    vec2 qj = q + offs[j] * u * vec2(1.0, 3.0);
    Hit h = hit0(ground);
    bool hit = false;
    if (B.w > 0.5) qj += texture(uField2, qj / vec2(uField2On.y, 1.0)).rg;
    if (ucount > 0) hit = walkRow(qj, uURowY, ucount, B.x, 1e6, h);
    if (!hit && !walkRow(qj, row, count, B.x, 1e6, h)) h = groundHit(h, ground);
    vec3 c = slotCol(h.idx, prow);
    if (h.veil > 0.0 && h.under >= 0 && h.under != 15) c = eyeTint(c, slotCol(h.under, prow), h.veil, 0.0);
    if (h.idx == 15) nClear += 1.0; else acc += c;
  }
  o = vec4(acc / max(4.0 - nClear, 1.0), nClear / 4.0);
}
`;

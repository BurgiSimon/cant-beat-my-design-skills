// The plate pass (SPEC 5.4): one plate into an MRT target at bath resolution.
//   o0 = (albedo.rgb linear, rho)      o1 = (house idx / 15, fresh, edge, clear coverage)
// Per pixel: the loupe (print only) magnifies about its centre exactly (the walk is simply asked about nearer
// points, so the magnified veins stay crisp); the stylus field moves the point (E first, the elastic wake, then D
// where E has carried it); then the walk: the user row, then (YOURS only) the saved field, then the plate row.
// Edge AA: after the walk (uniform control flow) a pixel whose quad straddles two pigments, or which sits within a
// pixel of its own disc's rim, takes 3 more rotated-grid samples; albedo averages the pigment samples, the clear
// share goes to o1.w. Colour is never resampled later, so veins stay crisp at any DPR.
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
  Hit h = Hit(uGround, 1.0, 0.0);
  if (uField2On.x > 0.5 && uField2On.x < 1.5) q += field2(q);
  if (ucount > 0 && walkRow(q, uURow, ucount, uT, uClock, h)) return h;
  if (uField2On.x > 1.5) q += field2(q);
  if (u2count > 0 && walkRow(q, uU2Row, u2count, uT, uClock, h)) return h;
  if (walkRow(q, uRow, count, uT, uClock, h)) return h;
  return Hit(uGround, 1.0, 0.0);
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
  // the loupe: an exact x2.5 about its centre
  float zoom = 1.0;
  if (uLoupe.w > 1.0) {
    vec2 d = p - uLoupe.xy;
    if (dot(d, d) < uLoupe.z * uLoupe.z) { p = uLoupe.xy + d / uLoupe.w; zoom = uLoupe.w; }
  }
  vec2 q = trayQ(p);
  q = uZoom.xy + (q - uZoom.xy) / uZoom.z;
  if (uStylusOn > 0.5) {
    q += texture(uStylus, trayUV(p)).ba;
    q += texture(uStylus, q / vec2(trayAspect(), 1.0)).rg;
  }

  Hit h = walkAll(q, ucount, u2count, count);

  // derivatives before any branch on them
  float fi = float(h.idx);
  float fw = fwidth(fi);
  float rhoPx = h.rho / max(fwidth(h.rho), 1e-7);

  bool clr = h.idx == 15;
  vec3 acc = clr ? vec3(0.0) : slotColour(h.idx);
  float nClear = clr ? 1.0 : 0.0;
  float n = 1.0;
  float edge = 0.0;
  if (uAA > 0.5 && (fw > 0.0 || rhoPx < 1.25)) {
    edge = 1.0;
    float u = 1.0 / (uScale * uTray.w * zoom * uZoom.z);   // one target px in recipe units
    vec2 offs[3] = vec2[3](vec2(0.375, 0.25), vec2(-0.25, 0.375), vec2(-0.125, -0.375));
    for (int k = 0; k < 3; k++) {
      Hit hk = walkAll(q + offs[k] * u, ucount, u2count, count);
      if (hk.idx == 15) nClear += 1.0; else acc += slotColour(hk.idx);
    }
    n = 4.0;
  }
  vec3 albedo = acc / max(n - nClear, 1.0);
  // rho is read in screen terms by the display (pooled rims): under the loupe they are magnified with the veins.
  // Where the stylus (or a drop's own frame) stretches the water, rho grows slower than the screen does: never let a
  // rim be wider than it would be on still water (rho measured in screen px), or a stirred drop's edge reads as a blur
  float rhoScreen = min(rhoPx / (uScale * uTray.w), 1.0);
  o0 = vec4(min(albedo, vec3(0.98)), max(h.rho * zoom, rhoScreen));
  o1 = vec4(houseIdx(h.idx) / 15.0, h.fresh, edge, nClear / n);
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
    Hit h = Hit(ground, 1.0, 0.0);
    bool hit = false;
    if (B.w > 0.5) qj += texture(uField2, qj / vec2(uField2On.y, 1.0)).rg;
    if (ucount > 0) hit = walkRow(qj, uURowY, ucount, B.x, 1e6, h);
    if (!hit && !walkRow(qj, row, count, B.x, 1e6, h)) h = Hit(ground, 1.0, 0.0);
    if (h.idx == 15) nClear += 1.0; else acc += slotCol(h.idx, prow);
  }
  o = vec4(acc / max(4.0 - nClear, 1.0), nClear / 4.0);
}
`;

// The display pass (SPEC 5.7, 5.8) into the HDR target: the slate rim, the bath in its WET finish (pooling,
// granulation, the north window, the lamp, rim highlights, fresh-drop meniscus and beads, clear size with caustics and
// the floor grid) or its DRY finish (the mirrored print on laid paper), and every sheet front: the plate change
// (LAY -> GHOST -> LIFT with the curl band), the Pull, the re-wet, the pour, the skim, the label lay and the
// reduced-motion crossfade. Everything is linear light; only deliberate rims exceed 1.0 (the bloom threshold).
//
// Mirroring: the plate targets always hold the bath as it lies; the print reads them at the mirrored pixel (pixel-
// exact when the tray is centred horizontally), so the print is the true mirror image of the bath, stylus included.
//
// Over the bath: the sheets (DOM cards painted as paper with a deckle, a soft shadow and wicked stains, each laid by
// its own front), the edge strips of Pl. VI's index rows (dipped from the strip atlas), the pigment isolate (every
// other pigment engraved), the rubric outline, the gall ring, the charge's shadow, the night, and the loupe's emboss.
// uCapture renders a bare plate (no rim, no deckle, no chrome) for capture.js.
import { HEAD, COORDS, MATH, NOISE, FRONT } from "./common.js";
import { GALL_FRAY } from "./evaluate.js";

export const DISPLAY_FRAG = /* glsl */ `${HEAD}
${COORDS}
${MATH}
${NOISE}
${FRONT}
${GALL_FRAY}

uniform sampler2D uA0;  uniform sampler2D uA1;   // plate A (current / outgoing)
uniform sampler2D uB0;  uniform sampler2D uB1;   // plate B (incoming / re-blooming)
uniform float uWet;            // master skin: 1 bath, 0 print
uniform vec2 uWindow;          // pointer parallax of the window reflection (+-0.04)
uniform vec2 uWinC;            // where the window sits in reflection space (per tray aspect)
uniform vec2 uWinBox;          // its half size there
uniform float uCm;             // 1 cm in tray units (70 cm across the tray)
uniform float uSwell;          // 0..1 the slow surface swell (0 under calm)
uniform float uBloomOn;        // 0: rims are clamped to 1 and drawn as thin bright lines instead
uniform vec4 uTrans;           // plate change: lay, lift, on, dry style (leaf turn)
uniform vec2 uCut;             // reduced-motion crossfade A -> B: mix, on
uniform vec4 uPour;            // pour progress, outline progress, on, -
uniform vec4 uPull;            // press point (CSS px), lay progress, peel progress
uniform vec4 uPeel;            // the peel's direction (unit, CSS px space), its start offset, its length; on = uPullOn
uniform float uPullOn;
uniform vec4 uRewet;           // centre (CSS px), progress, on
uniform vec2 uSkim;            // progress, on
uniform vec4 uLabel;           // the label sheet rect (CSS px)
uniform vec2 uLabelLay;        // lay progress, on
uniform vec4 uFlash;           // the leaving bead: centre (CSS px), age (s), on
uniform vec3 uZoomA;           // the outgoing sheet's counter-zoom: centre (device px), factor
uniform sampler2D uRipple;     // R = surface height (ripples, quarter resolution)
uniform float uRippleOn;
uniform vec4 uCharge;          // the hand (CSS px), charge 0..1: the descending sheet's shadow contracts to it
uniform vec4 uSheets[8];       // DOM cards: x, y, w, h (CSS px, viewport)
uniform vec4 uSheetB[8];       // lay 0..1, wick 0..1, profile row in uWickTex, -
uniform int uSheetN;
uniform sampler2D uWickTex;    // 64 x 8: how far each sheet's bottom edge has drunk (persisting), along its width
uniform vec4 uRows[8];         // Pl. VI index rows: x, y, w, h (CSS px)
uniform vec4 uRowDip[8];       // x0 (CSS px), rise, spread, settled
uniform int uRowN;
uniform sampler2D uStripTex;   // the edge-dip atlas (glsl/plate.js STRIP_FRAG)
uniform float uStripH;         // target px per strip slot
uniform vec4 uIsolate;         // house pigment (< 0: off), centre (CSS px), progress
uniform vec2 uOutline;         // house pigment (< 0: off), strength
uniform float uNight;          // 0..1 the bath at night
uniform vec4 uLoupeD;          // centre (CSS px), radius, on
uniform vec4 uGall;            // the gall ring: centre (tray q), radius now (tray units), strength (0: off)
uniform float uMirrorOn;       // 1: the print is the bath mirrored (always, on the site)
uniform float uCapture;        // 1: a bare plate for a capture (no rim, deckle or bevel)
uniform float uPullDry;        // 1: the Pull runs dry (a proof laid on the print: a leaf, no meniscus)

out vec4 o;

// ── colours (linear) ───────────────────────────────────────────────────────────────────────────────────────────
const vec3 SLATE = vec3(0.00561, 0.00699, 0.00637);     // #111513
const vec3 SIZE_FLOOR = vec3(0.00367, 0.00696, 0.00561);// #0C1411
const vec3 CAUSTIC = vec3(0.02732, 0.06848, 0.05448);   // #2E4A42
const vec3 WINDOW = vec3(0.9047, 0.8796, 0.8069);       // #F4F1E8
const vec3 ZINC = vec3(0.00477, 0.00802, 0.00651);      // #0F1613
const vec3 PAPER = vec3(0.8632, 0.7991, 0.6584);        // #EFE7D4
const vec3 CARD = vec3(0.9216, 0.8714, 0.7529);         // #F6F0E1
const vec3 WETBACK = vec3(0.6939, 0.6445, 0.5149);      // #D9D2BE
const vec3 MENISCUS = vec3(1.15, 1.10, 1.00);
const vec3 LAMP = vec3(1.0, 0.62, 0.30);                // 2700 K
const vec3 ENGRAVE = vec3(0.8879, 0.8469, 0.7454);      // #F2EDDF
const vec3 INK = vec3(0.0160, 0.0137, 0.0103);          // #221F1A
const vec3 CHALK_N = vec3(0.6939, 0.6584, 0.5395);      // #D9D4C3
const vec3 RUBRIC = vec3(0.3916, 0.0319, 0.0232);       // #A8322A
const vec3 UMBER = vec3(0.1559, 0.0844, 0.0395);        // #6E5238
float gWin = 1.0;              // window gain this pixel (the charge dims it, the night puts it out)

struct PS { vec3 alb; float rho; float idx; float fresh; float edge; float clr; };

ivec2 clampPx(ivec2 ip) { return clamp(ip, ivec2(0), ivec2(uRes) - 1); }
PS fetchA(ivec2 ip) { ip = clampPx(ip); vec4 a = texelFetch(uA0, ip, 0), b = texelFetch(uA1, ip, 0); return PS(a.rgb, max(a.a, 0.0), b.x * 15.0, b.y, b.z, b.w); }
PS fetchB(ivec2 ip) { ip = clampPx(ip); vec4 a = texelFetch(uB0, ip, 0), b = texelFetch(uB1, ip, 0); return PS(a.rgb, max(a.a, 0.0), b.x * 15.0, b.y, b.z, b.w); }
PS fetchP(bool useB, ivec2 ip) { if (useB) return fetchB(ip); return fetchA(ip); }
float rhoA(ivec2 ip) { return max(texelFetch(uA0, clampPx(ip), 0).a, 0.0); }
float rhoB(ivec2 ip) { return max(texelFetch(uB0, clampPx(ip), 0).a, 0.0); }
// the pixel the print reads: the bath mirrored about the tray's vertical centre line
ivec2 mirrorPx(vec2 fc) {
  float m = (2.0 * uTray.x + uTray.z) * uScale;
  return ivec2(floor(m - fc.x), floor(fc.y));
}
// device px (gl_FragCoord space, y up) <-> CSS px
vec2 fcOf(vec2 p) { return vec2(p.x, uRes.y / uScale - p.y) * uScale; }

// ── the floor of the tray, seen through clear size ────────────────────────────────────────────────────────────
float gridLine(vec2 q, float sharp) {
  vec2 g = abs(fract(q / uCm + 0.5) - 0.5) * uCm / pxQ();      // CSS px to the nearest 1 cm line
  return 1.0 - ss(0.35 * sharp, 0.35 * sharp + 0.9, min(g.x, g.y));
}
vec3 clearSize(vec2 q, vec2 refr) {
  vec2 f = q + refr;
  float t = uTime;
  vec3 col = SIZE_FLOOR;
  // caustics: three warped abs-sin layers drifting at different speeds
  vec2 u = f / 0.07;
  vec4 nz = fbm4(f * 0.55 + t * vec2(0.004, 0.003));
  float c = 0.0;
  for (int i = 0; i < 3; i++) {
    float ang = float(i) * 2.0944 + 0.35;
    vec2 d = vec2(cos(ang), sin(ang));
    float ph = dot(u, d) + nz[i] * 7.0 + t * (0.32 + 0.09 * float(i));
    float wv = sin(ph + 1.7 * sin(dot(u, vec2(-d.y, d.x)) * 0.55 + t * 0.21 + nz.w * 4.0));
    c += pow(1.0 - abs(wv), 7.0);
  }
  col += CAUSTIC * c * 0.2 * (0.35 + 0.9 * nz.w);
  col = mix(col, WINDOW * 0.18, gridLine(f, 1.0) * 0.05 * 5.0 * 0.2);
  return col;
}

// ── the surface: ripples (part 2), a slow swell, and the meniscus ridge at every pigment rim ─────────────────────
vec3 surfaceN(vec2 p, vec2 q, PS s, vec2 gRho) {
  vec2 g = vec2(0.0);
  if (uRippleOn > 0.5) {
    vec2 uv = trayUV(p);
    // the slope over 3 texels with a cross tap each side (a small Sobel), so the quarter-res grid never shows;
    // soft-clamped: ripples bend the window a little, they never smash it
    vec2 tx = 1.5 / vec2(textureSize(uRipple, 0));
    vec2 ty = vec2(0.0, tx.y), tX = vec2(tx.x, 0.0);
    float hx = texture(uRipple, uv + tX).r * 2.0 + texture(uRipple, uv + tX + ty).r + texture(uRipple, uv + tX - ty).r
             - texture(uRipple, uv - tX).r * 2.0 - texture(uRipple, uv - tX + ty).r - texture(uRipple, uv - tX - ty).r;
    float hy = texture(uRipple, uv + ty).r * 2.0 + texture(uRipple, uv + ty + tX).r + texture(uRipple, uv + ty - tX).r
             - texture(uRipple, uv - ty).r * 2.0 - texture(uRipple, uv - ty + tX).r - texture(uRipple, uv - ty - tX).r;
    vec2 gr = vec2(hx, hy) * 0.32;
    g += gr / (1.0 + length(gr) / 0.09);
  }
  vec4 sw = fbm4(q * 0.8 + uTime * vec2(0.010, -0.006));
  g += (sw.xy - 0.5) * 0.016 * uSwell;
  // the lip of pigment at its rim: height ~ exp(-rho / w), so its slope is along -grad(rho)
  float lip = exp(-s.rho / 0.0026) * (1.0 - s.clr);
  g += -gRho * lip * 0.22;
  return normalize(vec3(-g, 1.0));
}

// the north window: a soft box with two mullions and a transom, brighter towards its head; plus the warm bench lamp
vec3 reflection(vec2 q, vec3 N, out float winMask) {
  vec2 sc = q - vec2(trayAspect(), 1.0) * 0.5;
  vec3 V = normalize(vec3(sc * 0.95, -1.0));
  vec3 R = reflect(V, N);
  vec2 w = R.xy / (R.z + 1.0) * 1.6 + uWindow;
  vec2 d = w - uWinC;
  vec2 hb = uWinBox;
  vec2 b = abs(d) - hb;
  float box = 1.0 - ss(-0.05, 0.04, max(b.x, b.y));
  float bars = max(1.0 - ss(0.004, 0.009, abs(abs(d.x) - hb.x * 0.34)), 1.0 - ss(0.004, 0.009, abs(d.y + hb.y * 0.25)));
  float sky = 0.55 + 0.45 * ss(hb.y, -hb.y, d.y);
  winMask = box * (1.0 - 0.9 * bars) * sky * gWin;
  // the lamp: a small warm lobe low on the opposite side
  vec2 dl = w - vec2(-uWinC.x * 0.9, -uWinC.y * 0.8);
  float lamp = exp(-dot(dl, dl) / 0.004);
  // at night the window goes out and one warm, round lamp reflection is left, a little higher and nearer
  vec2 dn = w - vec2(uWinC.x * 0.35, uWinC.y * 0.55);
  float lampN = exp(-dot(dn, dn) / 0.0016) + 0.25 * exp(-dot(dn, dn) / 0.012);
  return WINDOW * winMask + LAMP * (lamp * 0.22 * (1.0 - uNight) + lampN * 1.4 * uNight);
}

// rho gradient in tray units per tray unit, only across the same disc (a jump means another drop: no slope)
vec2 rhoGrad(bool useB, ivec2 ip, float rho) {
  float rx = useB ? rhoB(ip + ivec2(1, 0)) : rhoA(ip + ivec2(1, 0));
  float ry = useB ? rhoB(ip + ivec2(0, 1)) : rhoA(ip + ivec2(0, 1));
  float u = 1.0 / (uScale * uTray.w);
  vec2 g = vec2(rx - rho, -(ry - rho)) / u;                 // y flipped: tray y runs down
  if (abs(g.x) > 2.5) g.x = 0.0;
  if (abs(g.y) > 2.5) g.y = 0.0;
  return g;
}

// ── the two finishes ──────────────────────────────────────────────────────────────────────────────────────────
vec3 wetFinish(PS s, vec2 p, vec2 q, vec2 gRho, float glow) {
  vec3 N = surfaceN(p, q, s, gRho);
  vec3 alb = s.alb;
  alb *= 1.0 - 0.3 * exp(-s.rho / 0.0032) - 0.08 * exp(-s.rho / 0.014);    // pigment pools at every rim
  // and lies a little unevenly across the film (two incommensurate scales, so the noise tile never shows)
  alb *= 1.0 + 0.045 * (fbm(q * 5.3) + fbm(q * 7.9 + 0.37) - 1.0);
  alb *= 1.0 + 0.05 * (hash12(floor(p / 1.5)) - 0.5);        // granulation
  alb = alb * 0.97 + 0.02;                                    // a wet film scatters a little: lamp black reads as ink
  alb = mix(alb, SLATE * 1.25 + alb * 0.03, uNight);          // at night the pigments sink into slate
  vec3 size = clearSize(q, N.xy * 0.01) * (1.0 - 0.55 * uNight);
  vec3 col = mix(alb, size, s.clr);
  col *= 0.92 + 0.08 * N.z;
  float win;
  vec3 refl = reflection(q, N, win);
  // a film of pigment is less glossy than open size
  col += refl * 0.28 * mix(0.2, 0.34, s.clr);
  col = min(col, vec3(0.98));
  // a 1 px rim highlight on the side of each boundary that faces the window
  vec2 inward = length(gRho) > 0.0 ? normalize(gRho) : vec2(0.0);
  float facing = ss(0.2, 0.9, dot(-inward, vec2(-0.25, -0.97)));
  float rimPx = exp(-s.rho / (1.1 * pxQ()));
  col += WINDOW * rimPx * facing * (1.0 - s.clr) * (0.05 + 0.35 * win);
  // fresh drops: a cold white meniscus at the rim that blooms, broken into beads where the window catches it
  float fr = exp(-s.rho / 0.0018) * s.fresh * (1.0 - s.clr * 0.85);       // a clear (gall) disc glints, it does not flare
  float bead = ss(0.64, 0.72, fbm(q * 9.0 + uTime * 0.02)) * (0.4 + 0.6 * win + 0.3 * facing);
  col += MENISCUS * fr * (2.6 + bead * 6.0) * glow;
  return col;
}

float gLw;                     // laid-line period in px (set in main, before any branch: fwidth)

vec3 dryFinish(PS s, vec2 p, vec2 q) {
  vec3 pig = mix(s.alb, vec3(1.0), 0.06);                      // dried pigment, 6 % lighter
  pig *= 1.0 - 0.14 * exp(-s.rho / 0.0028);                     // the pooled rims print as a darker line
  vec3 col = mix(PAPER * mix(vec3(1.0), pig / PAPER, 0.94), PAPER, s.clr);
  float mm = uCm * 0.1;
  float lp = q.y / mm;
  col *= 1.0 - 0.03 * (0.5 + 0.5 * cos(lp * 6.2832)) * (1.0 - ss(0.22, 0.45, gLw));   // laid lines (fade under 2 px)
  float cd = abs(fract(q.x / (2.5 * uCm) + 0.5) - 0.5) * 2.5 * uCm / pxQ();
  col *= 1.0 - 0.05 * (1.0 - ss(0.4, 1.4, cd));                                          // chain lines every 25 mm
  vec4 fb = fibre4(p / 420.0);
  col *= 1.0 + 0.04 * ((fb.r - 0.5) * 1.6 - fb.b * 0.6);                                 // fibres
  float ck = fbm(q * 0.6 + 3.1) - fbm(q * 0.6 + vec2(3.13, 3.1));
  col *= 1.0 + 0.02 * clamp(ck * 18.0, -1.0, 1.0);                                       // cockle
  col = mix(col, UMBER * (0.32 + 0.1 * luma(col)), uNight * 0.92);                       // a closed book at night
  return min(col, vec3(0.98));
}

// the print sheet's deckle along the tray border: CSS px inside the tray beyond which the paper ends
float deckle(vec2 p) {
  vec2 a = p - uTray.xy, b = uTray.xy + uTray.zw - p;
  float d = min(min(a.x, a.y), min(b.x, b.y));
  float rough = 3.0 + 2.2 * fibre(p / 150.0) + 1.5 * fibre(p / 37.0);
  return d - rough;
}

// shade plate A or B at this pixel in a skin mix (1 wet, 0 dry)
vec3 shadePlate(bool useB, ivec2 ipW, vec2 p, vec2 q, float wet, float glow) {
  vec3 w = vec3(0.0), d = vec3(0.0);
  if (wet > 0.001) {
    PS s = fetchP(useB, ipW);
    w = wetFinish(s, p, q, rhoGrad(useB, ipW, s.rho), glow);
  }
  if (wet < 0.999) {
    ivec2 im = uMirrorOn > 0.5 ? mirrorPx(vec2(ipW) + 0.5) : ipW;
    PS s = fetchP(useB, im);
    d = dryFinish(s, p, q);
    float dk = uCapture > 0.5 ? 1.0 : ss(-0.6, 0.6, deckle(p));
    d = mix(SLATE * 0.85, d, dk);
  }
  return mix(d, w, wet);
}

// the dry tray before the size is poured: zinc and a sharp 1 cm grid, no reflection
vec3 dryTray(vec2 q, float outline) {
  vec3 col = ZINC * (1.0 + 0.06 * (fbm(q * 2.0) - 0.5));
  return mix(col, vec3(0.05, 0.055, 0.05), gridLine(q, 0.0) * 0.55 * outline);
}

// the wet back of a laid sheet: paper with the ghost of what it lies on soaking through (2-4 taps along the fibre)
vec3 wetBack(ivec2 ip, vec2 p, float e, bool useB) {
  float ang = fibre4(p / 420.0).g * PI;
  vec2 dir = vec2(cos(ang), sin(ang)) * 3.0 * uScale;
  vec2 fc = vec2(ip) + 0.5;
  vec3 g = vec3(0.0);
  for (int k = 0; k < 3; k++) {
    float t = float(k) - 1.0;
    ivec2 jp = ivec2(fc + dir * t);
    PS s = fetchP(useB, jp);
    g += mix(s.alb, SIZE_FLOOR * 6.0, s.clr);
  }
  g /= 3.0;
  g = mix(g, vec3(luma(g)), 0.4);                              // desaturated 40 %
  vec3 col = mix(WETBACK, g, 0.5);
  col *= 1.0 - 0.28 * exp(-max(e, 0.0) / 0.05);                 // wettest (darkest) just behind the front
  col *= 1.0 + 0.03 * (fibre(p / 300.0) - 0.5);
  return col;
}

// a blank verso with 12 % show-through: the dry (print skin) version of the laid sheet
vec3 verso(ivec2 ip, vec2 p, vec2 q) {
  PS s = fetchA(mirrorPx(vec2(ip) + 0.5));
  vec3 under = dryFinish(s, p, q);
  vec3 col = PAPER * (1.0 + 0.035 * (fibre(p / 300.0) - 0.5));
  return mix(col, col * under / PAPER, 0.12);
}

// the meniscus where a sheet meets the water: a cold line pushed into HDR, broken into beads
// A thin bright line (HDR, so it blooms a little) broken by a few beads where the water heaps up: small, sparse
// points, not segments, or the bloom turns the line into a glare.
vec3 meniscus(float line, float soft, vec2 p, float gain) {
  float bead = ss(0.74, 0.8, fbm(p / 26.0 + uTime * 0.05)) * ss(0.6, 0.95, line);
  float hdr = uBloomOn > 0.5 ? 1.0 : 0.0;
  return MENISCUS * (line * gain * 0.5 * mix(0.45, 1.0, hdr) + soft * 0.035 + bead * mix(0.4, 4.0, hdr));
}

float sdRoundRect(vec2 v, vec2 hs, float r) { vec2 d = abs(v) - hs + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }

// the farthest tray corner from a point (CSS px): radial fronts reach every corner at progress 1
float farCorner(vec2 c) {
  return max(max(length(uTray.xy - c), length(uTray.xy + vec2(uTray.z, 0.0) - c)),
             max(length(uTray.xy + vec2(0.0, uTray.w) - c), length(uTray.xy + uTray.zw - c)));
}

// ── boundaries, read from plate A as it is shown (mirrored on the print) ──────────────────────────────────────
float idxA(ivec2 ip) { return texelFetch(uA1, clampPx(ip), 0).x * 15.0; }
vec3 albA(ivec2 ip) { return texelFetch(uA0, clampPx(ip), 0).rgb; }
// a soft line about 1.5 px wide wherever the colour changes, from the plate's anti-aliased albedo: crisp at any comb
// density, and it fades where two regions share a colour
float edgeLine(ivec2 ip) {
  vec3 dx = albA(ip + ivec2(1, 0)) - albA(ip - ivec2(1, 0));
  vec3 dy = albA(ip + ivec2(0, 1)) - albA(ip - ivec2(0, 1));
  return ss(0.05, 0.22, sqrt(dot(dx, dx) + dot(dy, dy)));
}

// ── the isolate: a copperplate engraving of a pigment on engraving paper (SPEC 5.7.6) ─────────────────────────
// hatching at idx * 37 degrees, 1/140 of the tray apart, as heavy as the pigment is dark; cross-hatched over 0.6
float hatch(vec2 q, float ang, float hw) {
  float sp = 1.0 / 140.0;
  float u = dot(q, vec2(cos(ang), sin(ang))) / sp;
  float aa = 0.75 / (sp * uTray.w);                        // one CSS px in periods
  return 1.0 - ss(hw - aa, hw + aa, abs(fract(u) - 0.5));
}
vec3 engraving(PS s, ivec2 ips, vec2 q) {
  vec3 col = ENGRAVE * (1.0 + 0.03 * (fibre(q * 3.1) - 0.5));
  float dark = clamp(1.0 - sqrt(luma(s.alb) * 1.1), 0.0, 1.0) * (1.0 - s.clr);
  float ang = s.idx * 0.6458;
  float ink = hatch(q, ang, 0.04 + 0.3 * dark) * ss(0.04, 0.12, dark);
  ink = max(ink, hatch(q + 0.0021, ang + 1.5708, (dark - 0.6) * 0.55) * ss(0.6, 0.66, dark));
  ink = max(ink, edgeLine(ips) * 0.9);
  return mix(col, INK, ink * 0.9);
}

// ── sheets: DOM cards painted as paper on the water (SPEC 5.7.3) ──────────────────────────────────────────────
// the persisting reach of a sheet's bottom stain at fraction u of its width
float wickAt(float row, float u) { return texture(uWickTex, vec2(u, (row + 0.5) / 8.0)).r; }
// the bath just outside a sheet's edge (what the paper drinks): pigment, or the size's own faint grey
vec3 bathUnder(vec2 pc, float wet) {
  ivec2 ip = ivec2(fcOf(pc));
  if (wet < 0.5 && uMirrorOn > 0.5) ip = mirrorPx(vec2(ip) + 0.5);
  PS s = fetchA(ip);
  return mix(s.alb, CARD * 0.8, s.clr);
}
vec3 sheetLayer(vec3 col, vec2 p, float wet) {
  for (int i = 0; i < 8; i++) {
    if (i >= uSheetN) break;
    vec4 r = uSheets[i];
    vec4 b = uSheetB[i];
    if (b.x <= 0.0005) continue;
    if (p.x < r.x - 16.0 || p.x > r.x + r.z + 16.0 || p.y < r.y - 12.0 || p.y > r.y + r.w + 22.0) continue;
    vec2 hs = r.zw * 0.5;
    vec2 v = p - r.xy - hs;
    // a torn deckle: 3-4 px of fibre on the outline
    float dk = 1.4 * (fibre(p / 260.0) - 0.5) * 2.0 + 1.3 * fibre4(p / 60.0).b + 0.7 * (fibre(p / 23.0) - 0.5);
    float sd = sdRoundRect(v, hs, 2.0) + dk;
    float inside = 1.0 - ss(-0.6, 0.6, sd);
    // laid by a front across its own rect from the left (the DOM clips its text to the same edge)
    float th = (p.x - r.x) / r.z + 0.04 * (fbm(p / 420.0 + float(i) * 0.37) - 0.5);
    float W = 0.05;
    float e = b.x * (1.0 + 2.0 * W) - W - th;
    float aa = 1.2 / r.z;
    float laid = ss(-aa, aa, e);
    // a soft 6 px shadow on the water, a little low; lighter on the print
    float sdS = sdRoundRect(v - vec2(0.0, 2.5), hs, 4.0);
    float sh = (1.0 - ss(-3.0, 7.0, sdS)) * (1.0 - inside);
    col *= 1.0 - mix(0.16, 0.36, wet) * sh * laid;
    if (inside <= 0.0) continue;
    float depth = max(-sd, 0.0);
    vec3 paper = CARD * (1.0 + 0.035 * (fibre(p / 300.0) - 0.5) - 0.02 * fibre4(p / 120.0).b);
    // wicking: the bath just outside the nearest edge stains a hairline in; along the bottom, where the cursor has
    // been, it has drunk deeper (to 24 px, never into the text's 24 px inset); paper does not give it back
    float dl = p.x - r.x, dr = r.x + r.z - p.x, dt = p.y - r.y, db = r.y + r.w - p.y;
    float dm = min(min(dl, dr), min(dt, db));
    vec2 outward = dm == dl ? vec2(-1.0, 0.0) : dm == dr ? vec2(1.0, 0.0) : dm == dt ? vec2(0.0, -1.0) : vec2(0.0, 1.0);
    float w = 2.0 + 2.0 * fibre(p / 90.0);                                   // the hairline: 2-4 px
    float reach = wickAt(b.z, clamp(dl / r.z, 0.0, 1.0));
    // along the bottom the stain climbs in capillary fingers (fibre streaks) to a front, not a blur
    float jag = 3.0 * (fibre(vec2(p.x / 2.3, p.y / 34.0)) - 0.5) + 2.4 * (fbm(vec2(p.x / 40.0, 0.37 * float(i))) - 0.5);
    float reachPx = mix(w, 22.0 * (0.8 + 0.2 * fibre(vec2(p.x / 61.0, 1.7))), reach);
    float frontB = reachPx - max(db - 1.0, 0.0) + jag * ss(0.0, 0.3, reach);
    float stainE = exp(-depth / w);
    float stainB = reach > 0.002 ? ss(-0.8, 0.8, frontB) * (0.4 + 0.45 * exp(-max(db - 1.0, 0.0) / max(reachPx * 0.6, 1.0))) * ss(0.0, 0.08, reach) : 0.0;
    bool bottom = stainB > stainE;
    vec2 pOut = bottom ? vec2(p.x, r.y + r.w + 3.0) : p + outward * (dm + 3.0);
    vec3 st = bathUnder(pOut, wet);
    vec3 stained = paper * clamp(st / CARD, 0.0, 1.0) * 1.05;
    float inset = 1.0 - ss(16.0, 24.0, depth);                               // never into the text's 24 px inset
    float str = 0.6 + 0.3 * b.y;
    paper = mix(paper, stained, max(stainE * 0.75, stainB) * str * inset * 0.8);
    // pigment gathers where the wet front stopped: a faint tide line in the stain's own colour
    float tide = exp(-frontB * frontB / 1.2) * ss(0.12, 0.4, reach) * inset;
    paper = mix(paper, stained * 0.88, tide * 0.4 * str);
    paper += vec3(0.07) * exp(-pow((depth - 0.8) / 0.7, 2.0)) * ss(0.0, -0.5, sd);   // 1 px highlight inside the deckle
    col = mix(col, paper, inside * laid);
    // the laying edge: a paper edge catching the light, with a thin meniscus where it meets water
    float line = exp(-pow(e / (aa * 1.4), 2.0)) * inside;
    col += mix(vec3(0.1), MENISCUS * 0.9, wet) * line;
  }
  return col;
}

// ── Pl. VI's index rows: each row's 14 px fore-edge, dipped from the strip atlas (SPEC 5.7.7) ──────────────────
vec3 rowLayer(vec3 col, vec2 p) {
  for (int i = 0; i < 8; i++) {
    if (i >= uRowN) break;
    vec4 r = uRows[i];
    float bottom = r.y + r.w - 5.0, top = bottom - 14.0;
    if (p.x < r.x || p.x > r.x + r.z || p.y < top - 1.0 || p.y > bottom + 1.0) continue;
    vec4 d = uRowDip[i];
    // the fore-edge of a book block: cream page edges, a fine line every 2 px
    vec3 edge = CARD * 0.93 * (1.0 + 0.04 * (fibre(vec2(p.x / 9.0, p.y / 120.0)) - 0.5));
    float yFrac = (bottom - p.y) / 14.0, xFrac = abs(p.x - d.x) / r.z;
    // the colour rises from the edge first (rise), then runs sideways (spread), against the fibre's resistance
    float fb = fibre(vec2(p.x / 31.0, p.y / 7.0) + float(i) * 0.31);
    float v = d.y * 1.12 - yFrac + 0.14 * (fb - 0.5);
    float h = 0.035 + 0.965 * d.z - xFrac * (1.0 + 0.2 * yFrac) + 0.05 * (fbm(vec2(p.x / 70.0, float(i) * 0.2)) - 0.5);
    float m = ss(-0.05, 0.05, v) * ss(-1.2 / r.z, 1.2 / r.z, h);
    if (m > 0.0) {
      ivec2 at = ivec2(int((p.x - r.x) * uScale), int(float(i) * uStripH + clamp(p.y - top, 0.0, 13.99) * uScale));
      vec4 sc = texelFetch(uStripTex, at, 0);
      vec3 pig = mix(sc.rgb, CARD * 0.88, sc.a);
      pig = mix(pig, vec3(1.0), 0.06);                                       // dried, a little lighter
      pig = mix(pig, vec3(luma(pig)), 0.3 * d.w);                            // settled: 70 % saturation
      float wetF = (1.0 - ss(0.0, 0.12, min(v, h * 4.0))) * (1.0 - d.w);     // still drinking at the front: darker
      edge = mix(edge, pig * (1.0 - 0.14 * wetF), m);
    }
    edge *= 1.0 - 0.08 * (0.5 + 0.5 * cos((p.y - top) * PI));              // page lines every 2 px
    float a = ss(top - 0.5, top + 0.5, p.y) * ss(bottom + 0.5, bottom - 0.5, p.y);
    col = mix(col, edge, a);
  }
  return col;
}

void main() {
  vec2 p = cssPx();
  vec2 q = trayQ(p);
  vec2 uv = trayUV(p);
  vec2 fc = gl_FragCoord.xy;
  ivec2 ip = ivec2(fc);
  float t = uTime;
  float glow = uBloomOn > 0.5 ? 1.0 : 0.35;

  // ── every front first, in uniform control flow (fwidth) ──
  float thP = plateTheta(uv, t);
  vec3 fLay = vec3(0.0, 0.0, -1.0), fLift = vec3(0.0, 0.0, -1.0);
  if (uTrans.z > 0.5) { fLay = front(thP, uTrans.x, PLATE_W); fLift = front(thP, uTrans.y, PLATE_W); }

  vec3 fPl = vec3(0.0, 0.0, -1.0), fPk = vec3(0.0, 0.0, -1.0);
  float thR = 0.0;
  if (uPullOn > 0.5) {
    float far = max(max(length(uTray.xy - uPull.xy), length(uTray.xy + vec2(uTray.z, 0.0) - uPull.xy)),
                    max(length(uTray.xy + vec2(0.0, uTray.w) - uPull.xy), length(uTray.xy + uTray.zw - uPull.xy)));
    thR = length(p - uPull.xy) / far + 0.005 * (fibre(q * 1.3) - 0.5) + 0.025 * (fbm(q * 2.1 + 1.3) - 0.5) + 0.08 * (fbm(q * 0.5 + t * 0.02) - 0.5);
    fPl = front(thR, uPull.z, 0.1);
    float thK = (dot(p, uPeel.xy) - uPeel.z) / uPeel.w + 0.05 * (fbm(q * 0.45 + 7.0) - 0.5) + 0.004 * (fibre(q * 1.1) - 0.5);
    fPk = front(thK, uPull.w, 0.1);
  }
  vec3 fRw = vec3(1.0, 0.0, 1.0);
  if (uRewet.w > 0.5) {
    float far = max(max(length(uTray.xy - uRewet.xy), length(uTray.xy + vec2(uTray.z, 0.0) - uRewet.xy)),
                    max(length(uTray.xy + vec2(0.0, uTray.w) - uRewet.xy), length(uTray.xy + uTray.zw - uRewet.xy)));
    float th = length(p - uRewet.xy) / far + 0.005 * (fibre(q * 1.3) - 0.5) + 0.025 * (fbm(q * 2.1 + 1.3) - 0.5) + 0.08 * (fbm(q * 0.5 + t * 0.02) - 0.5);
    fRw = front(th, uRewet.z, 0.1);
  }
  vec3 fPo = vec3(1.0, 0.0, 1.0);
  if (uPour.z > 0.5) fPo = front(1.0 - uv.y + 0.08 * (fbm(q * 0.6 + t * 0.03) - 0.5), uPour.x, 0.08);
  vec3 fSk = vec3(0.0, 0.0, -1.0);
  if (uSkim.y > 0.5) fSk = front(uv.y + 0.015 * (fbm(q * 2.0) - 0.5), uSkim.x, 0.06);
  vec3 fLb = vec3(0.0, 0.0, -1.0);
  if (uLabelLay.y > 0.5) fLb = front((p.x - uLabel.x) / uLabel.z + 0.06 * (fbm(p / 500.0) - 0.5), uLabelLay.x, 0.1);
  // the isolate: a radial front from the swatch
  vec3 fIs = vec3(0.0, 0.0, -1.0);
  if (uIsolate.x > -0.5) {
    float th = length(p - uIsolate.yz) / farCorner(uIsolate.yz) + 0.006 * (fibre(q * 1.3) - 0.5) + 0.03 * (fbm(q * 2.1 + 5.0) - 0.5);
    fIs = front(th, uIsolate.w, 0.05);
  }
  float lineW = max(fwidth(thP), 1e-5);
  float fwIs = max(fwidth(fIs.z), 1e-5);
  float fwRw = max(fwidth(fRw.z), 1e-5), fwPl = max(fwidth(fPl.z), 1e-5), fwPk = max(fwidth(fPk.z), 1e-5);
  float fwPo = max(fwidth(fPo.z), 1e-5), fwLb = max(fwidth(fLb.z), 1e-5);
  gLw = fwidth(q.y / (uCm * 0.1));

  // ── outside the tray: the slate rim ──
  vec2 a = p - uTray.xy, b = uTray.xy + uTray.zw - p;
  float din = min(min(a.x, a.y), min(b.x, b.y));                  // CSS px inside the tray (< 0 outside)
  vec3 rim = SLATE * (1.0 + 0.05 * (fibre(p / 600.0) - 0.5) + 0.03 * (fibre4(p / 220.0).b - 0.3));
  if (din < -1.0 && uCapture < 0.5) { o = vec4(rim, 1.0); return; }

  // ── the skin at this pixel ──
  float wet = uWet;
  if (uPullOn > 0.5 && uPullDry < 0.5) wet = 1.0 - fPk.x;      // behind the peel: the print
  if (uRewet.w > 0.5) wet = fRw.x;                               // behind the re-wet front: the bath again

  // the meniscus of the plate-change lay front refracts the bath under it, along grad(theta)
  vec2 gTh = vec2(0.86 * 0.9910 / uTray.z, 0.86 * 0.1340 / uTray.w);   // d theta / d CSS px (its linear part)
  vec2 gDir = normalize(vec2(gTh.x, -gTh.y));                         // in device px space (y up)
  ivec2 ipA = ip;
  if (uTrans.z > 0.5) ipA = ivec2(fc + gDir * 0.006 * uTray.w * uScale * fLay.y * (1.0 - fLay.x));

  // the gall's ring: a frayed meniscus (the same fray as the walk's CLEAR disc) that refracts what lies under it
  float gRing = 0.0;
  if (uGall.w > 0.0) {
    vec2 v = q - uGall.xy;
    float L = length(v);
    float d = (L * gallFray(q) - uGall.z) * uTray.w;                                  // CSS px off the ring (the walk's fray)
    gRing = exp(-d * d / 4.0) * uGall.w;
    vec2 dirQ = v / max(L, 1e-6);
    float shift = 0.012 * uTray.w * (d / 7.0) * exp(-d * d / 98.0) * uGall.w;           // a lens-shaped bulge
    ipA = ivec2(vec2(ipA) + vec2(dirQ.x, -dirQ.y) * shift * uScale);
  }

  // the charge: the descending sheet dims the window; under the loupe the paper is read nearer
  gWin = (1.0 - 0.3 * uCharge.w) * (1.0 - uNight);
  vec2 pS = p, qS = q;
  if (uLoupeD.w > 0.5 && length(p - uLoupeD.xy) < uLoupeD.z) { pS = uLoupeD.xy + (p - uLoupeD.xy) / 2.5; qS = trayQ(pS); }

  // ── the bath ──
  vec3 col;
  bool dryStyle = uTrans.w > 0.5;
  if (uCut.y > 0.5) {
    col = mix(shadePlate(false, ip, p, q, wet, glow), shadePlate(true, ip, p, q, wet, glow), uCut.x);
  } else if (uRewet.w > 0.5) {
    // the print (A, frozen) dissolves into the re-blooming bath (B) behind the front
    col = mix(shadePlate(false, ip, p, q, 0.0, glow), shadePlate(true, ip, p, q, 1.0, glow), fRw.x);
    col += meniscus(exp(-pow(fRw.z / (fwRw * 1.3), 2.0)), fRw.y, p, 3.2);
  } else {
    col = shadePlate(false, ipA, pS, qS, wet, glow);
  }
  if (uGall.w > 0.0 && wet > 0.5) {
    col += meniscus(gRing, 0.0, p, 2.4) * wet;
  }

  // ── the isolate: behind its front every other pigment is a copperplate engraving; the chosen one stays wet ──
  if (uIsolate.x > -0.5 && (fIs.x > 0.0 || fIs.y > 0.01)) {
    ivec2 ips = wet < 0.5 && uMirrorOn > 0.5 ? mirrorPx(vec2(ip) + 0.5) : ip;
    PS s = fetchA(ips);
    vec3 eng = engraving(s, ips, q);
    float keep = s.idx > 14.5 || abs(s.idx - uIsolate.x) > 0.5 ? 1.0 : s.clr;   // 1 = engraved
    col = mix(col, eng, fIs.x * keep);
    col = mix(col, min(col, vec3(0.98)), fIs.x);                                // no bloom inside the reveal
    col = mix(col, INK, exp(-pow(fIs.z / (fwIs * 1.2), 2.0)) * 0.55);           // the engraver's edge
  }
  // ── the outline: a 1 px rubric line round every region of one pigment, pulsing ──
  if (uOutline.x > -0.5 && uOutline.y > 0.0) {
    ivec2 ips = wet < 0.5 && uMirrorOn > 0.5 ? mirrorPx(vec2(ip) + 0.5) : ip;
    // the colour edge wherever this pigment is here or 2 px away
    float near = 0.0;
    for (int k = 0; k < 5; k++) {
      ivec2 o = k == 0 ? ivec2(0) : k == 1 ? ivec2(2, 0) : k == 2 ? ivec2(-2, 0) : k == 3 ? ivec2(0, 2) : ivec2(0, -2);
      near = max(near, 1.0 - step(0.5, abs(idxA(ips + o) - uOutline.x)));
    }
    float pulse = 0.78 + 0.22 * sin(t * 7.54);
    col = mix(col, min(RUBRIC * 1.9, vec3(0.98)), edgeLine(ips) * near * uOutline.y * pulse);
  }

  // ── plate change: LAY -> GHOST -> LIFT ──
  if (uTrans.z > 0.5) {
    float wetF = 1.0 - uTrans.w;
    // ahead of the lay front: the descending sheet's shadow
    col *= 1.0 - (wetF * 0.25 + uTrans.w * 0.2) * ss(0.12, 0.0, -fLay.z) * (1.0 - fLay.x);
    // behind it: the sheet (wet back with the ghost, or a blank verso on the print)
    ivec2 izA = ivec2(uZoomA.xy + (fc - uZoomA.xy) / uZoomA.z);
    vec3 sheet = dryStyle ? verso(izA, p, q) : wetBack(izA, p, fLay.z, false);
    col = mix(col, sheet, fLay.x);
    // on it: the meniscus (wet) or a paper edge catching the light (dry)
    float lineL = exp(-pow(fLay.z / (lineW * 1.4), 2.0)) * (1.0 - fLift.x);
    if (dryStyle) col += vec3(0.12) * lineL;
    else col += meniscus(lineL, fLay.y * (1.0 - fLay.x), p, 3.2);

    // the lift: plate B behind the peel front, the curl band just ahead of it, its shadow on the new bath
    if (uTrans.y > 0.0) {
      vec3 colB = shadePlate(true, ip, p, q, uWet, glow);
      float shB = ss(0.075, 0.0, fLift.z - 0.012) * ss(-0.01, 0.01, fLift.z);
      colB *= 1.0 - 0.35 * shB;
      col = mix(col, colB, fLift.x);
      float u = -fLift.z / 0.045;
      if (u > 0.0 && u < 1.0) {
        float dist = (1.0 - cos(u * PI * 0.5)) * 0.12 - u * 0.045;     // material compressed into the band
        vec2 sp = fc + gDir * dist / length(gTh) * uScale;
        ivec2 ic = mirrorPx(uZoomA.xy + (sp - uZoomA.xy) / uZoomA.z);
        PS s = fetchA(ic);
        vec3 print = dryFinish(s, p, q);
        float light = 0.72 + 0.28 * sin(u * PI);
        vec3 curl = print * light;
        curl *= 1.0 - 0.35 * ss(0.75, 1.0, u);                       // the band's far edge turns away
        col = mix(col, curl, ss(0.0, 0.04, u) * ss(1.0, 0.92, u));
      }
      // where the sheet leaves the water: a short meniscus line on the bath side
      float lineK = exp(-pow(fLift.z / (lineW * 1.2), 2.0));
      if (!dryStyle) col += meniscus(lineK, 0.0, p, 1.6);
      else col -= vec3(0.2) * col * ss(0.03, 0.0, abs(fLift.z));
    }
  }

  // ── the Pull: a radial lay from the press point, then a peel from the far edge; the print behind the peel ──
  if (uPullOn > 0.5) {
    bool dryP = uPullDry > 0.5;
    col *= 1.0 - (dryP ? 0.2 : 0.25) * ss(0.12, 0.0, -fPl.z) * (1.0 - fPl.x);
    float cover = fPl.x * (1.0 - fPk.x);
    col = mix(col, dryP ? verso(ip, p, q) : wetBack(ip, p, fPl.z, false), cover);
    float lineL = exp(-pow(fPl.z / (fwPl * 1.4), 2.0)) * (1.0 - fPk.x);
    if (dryP) col += vec3(0.12) * lineL;
    else col += meniscus(lineL, fPl.y * (1.0 - fPl.x) * (1.0 - fPk.x), p, 3.2);
    if (uPull.w > 0.0) {
      float u = -fPk.z / 0.045;
      if (u > 0.0 && u < 1.0) {
        float dist = (1.0 - cos(u * PI * 0.5)) * 0.12 - u * 0.045;
        vec2 dirK = normalize(vec2(uPeel.x, -uPeel.y));
        vec2 sp = fc + dirK * dist * uPeel.w * uScale;
        PS s = fetchA(mirrorPx(sp));
        vec3 curl = dryFinish(s, p, q) * (0.72 + 0.28 * sin(u * PI)) * (1.0 - 0.35 * ss(0.75, 1.0, u));
        col = mix(col, curl, ss(0.0, 0.04, u) * ss(1.0, 0.92, u) * fPl.x);
      }
      col *= 1.0 - 0.3 * ss(0.07, 0.0, fPk.z - 0.01) * ss(-0.01, 0.01, fPk.z);
      if (dryP) col -= vec3(0.2) * col * ss(0.03, 0.0, abs(fPk.z)) * fPl.x;
      else col += meniscus(exp(-pow(fPk.z / (fwPk * 1.2), 2.0)) * fPl.x, 0.0, p, 1.6);
    }
  }

  // ── the skim: clean size behind a newsprint strip that shoves the colour ahead of it ──
  if (uSkim.y > 0.5) {
    float ahead = -fSk.z;
    if (ahead > 0.0 && ahead < 0.08) {
      float push = 0.02 * exp(-ahead / 0.02);
      vec2 sp = fc + vec2(0.0, push * uTray.w * uScale);
      col = mix(col, shadePlate(false, ivec2(sp), p, q, wet, glow), ss(0.08, 0.0, ahead));
    }
    col = mix(col, mix(clearSize(q, vec2(0.0)), PAPER * 0.92, 1.0 - wet), fSk.x);
    float strip = ss(0.0, 0.002, ahead) * ss(0.03, 0.028, ahead);
    vec2 sq = vec2(p.x / 7.0, ahead * uTray.w / 3.2);
    float dash = step(0.35, hash12(floor(sq))) * step(0.3, fract(sq.y)) * step(fract(sq.y), 0.75) * step(0.25, fract(sq.x));
    vec3 paper = vec3(0.80, 0.76, 0.66) * (1.0 - 0.45 * dash * ss(0.004, 0.008, ahead) * ss(0.027, 0.023, ahead));
    col = mix(col, paper * (0.85 + 0.15 * ss(0.03, 0.0, ahead)), strip);
    col *= 1.0 - 0.3 * ss(0.012, 0.0, ahead - 0.03) * ss(0.03, 0.031, ahead);
  }

  // ── the pour: the dry tray ahead of the rising size, a bright meniscus on it ──
  if (uPour.z > 0.5) {
    col = mix(dryTray(q, uPour.y), col, fPo.x);
    float lineP = exp(-pow(fPo.z / (fwPo * 1.5), 2.0));
    col += meniscus(lineP, fPo.y * (1.0 - fPo.x) * 0.6, p, 3.0);
  }

  // ── the label sheet (the cover's title label), laid by a dry front from its left edge ──
  if (uLabelLay.y > 0.5) {
    vec2 hs = uLabel.zw * 0.5;
    float dk = 1.6 * (fibre(p / 260.0) - 0.5) * 2.0 + 1.4 * fibre4(p / 60.0).b;
    float sd = sdRoundRect(p - uLabel.xy - hs, hs, 2.0) + dk;
    float inside = 1.0 - ss(-0.6, 0.6, sd);
    float lay = fLb.x;
    col *= 1.0 - 0.32 * (1.0 - ss(0.0, 6.0, sd)) * (1.0 - inside) * lay;          // 6 px soft shadow on the bath
    float depth = max(-sd, 0.0);
    float w = 2.6 + 1.4 * fibre(p / 90.0);
    vec3 paper = CARD * (1.0 + 0.035 * (fibre(p / 300.0) - 0.5) - 0.02 * fibre4(p / 120.0).b);
    vec3 stain = mix(paper, paper * min(col / CARD, vec3(1.0)) * 1.05, 0.55);
    paper = mix(paper, stain, exp(-depth / w) * 0.8);                            // a hairline of the bath wicked in
    paper += vec3(0.09) * exp(-pow((depth - 0.8) / 0.7, 2.0)) * ss(0.0, -0.5, sd);   // 1 px highlight edge
    col = mix(col, paper, inside * lay);
    col += vec3(0.12) * exp(-pow(fLb.z / (fwLb * 1.2), 2.0)) * inside * (1.0 - lay);
  }

  // ── night: the boundaries survive the sinking as chalk lines (veins in ink on the closed book) ──
  if (uNight > 0.0) {
    ivec2 ips = wet < 0.5 && uMirrorOn > 0.5 ? mirrorPx(vec2(ip) + 0.5) : ip;
    float bnd = edgeLine(ips);
    col = mix(col, mix(INK, CHALK_N, wet), bnd * 0.35 * uNight);
  }

  // ── the charge: a huge soft shadow of the descending sheet contracts towards the hand ──
  if (uCharge.w > 0.0) {
    float R = mix(1.6, 0.45, uCharge.w);
    col *= 1.0 - 0.42 * uCharge.w * (1.0 - ss(0.0, R, length(p - uCharge.xy) / uTray.w));
  }

  // ── the loupe (print): the paper's fibre in a faint raking emboss, the lens's rim ──
  if (uLoupeD.w > 0.5) {
    float d = length(p - uLoupeD.xy), r = uLoupeD.z;
    if (d < r) {
      float f0 = fibre(pS / 160.0), f1 = fibre((pS + vec2(-0.7, -0.7)) / 160.0);
      col *= 1.0 + 0.03 * clamp((f1 - f0) * 9.0, -1.0, 1.0);
      col *= 1.0 - 0.09 * ss(r - 7.0, r, d);
    }
  }

  // ── the sheets on the water, then Pl. VI's fore-edges on theirs ──
  if (uSheetN > 0) col = sheetLayer(col, p, wet);
  if (uRowN > 0) col = rowLayer(col, p);

  // ── the leaving bead: one glint pushed to x30 where the sheet leaves the water ──
  if (uFlash.w > 0.5) {
    float k = exp(-dot(p - uFlash.xy, p - uFlash.xy) / 9.0) * max(0.0, 1.0 - uFlash.z / 0.3);
    col += MENISCUS * k * 30.0 * glow;
  }

  if (uCapture > 0.5) { o = vec4(col, 1.0); return; }
  // ── the tray's edge: a 1 px inner bevel shadow under the rim ──
  float edgeIn = ss(-0.5, 0.5, din);
  col *= 1.0 - 0.45 * exp(-max(din, 0.0) / 1.6) * edgeIn;
  col = mix(rim * (1.0 + 0.6 * ss(-1.0, -0.2, din)), col, edgeIn);
  o = vec4(col, 1.0);
}
`;

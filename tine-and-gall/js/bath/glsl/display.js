// The display pass (SPEC 5.7, 5.8) into the HDR target: the slate rim, the bath in its WET finish (pooling, pressed
// rims, granulation, the north window, the lamp, fresh drops, clear size with caustics and the floor) or its DRY finish
// (the mirrored print on laid paper), and every sheet front: the plate change (LAY -> GHOST -> LIFT with the curl),
// the Pull, the re-wet, the pour, the skim, the label lay and the reduced-motion crossfade. Everything is linear light.
//
// Calm light: nothing but the leaving bead (uFlash) exceeds 1.0, so the bloom only ever runs for that glint. Wet edges
// are thin glints and darker wet lines; reflections are screen-blended (they only ever add light); the strike-through
// of a laid sheet is absorption (a multiply), so a sheet never veils the colour it lies on.
//
// Mirroring: the plate targets always hold the bath as it lies; the print reads them at the mirrored pixel (pixel-
// exact when the tray is centred horizontally), so the print is the true mirror image of the bath, stylus included.
// The stylus's elastic layer (E, the hover wake) is applied here, to the wet bath only, as a smooth warp of the cached
// plate (filtered colour, nearest everything else): hovering never re-walks the plate. D (pressed drags) is walked.
//
// Over the bath: the sheets (DOM cards painted as paper with a deckle, a soft shadow and wicked stains, each laid by
// its own front), the edge strips of Pl. VI's index rows (dipped from the strip atlas), the pigment isolate (every
// other pigment engraved), the rubric outline, the gall ring, the charge's shadow, the night, and the loupe's lens.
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
uniform float uBloomOn;        // 0: bloom off (the leaving bead is drawn without its halo)
uniform vec4 uTrans;           // plate change: lay, lift, on, dry style (leaf turn)
uniform vec2 uCut;             // reduced-motion crossfade A -> B: mix, on
uniform vec4 uPour;            // pour progress, outline progress, on, -
uniform vec4 uPull;            // press point (CSS px), lay progress, peel progress
uniform vec4 uPeel;            // the peel's direction (unit, CSS px space), its start offset, its length; on = uPullOn
uniform float uPullOn;
uniform vec4 uRewet;           // centre (CSS px), progress, on (1: from the print, 2: from wet water, a re-bloom)
uniform vec2 uSkim;            // progress, on
uniform vec4 uLabel;           // the label sheet rect (CSS px)
uniform vec2 uLabelLay;        // lay progress, on
uniform vec4 uFlash;           // the leaving bead: centre (CSS px), age (s), on
uniform vec3 uZoomA;           // the outgoing sheet's counter-zoom: centre (device px), factor
uniform sampler2D uRipple;     // R = surface height (ripples, quarter resolution)
uniform float uRippleOn;
uniform sampler2D uStylus;     // the stylus field: BA = E, the elastic hover wake (backward offsets, tray units)
uniform float uStylusOn;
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
const vec3 CAUSTIC = vec3(0.0300, 0.0430, 0.0380);      // a lightening of the floor, barely green
const vec3 WINDOW = vec3(0.9047, 0.8796, 0.8069);       // #F4F1E8
const vec3 ZINC = vec3(0.00477, 0.00802, 0.00651);      // #0F1613
const vec3 PAPER = vec3(0.8632, 0.7991, 0.6584);        // #EFE7D4 (the print, and the page under it)
const vec3 CARD = vec3(0.9216, 0.8714, 0.7529);         // #F6F0E1
const vec3 WETPAPER = vec3(0.7157, 0.6584, 0.5271);     // #DCD4C0: a sheet's back once the size has soaked it
const vec3 CLEARBACK = vec3(0.4400, 0.4150, 0.3500);    // clear size seen through a wet sheet: paper over dark water
const vec3 PAPERTINT = vec3(1.0, 0.975, 0.925);         // laid paper's own tone, applied by absorption
const vec3 PRINTTINT = vec3(1.0, 0.986, 0.958);
const vec3 GLINT = vec3(0.80, 0.79, 0.74);              // a meniscus catching the window: under the bloom threshold
const vec3 MENISCUS = vec3(1.15, 1.10, 1.00);           // the one HDR glint (the leaving bead)
const vec3 LAMPW = vec3(1.0, 0.6939, 0.3515);           // #FFD9A0, the bench lamp
const vec3 ENGRAVE = vec3(0.8879, 0.8469, 0.7454);      // #F2EDDF
const vec3 INK = vec3(0.0160, 0.0137, 0.0103);          // #221F1A
const vec3 CHALK_N = vec3(0.6939, 0.6584, 0.5395);      // #D9D4C3
const vec3 RUBRIC = vec3(0.3916, 0.0319, 0.0232);       // #A8322A
const vec3 UMBER = vec3(0.1559, 0.0844, 0.0395);        // #6E5238
const vec3 BRASS = vec3(0.2623, 0.1441, 0.0423);        // #8C6A3A, the loupe's rim
float gWin = 1.0;              // window gain this pixel (the charge dims it, the night puts it out)
float gLw;                     // laid-line period in px (set in main, before any branch: fwidth)

// near: CSS px outside the newest drop this point was pushed out of (a later drop presses the colour into a ring)
// stone: 1 on a sprinkle's stone (flagged by the plate pass as near + 128)
// eye: 1 on a spirit eye (flagged by the plate pass as rho -1; its rho reads as 1, far from any rim)
struct PS { vec3 alb; float rho; float idx; float fresh; float near; float clr; float stone; float eye; };
float rhoOf(float a) { return a < -0.5 ? 1.0 : max(a, 0.0); }

ivec2 clampPx(ivec2 ip) { return clamp(ip, ivec2(0), ivec2(uRes) - 1); }
PS unpackPS(vec4 a, vec4 b) { float st = step(100.0, b.z); return PS(a.rgb, rhoOf(a.a), b.x * 15.0, b.y, b.z - 128.0 * st, b.w, st, step(a.a, -0.5)); }
PS fetchA(ivec2 ip) { ip = clampPx(ip); return unpackPS(texelFetch(uA0, ip, 0), texelFetch(uA1, ip, 0)); }
PS fetchB(ivec2 ip) { ip = clampPx(ip); return unpackPS(texelFetch(uB0, ip, 0), texelFetch(uB1, ip, 0)); }
PS fetchP(bool useB, ivec2 ip) { if (useB) return fetchB(ip); return fetchA(ip); }
// plate A under a smooth warp (the hover wake): filtered colour, nearest for the rest
PS fetchAWarped(vec2 pos) {
  PS s = fetchA(ivec2(floor(pos)));
  s.alb = texture(uA0, pos / uRes).rgb;
  return s;
}
float rhoA(ivec2 ip) { return rhoOf(texelFetch(uA0, clampPx(ip), 0).a); }
float rhoB(ivec2 ip) { return rhoOf(texelFetch(uB0, clampPx(ip), 0).a); }
float eyeA(ivec2 ip) { return step(texelFetch(uA0, clampPx(ip), 0).a, -0.5); }
// the pixel the print reads: the bath mirrored about the tray's vertical centre line
ivec2 mirrorPx(vec2 fc) {
  float m = (2.0 * uTray.x + uTray.z) * uScale;
  return ivec2(floor(m - fc.x), floor(fc.y));
}
// device px (gl_FragCoord space, y up) <-> CSS px
vec2 fcOf(vec2 p) { return vec2(p.x, uRes.y / uScale - p.y) * uScale; }
// CSS px inside the tray (< 0 outside)
float trayInset(vec2 p) { vec2 a = p - uTray.xy, b = uTray.xy + uTray.zw - p; return min(min(a.x, a.y), min(b.x, b.y)); }

// ── the floor of the tray, seen through clear size ────────────────────────────────────────────────────────────
float gridLine(vec2 q, float sharp) {
  vec2 g = abs(fract(q / uCm + 0.5) - 0.5) * uCm / pxQ();      // CSS px to the nearest 1 cm line
  return 1.0 - ss(0.35 * sharp, 0.35 * sharp + 0.9, min(g.x, g.y));
}
vec3 clearSize(vec2 q, vec2 refr, float din) {
  vec2 f = q + refr;
  float t = uTime;
  vec3 col = SIZE_FLOOR;
  // caustics: three warped, softened abs-sin layers drifting at different speeds (soft bands, never a wire mesh)
  vec2 u = f / 0.07;
  vec4 nz = fbm4(f * 0.55 + t * vec2(0.004, 0.003));
  float c = 0.0;
  for (int i = 0; i < 3; i++) {
    float ang = float(i) * 2.0944 + 0.35;
    vec2 d = vec2(cos(ang), sin(ang));
    float ph = dot(u, d) + nz[i] * 7.0 + t * (0.32 + 0.09 * float(i));
    float wv = sin(ph + 1.7 * sin(dot(u, vec2(-d.y, d.x)) * 0.55 + t * 0.21 + nz.w * 4.0));
    float k = 1.0 - abs(wv);
    c += k * k * k;
  }
  col += CAUSTIC * c * 0.1 * (0.35 + 0.9 * nz.w);
  // the 1 cm grid on the floor shows only where the size is shallow, near the rim
  col = mix(col, WINDOW * 0.12, gridLine(f, 1.0) * (0.006 + 0.035 * exp(-max(din, 0.0) / 40.0)));
  return col;
}

// ── the surface: ripples, a slow swell, and the meniscus ridge at every pigment rim ──────────────────────────────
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
  // the lip of pigment at its rim: height ~ exp(-rho / w), so its slope is along -grad(rho). On a dark pigment the
  // lip is a hairline, not a bevel (lamp black reads as flat ink, never as a groove pressed in plastic)
  float lip = exp(-s.rho / 0.0026) * (1.0 - s.clr);
  g += -gRho * lip * 0.22 * mix(0.25, 1.0, ss(0.02, 0.25, luma(s.alb)));
  return normalize(vec3(-g, 1.0));
}

// reflection space: where the eye's ray off the surface at q lands (the window is placed there)
vec2 reflW(vec2 q, vec3 N) {
  vec2 sc = q - vec2(trayAspect(), 1.0) * 0.5;
  vec3 V = normalize(vec3(sc * 0.95, -1.0));
  vec3 R = reflect(V, N);
  return R.xy / (R.z + 1.0) * 1.6 + uWindow;
}
// the night lamp hangs over this point of the tray (tray UV)
const vec2 NIGHT_LAMP = vec2(0.66, 0.2);
// the pool of warm light it throws on the water (0..1)
float lampPool(vec2 p) {
  vec2 d = (trayUV(p) - NIGHT_LAMP) * vec2(trayAspect(), 1.0);
  return exp(-dot(d, d) / 0.11) * 0.8 + exp(-dot(d, d) / 0.5) * 0.2;
}

// The north window: a small, narrow pane near one corner of the tray, read as a glint rather than a lit box. Crisp
// edges that sway a little with the surface, one glazing bar each way, its head bright and its foot fading out.
// Plus the bench lamp (a small warm glint) by day, and the one lamp's reflection at night.
vec3 reflection(vec2 q, vec3 N, out float winMask) {
  // the pane sways only a little with the surface (its edges stay crisp); the lamp at night follows it fully
  vec2 w = reflW(q, normalize(vec3(N.xy * 0.35, N.z)));
  vec2 d = w - uWinC;
  vec2 hb = uWinBox;
  // a narrow window near one corner of the tray: crisp edges (a px or two of softness), one glazing bar each way,
  // the pane brightest towards its head, and a faint falloff of light round it
  float bx = 1.0 - ss(hb.x - 0.0012, hb.x + 0.0025, abs(d.x));
  float by = 1.0 - ss(hb.y - 0.0012, hb.y + 0.0025, abs(d.y));
  float bars = max(1.0 - ss(0.001, 0.0028, abs(d.x)), 1.0 - ss(0.001, 0.0028, abs(d.y + hb.y * 0.2)));
  float sky = 0.3 + 0.7 * ss(hb.y, -hb.y * 0.6, d.y);
  vec2 dw = d / (hb * 2.4);
  winMask = (bx * by * (1.0 - 0.55 * bars) * sky + 0.06 * exp(-dot(dw, dw))) * gWin;
  // the bench lamp by day: a small soft highlight off the still surface (the flat normal: it never runs along the
  // rims as a trail of sparks), its colour mostly white, under the bloom threshold
  vec2 dl = reflW(q, vec3(0.0, 0.0, 1.0)) - vec2(-uWinC.x * 0.9, -uWinC.y * 0.8);
  float lamp = exp(-dot(dl, dl) / 0.00004) * 0.12 + exp(-dot(dl, dl) / 0.0012) * 0.02;
  vec2 L = vec2(NIGHT_LAMP.x * trayAspect(), NIGHT_LAMP.y);
  vec2 dn = reflW(q, N) - reflW(L, vec3(0.0, 0.0, 1.0));
  float lampN = exp(-dot(dn, dn) / 0.0009) + 0.1 * exp(-dot(dn, dn) / 0.012);
  vec3 warm = mix(vec3(1.0), LAMPW, 0.35);
  return WINDOW * winMask + warm * lamp * (1.0 - uNight) * gWin * 4.0 + LAMPW * lampN * 1.6 * uNight;
}
// a reflection only ever adds light (a screen blend): it lifts dark water, it never draws on a light pigment
vec3 screenAdd(vec3 col, vec3 light) { light = min(light, vec3(0.95)); return col + light * (1.0 - col); }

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

// ── paper ──────────────────────────────────────────────────────────────────────────────────────────────────────
// laid lines every 1 mm (faded once finer than 2 px), chain lines every 25 mm, fibre, and a low cockle the window rakes
float paperGrain(vec2 p, vec2 q) {
  float m = 1.0;
  float lp = q.y / (uCm * 0.1);
  m *= 1.0 - 0.03 * (0.5 + 0.5 * cos(lp * 6.2832)) * (1.0 - ss(0.22, 0.45, gLw));
  float cd = abs(fract(q.x / (2.5 * uCm) + 0.5) - 0.5) * 2.5 * uCm / pxQ();
  m *= 1.0 - 0.025 * (1.0 - ss(0.35, 1.3, cd));
  vec4 fb = fibre4(p / 420.0);
  m *= 1.0 + 0.035 * ((fb.r - 0.5) * 1.6 - fb.b * 0.6);
  vec2 cq = q * 0.7 + 3.1;
  float h0 = fbm(cq), hx = fbm(cq + vec2(0.02, 0.0)), hy = fbm(cq + vec2(0.0, 0.02));
  vec2 g = vec2(hx - h0, hy - h0) / 0.02;
  m *= 1.0 + clamp(dot(g, vec2(0.55, 0.83)) * 0.012, -0.035, 0.035);
  return m;
}

// ── the two finishes ──────────────────────────────────────────────────────────────────────────────────────────
vec3 wetFinish(PS s, vec2 p, vec2 q, vec2 gRho, float glow) {
  vec3 N = surfaceN(p, q, s, gRho);
  vec3 alb = s.alb;
  float rhoPx = s.rho * uTray.w;                              // CSS px inside its own disc
  // pigment pools at every rim and thins towards a stone's heart; the colour a later drop shoved aside is pressed
  // into a darker ring just outside that drop (both sides of a boundary read as a pressed edge, not a vector line)
  float pressed = (1.0 - s.clr) * (1.0 - min(s.fresh, 1.0) * 0.5);
  // a stone, packed among its neighbours, pools only a hairline (no outline round every stone) and its veins are
  // the colours pressed into them, hardly darkened
  alb *= 1.0 - (mix(0.26, 0.1, s.stone) * exp(-rhoPx / mix(2.4, 0.9, s.stone)) + mix(0.09, 0.03, s.stone) * exp(-rhoPx / 12.0)) * pressed;
  alb *= 1.0 - mix(0.17, 0.05, s.stone) * exp(-s.near / 2.2) * (1.0 - s.clr);
  // and lies a little unevenly across the film (two incommensurate scales, so the noise tile never shows)
  alb *= 1.0 + 0.045 * (fbm(q * 5.3) + fbm(q * 7.9 + 0.37) - 1.0);
  alb *= 1.0 + 0.05 * (hash12(floor(p / 1.5)) - 0.5);        // granulation
  alb = alb * 0.97 + 0.014;                                   // a wet film scatters a little: lamp black reads as ink
  if (uNight > 0.0) {
    // at night the pigments sink into the slate but keep a little of their hue; the lamp's pool lights them warm.
    // A spirit eye's pale film is taken back towards its stone's own colour first, so that in the dark it stays a
    // paler shade of that stone (its denser rim melting into it), never a grey disc
    vec3 hue = s.eye > 0.5 ? pow(alb, vec3(1.0 + 0.7 * uNight)) : alb;
    vec3 sunk = SLATE * 0.8 + hue * (0.07 / (0.12 + luma(hue)));
    sunk += hue * LAMPW * lampPool(p) * 0.34;
    alb = mix(alb, sunk, uNight);
  }
  float din = trayInset(p);
  vec3 size = s.clr > 0.0 ? clearSize(q, N.xy * 0.01, din) * (1.0 - 0.55 * uNight) : vec3(0.0);
  vec3 col = mix(alb, size, s.clr);
  col *= 0.92 + 0.08 * N.z;
  float win;
  vec3 refl = reflection(q, N, win);
  // a reflection reads on dark water, hardly on a light pigment (a film of pigment is less glossy than open size)
  // on dark water it is kept to a few per cent of added light: lamp black stays black, the window only a glint on it
  float dark = 1.0 - ss(0.01, 0.4, luma(col));
  col = screenAdd(col, refl * mix(0.05, mix(0.014, 0.028, s.clr), dark));
  // a 1 px rim highlight on the side of each boundary that faces the window (a hairline on the dark pigments)
  vec2 inward = length(gRho) > 0.0 ? normalize(gRho) : vec2(0.0);
  float facing = ss(0.2, 0.9, dot(-inward, vec2(-0.25, -0.97)));
  float rimPx = exp(-rhoPx / 1.1);
  col += WINDOW * rimPx * facing * (1.0 - s.clr) * (0.015 + 0.05 * win) * mix(1.0, 0.35, dark) * mix(1.0, 0.35, s.stone) * (1.0 - col);
  // a fresh drop: its colour is still pushed to the rim (a dark ring), its dome holds a soft gloss, and a sub-pixel
  // glint sits on the side that faces the window; all of it settles away (no glare, nothing blooms)
  float fr = s.fresh * (1.0 - s.clr);
  col *= 1.0 - 0.2 * fr * exp(-rhoPx / 1.8);
  col = screenAdd(col, WINDOW * fr * 0.05 * ss(1.5, 9.0, rhoPx) * (0.4 + 0.6 * win));
  col = mix(col, GLINT, fr * exp(-rhoPx * rhoPx / 0.45) * facing * 0.55);
  return min(col, vec3(0.98));
}

vec3 dryFinish(PS s, vec2 p, vec2 q) {
  vec3 pig = s.alb;
  pig *= 1.0 - mix(0.15, 0.06, s.stone) * exp(-s.rho * uTray.w / mix(1.6, 0.9, s.stone));   // the pooled rims print as a darker line (1-2 px; a hairline on a stone)
  pig *= 1.0 - mix(0.12, 0.04, s.stone) * exp(-s.near / 1.8);  // as does the ring a later drop pressed
  // dried, a shade lighter in a perceptual space (so darks stay deep), the paper's tone taken by absorption
  vec3 g = sqrt(max(pig, 0.0));
  g = mix(g, vec3(1.0), 0.035);
  g = mix(g, vec3(luma(g)), 0.06);
  vec3 col = mix(g * g * PRINTTINT, PAPER, s.clr);
  // Bone (house 01) dries to the paper's own white, whatever showed through a spirit eye: only a faint line of size
  // where its rim pooled
  if (s.idx < 0.5 && s.clr < 0.99) col = mix(col, PAPER * (1.0 - 0.06 * exp(-s.rho * uTray.w / 1.4)), 1.0 - s.clr);
  // the paper's tooth shows in the darks as a fine speckle, not as a grey lift
  float tooth = (fibre(p / 140.0) - 0.5) + 0.6 * (hash12(floor(p * 0.9)) - 0.5);
  col *= 1.0 + 0.08 * tooth * (1.0 - ss(0.05, 0.45, luma(col)));
  col *= paperGrain(p, q);
  col = mix(col, UMBER * (0.32 + 0.1 * luma(col)), uNight * 0.92);                       // a closed book at night
  return min(col, vec3(0.98));
}

// the print sheet's deckle inside the tray border: CSS px inside the sheet's soft, fibrous edge (> 0 on the sheet)
float deckle(vec2 p) {
  float rough = 4.0 + 2.6 * (fbm(p / 110.0) - 0.5) + 1.2 * (fibre(p / 600.0) - 0.5);
  return trayInset(p) - rough;
}

// shade plate A or B at this pixel in a skin mix (1 wet, 0 dry); warp: the hover wake (device px, plate A, wet only)
vec3 shadePlate(bool useB, ivec2 ipW, vec2 p, vec2 q, float wet, float glow, vec2 warp) {
  vec3 w = vec3(0.0), d = vec3(0.0);
  if (wet > 0.001) {
    bool warped = !useB && dot(warp, warp) > 0.04;
    PS s;
    if (warped) s = fetchAWarped(vec2(ipW) + 0.5 + warp); else s = fetchP(useB, ipW);
    ivec2 ig = warped ? ivec2(floor(vec2(ipW) + 0.5 + warp)) : ipW;
    w = wetFinish(s, p, q, rhoGrad(useB, ig, s.rho), glow);
  }
  if (wet < 0.999) {
    ivec2 im = uMirrorOn > 0.5 ? mirrorPx(vec2(ipW) + 0.5) : ipW;
    PS s = fetchP(useB, im);
    d = dryFinish(s, p, q);
    if (uCapture < 0.5) {
      // the print lies on the page: a fibrous edge a shade darker, a soft drop shadow round it, never a dark gap
      float sd = deckle(p);
      float px = 0.7 / uScale;
      d *= 1.0 - 0.1 * exp(-max(sd, 0.0) / 1.3);
      vec3 bench = mix(PAPER * 0.985, INK, 0.18 * exp(-max(-sd, 0.0) / 4.5));
      d = mix(bench, d, ss(-px, px, sd));
    }
  }
  return mix(d, w, wet);
}

// the dry tray before the size is poured: zinc and a sharp 1 cm grid, no reflection
vec3 dryTray(vec2 q, float outline) {
  vec3 col = ZINC * (1.0 + 0.06 * (fbm(q * 2.0) - 0.5));
  return mix(col, vec3(0.05, 0.055, 0.05), gridLine(q, 0.0) * 0.55 * outline);
}

// The wet back of a laid sheet: laid paper taking the colour it lies on. The strike-through is absorption, a multiply
// in a perceptual space, so darks stay dark and hues stay true (a 14 % lift towards the paper at most, 8 %
// desaturation); one soft read of the plate (bilinear taps half a px apart: a gaussian of ~0.7 px, no double image);
// the colour soaks in over the first ~80 px behind the lay front, in capillary fingers; the wettest paper, just
// behind the edge, is a shade darker. pos: device px in plate A.
vec3 wetBack(vec2 pos, vec2 p, vec2 q, float ePx) {
  vec3 c = vec3(0.0);
  for (int k = 0; k < 4; k++) {
    vec2 uvs = (pos + vec2(k == 0 || k == 2 ? -0.5 : 0.5, k < 2 ? -0.5 : 0.5)) / uRes;
    c += mix(texture(uA0, uvs).rgb, CLEARBACK, texture(uA1, uvs).w);
  }
  vec3 g = sqrt(max(c * 0.25, 0.0));
  g = mix(g, vec3(luma(g)), 0.08);
  float finger = 0.6 * fibre(p / 230.0) + 0.4 * fbm(q * 3.0);
  float soak = ss(0.0, 1.0, (ePx - 4.0 - 26.0 * finger) / 70.0);
  g = mix(g, sqrt(WETPAPER), mix(0.6, 0.14, soak));
  vec3 col = g * g * PAPERTINT * paperGrain(p, q);
  return col * (1.0 - 0.12 * exp(-max(ePx, 0.0) / 7.0));
}

// a blank verso with 12 % show-through (by absorption): the dry (print skin) version of the laid sheet
vec3 verso(ivec2 ip, vec2 p, vec2 q) {
  PS s = fetchA(mirrorPx(vec2(ip) + 0.5));
  vec3 under = dryFinish(s, p, q);
  vec3 col = PAPER * paperGrain(p, q);
  return col * mix(vec3(1.0), min(under / PAPER, vec3(1.0)), 0.12);
}

// a wet sheet's edge on the water: a thin meniscus glint (about 1.2 device px, under the bloom threshold) and, just
// on the paper's side, a darker hairline where the water climbs the fibre. e: device px behind the edge.
vec3 sheetEdge(vec3 col, float e, float amt) {
  float trough = exp(-(e - 2.2) * (e - 2.2) / 2.5);
  col *= 1.0 - 0.16 * trough * amt;
  return mix(col, GLINT, exp(-e * e / 0.6) * 0.6 * amt);
}

// the sheet's face where it comes up off the water: the colour it took, on wet paper. pos: device px in plate A.
vec3 printFace(vec2 pos, vec2 p, vec2 q, bool zoom) {
  vec2 z = zoom ? uZoomA.xy + (pos - uZoomA.xy) / uZoomA.z : pos;
  vec2 uvs = clamp(z, vec2(0.5), uRes - 0.5) / uRes;
  vec3 g = sqrt(max(mix(texture(uA0, uvs).rgb, PAPER, texture(uA1, uvs).w), 0.0));
  g = mix(g, sqrt(PAPER), 0.06);
  return g * g * PRINTTINT * paperGrain(p, q);
}

// The curl where a sheet leaves the water: a small paper cylinder (radius R device px). On the uncovered side of the
// peel line its visible upper quarter shows the sheet's face (taken from where that paper lay, so it reads mirrored),
// lit at the crest and falling off to the silhouette, with a thin specular along the crest; just past the line the
// lifted part rises steeply towards the hands, foreshortened. d: device px behind the line (> 0 uncovered); n: unit
// direction (device px, y up) towards the uncovered side. Returns colour and coverage.
vec4 curlBand(float d, vec2 fc, vec2 n, vec2 p, vec2 q, float R, bool zoom) {
  float lo = -0.6 * R;
  if (d <= lo - 1.0 || d >= R + 1.0) return vec4(0.0);
  // where on the sheet this pixel sees: the arc run back from the fold, foreshortened about 3:1 towards the
  // silhouette (a true cylinder squeezes without bound there, which only aliases)
  float a, shade;
  if (d >= 0.0) {
    float x = clamp(d / R, 0.0, 1.0);
    a = R * PI - d * 2.0;
    shade = 0.5 + 0.5 * sqrt(1.0 - x * x);
  } else {
    a = R * PI - d * 3.0;
    shade = 0.86 - 0.3 * clamp(-d / (0.6 * R), 0.0, 1.0);
  }
  // the face is read soft (a wide spread of taps, as the curl foreshortens it), and taken mostly as the paper's own
  // tone: the roll reads as paper with a blush of the colour it took, never as the plate's stripes squeezed into a rope
  vec2 tg = vec2(-n.y, n.x);
  vec2 at = fc - n * d + n * a;
  vec3 face = vec3(0.0);
  for (int k = 0; k < 6; k++) {
    float o = (float(k) - 2.5) * 0.55 * R;
    face += printFace(at + tg * o + n * (k % 2 == 0 ? 0.4 : -0.4) * R, p, q, zoom);
  }
  face /= 6.0;
  vec3 back = PAPER * PRINTTINT * paperGrain(p, q);
  vec3 col = mix(back, face, 0.32) * shade;
  col = mix(col, GLINT, 0.16 * exp(-d * d / 5.0));
  float cov = ss(R + 1.0, R - 0.6, d) * ss(lo - 1.0, lo + 0.8, d);
  return vec4(col, cov);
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
// the bath just outside a sheet's edge (what the paper drinks): the pigment's colour, and how much pigment is there
// (open size: none; Bone: none either, it is the paper's own colour)
vec4 bathStain(vec2 pc, float wet) {
  ivec2 ip = ivec2(fcOf(pc));
  if (wet < 0.5 && uMirrorOn > 0.5) ip = mirrorPx(vec2(ip) + 0.5);
  PS s = fetchA(ip);
  return vec4(s.alb, (1.0 - s.clr) * (s.idx < 0.5 ? 0.0 : 1.0));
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
    // wicking: the pigment just outside the nearest edge tints a feathered 2-4 px hairline in, at low strength and
    // in its own colour (open size leaves nothing); it does not grow under the cursor or deepen with time
    float dl = p.x - r.x, dr = r.x + r.z - p.x, dt = p.y - r.y, db = r.y + r.w - p.y;
    float dm = min(min(dl, dr), min(dt, db));
    vec2 outward = dm == dl ? vec2(-1.0, 0.0) : dm == dr ? vec2(1.0, 0.0) : dm == dt ? vec2(0.0, -1.0) : vec2(0.0, 1.0);
    float w = 1.0 + 1.0 * fibre(p / 90.0);                                   // feather: the tint is gone by 2-4 px
    if (depth < 4.0 * w) {
      vec4 st = bathStain(p + outward * (dm + 3.0), wet);
      vec3 tint = paper * mix(vec3(1.0), clamp(st.rgb / CARD, 0.0, 1.0), 0.5);
      paper = mix(paper, tint, exp(-depth / w) * st.a * 0.7);
    }
    float hk = (depth - 0.8) / 0.7;
    paper += vec3(0.07) * exp(-hk * hk) * ss(0.0, -0.5, sd);                 // 1 px highlight inside the deckle
    col = mix(col, paper, inside * laid);
    // the laying edge: a paper edge catching the light, with a thin meniscus where it meets water
    float le = e / (aa * 1.4);
    float line = exp(-le * le) * inside;
    col += mix(vec3(0.1), GLINT * 0.5, wet) * line * (1.0 - col);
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

vec2 grad2(float f) { return vec2(dFdx(f), dFdy(f)); }

// the fronts' sweeps (p: CSS px)
float thRadial(vec2 p, vec2 c, float t) {
  vec2 q = trayQ(p);
  return length(p - c) / farCorner(c) + 0.0016 * (fibre(q * 0.6) - 0.5) + 0.014 * (fbm(q * 1.6 + 1.3) - 0.5) + 0.08 * (fbm(q * 0.5 + t * 0.02) - 0.5);
}
float thPeel(vec2 p) { return (dot(p, uPeel.xy) - uPeel.z) / uPeel.w + 0.05 * (fbm(trayQ(p) * 0.45 + 7.0) - 0.5); }
float thPour(vec2 p, float t) { return 1.0 - trayUV(p).y + 0.08 * (fbm(trayQ(p) * 0.6 + t * 0.03) - 0.5); }
float thOf(vec2 p, int kind, vec2 c, float t) { return kind == 0 ? thRadial(p, c, t) : kind == 1 ? thPeel(p) : thPour(p, t); }
// a sweep's gradient in device px (y up) by central differences 6 CSS px either side: smooth per pixel (screen
// derivatives of its slow, bilinear noise are constant per texel and per quad, and print as blocks and notches)
vec2 gradCss(vec2 p, int kind, vec2 c, float t) {
  vec2 g = vec2(thOf(p + vec2(6.0, 0.0), kind, c, t) - thOf(p - vec2(6.0, 0.0), kind, c, t),
                thOf(p + vec2(0.0, 6.0), kind, c, t) - thOf(p - vec2(0.0, 6.0), kind, c, t)) / 12.0;
  return vec2(g.x, -g.y) / uScale;
}

void main() {
  vec2 p = cssPx();
  vec2 q = trayQ(p);
  vec2 uv = trayUV(p);
  vec2 fc = gl_FragCoord.xy;
  ivec2 ip = ivec2(fc);
  float t = uTime;
  float glow = uBloomOn > 0.5 ? 1.0 : 0.35;

  // ── every front first, in uniform control flow (derivatives) ──
  // each front's signed distance is turned into device px with its own gradient, so edges are drawn in px
  vec3 fLay = vec3(0.0, 0.0, -1.0), fLift = vec3(0.0, 0.0, -1.0);
  float gTh = 1.0; vec2 nTh = vec2(1.0, 0.0);
  if (uTrans.z > 0.5) {
    // the lay front is the sheet's deckle edge; the peel is a fold along the smooth sweep. Distances in px and the
    // fold's direction come from the smooth sweep's gradient, so they never shimmer with the deckle's fine noise
    float thS = plateThetaSmooth(uv, t);
    float thP = plateTheta(uv, t);
    fLay = front(thP, uTrans.x, PLATE_W); fLift = front(thS, uTrans.y, PLATE_W);
    // the sweep's gradient by central differences 6 CSS px either side, per pixel: its slow noise is a bilinear
    // texture several px per texel, whose screen derivatives are constant per texel (they would print as blocks in
    // every distance measured with them) and per 2 x 2 quad (notches along the fold)
    vec2 hx = vec2(6.0 / uTray.z, 0.0), hy = vec2(0.0, 6.0 / uTray.w);
    vec2 gc = vec2(plateThetaSmooth(uv + hx, t) - plateThetaSmooth(uv - hx, t), plateThetaSmooth(uv + hy, t) - plateThetaSmooth(uv - hy, t)) / 12.0;
    vec2 g = vec2(gc.x, -gc.y) / uScale;                         // device px, y up
    gTh = max(length(g), 1e-7);
    nTh = -g / gTh;                                              // towards smaller theta: behind the fronts
  }
  vec3 fPl = vec3(0.0, 0.0, -1.0), fPk = vec3(0.0, 0.0, -1.0);
  float gPl = 1.0, gPk = 1.0; vec2 nPk = vec2(1.0, 0.0);
  // (every front's px distance uses a central-difference gradient over 6 CSS px, per pixel: see the plate change)
  if (uPullOn > 0.5) {
    float thR = thRadial(p, uPull.xy, t);
    fPl = front(thR, uPull.z, 0.1);
    gPl = max(length(gradCss(p, 0, uPull.xy, t)), 1e-7);
    float thK = thPeel(p);                                                    // a fold: smooth
    fPk = front(thK, uPull.w, 0.1);
    vec2 g = gradCss(p, 1, vec2(0.0), t);
    gPk = max(length(g), 1e-7);
    nPk = -g / gPk;
  }
  vec3 fRw = vec3(1.0, 0.0, 1.0);
  float gRw = 1.0;
  if (uRewet.w > 0.5) {
    float th = thRadial(p, uRewet.xy, t);
    fRw = front(th, uRewet.z, 0.1);
    gRw = max(length(gradCss(p, 0, uRewet.xy, t)), 1e-7);
  }
  vec3 fPo = vec3(1.0, 0.0, 1.0);
  float gPo = 1.0;
  if (uPour.z > 0.5) {
    float th = thPour(p, t);
    fPo = front(th, uPour.x, 0.08);
    gPo = max(length(gradCss(p, 2, vec2(0.0), t)), 1e-7);
  }
  vec3 fSk = vec3(0.0, 0.0, -1.0);
  if (uSkim.y > 0.5) fSk = front(uv.y + 0.015 * (fbm(q * 2.0) - 0.5), uSkim.x, 0.06);
  vec3 fLb = vec3(0.0, 0.0, -1.0);
  float fwLb = 1.0;
  if (uLabelLay.y > 0.5) {
    fLb = front((p.x - uLabel.x) / uLabel.z + 0.06 * (fbm(p / 500.0) - 0.5), uLabelLay.x, 0.1);
    fwLb = max(fwidth(fLb.z), 1e-5);
  }
  // the isolate: a radial front from the swatch
  vec3 fIs = vec3(0.0, 0.0, -1.0);
  float fwIs = 1.0;
  if (uIsolate.x > -0.5) {
    float th = length(p - uIsolate.yz) / farCorner(uIsolate.yz) + 0.006 * (fibre(q * 1.3) - 0.5) + 0.03 * (fbm(q * 2.1 + 5.0) - 0.5);
    fIs = front(th, uIsolate.w, 0.05);
    fwIs = max(fwidth(fIs.z), 1e-5);
  }
  gLw = fwidth(q.y / (uCm * 0.1));

  // ── outside the tray: the slate rim ──
  float din = trayInset(p);
  vec3 rim = SLATE * (1.0 + 0.05 * (fibre(p / 600.0) - 0.5) + 0.03 * (fibre4(p / 220.0).b - 0.3));
  if (din < -1.0 && uCapture < 0.5) { o = vec4(rim, 1.0); return; }

  // ── the skin at this pixel ──
  float wet = uWet;
  if (uPullOn > 0.5 && uPullDry < 0.5) wet = 1.0 - fPk.x;      // behind the peel: the print
  if (uRewet.w > 0.5 && uRewet.w < 1.5) wet = fRw.x;             // behind the re-wet front: the bath again

  // the hover wake (E), in device px: the wet bath warps under the stylus, the print never does
  vec2 warp = vec2(0.0);
  if (uStylusOn > 0.5) { vec2 E = texture(uStylus, uv).ba; warp = vec2(E.x, -E.y) * uTray.w * uScale; }

  // the lay front's meniscus refracts the bath just ahead of it a little, along the front's normal
  ivec2 ipA = ip;
  if (uTrans.z > 0.5) ipA = ivec2(fc - nTh * 0.004 * uTray.w * uScale * fLay.y * (1.0 - fLay.x));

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
    col = mix(shadePlate(false, ip, p, q, wet, glow, warp), shadePlate(true, ip, p, q, wet, glow, vec2(0.0)), uCut.x);
  } else if (uRewet.w > 0.5) {
    // the print (A, frozen) dissolves into the re-blooming bath (B) behind the front (or, after the gall, the cleared
    // water does)
    col = mix(shadePlate(false, ip, p, q, uRewet.w > 1.5 ? 1.0 : 0.0, glow, vec2(0.0)), shadePlate(true, ip, p, q, 1.0, glow, vec2(0.0)), fRw.x);
    float eR = fRw.z / gRw;
    col = mix(col, GLINT, exp(-eR * eR / 0.7) * 0.55);
  } else if (uTrans.z < 0.5 || fLay.x < 1.0) {
    // a pixel the laid sheet covers completely never shows plate A: skip it (its weight is exactly 0 there)
    col = shadePlate(false, ipA, pS, qS, wet, glow, warp);
  } else col = vec3(0.0);
  if (uGall.w > 0.0 && wet > 0.5) col = mix(col, GLINT, gRing * 0.5 * wet);

  // ── the isolate: behind its front every other pigment is a copperplate engraving; the chosen one stays wet ──
  if (uIsolate.x > -0.5 && (fIs.x > 0.0 || fIs.y > 0.01)) {
    ivec2 ips = wet < 0.5 && uMirrorOn > 0.5 ? mirrorPx(vec2(ip) + 0.5) : ip;
    PS s = fetchA(ips);
    vec3 eng = engraving(s, ips, q);
    float keep = s.idx > 14.5 || abs(s.idx - uIsolate.x) > 0.5 ? 1.0 : s.clr;   // 1 = engraved
    col = mix(col, eng, fIs.x * keep);
    float ie = fIs.z / (fwIs * 1.2);
    col = mix(col, INK, exp(-ie * ie) * 0.55);                                   // the engraver's edge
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

  float curlR = clamp(uTray.z * 0.0085, 7.0, 20.0) * uScale;   // the curl's radius, device px (~12 CSS px at 1440)

  // ── plate change: LAY -> GHOST -> LIFT ──
  if (uTrans.z > 0.5) {
    float wetF = 1.0 - uTrans.w;
    float eL = fLay.z / gTh;                                       // device px behind the lay front
    float ahead = 1.0 - fLay.x;
    // ahead of it: the descending sheet's soft shadow, then a tight contact shadow at its edge
    col *= 1.0 - (wetF * 0.16 + uTrans.w * 0.14) * ss(0.12, 0.0, -fLay.z) * ahead;
    col *= 1.0 - 0.12 * exp(min(eL, 0.0) / (5.0 * uScale)) * ahead * (1.0 - fLift.x);
    // behind it: the sheet (its wet back taking the colour, or a blank verso on the print)
    // (only where it shows: from the lay front to where plate B has fully replaced it)
    if (fLay.x > 0.0 && fLift.x < 1.0) {
      vec2 zA = uZoomA.xy + (fc - uZoomA.xy) / uZoomA.z;
      vec3 sheet = dryStyle ? verso(ivec2(zA), p, q) : wetBack(zA, p, q, eL / uScale);
      col = mix(col, sheet, fLay.x);
    }
    if (dryStyle) col += vec3(0.1) * exp(-eL * eL / 1.4) * (1.0 - fLift.x) * (1.0 - col);
    else col = sheetEdge(col, eL, 1.0 - fLift.x);

    // the lift: plate B behind the peel line, the curl on it, the lifted sheet's shadow either side
    if (uTrans.y > 0.0) {
      float dK = fLift.z / gTh;                                    // device px behind the peel line
      col *= 1.0 - 0.22 * exp(min(dK, 0.0) / (1.4 * curlR)) * (1.0 - fLift.x);
      if (fLift.x > 0.0) {                                         // plate B only behind the peel line
        vec3 colB = shadePlate(true, ip, p, q, uWet, glow, vec2(0.0));
        colB *= 1.0 - 0.3 * exp(-max(dK - curlR, 0.0) / (1.6 * curlR)) * ss(0.4 * curlR, curlR, dK);
        col = mix(col, colB, fLift.x);
      }
      vec4 cu = curlBand(dK, fc, nTh, p, q, curlR, true);
      col = mix(col, dryStyle ? cu.rgb * 0.98 : cu.rgb, cu.a);
    }
  }

  // ── the Pull: a radial lay from the press point, then a peel from the far edge; the print behind the peel ──
  if (uPullOn > 0.5) {
    bool dryP = uPullDry > 0.5;
    float eL = fPl.z / gPl;
    float ahead = 1.0 - fPl.x;
    col *= 1.0 - (dryP ? 0.14 : 0.16) * ss(0.12, 0.0, -fPl.z) * ahead;
    col *= 1.0 - 0.12 * exp(min(eL, 0.0) / (5.0 * uScale)) * ahead;
    float cover = fPl.x * (1.0 - fPk.x);
    col = mix(col, dryP ? verso(ip, p, q) : wetBack(fc, p, q, eL / uScale), cover);
    if (dryP) col += vec3(0.1) * exp(-eL * eL / 1.4) * (1.0 - fPk.x) * (1.0 - col);
    else col = sheetEdge(col, eL, 1.0 - fPk.x);
    if (uPull.w > 0.0) {
      float dK = fPk.z / gPk;
      col *= 1.0 - 0.3 * exp(-max(dK - curlR, 0.0) / (1.6 * curlR)) * ss(0.4 * curlR, curlR, dK) * fPk.x;
      col *= 1.0 - 0.22 * exp(min(dK, 0.0) / (1.4 * curlR)) * (1.0 - fPk.x) * fPl.x;
      vec4 cu = curlBand(dK, fc, nPk, p, q, curlR, false);
      col = mix(col, cu.rgb, cu.a * fPl.x);
    }
  }

  // ── the skim: clean size behind a newsprint strip that shoves the colour ahead of it ──
  if (uSkim.y > 0.5) {
    float ahead = -fSk.z;
    if (ahead > 0.0 && ahead < 0.08) {
      float push = 0.02 * exp(-ahead / 0.02);
      vec2 sp = fc + vec2(0.0, push * uTray.w * uScale);
      col = mix(col, shadePlate(false, ivec2(sp), p, q, wet, glow, vec2(0.0)), ss(0.08, 0.0, ahead));
    }
    col = mix(col, mix(clearSize(q, vec2(0.0), din), PAPER * 0.92, 1.0 - wet), fSk.x);
    float strip = ss(0.0, 0.002, ahead) * ss(0.03, 0.028, ahead);
    vec2 sq = vec2(p.x / 7.0, ahead * uTray.w / 3.2);
    float dash = step(0.35, hash12(floor(sq))) * step(0.3, fract(sq.y)) * step(fract(sq.y), 0.75) * step(0.25, fract(sq.x));
    vec3 paper = vec3(0.80, 0.76, 0.66) * (1.0 - 0.45 * dash * ss(0.004, 0.008, ahead) * ss(0.027, 0.023, ahead));
    col = mix(col, paper * (0.85 + 0.15 * ss(0.03, 0.0, ahead)), strip);
    col *= 1.0 - 0.3 * ss(0.012, 0.0, ahead - 0.03) * ss(0.03, 0.031, ahead);
  }

  // ── the pour: the dry tray ahead of the rising size; a thin glint on its meniscus, a soft sheen either side ──
  if (uPour.z > 0.5) {
    col = mix(dryTray(q, uPour.y), col, fPo.x);
    float eP = fPo.z / gPo;
    col = screenAdd(col, GLINT * 0.06 * exp(-abs(eP) / (16.0 * uScale)));
    col = mix(col, GLINT, exp(-eP * eP / 0.8) * 0.7);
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
    float hk = (depth - 0.8) / 0.7;
    paper += vec3(0.09) * exp(-hk * hk) * ss(0.0, -0.5, sd);                     // 1 px highlight edge
    col = mix(col, paper, inside * lay);
    float le = fLb.z / (fwLb * 1.2);
    col += vec3(0.12) * exp(-le * le) * inside * (1.0 - lay);
  }

  // ── night: only the major boundaries survive the sinking, as chalk (ink on the closed book), strongest in the
  //    lamp's pool; where every px is an edge (the comb's threads) they would turn to static, so none are drawn ──
  if (uNight > 0.0) {
    ivec2 ips = wet < 0.5 && uMirrorOn > 0.5 ? mirrorPx(vec2(ip) + 0.5) : ip;
    float bnd = edgeLine(ips);
    // a spirit eye's rim is no major boundary (a pale film of the stone it opens in, which the plate reports as that
    // stone): it gets no chalk ring, so it never reads as a washer in the dark
    if (bnd > 0.0 && eyeA(ips) + eyeA(ips + ivec2(1, 0)) + eyeA(ips - ivec2(1, 0)) + eyeA(ips + ivec2(0, 1)) + eyeA(ips - ivec2(0, 1)) > 0.5
        && abs(idxA(ips + ivec2(1, 0)) - idxA(ips - ivec2(1, 0))) < 0.5 && abs(idxA(ips + ivec2(0, 1)) - idxA(ips - ivec2(0, 1))) < 0.5) bnd = 0.0;
    if (bnd > 0.0) {
      int r = int(max(3.0, 4.0 * uScale));
      float busy = 0.25 * (edgeLine(ips + ivec2(r, 0)) + edgeLine(ips - ivec2(r, 0)) + edgeLine(ips + ivec2(0, r)) + edgeLine(ips - ivec2(0, r)));
      float major = 1.0 - ss(0.2, 0.6, busy);
      col = mix(col, mix(INK, CHALK_N, wet), bnd * major * uNight * mix(0.1, 0.5, lampPool(p)));
    }
    // the closed book catches the lamp too
    col += (1.0 - wet) * col * LAMPW * lampPool(p) * 0.5 * uNight;
  }

  // ── the charge: a huge soft shadow of the descending sheet contracts towards the hand ──
  if (uCharge.w > 0.0) {
    float R = mix(1.6, 0.45, uCharge.w);
    col *= 1.0 - 0.42 * uCharge.w * (1.0 - ss(0.0, R, length(p - uCharge.xy) / uTray.w));
  }

  // ── the loupe (print): a lens over the paper (its fibre in a faint raking emboss, a soft inner vignette, a crescent
  //    of light at the top left, a hint of colour fringe at the edge) in a blackened brass rim with a bright inner edge ──
  if (uLoupeD.w > 0.5) {
    vec2 dv = p - uLoupeD.xy;
    float d = length(dv), r = uLoupeD.z;
    if (d < r + 8.0) {
      vec2 dir = dv / max(d, 1e-4);
      float px = 0.8 / uScale;
      if (d < r) {
        float f0 = fibre(pS / 160.0), f1 = fibre((pS + vec2(-0.7, -0.7)) / 160.0);
        col *= 1.0 + 0.03 * clamp((f1 - f0) * 9.0, -1.0, 1.0);
        col *= 1.0 - 0.14 * ss(0.55 * r, r, d);
        float fringe = ss(0.8 * r, r, d);
        col *= vec3(1.0 + 0.05 * fringe, 1.0, 1.0 - 0.05 * fringe);
        float lit = max(dot(-dir, vec2(0.7071, 0.7071)), 0.0);
        col = mix(col, vec3(0.95), ss(0.7 * r, 0.86 * r, d) * ss(0.97 * r, 0.88 * r, d) * lit * lit * lit * 0.2);
      }
      // the rim: 3.5 px of blackened brass, catching the light on its upper left, a bright hairline inside it
      float rimIn = ss(r - px, r + px, d) * ss(r + 3.5 + px, r + 3.5 - px, d);
      float sheen = 0.5 + 0.5 * dot(-dir, vec2(0.6, 0.8));
      vec3 rimC = mix(INK * 1.4, BRASS, 0.25 + 0.55 * sheen * sheen);
      col = mix(col, rimC, rimIn);
      col = mix(col, vec3(0.9), exp(-(d - r + 0.6) * (d - r + 0.6) / 0.35) * 0.35);
      col *= 1.0 - 0.16 * exp(-max(d - r - 3.5, 0.0) / 3.0) * ss(r + 3.0, r + 3.6, d);   // its shadow on the paper
    }
  }

  // ── the sheets on the water, then Pl. VI's fore-edges on theirs ──
  if (uSheetN > 0) col = sheetLayer(col, p, wet);
  if (uRowN > 0) col = rowLayer(col, p);

  // ── the leaving bead: one glint pushed to x30 where the sheet leaves the water (the only HDR on the bath) ──
  if (uFlash.w > 0.5) {
    float k = exp(-dot(p - uFlash.xy, p - uFlash.xy) / 4.0) * max(0.0, 1.0 - uFlash.z / 0.3);
    col += MENISCUS * k * 30.0 * glow;
  }

  if (uCapture > 0.5) { o = vec4(col, 1.0); return; }
  // ── the tray's edge: a 1 px inner bevel shadow under the rim (a faint one on the print, which lies on the page) ──
  float edgeIn = ss(-0.5, 0.5, din);
  col *= 1.0 - mix(0.1, 0.45, wet) * exp(-max(din, 0.0) / 1.6) * edgeIn;
  col = mix(rim * (1.0 + 0.6 * ss(-1.0, -0.2, din)), col, edgeIn);
  o = vec4(col, 1.0);
}
`;

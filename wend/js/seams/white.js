// Wend: the white (valley → astronaut, s over #climb's p 0–0.85, so p = 0.85 s). Climbing through the cloud base.
//
//   p 0    → 0.20  Into the cloud base. The valley drops away and tips (its altitude 0.5 → 1, tilt 0 → 1; the climb
//                  leaves at the departure's own rate, so the hand-over has no hitch) and hazes as the cumulus
//                  overhead closes and comes down to us: a deck of it, its leading edge sliding in from the top, in a
//                  softened perspective (big lobes overhead, small and hazed toward the horizon, faded out before they
//                  would alias; where it is dense it closes into one ceiling), then the cloud we climb into: a bank of
//                  it coming down the screen, all its lobes ending on one flat, ragged base with a band of shade
//                  above it. Gouache, not noise: round lobes of very different sizes, some cells left empty (a
//                  second, smaller course along the edges, not on phones or in lite), joined as one height field (a
//                  soft maximum of domes), so the light runs across them and the terminators curve with the lobes.
//                  Four flat values of the valley's cloud (#FEFEF4 lit, #F3E7CD half-light, #CDEBF0 shade, #A9C2CC
//                  deep), lit from the upper left; every edge and every value boundary dragged by a dry brush (short
//                  slanted strokes). They take on the cream from p 0.13, all of it by 0.2.
//   p 0.20 → 0.71  Whiteout. Cream (#F6EAD3) with a soft (±1.25%) mottle: the field the ink will draw (lobes about
//                  240 CSS px tall and 1.6 times as wide, drifting down as we climb, faster as we come out of the
//                  top). The page (js/climb.js) holds here, and has gone by 0.715.
//   p 0.71 → 0.85  The change of hands. The cloud is drawn as the banks are: iso-lines of its field in 1.2 px ink
//                  (#2E3A45), rows of rounded cumulus tops meeting in cusps (shaped billowed noise, humps 60-120 px
//                  wide; rows about 140 CSS px apart, a constant size whatever the screen; the field always rises,
//                  so no line closes on itself into an island), over three tones at most 5% apart. The drawn cloud
//                  then falls away from the top, a cloud-shaped edge with an ink line along it, over the
//                  clearline's teal sky and planet (which never move),
//                  down to just above the cloud sea's top and never below it: there is no sky under the clouds.
//                  Through it, line-drawn cloud banks (the clearline's own cloud sea, in the overlay) sink past, near
//                  and fast first: scales 2.0, 1.7, 1.4, 1.2 (1.7, 1.3 on phones and in lite), each fading as it goes
//                  and paler the farther it is. The last, 1.0, comes down onto the cloud sea's rest (its foot runs
//                  on below its box, mirrored and dissolving, so it never shows an edge), the drawn cloud under it
//                  clears, it takes on the painting's colour and gives way to the astronaut leg's own cloud sea,
//                  which has emerged under it in the same place (emerge 0 → 1). From p 0.85 the clearline rests.
// Everything moves with p (the journey), never with time: backwards plays it backwards. The whiteout's mottle drifts
// with p too (the integral of V), so it is still when the scroll is.
//
// The designed fallback (uFull 0): cross from the valley to cream by p 0.2, hold, cross from cream into the astronaut
// over 0.715–0.85 (no contours, no banks; the cloud sea emerges as it clears). It plays if the cloud sea's texture
// can't be had for the banks.
import { span, ease } from "../core.js";
import { EXIT_RATE } from "../legs/valley.js";

const SPAN = 0.85;                    // the seam's share of #climb
const CUMULUS = 0.2;                  // p: the cloud has closed and flattened into cream
const SINK = 0.24;                    // the astronaut leg's emerge: its cloud sea sinks from 1 + SINK about its foot
const LAND = 0.81;                    // p: the last bank is down
const EMERGE = [0.775, 0.85];         // p: astronaut.emerge 0 → 1 (its sea is opaque from e 0.45, p 0.81)
const PAINT = [0.795, 0.82];          // p: the last bank takes on the painting's colour…
const GONE = [0.82, 0.85];            // …and gives way to the leg's own sea: the same picture in the same place
const CROSS = [0.715, 0.85];          // p: the fallback's cross from cream into the astronaut
const FOOT = 0.3;                     // the last bank's foot below its box, in box heights
// the banks that pass, nearest first: scales, when (p) they start, follow one another and take to pass; and when the
// last starts down
const BANKS = {
  full: { k: [2.0, 1.7, 1.4, 1.2], start: 0.728, step: 0.013, dur: 0.054, last: 0.76 },
  lite: { k: [1.7, 1.3], start: 0.73, step: 0.025, dur: 0.056, last: 0.76 },
};
// staggered (screen widths), and each a different stretch of the sea (texture widths: small enough that what is on
// screen never reaches the texture's mirrored edge, which would print a symmetric seam)
const DX = [-0.05, 0.04, -0.025, 0.02];
const OFF = [0.2, -0.13, 0.08, -0.05];

// a: alpha, the painting's own colour (0: drawn in ink on paper … 1), mirrored, distance (paler)
// b: texture offset, how much of the box's lower part dissolves, the foot below the box (box heights; the quad is
//    that much taller), unused
const BANK = /* glsl */ `
const vec3 INK = vec3(0.180, 0.227, 0.271);       // #2E3A45
const vec3 PAPER = vec3(0.965, 0.918, 0.827);     // #F6EAD3
const vec3 PAPER_D = vec3(0.914, 0.851, 0.741);
vec4 shade(vec2 uv, vec4 a, vec4 b) {
  if (a.x <= 0.0) return vec4(0.0);
  float v = uv.y * (1.0 + b.z) - b.z;               // the box is v 0..1; the foot below it is v -b.z..0
  float k = 1.0;
  if (v < 0.0) { k = 1.0 - smoothstep(0.0, b.z, -v); v = -v; }   // the foot: the sea mirrored, dissolving
  vec4 t = texture(map, vec2(mix(uv.x, 1.0 - uv.x, a.z) + b.x, v));
  if (t.a <= 0.001) return vec4(0.0);
  vec3 rgb = t.rgb / t.a;
  float lum = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 drawn = mix(mix(PAPER_D, PAPER, smoothstep(0.7, 0.84, lum)), INK, 1.0 - smoothstep(0.36, 0.62, lum));
  drawn = mix(drawn, PAPER, a.w);
  if (b.y > 0.0) k *= smoothstep(0.0, b.y, v);
  return vec4(mix(drawn, rgb, a.y), 1.0) * t.a * a.x * k;
}`;

const smooth = (a, b, x) => { const t = span(x, a, b); return t * t * (3 - 2 * t); };

// The cumulus in the fragment (p < 0.2). lobes(): one course of lobes into a height field; M gathers w·(1, normal),
// w = cover·e^(K·height), so the highest dome wins and the normals blend where they meet; cells with e.x < 0.18 stay
// empty; lay = (depth jitter, how much the lower lobes stand in front per cell, how frontal the domes are); a fades a
// course out. paint(): v = n·L (L: to the light, the upper left and toward us) + m (darker: the underside) + the dry
// brush, cut into the four values; fl flattens the normals (the base's band of shade); going into the white (toCream)
// the shadows fill first, then everything takes the cream. brush(): short strokes laid on at a slant, gone where a
// pixel would span them. The deck: the nearer lobes (higher on the screen) in front; its warp calms toward the horizon,
// where the perspective would wind it into swirls; where dense it stands on one ceiling (bd). The bank: y down in
// cells, its base at 0 (yb, ragged); the lower lobes in front, all ending on the base.

export default {
  id: "white",
  from: "valley",
  to: "astronaut",
  uniforms: { uOct: { value: 5 }, uFull: { value: 1 }, uHz: { value: 0.75 } },
  fragment: /* glsl */ `
uniform float uOct;      // octaves for the cumulus
uniform float uFull;     // 1 the full seam, 0 the designed fallback
uniform float uHz;       // the cloud sea's top on screen (the astronaut's horizon), from the top, 0..1
const vec3 LIT = vec3(0.996, 0.996, 0.957);       // #FEFEF4
const vec3 WARM = vec3(0.953, 0.906, 0.804);      // #F3E7CD, the valley's cumulus in half-light
const vec3 SHADE = vec3(0.804, 0.922, 0.941);     // #CDEBF0
const vec3 DEEP = vec3(0.663, 0.761, 0.800);      // #A9C2CC, the valley's cumulus at its darkest
const vec3 HAZE = vec3(0.900, 0.945, 0.945);      // the ground seen through the first of the cloud
const vec3 CREAM = vec3(0.965, 0.918, 0.827);     // #F6EAD3
const vec3 INK = vec3(0.180, 0.227, 0.271);       // #2E3A45
const vec3 CREAM_D = vec3(0.926, 0.883, 0.799);   // cream with 5% ink
const vec3 CREAM_L = vec3(0.979, 0.937, 0.853);

vec2 grad(vec2 i) {
  vec2 h = vec2(dot(i, vec2(127.1, 311.7)), dot(i, vec2(269.5, 183.3)));
  return -1.0 + 2.0 * fract(sin(h) * 43758.5453);
}
// gradient noise, about -0.7 … 0.7
float gnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(dot(grad(i), f), dot(grad(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
             mix(dot(grad(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), dot(grad(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x), u.y);
}
// fbm, about 0 … 1
float fbm(vec2 p, float oct) {
  float s = 0.0, a = 0.5;
  mat2 r = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) {
    if (float(i) >= oct) break;
    s += a * gnoise(p);
    p = r * p + vec2(3.1, 1.7);
    a *= 0.5;
  }
  return 0.5 + 0.8 * s;
}

float toCream;
vec3 h3(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973));
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}
float dens(vec2 c) {
  float d = gnoise(c * 0.31 + vec2(7.1, 2.3));
  return uOct > 4.0 ? d + 0.5 * gnoise(c * 0.73 + vec2(1.9, 8.4)) : d * 1.3;
}

const float K = 16.0;
const vec3 L = vec3(-0.52, -0.62, 0.59);
float lobes(inout vec4 M, float cov, vec2 q, float n, vec3 pr, vec3 lay, float dr, float aa, float a) {
  vec2 off = vec2(0.37, 0.61) * step(1.5, n), qn = q * n + off, b = floor(qn);
  float an = aa * n, big = step(n, 1.5);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 id = b + vec2(i, j);
    vec3 h = h3(id + 71.0 * n), e = h3(id.yx * 1.31 + 17.0 * n);
    if (e.x < 0.18) continue;
    vec2 cn = id + 0.5 + 0.8 * (h.xy - 0.5), c = (cn - off) / n;
    float P = pr.x * dens(c) - pr.y * c.y + pr.z;
    float g = clamp(4.0 * (big > 0.5 ? P : 0.22 - abs(P - 0.08)), 0.0, 1.0);
    if (g <= 0.0) continue;
    float r = mix(0.3, 0.93, h.z * h.z) * (0.55 + 0.45 * g);
    vec2 rel = (qn - cn) / r;
    float d2 = dot(rel, rel);
    if (d2 > 1.35) continue;
    float cv = smoothstep(-an, an, (1.0 - sqrt(d2)) * r + 0.03 * dr) * smoothstep(0.0, 0.3, g) * a;
    float z = sqrt(max(0.0, 1.0 - d2));
    float ht = lay.x * e.y + lay.y * (c.y - q.y) + 0.3 * (1.0 - big) + r * z / n;
    M += cv * exp(clamp(K * ht, -60.0, 60.0)) * vec4(1.0, rel, lay.z * z);
    cov = max(cov, cv);
  }
  return cov;
}
vec3 paint(vec4 M, float m, float dr, float w, float fl) {
  vec3 nr = normalize(mix(M.x > 0.0 ? normalize(M.yzw) : vec3(0.0, 0.0, 1.0), vec3(0.0, 0.0, 1.0), fl));
  float v = max(dot(nr, L) + m + 0.07 * dr, min(0.0, 1.8 * fl - 1.0));
  float d0 = -0.15 - 2.0 * toCream, d1 = 0.28 - toCream;
  vec3 col = mix(DEEP, SHADE, smoothstep(d0 - w, d0 + w, v));
  col = mix(col, WARM, smoothstep(d1 - w, d1 + w, v));
  return mix(mix(col, LIT, smoothstep(0.5 - w, 0.5 + w, v)), CREAM, toCream);
}

vec2 warp(vec2 q) { return 0.18 * vec2(gnoise(q * 1.3 + 3.1), gnoise(q * 1.3 + vec2(8.7, 1.9))); }
float brush(vec2 q, float aa) {
  vec2 s = mat2(0.87, 0.5, -0.5, 0.87) * q;
  float b = gnoise(s * vec2(5.0, 17.0)) + 0.6 * gnoise(s * vec2(11.0, 37.0) + 3.3);
  return clamp(1.6 * b, -1.0, 1.0) * (1.0 - smoothstep(0.006, 0.02, aa));
}

vec4 seam(vec2 uv) {
  float p = uS * 0.85;
  float cy = 1.0 - uv.y;                                   // 0 at the top of the screen
  vec2 q0 = (uv - 0.5) * uRes / min(uRes.x, uRes.y);       // the short side is 1

  // the whiteout's field, in CSS px (y up)
  vec2 P = (uv - 0.5) * uRes / uPr;
  P.y += 240.0 * (1.6 * p + 1.4 * smoothstep(0.72, 0.85, p));
  vec2 qf = P / vec2(384.0, 240.0) + vec2(0.4, 0.0);
  float f = fbm(qf, 3.0);
  vec3 c = CREAM * (1.0 + 0.025 * (f - 0.5));

  if (uFull < 0.5) {
    vec3 o = mix(texture(tFrom, uv).rgb, c, smoothstep(0.0, ${CUMULUS.toFixed(2)}, p));
    return vec4(mix(o, texture(tTo, uv).rgb, smoothstep(${CROSS[0]}, ${CROSS[1]}, p)), 1.0);
  }

  if (p < ${CUMULUS.toFixed(2)}) {
    float k = smoothstep(0.0, 0.14, p), sh = min(uRes.x, uRes.y);
    toCream = smoothstep(0.13, 0.2, p);
    vec3 o = mix(texture(tFrom, uv).rgb, HAZE, 0.85 * smoothstep(0.01, 0.12, p));
    float t = mix(0.44, 0.6, k) - cy, thr = mix(0.1, -0.9, smoothstep(0.04, 0.14, p));
    float D = 1.4 * mix(1.0, 0.16, k), tt = max(t, 0.004);
    vec2 w = vec2((uv.x - 0.5) * uRes.x / uRes.y / tt, pow(tt, -0.65)) * D + vec2(0.3, 0.8 * p);
    float aa = 0.75 * max(fwidth(w.x), fwidth(w.y)) + 1e-4;
    float fade = smoothstep(0.004, 0.09, t) * (1.0 - smoothstep(0.025, 0.07, aa)) * smoothstep(0.0, 0.02, p);
    if (fade > 0.0) {
      vec3 pr = vec3(1.0, 0.6, 0.6 * mix(1.2, 14.0, smoothstep(0.0, 0.11, p)) - thr);
      float dr = brush(w, aa);
      w += warp(w) * (1.0 - smoothstep(0.004, 0.016, aa));
      float bd = smoothstep(0.5, 1.5, pr.x * dens(w) - pr.y * w.y + pr.z);
      vec4 M = vec4(1.0, 0.0, 0.0, 1.0) * bd * exp(K * (-0.3));
      float cv = lobes(M, bd, w, 1.0, pr, vec3(0.25, -0.12, 2.2), dr, aa, 1.0);
      if (uOct > 4.0 && aa < 0.012)
        cv = lobes(M, cv, w, 2.3, pr, vec3(0.25, -0.12, 2.2), dr, aa, 1.0 - smoothstep(0.006, 0.012, aa));
      vec3 col = mix(paint(M, -0.18, dr, 0.012 + 2.0 * aa, 0.0), HAZE, 0.75 * smoothstep(0.3, 0.03, t));
      o = mix(o, col, cv * fade);
    }
    if (p > 0.055) {
      float cell = max(mix(0.22, 0.36, smoothstep(0.06, 0.16, p)), 100.0 / sh);
      float base = mix(-0.3, 1.35, smoothstep(0.06, 0.155, p));
      vec2 fq = vec2(q0.x + 0.37, -q0.y - (base - 0.5) * uRes.y / sh) / cell;
      float fa = 0.75 / (cell * sh * uPr) + 1e-4, dr = brush(fq, fa);
      float yb = 0.16 * gnoise(vec2(0.55 * fq.x, 3.7)) + 0.06 * dr;
      float body = smoothstep(-fa, fa, yb - fq.y);
      if (body > 0.0) {
        vec2 wq = fq + warp(fq);
        vec4 M = vec4(1.0, 0.0, 0.0, 1.0) * exp(K * (-0.2));
        float cv = lobes(M, 0.0, wq, 1.0, vec3(0.45, 1.0, 0.45), vec3(0.25, 0.14, 1.35), dr, fa, 1.0);
        if (uOct > 4.0) cv = lobes(M, cv, wq, 2.3, vec3(0.45, 1.0, 0.0), vec3(0.25, 0.14, 1.35), dr, fa, 1.0);
        float m = -0.42 * smoothstep(-0.65, -0.05, fq.y) - 0.1 * smoothstep(-2.5, -0.5, fq.y);
        o = mix(o, paint(M, m, dr, 0.012 + 2.0 * fa, smoothstep(-0.6, -0.1, fq.y + 0.15 * dr)), body);
      }
    }
    return vec4(mix(o, c, smoothstep(0.16, ${CUMULUS.toFixed(2)}, p)), 1.0);
  }
  if (p < 0.71) return vec4(c, 1.0);

  // the change of hands: the cloud drawn in ink (rows of tops, the header says how)
  float lw = 0.6 * uPr;                                    // half of 1.2 CSS px, in device px
  float ink = smoothstep(0.71, 0.745, p);
  float f2 = fbm(P / vec2(384.0, 700.0) + vec2(0.4, 0.0), 3.0);
  float bl = abs(gnoise(P / vec2(120.0, 480.0) + vec2(5.0, 0.0)));
  float fl = P.y / 140.0 + 0.9 * (f2 - 0.5) - 0.7 * bl * (1.7 - 1.1 * bl);
  float dl = abs(fract(fl + 0.5) - 0.5) / max(fwidth(fl), 1e-4);
  float band = mod(floor(fl), 3.0);
  vec3 tone = band < 0.5 ? CREAM_D : (band < 1.5 ? c : CREAM_L);
  c = mix(c, tone, ink);
  c = mix(c, INK, ink * (1.0 - smoothstep(lw - 0.5, lw + 0.5, dl)));

  // the drawn cloud falls away from the top: to just above the sea (uHz), then, the last bank down, past it
  float g = cy + 0.32 * min(1.0, 1000.0 / uRes.y) * (f2 - 0.5);
  float T = p < 0.8 ? mix(-0.25, uHz - 0.12, smoothstep(0.725, 0.795, p))
                    : mix(uHz - 0.12, 1.3, smoothstep(0.8, 0.835, p));
  float w = max(fwidth(g), 1e-4);
  float keep = smoothstep(T - w, T + w, g);
  keep = max(keep, smoothstep(uHz - 0.02, uHz + 0.01, cy) * (1.0 - smoothstep(0.795, 0.8, p)));
  vec3 o = mix(texture(tTo, uv).rgb, c, keep);
  float edge = (1.0 - smoothstep(lw - 0.5, lw + 0.5, abs(g - T) / w)) * (1.0 - smoothstep(0.795, 0.805, p));
  return vec4(mix(o, INK, edge * ink), 1.0);
}`,

  async build(ctx) {
    const lite = ctx.lite || ctx.phone;
    this.uniforms.uOct.value = lite ? 3 : 5;
    this.plan = lite ? BANKS.lite : BANKS.full;
    this.banks = null;
    const len = (id) => parseFloat(document.getElementById(id)?.dataset[ctx.phone ? "lenPhone" : "len"]);
    this.rate = (EXIT_RATE * CUMULUS * len("climb")) / (0.5 * len("departure")) || 0.275;
    // where the clearline's cruise holds its cloud sea while #climb shows it (the texture's offset)
    const leg = await import("../legs/astronaut.js").catch(() => null);
    this.u0 = typeof leg?.cruise === "function" ? leg.cruise(0) : -0.24;
    try {
      const z2 = ctx.data("astronaut").planes.find((q) => q.z === 2);
      const map = await ctx.texture(z2.files[ctx.tier], { wrap: "mirror" });
      this.banks = ctx.instances({ count: this.plan.k.length + 1, map, fragment: BANK, order: 1 });
    } catch {
      this.banks = null;                                   // the designed fallback
    }
    this.uniforms.uFull.value = this.banks ? 1 : 0;
  },

  update(ctx, s, info) {
    const p = s * SPAN, a = span(p, 0, CUMULUS), m = this.rate ?? 0.275;
    info.params.valley.altitude = 0.5 + 0.5 * (m * a * (1 - a) ** 2 + a * a * (3 - 2 * a));
    info.params.valley.tilt = ease.trim(a);
    info.params.astronaut.emerge = span(p, ...(this.banks ? EMERGE : CROSS));
    if (!this.banks) return;
    // the cloud sea's rest, and its top (the horizon) on screen
    const R = ctx.layout("astronaut").rest(2), d = ctx.data("astronaut");
    const box = d.planes.find((q) => q.z === 2).box, hz = d.anchors?.horizon ?? 0.68;
    this.uniforms.uHz.value = (R.y + (R.h * (hz - box[1])) / box[3]) / ctx.h;
    this.place(ctx, p, R);
  },

  // which legs this frame reads (a hint the stage may use to skip a leg's render target while it is unseen)
  needs(s) {
    const p = s * SPAN;
    return { from: p < CUMULUS + 0.005, to: p > 0.705 };
  },

  // instance 0 is the last bank (the cloud sea itself), drawn first; the nearer, bigger banks go over it
  place(ctx, p, R) {
    const B = this.banks, P = this.plan, n = P.k.length, H = ctx.h, W = ctx.w;
    for (let j = 0; j < n; j++) {
      const k = P.k[j], a = P.start + j * P.step, t = span(p, a, a + P.dur);
      if (t <= 0 || t >= 1) { B.set(n - j, [0, 0, 0, 0]); continue; }
      const w = R.w * k, h = R.h * k;
      B.set(n - j,
        [R.x + R.w / 2 - w / 2 + DX[j] * W, -h + (H + h) * t, w, h],
        [smooth(0, 0.14, t) * (1 - smooth(0.55, 1, t)), 0, (j % 2 === 0) !== R.flip ? 1 : 0, 0.12 * j],
        [OFF[j], 0.3, 0, 0]);
    }
    // the last: down from above onto the leg's own cloud sea as it emerges (the same box, the same sink); its foot
    // runs on below the box, so its lower edge is never seen on the way down, and is below the screen at rest
    const e = span(p, ...EMERGE), sk = 1 + SINK * (1 - ease.buoy(e));
    const w = R.w * sk, h = R.h * sk, u = span(p, P.last, LAND), foot = FOOT * h;
    let y = R.y + R.h - h;
    y -= (1 - ease.buoy(u)) * (y + h + foot + 4);
    const alpha = u <= 0 ? 0 : smooth(0, 0.15, u) * (1 - span(p, ...GONE));
    B.set(0, [R.x + R.w / 2 - w / 2, y, w, h + foot], [alpha, ease.trim(span(p, ...PAINT)), R.flip ? 1 : 0, 0],
      [(R.flip ? -1 : 1) * this.u0, 0, FOOT, 0]);
    B.commit();
  },
};

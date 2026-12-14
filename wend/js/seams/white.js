// Wend: the white (valley → astronaut, s over #climb's p 0–0.85, so p = 0.85 s). Climbing through the cloud base.
//
//   p 0    → 0.20  Into the cloud base. The valley drops away and tips (its altitude 0.5 → 1, tilt 0 → 1) and hazes
//                  as the cumulus overhead closes and comes down to us: a deck of it in perspective (big lumps
//                  overhead, small toward the horizon; fbm, 5 octaves, 3 on phones and in lite), then the cloud we
//                  climb into, its lumpy front coming down the screen from the top. Painted, not misted: crisp edges,
//                  each lump lit #FEFEF4 on its upper side and shaded #CDEBF0 under it. By p 0.2 it is the cream.
//   p 0.20 → 0.71  Whiteout. Cream (#F6EAD3) with a soft (±1.25%) mottle: the field the ink will draw. The page
//                  (js/climb.js) holds here, and has gone by 0.715.
//   p 0.71 → 0.85  The change of hands. The cloud is drawn as the banks are: iso-lines of its field in 1.2 px ink
//                  (#2E3A45), rows of rounded cumulus tops meeting in cusps (about 140 CSS px apart, a constant
//                  size whatever the screen), over three tones at most 5% apart. The drawn cloud then falls away from
//                  the top, an ink line along its edge, over the clearline's teal sky and planet (which never move),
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
const vec3 SHADE = vec3(0.804, 0.922, 0.941);     // #CDEBF0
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

// the cloud base overhead, seen in perspective: a deck of cumulus at height D above us (screen heights, focal length
// 1), above a horizon hz (from the top). Its lumps are big overhead and small toward the horizon, and it closes as
// we near it (thr: the density it starts at). Lit from above: a lump's upper side (where the deck just above it on
// screen is thinner) is #FEFEF4, its underside #CDEBF0. Returns the colour and its coverage.
vec4 deck(vec2 uv, float cy, float hz, float D, float thr, vec2 drift) {
  float t = hz - cy;
  if (t <= 0.004) return vec4(0.0);
  float asp = uRes.x / uRes.y, e = 0.025;
  vec2 w = vec2((uv.x - 0.5) * asp, 1.0) * (D / t) + drift;
  vec2 wa = vec2((uv.x - 0.5) * asp, 1.0) * (D / (t + e)) + drift;   // the point just above it on screen
  float n = fbm(w * 1.1, uOct) - thr, na = fbm(wa * 1.1, uOct) - thr;
  float aa = fwidth(n) + 0.002;
  float cov = smoothstep(-aa, aa, n) * smoothstep(0.004, 0.09, t);
  float sh = clamp(0.5 + 9.0 * (na - n), 0.0, 1.0);
  sh = max(sh, 1.0 - smoothstep(0.0, 0.035, na + 0.01));      // the underside of a lump with nothing above
  sh = mix(sh, 0.35, smoothstep(0.25, 0.0, t));               // far off, it hazes
  return vec4(mix(LIT, SHADE, sh), cov);
}

// the cloud we climb into: a front coming down the screen from the top, its lower edge (base, from the top) a run
// of rounded lumps; inside, lit at the top of each lump and shaded under it
vec4 front(vec2 q, float cy, float base) {
  float n = fbm(q, uOct), na = fbm(q + vec2(0.0, 0.05), uOct);
  float d = 0.5 * (n - 0.5) + base - cy;
  float aa = fwidth(d) + 0.002;
  float sh = clamp(0.4 + 7.0 * (na - n), 0.0, 1.0);
  sh = max(sh, 1.0 - smoothstep(0.0, 0.05, d));               // its lower edge is in its own shade
  return vec4(mix(LIT, SHADE, sh), smoothstep(-aa, aa, d));
}

vec4 seam(vec2 uv) {
  float p = uS * 0.85;
  float cy = 1.0 - uv.y;                                   // 0 at the top of the screen
  vec2 q0 = (uv - 0.5) * uRes / min(uRes.x, uRes.y);       // the short side is 1

  // the whiteout's field, in CSS px (y up): lobes about 240 px tall and 1.6 times as wide, drifting down as we climb
  // (faster as we come out of the top)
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
    // into the cloud base: the deck overhead closes and comes down; then its front comes down the screen past us
    float k = smoothstep(0.0, 0.14, p);
    float hz = mix(0.44, 0.6, k);                            // the horizon sinks as we rise
    vec3 o = mix(texture(tFrom, uv).rgb, HAZE, 0.85 * smoothstep(0.01, 0.12, p));
    vec4 dk = deck(uv, cy, hz, mix(1.0, 0.16, k), mix(0.68, 0.12, smoothstep(0.0, 0.14, p)), vec2(0.3, 0.6 * p));
    o = mix(o, dk.rgb, dk.a * smoothstep(0.0, 0.02, p));
    vec4 fr = front(q0 * 2.2 + vec2(1.3, 3.0 * p), cy, mix(-0.25, 1.3, smoothstep(0.08, 0.15, p)));
    o = mix(o, fr.rgb, fr.a);
    return vec4(mix(o, c, smoothstep(0.15, ${CUMULUS.toFixed(2)}, p)), 1.0);
  }
  if (p < 0.71) return vec4(c, 1.0);

  // the change of hands: the cloud drawn in ink, as the banks are drawn: rows of it (about 140 CSS px apart, their
  // spacing wandering with the field), each row's outline a run of rounded tops meeting in cusps (billowed noise, its
  // humps 60-120 px wide), and between them three flat tones, at most 5% apart
  float lw = 0.6 * uPr;                                    // half of 1.2 CSS px, in device px
  float ink = smoothstep(0.71, 0.745, p);
  vec2 qb = P / vec2(120.0, 95.0) + vec2(5.0, 0.0);
  float bl = abs(gnoise(qb)) + 0.3 * abs(gnoise(qb * 2.1 + vec2(1.7, 9.2)));
  float fl = P.y / 140.0 + 1.2 * (f - 0.5) - 0.9 * bl;
  float dl = abs(fract(fl + 0.5) - 0.5) / max(fwidth(fl), 1e-4);
  float band = mod(floor(fl), 3.0);
  vec3 tone = band < 0.5 ? CREAM_D : (band < 1.5 ? c : CREAM_L);
  c = mix(c, tone, ink);
  c = mix(c, INK, ink * (1.0 - smoothstep(lw - 0.5, lw + 0.5, dl)));

  // the drawn cloud falls away from the top, a cloud-shaped edge with an ink line along it: first down to just above
  // the cloud sea (whose top is uHz), and only once the last bank is down over it, what lies below
  float g = cy + 0.32 * (f - 0.5);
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
    const p = s * SPAN, climb = ease.trim(span(p, 0, CUMULUS));
    info.params.valley.altitude = 0.5 + 0.5 * climb;
    info.params.valley.tilt = climb;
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

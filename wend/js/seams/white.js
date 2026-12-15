// Wend: the white (valley → astronaut, s over #climb's p 0–0.85, so p = 0.85 s). Climbing through the cloud base.
//
//   p 0    → 0.20  Into the cloud base: into the painting's own cumulus. The valley drops away and tips (its altitude
//                  0.5 → 1, tilt 0 → 1; the climb leaves at the departure's own rate, so the hand-over has no hitch)
//                  as the view pushes into the big cumulus of its sky: about a point inside it (CLOUD, creeping up it
//                  as we climb), 1 → 3.4× there by p 0.2, faster at the top of the frame (overhead is nearer) and
//                  slower at the bottom, so the valley sinks out under it rather than swelling. The sky is the valley
//                  leg's own z0 texture, read through the stage (sharper than the composite, which it replaces only
//                  where the two agree; the composite alone if the plane can't be had). The brushwork of the hero's
//                  clouds fills the screen; the blue and the ground haze off. Where a texel grows past about 2 px,
//                  and more as the white comes, the cloud is cut by its own light into the four values of the
//                  valley's cumulus (#FEFEF4 lit, #F3E7CD half-light, #CDEBF0 shade, #A9C2CC deep), read from the
//                  plane a level coarser (smooth shapes, never the texture's compression blocks) and cut crisply.
//                  Its edge takes its value from the cloud, not from the cloud blended with the sky (lifted where
//                  the pixel is less than all cloud), so a lit edge meets the sky lit, with no dark rim. The light
//                  boundaries and the silhouette are dragged by a dry brush (short slanted strokes laid on the
//                  painting): that is the fine detail where the texture is magnified; the deep boundary is not (a
//                  dark field the brush would smear), and the silhouette's drag is held to about 1.5 texels where the
//                  cloud fades out slowly. Rock is kept out of the cloud by a ridge line (RIDGE, the sky plane's
//                  frame uv). It takes on the cream from overhead first (the top third from p 0.12, wholly cream by
//                  0.165, as the page condenses over it), the foot from 0.13; all of it by 0.2.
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
import { EXIT_RATE, pose, TILT_PIVOT } from "../legs/valley.js";

const SPAN = 0.85;                    // the seam's share of #climb
const CUMULUS = 0.2;                  // p: the cloud has closed and flattened into cream
const PUSH = 2.4;                     // the push into the cumulus: zoom − 1 at the point by CUMULUS
const CLOUD = [0.6, 0.3];             // the point, in the valley's frame uv
const TOP = 0.7;                      // how much faster it pushes at the top of the frame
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
// INK #2E3A45 on PAPER #F6EAD3. The box is v 0..1; the foot below it is v -b.z..0, the sea mirrored and dissolving.
// The sea's texture is read through the clearline's quilt (js/legs/astronaut.js: QUILT_GLSL, quiltUniforms), so a
// bank shows the same picture as the leg's own sea where the one gives way to the other, and no mirror axis; at a
// level of detail from the unquilted uv, so the quilt's jumps don't take the sample to its smallest mip. Plain
// texture() if the leg's module lacks it.
const BANK = (quilt = "") => /* glsl */ `
${quilt}
const vec3 INK = vec3(0.180, 0.227, 0.271);
const vec3 PAPER = vec3(0.965, 0.918, 0.827);
const vec3 PAPER_D = vec3(0.914, 0.851, 0.741);
vec4 shade(vec2 uv, vec4 a, vec4 b) {
  if (a.x <= 0.0) return vec4(0.0);
  float v = uv.y * (1.0 + b.z) - b.z;
  float k = 1.0;
  if (v < 0.0) { k = 1.0 - smoothstep(0.0, b.z, -v); v = -v; }
  vec2 q = vec2(mix(uv.x, 1.0 - uv.x, a.z) + b.x, v);
  vec4 t = ${quilt ? "textureLod(map, quilt(q), quiltLod(q, uTexel))" : "texture(map, q)"};
  if (t.a <= 0.001) return vec4(0.0);
  vec3 rgb = t.rgb / t.a;
  float lum = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 drawn = mix(mix(PAPER_D, PAPER, smoothstep(0.7, 0.84, lum)), INK, 1.0 - smoothstep(0.36, 0.62, lum));
  drawn = mix(drawn, PAPER, a.w);
  if (b.y > 0.0) k *= smoothstep(0.0, b.y, v);
  return vec4(mix(drawn, rgb, a.y), 1.0) * t.a * a.x * k;
}`;

const smooth = (a, b, x) => { const t = span(x, a, b); return t * t * (3 - 2 * t); };

// The fragment. uFull: 1 the full seam, 0 the designed fallback. uHz: the cloud sea's top on screen (the astronaut's
// horizon), from the top, 0..1. LIT, WARM, SHADE, DEEP: the valley's cumulus lit, in half-light, in shade and at its
// darkest; HAZE: the ground and sky seen through the first of the cloud; CREAM_D: cream with 5% ink. gnoise: gradient
// noise, about -0.7 … 0.7; fbm: about 0 … 1; brush: short strokes laid on at a slant, gone where a pixel would span
// them; cloud(): how much a colour is cloud (pale and unsaturated); mottle(): the whiteout's cream, only computed
// where it shows. In seam(): cy is 0 at the top of the screen; P the whiteout's field in CSS px (y up).
// The push (p < 0.2): px is the pixel in CSS px (y down), sp where it comes from (uPush: the point, the zoom − 1 there
// and how much faster at the top: Z = 1 + k(1 + top·(point − y)/height), so the vertical stays monotonic), f that in the
// sky plane's frame uv (uZ0Xf: frame uv → CSS px, xy + f·zw). The composite and the plane are both read there; where
// they agree (the sky plane is what shows) the plane's own texture is used. cut: whether any pixel is cut this frame
// (the same for every pixel, so the brush, the coarse read b and its cloud cb cost nothing before it). cl: cloud,
// above the ridge (only looked up where there is cloud near it); fl: how far it is cut into the four values (with p,
// and where a texel spans more than ~2 px: uTx is CSS px per texel before the push); dr: the dry brush, on the
// painting (bq); D: 1.5 texels in device px, the most the brush may drag the silhouette (by its gradient); v: the
// value, lifted by a quarter of what the pixel lacks of cloud; w and m / fwidth: cut to about a pixel (w soft only
// while the cut comes in, crisp from fl 0.8, so a broad shadow near a threshold is a shape, not a blur). h: 1 in the
// top third, where the cream comes first.
// The change of hands: lw is half of 1.2 CSS px in device px; the cloud drawn in ink (rows of tops), then falling
// away from the top (g against T): to just above the sea (uHz), then, the last bank down, past it.
export default {
  id: "white",
  from: "valley",
  to: "astronaut",
  uniforms: {
    uFull: { value: 1 }, uHz: { value: 0.75 }, uZ0: { value: null, type: "sampler2D" }, uZ0Xf: { value: [0, 0, 1, 1] },
    uPush: { value: [0, 0, 0, 0] }, uTx: { value: 1 },
  },
  fragment: /* glsl */ `
const vec2 RIDGE[10] = vec2[10](vec2(0.0, 0.6), vec2(0.5, 0.6), vec2(0.62, 0.53), vec2(0.7, 0.5), vec2(0.75, 0.46),
  vec2(0.79, 0.43), vec2(0.84, 0.48), vec2(0.9, 0.45), vec2(0.93, 0.42), vec2(1.01, 0.39));
const vec3 LIT = vec3(0.996, 0.996, 0.957);
const vec3 WARM = vec3(0.953, 0.906, 0.804);
const vec3 SHADE = vec3(0.804, 0.922, 0.941);
const vec3 DEEP = vec3(0.663, 0.761, 0.800);
const vec3 HAZE = vec3(0.900, 0.945, 0.945);
const vec3 CREAM = vec3(0.965, 0.918, 0.827);
const vec3 INK = vec3(0.180, 0.227, 0.271);
const vec3 CREAM_D = vec3(0.926, 0.883, 0.799);
const vec3 CREAM_L = vec3(0.979, 0.937, 0.853);

vec2 grad(vec2 i) {
  vec2 h = vec2(dot(i, vec2(127.1, 311.7)), dot(i, vec2(269.5, 183.3)));
  return -1.0 + 2.0 * fract(sin(h) * 43758.5453);
}
float gnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(dot(grad(i), f), dot(grad(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
             mix(dot(grad(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), dot(grad(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x), u.y);
}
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
float brush(vec2 q, float aa) {
  vec2 s = mat2(0.87, 0.5, -0.5, 0.87) * q;
  float b = gnoise(s * vec2(5.0, 17.0)) + 0.6 * gnoise(s * vec2(11.0, 37.0) + 3.3);
  return clamp(1.6 * b, -1.0, 1.0) * (1.0 - smoothstep(0.006, 0.02, aa));
}

float cloud(vec3 c) {
  float mx = max(c.r, max(c.g, c.b));
  return smoothstep(0.3, 0.12, (mx - min(c.r, min(c.g, c.b))) / max(mx, 1e-3)) * smoothstep(0.5, 0.68, dot(c, vec3(0.2126, 0.7152, 0.0722)));
}
vec3 mottle(vec2 P) {
  return CREAM * (1.0 + 0.025 * (fbm(P / vec2(384.0, 240.0) + vec2(0.4, 0.0), 3.0) - 0.5));
}

vec4 seam(vec2 uv) {
  float p = uS * 0.85;
  float cy = 1.0 - uv.y;
  vec2 P = (uv - 0.5) * uRes / uPr;
  P.y += 240.0 * (1.6 * p + 1.4 * smoothstep(0.72, 0.85, p));

  if (uFull < 0.5) {
    vec3 o = mix(texture(tFrom, uv).rgb, mottle(P), smoothstep(0.0, ${CUMULUS.toFixed(2)}, p));
    return vec4(mix(o, texture(tTo, uv).rgb, smoothstep(${CROSS[0]}, ${CROSS[1]}, p)), 1.0);
  }

  if (p < ${CUMULUS.toFixed(2)}) {
    vec2 px = vec2(uv.x, cy) * uRes;
    float Z = 1.0 + uPush.z * (1.0 + uPush.w * (uPush.y - px.y) / uRes.y);
    vec2 sp = uPush.xy + (px - uPush.xy) / Z;
    vec2 f = (sp - uZ0Xf.xy) / uZ0Xf.zw, q = vec2(f.x, 1.0 - f.y);
    vec3 o = texture(tFrom, vec2(sp.x, uRes.y - sp.y) / uRes).rgb, z = texture(uZ0, q).rgb, e = abs(o - z);
    o = mix(o, z, smoothstep(0.1, 0.04, max(e.r, max(e.g, e.b))));
    bool cut = p > 0.0 && (p > 0.04 || uTx * (1.0 + uPush.z * (1.0 + uPush.w * uPush.y / uRes.y)) > 1.8);
    vec3 b = o;
    float cl = cloud(o), cb = cl;
    if (cut) { b = textureLod(uZ0, q, 1.0).rgb; cb = cloud(b); }
    if (max(cl, cb) > 0.0 && f.y > 0.38) {
      float r = 0.6;
      for (int i = 0; i < 9; i++) if (f.x >= RIDGE[i].x && f.x < RIDGE[i + 1].x)
        r = mix(RIDGE[i].y, RIDGE[i + 1].y, (f.x - RIDGE[i].x) / (RIDGE[i + 1].x - RIDGE[i].x));
      r = smoothstep(r + 0.008, r - 0.008, f.y);
      cl *= r; cb *= r;
    }
    vec3 g = o;
    if (cut) {
      vec2 bq = f * vec2(uZ0Xf.z / uZ0Xf.w, 1.0) * 24.0;
      float dr = brush(bq, 0.75 * max(fwidth(bq.x), fwidth(bq.y)) + 1e-4);
      float fl = max(smoothstep(0.04, 0.15, p), smoothstep(1.8, 3.2, uTx * Z)) * smoothstep(0.0, 0.03, p);
      float D = max(3.0, 1.5 * uTx * Z * uPr);
      float v = dot(b, vec3(0.2126, 0.7152, 0.0722)) + 0.25 * (1.0 - cb);
      v += 0.04 * smoothstep(0.78, 0.84, v) * dr * fl;
      float m = cb - 0.5 + min(0.3, D * fwidth(cb)) * dr;
      cl = mix(cl, smoothstep(-1.0, 1.0, m / (0.6 * fwidth(m) + 0.01)), fl);
      float w = mix(0.06, 0.6 * fwidth(v) + 0.001, smoothstep(0.0, 0.8, fl));
      g = mix(DEEP, SHADE, smoothstep(0.76 - w, 0.76 + w, v));
      g = mix(g, WARM, smoothstep(0.85 - w, 0.85 + w, v));
      g = mix(o, mix(g, LIT, smoothstep(0.93 - w, 0.93 + w, v)), 0.85 * fl);
    }
    float h = 1.0 - smoothstep(0.3, 0.55, cy);
    o = mix(mix(mix(o, HAZE, 0.9 * smoothstep(0.0, 0.13, p)), g, cl), CREAM, smoothstep(0.13 - 0.01 * h, 0.2 - 0.035 * h, p));
    if (p > 0.16) o = mix(o, mottle(P), smoothstep(0.16, ${CUMULUS.toFixed(2)}, p));
    return vec4(o, 1.0);
  }
  vec3 c = mottle(P);
  if (p < 0.71) return vec4(c, 1.0);

  float lw = 0.6 * uPr;
  float ink = smoothstep(0.71, 0.745, p);
  float f2 = fbm(P / vec2(384.0, 700.0) + vec2(0.4, 0.0), 3.0);
  float bl = abs(gnoise(P / vec2(120.0, 480.0) + vec2(5.0, 0.0)));
  float fl = P.y / 140.0 + 0.9 * (f2 - 0.5) - 0.7 * bl * (1.7 - 1.1 * bl);
  float dl = abs(fract(fl + 0.5) - 0.5) / max(fwidth(fl), 1e-4);
  float band = mod(floor(fl), 3.0);
  vec3 tone = band < 0.5 ? CREAM_D : (band < 1.5 ? c : CREAM_L);
  c = mix(c, tone, ink);
  c = mix(c, INK, ink * (1.0 - smoothstep(lw - 0.5, lw + 0.5, dl)));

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
      const q = typeof leg?.quiltUniforms === "function" ? leg : null;
      this.quilt ??= q ? q.quiltUniforms(ctx.THREE) : {};
      this.banks = ctx.instances({ count: this.plan.k.length + 1, map, order: 1, fragment: BANK(q ? q.QUILT_GLSL : ""), uniforms: this.quilt });
    } catch {
      this.banks = null;                                   // the designed fallback
    }
    this.uniforms.uFull.value = this.banks ? 1 : 0;
  },

  update(ctx, s, info) {
    const p = s * SPAN, a = span(p, 0, CUMULUS), m = this.rate ?? 0.275;
    const alt = (info.params.valley.altitude = 0.5 + 0.5 * (m * a * (1 - a) ** 2 + a * a * (3 - 2 * a)));
    const tilt = (info.params.valley.tilt = ease.trim(a));
    if (p < CUMULUS + 0.005) this.push(ctx, a, alt, tilt);
    info.params.astronaut.emerge = span(p, ...(this.banks ? EMERGE : CROSS));
    if (!this.banks) return;
    // the cloud sea's rest, and its top (the horizon) on screen
    const R = ctx.layout("astronaut").rest(2), d = ctx.data("astronaut");
    const box = d.planes.find((q) => q.z === 2).box, hz = d.anchors?.horizon ?? 0.68;
    this.uniforms.uHz.value = (R.y + (R.h * (hz - box[1])) / box[3]) / ctx.h;
    this.place(ctx, p, R);
  },

  // the push: where the valley's sky plane is drawn this frame (the pose the valley's update makes from these
  // params), or the composite where the plane can't be had; the point, the zoom and how much faster at the top
  push(ctx, a, alt, tilt) {
    const U = this.uniforms, X = U.uZ0Xf.value, Q = U.uPush.value;
    const z0 = ctx.leg?.("valley")?.planes?.[0], R = z0?.rest, tex = R && z0.texture;
    if (tex) {
      const P = pose(1, alt, tilt)[0], s = P.s ?? 1, Px = R.x + TILT_PIVOT[0] * R.w, Py = R.y + TILT_PIVOT[1] * R.h;
      X[0] = Px + P.dx * R.w + s * (R.x - Px); X[1] = Py + P.dy * R.h + s * (R.y - Py); X[2] = s * R.w; X[3] = s * R.h;
      U.uTx.value = X[2] / (tex.image?.width || 1280);
    } else {
      X[0] = X[1] = 0; X[2] = ctx.w; X[3] = ctx.h;
      U.uTx.value = 1 / ctx.dpr;
    }
    U.uZ0.value = tex || ctx.rt.from.texture;
    Q[0] = X[0] + CLOUD[0] * X[2]; Q[1] = X[1] + (CLOUD[1] - 0.06 * a) * X[3]; Q[2] = PUSH * ease.trim(a); Q[3] = TOP;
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

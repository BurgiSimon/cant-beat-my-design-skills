// Wend — the astronaut leg (#clearline, and #climb's last stretch): above the weather, drawn in ink.
//   z0 the teal sky and z1 the ringed planet are at infinity: they never move, here or in any seam.
//   z2 the cloud sea scrolls right to left by texture (quilted past its edges: below). The far band under the horizon
//      (the hazy strata) goes slower than the clouds in front, 0.3× at the horizon to 1× a quarter of the way down:
//      perspective inside the one plane, kept to the rows where the painting has no big puffs to bend.
//   the type CLEARLINE (after z1) is a distant range on the horizon: it drifts at 0.05× the nearest clouds.
//   z3 the Lookout on his rock.
//
// The cruise (p is #clearline's progress; #climb shows p 0):
//   p 0    → 0.38  under way, slowing into the stop. The near clouds travel 0.36 frame widths. The Lookout rises out
//                  of the haze on the horizon (about mid-frame) and the cloud sea carries him in: he moves across the
//                  screen exactly as fast as the clouds round his rock, while he grows (0.25 → 1) about the horizon
//                  under him, so his rock comes down the cloud sea's perspective as he nears.
//   p 0.38 → 0.60  the stop: twenty minutes at the Lookout. The frame is exactly as painted.
//   p 0.60 → 0.85  under way again; he comes nearer than the nearest clouds (to 1.35×) and passes out to the left, as
//                  much faster than they go as he is nearer (his scale: the parallax of something at 1/1.35 of their
//                  distance). He is gone by about p 0.85.
//   p 0.85 → 1     the cruise alone, easing to a hold at p 1, where the obscura takes the picture.
// Every speed here is a multiple of the cruise's own: when the clouds slow into the stop, so does he.
//
// Why the far band is a flow and not a shear: shifting each row of one painted plane by its own speed shears the
// painted puffs a little more with every frame width travelled (tried: at a tenth of a frame width they already lean).
// Instead two copies of the plane take turns (a flow map along the rows): the near rows of both always sit exactly at
// the cruise offset, and the far rows lag behind it by at most half a period, then hand over to the other copy while
// their own weight is zero. No copy is ever sheared by more than half a period's lag, spread over the hazy strata; the
// hand-over shows as a soft doubling of those faint lines, nowhere else. Wherever the cruise is a whole number of
// periods (p 0, the stop, p 1) one copy alone is drawn, rigid, so the stop is the painting.
// (Over the whole band the flow would double the ink outlines of the big near puffs; so the near rows stay rigid.)
//
// Past the painting's edges (the cruise shows up to 0.36 frame widths beyond its left at p 0, beyond its right at
// p 1) the sea is not mirrored: a mirror prints a symmetric cloud mound on its axis, mid-screen, at both hand-offs.
// It is a quilt: a cylinder of the painting's own columns, from a seam c(v) to c(v) + QUILT.period, round and round.
// The seam is a min-cut (image quilting) found offline through the band where the painting's two edges agree, so the
// join runs through flat fills and along shared outlines and never shows as a cut. Between the seam and its copy the
// painting is exact; beyond them (its outer 3–7% on the left and 0–4% on the right, which a 16:10 screen mostly crops
// and a 16:9 one shows at its edges) is the quilt's own continuation of it. One texture tap, the same in lite. The
// white seam's last bank can sample through the same quilt (QUILT_GLSL, quiltUniforms) to land on the same sea.
//
// params (set by the white seam while it plays, astronaut being its "to" leg): emerge 0..1. 0: inside the cloud sea
//   (z2, z3 and the type hidden; z0 and z1 at rest). As it rises to 1 the cloud sea fades in and sinks into place from
//   above (a scale about the foot of the frame, 1.24 → 1), and CLEARLINE rises from behind it. 1 is the rest.
//
// The paperwork (js/clearline.js) and the word: on a short screen in landscape (a phone on its side, at most 460 px)
// there is neither clear sky above CLEARLINE nor cloud sea below it to lay the two cloud slips in, so they go over
// it, and the word steps back (to a fifth) while either is up. This module and that one read the same rule and the
// same beats, below.
//
// The leg object is also the stage's definition (its `planes` and `extras` are read again whenever the leg is rebuilt:
// after an eviction, on the loop's next lap, after a lost context), so build() keeps what it makes in `this.z`.
import { ease, clamp, smoothstep, span } from "../core.js";

const HAZE = "#B8D2CD";       // the air at the horizon
const PERIOD = 0.06;           // the flow's period, frame widths (a whole number of them in AHEAD and AFTER)
const AHEAD = 0.36;            // the near clouds' travel from p 0 to the stop (six periods)
const AFTER = 0.36;            // … and from the stop to p 1 (six periods)
const APPEAR = 0.06;           // p at which he shows on the horizon (later where the screen is narrow; see layout)
const S0 = 0.25;               // his scale on the horizon
const PASS = 1.35;             // his largest scale as he passes
const GROW = 0.1;              // the near clouds' travel after the stop over which he comes up to PASS
const REF = 0.84;              // frame v of the row that carries him at rest: his rock's lower half
const N = 48;                  // steps in the tables below

// the cloud slips' beats in #clearline's p: the crew line is up from the start and out by 0.37; On board comes in at
// the stop where it lies along the foot, else at the pass (in 0.62–0.66), and is out by 0.89
export const SLIPS = { lineOut: [0.33, 0.37], boardIn: { foot: 0.41, sky: 0.62 }, fadeIn: 0.04, boardOut: [0.85, 0.89] };
// a short screen in landscape (CSS px; a phone on its side): the slips are laid over the word
export const crowded = (w, h) => w > 0.8 * h && h <= 460;
// a squarish window crops the landscape frame hard and would leave him off the left of the screen: his rock (at rest,
// rect R) is brought in by this many px, to 2% of the width w. Anywhere else it is 0 and he is exactly as painted
export const nudge = (R, w) => Math.max(0, 0.02 * w - R.x);

// position 0..1 through [a, b], whose speed ramps up over rin and down over rout (smoothstep ramps): a cruise that
// leaves one hold and arrives at the next with no jolt
export function glide(p, a, b, rin, rout) {
  if (p <= a) return 0;
  if (p >= b) return 1;
  const ramp = (t) => t * t * t - (t * t * t * t) / 2;        // ∫ smoothstep over [0, t], in units of the ramp
  const total = b - a - rin / 2 - rout / 2;
  let d;
  if (p < a + rin) d = rin * ramp((p - a) / rin);
  else if (p <= b - rout) d = rin / 2 + (p - a - rin);
  else d = total - rout * ramp((b - p) / rout);
  return d / total;
}

// the nearest clouds' offset (frame widths, positive = moved left), 0 at the stop. #climb's white seam reads cruise(0)
// so its last cloud bank lands where this one is
export function cruise(p) {
  return -AHEAD * (1 - glide(p, 0, 0.38, 0.07, 0.2)) + AFTER * glide(p, 0.6, 1, 0.12, 0.16);
}

// his scale on the way in, by the share of the approach still to fly (1 on the horizon, 0 at the stop): slow to grow
// while he is far, as things in perspective are
const scaleIn = (left) => S0 + (1 - S0) * Math.pow(1 - left, 1.3);
// … and on the way out, by the near clouds' travel since the stop; G is its integral (his own travel, below)
const scaleOut = (c) => 1 + (PASS - 1) * smoothstep(0, GROW, c);
function travelOut(c) {
  const t = Math.min(c, GROW) / GROW;
  return c + (PASS - 1) * (c < GROW ? GROW * (t * t * t - (t * t * t * t) / 2) : GROW / 2 + (c - GROW));
}

// the quilt (see the head of this file), for the 2048 × 461 painting: the period, and the seam's column in each row
// (top first) as its first value and then one step per row, "0".."4" for −2..+2 px
const QUILT = {
  period: 1908 / 2048,
  first: 54,
  steps:
    "22222222222222222222222241442434421423023212412231222222231331200000032444444114232322131223" +
    "22222001302000044424323322444444423122202222222222212223222122222244444444232330022222222234" +
    "24430002244210234344444442244222222322212444344340243334310023033321233233222220000012200222" +
    "22002142122000022020122222244444444444300220000122231000030020022233222222200000000000000001" +
    "24444322222223231212122024001212222112210110001012221233242222232222222222222220001222222223",
};
// q: the sea's texture uv (y up), anywhere along the row → where in the painting to sample it. uSeam is the seam by
// texture v (bottom first), in 255ths of uQuilt.y; sample with textureGrad and q's own derivatives (the jump at the
// seam would otherwise pick the smallest mip along it)
export const QUILT_GLSL = /* glsl */ `
uniform sampler2D uSeam;
uniform vec2 uQuilt;     // the period, the seam's scale (texture widths)
float seamAt(float v) { return texture(uSeam, vec2(v, 0.5)).r * uQuilt.y; }
vec2 quilt(vec2 q, float c) { return vec2(c + mod(q.x - c, uQuilt.x), q.y); }
vec2 quilt(vec2 q) { return quilt(q, seamAt(q.y)); }`;
// its uniforms: a 461 × 1 texture of the seam (made once per call; dispose of it with the material that uses it)
export function quiltUniforms(THREE) {
  const n = QUILT.steps.length + 1, d = new Uint8Array(n);
  let c = QUILT.first;
  for (let r = 0; r < n; r++) {
    if (r) c += QUILT.steps.charCodeAt(r - 1) - 50;
    d[n - 1 - r] = c;                                     // texture v runs bottom up
  }
  const t = new THREE.DataTexture(d, n, 1, THREE.RedFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.unpackAlignment = 1;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return { uSeam: { value: t }, uQuilt: { value: new THREE.Vector2(QUILT.period, 255 / 2048) } };
}

// the cloud sea's hook: two copies along the rows (see the head of this file), each through the quilt; in lite one,
// rigid. uv is the plane's texture uv (y up), f the frame uv (y down). The texture is premultiplied; the hook returns
// straight colour.
const FLOW = /* glsl */ `
uniform float uCruise;   // the near rows' offset, frame widths
uniform float uPeriod;
uniform float uDir;      // 1, or -1 where the layout mirrors the plane (so the clouds still pass right to left)
uniform float uHz;       // the horizon, frame v
uniform float uFlow;     // 1: the far band flows; 0 (lite): one rigid copy
${QUILT_GLSL}
vec4 shade(vec4 c, vec2 uv, vec2 f) {
  vec2 gx = dFdx(uv), gy = dFdy(uv);
  float s = seamAt(uv.y);
  vec4 t;
  if (uFlow < 0.5) {
    t = textureGrad(map, quilt(vec2(uv.x + uDir * uCruise, uv.y), s), gx, gy);
  } else {
    float k = mix(0.3, 1.0, smoothstep(0.0, 0.25, (f.y - uHz) / (1.0 - uHz)));
    float ph = uCruise / uPeriod + 0.5;
    float fa = fract(ph), fb = fract(ph + 0.5);
    float wa = 1.0 - abs(2.0 * fa - 1.0);
    vec2 qa = vec2(uv.x + uDir * (uCruise + (k - 1.0) * (fa - 0.5) * uPeriod), uv.y);
    vec2 qb = vec2(uv.x + uDir * (uCruise + (k - 1.0) * (fb - 0.5) * uPeriod), uv.y);
    t = textureGrad(map, quilt(qa, s), gx, gy) * wa + textureGrad(map, quilt(qb, s), gx, gy) * (1.0 - wa);
  }
  return vec4(t.a > 0.0 ? t.rgb / t.a : vec3(0.0), t.a);
}`;

export default {
  id: "astronaut",
  planes: [0, 1, 3],                                     // z2 comes from its extra (drawn through the quilt)
  extras: [{ file: "planes/astronaut-z2-{tier}.webp", wrap: "mirror" }],
  params: { emerge: 1 },
  lite: false,

  build(ctx) {
    const { planes, type } = ctx.buildRest("astronaut");
    this.z = planes;                                       // never this.planes: that is the stage's list of layers
    this.type = type;
    const A = ctx.data("astronaut").anchors || {};
    this.hz = A.horizon ?? 0.6798;
    this.anchorU = A.lookout?.[0] ?? 0.2114;
    const sea = (this.sea = ctx.plane("astronaut", 2, { wrap: "mirror" }));
    // lite: one copy, rigid (the far band keeps the near rows' speed); both go through the quilt
    this.flow = !ctx.lite;
    this.u = {
      uCruise: { value: 0 }, uPeriod: { value: PERIOD }, uDir: { value: 1 }, uHz: { value: this.hz },
      uFlow: { value: this.flow ? 1 : 0 }, ...quiltUniforms(ctx.THREE),
    };
    sea.hook = { glsl: FLOW, uniforms: this.u };
    sea.pivot = [0.5, 1];                                  // emerging: it sinks into place about the foot of the frame
    this.lay = null;
    this.typeY = 0; this.typeK = 0; this.typeMax = Infinity; this.crowded = false;
  },

  // per layout: where the horizon is under him, the row that carries him, how far the clouds carry him in (a table by
  // the share of the approach left), where he shows on the horizon, and how far the pass takes him before he's gone
  layout(ctx) {
    const L = ctx.layout("astronaut"), z3 = this.z[3], sea = this.sea;
    this.u.uDir.value = L.rest(2).flip ? -1 : 1;
    const t = this.type, v = L.type?.view;
    // the landscape word is placed across the viewport, then lowered onto the frame's horizon
    this.typeY = t && !L.portrait && v ? L.origin[1] + (L.type.baseline ?? 0.69) * L.fh - v.baseline * ctx.h : 0;
    // its drift is 0.05× the near clouds' travel, in px, kept to half the word's margin (a phone's is narrow)
    this.typeK = 0.05 * (sea.rest?.w || L.fw);
    this.typeMax = v ? 0.5 * Math.min(v.x0, 1 - v.x1) * ctx.w : Infinity;
    this.crowded = crowded(ctx.w, ctx.h);
    this.lay = null;
    if (!z3?.rest || !sea.rest) return;
    const R = z3.rest, B = z3.box, S = sea.rest, SB = sea.box, W = S.w, dx = nudge(R, ctx.w);
    const hzY = S.y + ((this.hz - SB[1]) / SB[3]) * S.h;              // the horizon on screen
    const ax = R.x + ((this.anchorU - B[0]) / B[2]) * R.w;              // his anchor, at rest (before the nudge)
    const refY = R.y + ((REF - B[1]) / B[3]) * R.h;                     // the row that carries him, at rest
    z3.pivot = [B[0] + ((ax - R.x) / R.w) * B[2], B[1] + ((hzY - R.y) / R.h) * B[3]];
    // the cloud sea's speed (the hook's curve) at the row under his rock when he is at scale s
    const k = (s) => {
      if (!this.flow) return 1;
      const fv = SB[1] + ((hzY + s * (refY - hzY) - S.y) / S.h) * SB[3];
      return 0.3 + 0.7 * smoothstep(0, 0.25, (fv - this.hz) / (1 - this.hz));
    };
    // F[j]: how far right of his rest the clouds hold him when the share j/N of the approach is left (frame widths)
    const table = (ca) => {
      const F = new Float64Array(N + 1);
      for (let j = 1; j <= N; j++) F[j] = F[j - 1] + 0.5 * (k(scaleIn((j - 1) / N)) + k(scaleIn(j / N))) * (-ca / N);
      return F;
    };
    // he shows on the horizon at APPEAR, unless the clouds would hold him off the right of a narrow screen then
    const xmax = 0.86 * ctx.w;
    let ca = cruise(APPEAR), F = table(ca);
    for (let i = 0; i < 3 && ax + dx + W * F[N] > xmax; i++) { ca *= (xmax - ax - dx) / (W * F[N]); F = table(ca); }
    // the pass: the near clouds' travel after which his box is 8 px past the left of the screen
    let gone = Infinity;
    for (let i = 1; i <= 96; i++) {
      const c = (AFTER * i) / 96;
      if (dx + ax + scaleOut(c) * (R.x + R.w - ax) - W * travelOut(c) < -8) { gone = c; break; }
    }
    this.lay = { W, ca, F, gone, dx };
  },

  // the Lookout at the near clouds' offset c: { s, x (px from rest), alpha, haze }, or null where he isn't on screen
  lookout(c) {
    const L = this.lay;
    if (!L) return null;
    if (c <= 0) {
      const left = c / L.ca;
      if (left > 1) return null;                           // still beyond the horizon
      const f = left * N, j = Math.min(N - 1, Math.floor(f));
      const s = scaleIn(left);
      return {
        s, x: L.dx + L.W * (L.F[j] + (L.F[j + 1] - L.F[j]) * (f - j)),
        alpha: smoothstep(0, 0.12, 1 - left),
        haze: 0.55 * Math.pow(clamp((1 - s) / (1 - S0)), 1.3),
      };
    }
    if (c >= L.gone) return null;                          // passed
    return { s: scaleOut(c), x: L.dx - L.W * travelOut(c), alpha: 1, haze: 0 };
  },

  update(ctx, p, info) {
    const at = info.sec === "clearline" ? p : 0;           // #climb holds the start of the cruise
    const e = clamp(this.params.emerge ?? 1);
    const U = cruise(at);
    this.u.uCruise.value = U;

    // the cloud sea: emerging, it fades in and sinks into place from above
    const sink = 1 - ease.buoy(e);
    this.sea.set({ alpha: smoothstep(0, 0.45, e), s: 1 + 0.24 * sink });

    // CLEARLINE: a distant range, drifting at 0.05×; it rises from behind the cloud sea as we come out of it
    // (on a crowded screen it steps back under the cloud slips while they are up: see SLIPS)
    const drift = clamp(-this.typeK * U, -this.typeMax, this.typeMax);
    const under = !this.crowded ? 0 : Math.max(1 - span(at, ...SLIPS.lineOut),
      span(at, SLIPS.boardIn.sky, SLIPS.boardIn.sky + SLIPS.fadeIn) * (1 - span(at, ...SLIPS.boardOut)));
    this.type?.set({
      x: drift, y: this.typeY || 0, dy: 0.05 * sink,
      alpha: (this.type.block.alpha ?? 1) * smoothstep(0.35, 1, e) * (1 - 0.8 * under),
    });

    // the Lookout
    const z3 = this.z[3], lk = e < 1 ? null : this.lookout(U);
    if (!z3) return;
    if (!lk) { z3.set({ visible: false }); return; }
    z3.set({ s: lk.s, x: lk.x, alpha: lk.alpha, haze: lk.haze > 0.001 ? [HAZE, lk.haze] : null });
  },

  dispose() { this.u?.uSeam.value.dispose(); },
};

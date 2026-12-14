// Wend: the skein (rome → fuji, s over the Snow Coast's p 0–0.18). Twenty-seven cranes (fifteen on phones and in
// lite) fly in from the right in a long, shallow V, its point leading left, and the Snow Coast comes in behind them.
//
// The cranes are the print's own (the sprites cut from the painting), drawn over both paintings in the seam's
// overlay; they beat as they travel, one page of their flipbook per distance flown, so they hold a pose when the
// scroll stops. They fly at one steady speed: nothing of them is on screen at s 0, and the last tail is gone at s 1.
//
// The wipe: Rome's open country stays left of the edge, the Snow Coast (at its strip's start, the print at rest) is
// right of it.
//   full (uFull 1): the tide. The edge follows the V's trailing arms, a chevron, so the print comes in behind the
//   birds as if they drew it; past the arms' ends the edge turns steep and runs back to the screen's edges. A 4%
//   soft edge, with a 6 px crest of snow riding the front of it.
//   designed fallback (uFull 0): the same cranes over a straight, soft diagonal edge through the middle of the V.
// Everything is a function of s and the screen size: backwards plays it backwards, exactly.
import { clamp, hash } from "../core.js";
import { ATLAS, CRANE, skein, pageOf, putCrane } from "../snowcoast-cranes.js";

// past the arms' ends the edge runs back this many px per px off the point's line
const STEEP = 0.45;
// the fallback's diagonal: px right per px up
const SLOPE = 0.28;

// the tide's edge: how far right of the V's point it lies, d px off the point's line (lx, ly: how far the arms
// reach back and out). The arms' line, then the steep run, joined by a soft minimum so the edge bends round the
// end of each arm instead of breaking. The shader computes the same.
function edgeAt(d, lx, ly) {
  const a = d * (lx / ly), b = lx + (d - ly) * STEEP, r = 0.35 * lx;
  const h = clamp(0.5 + (0.5 * (b - a)) / r);
  return b + (a - b) * h - r * h * (1 - h);
}

export default {
  id: "skein",
  from: "rome",
  to: "fuji",
  uniforms: {
    uFull: { value: 1 },
    uPoint: { value: [0, 0] },     // the V's point (CSS px, y down)
    uArm: { value: [1, 1] },       // the arms: px back per px off the point's line, and how far off it they reach
    uSoft: { value: 24 },          // half the soft edge (px)
  },
  fragment: /* glsl */ `
uniform float uFull;
uniform vec2 uPoint;
uniform vec2 uArm;
uniform float uSoft;
const vec3 SNOW = vec3(0.945, 0.929, 0.878);   // #F1EDE0
const float STEEP = ${STEEP.toFixed(3)};
const float SLOPE = ${SLOPE.toFixed(3)};

float edgeAt(float d) {
  float a = d * uArm.x;
  float b = uArm.y * uArm.x + (d - uArm.y) * STEEP;
  float r = 0.35 * uArm.y * uArm.x;
  float h = clamp(0.5 + 0.5 * (b - a) / r, 0.0, 1.0);
  return mix(b, a, h) - r * h * (1.0 - h);
}

vec4 seam(vec2 uv) {
  vec2 px = vec2(uv.x, 1.0 - uv.y) * uRes;
  vec4 from = texture(tFrom, uv), to = texture(tTo, uv);
  if (uFull < 0.5) {
    float xe = uPoint.x + 0.45 * uArm.x * uArm.y + SLOPE * (uPoint.y - px.y);
    return mix(from, to, smoothstep(-uSoft, uSoft, px.x - xe));
  }
  float d = abs(px.y - uPoint.y);
  // the distance across the edge (not along x), so the soft edge and the crest keep their width on the shallow arms
  float g = (edgeAt(d + 1.0) - edgeAt(max(d - 1.0, 0.0))) / (d + 1.0 - max(d - 1.0, 0.0));
  float n = (px.x - uPoint.x - edgeAt(d)) / sqrt(1.0 + g * g);
  vec4 c = mix(from, to, smoothstep(-uSoft, uSoft, n));
  // the crest: 6 px of snow riding the front of the tide, a little ahead of its middle
  float c0 = -0.45 * uSoft;
  float crest = smoothstep(c0 - 1.0, c0, n) * (1.0 - smoothstep(c0 + 5.0, c0 + 6.0, n));
  return vec4(mix(c.rgb, SNOW, 0.92 * crest), 1.0);
}`,

  async build(ctx) {
    this.n = ctx.lite || ctx.phone ? 15 : 27;
    this.v = skein(this.n);
    this.data = ctx.data("fuji");
    const atlas = await ctx.texture(ATLAS.replace("{tier}", ctx.tier));
    this.cranes = ctx.instances({ count: this.n, map: atlas, order: 1, fragment: CRANE });
    this.layout(ctx);
  },

  layout(ctx) {
    const W = ctx.w, H = ctx.h, port = ctx.portrait;
    const L = ctx.layout("fuji");
    // the V: about 0.7 of the screen wide; on a tall screen longer than the screen is wide, with smaller cranes
    this.k = L.scale * (port ? 0.62 : 1);       // CSS px per L px for a crane of size 1
    this.lx = (port ? 1.1 : 0.72) * W;            // how far the arms reach back to the right
    this.ly = 0.15 * H;                           // and out from the point's line
    this.y0 = (port ? 0.4 : 0.44) * H;
    this.soft = 0.02 * Math.max(W, H);            // half the 4% soft edge
    const dmax = Math.max(this.y0, H - this.y0);
    // nothing on screen at s 0; at s 1 nothing of Rome is left (on either edge) and the last tail is gone
    // (the soft edge and the crest are measured across the edge, so on the shallow arms they reach back along x by
    // √(1 + g²) times their width, g the arms' px back per px out; the point is where they reach furthest)
    this.x0 = W + (this.soft + 2) * Math.hypot(1, this.lx / this.ly) + 2;
    const x1 = -Math.max(
      edgeAt(dmax, this.lx, this.ly) + 2 * this.soft + 8,
      this.lx + 240 * this.k,
      0.45 * this.lx + SLOPE * this.y0 + this.soft,
    );
    this.travel = this.x0 - x1;
    this.uniforms.uArm.value = [this.lx / this.ly, this.ly];
    this.uniforms.uSoft.value = this.soft;
  },

  update(ctx, s, info) {
    if (!this.cranes) return;
    const X = this.x0 - this.travel * s, Y = this.y0;
    this.uniforms.uPoint.value = [X, Y];
    const d = this.data, k = this.k;
    const dist = (this.travel * s) / ctx.layout("fuji").scale;      // L px flown
    for (let j = 0; j < this.n; j++) {
      const c = this.v[j];
      const kk = k * c.k;
      // each crane a touch behind its place on the arm (so the edge runs just ahead of its beak), bobbing with the
      // distance it has flown
      const bx = X + c.r * this.lx + c.lag * 70 * kk + 4;
      const by = Y + c.arm * c.r * this.ly + c.off * 40 * kk + 5 * kk * Math.sin(dist / 260 + hash(j + 0.5) * 6.283);
      putCrane(this.cranes, j, d, pageOf(c.book, c.phase, dist + 37 * j), bx, by, kk);
    }
    this.cranes.commit();
  },
};

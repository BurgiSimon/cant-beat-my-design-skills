// Wend — the arch leg: the Stair at blue hour, painted flat in acrylic. z0 the ultramarine sky and the moon, z1 the
// arch and the cypress (the arch's opening is transparent, so the sky shows through it), z3 the wildflower hillside
// with its painted stair. z2 (a second stair, almost all hidden) is never loaded. THE STAIR is painted after z0.
//
// p 0–0.25 is the groundrush (js/seams/groundrush.js): the hill rushes up from below and settles (js/stair-rush.js).
// While the seam is built it draws the hill and the arch itself, over the sky it turns (param bare = 1); if it is
// not, this leg draws them rising, so even the cross-fade lands a hill.
// p 0.25–0.75, the circle to moor: the arch is the pivot. The sky (z0) slides right inside the arch's opening (4% of
// the frame width, by texture, so its edges never show), THE STAIR half as far, and the hill swings the other way
// about the arch's foot (its foreground 7%). --ease-trim out and back; half the amplitude on a portrait screen.
// The ship's shadow slides up the slope and stops beside the arch: moored. From 0.75 the frame is exactly as painted.
// The moon never moves (it is at infinity): the sky's texture slides under it, and the moon is drawn where it rests.
// THE STAIR comes down by as much as it must to clear the header (js/stair-name.js).
//
// Params (reset every frame; set by the seam):
//   bare  0 | 1   the groundrush draws the hill and the arch in its overlay; this leg draws only the sky and the name
import { span, ease, smoothstep } from "../core.js";
import { MID, FOOT, Z3, hill, slopeAt, depth, ground, orbitAt } from "../stair-rush.js";
import { nameLift } from "../stair-name.js";

const Z0 = { file: "planes/arch-z0-{tier}.webp", wrap: "mirror" };
const SKY = 0.04, NAME = 0.02, FORE = 0.07;              // the circle's shifts, fractions of the frame width
// the shadow: a long, level hull's shadow, from low on the slope up to just left of the arch's left pier (frame u
// 0.778), on the grass under the slope's edge (frame v below it, at the start and at the end)
const SHADOW = { from: 0.36, to: 0.725, under: [0.07, 0.03], r: [0.04, 0.011], soft: 0.3, k: 0.5 };
const shadow = { c: [0, 0], r: SHADOW.r, soft: SHADOW.soft, k: 0 };
// the moon, held where it is painted while the sky's texture scrolls under it: inside a soft ellipse round its rest
// (texture uv, y up) the sky is sampled unscrolled; round where the scroll has carried it, the sky above and below
// it fills in
const MOON = /* glsl */ `
const vec2 MC = vec2(0.2456, 0.794), MR = vec2(0.0115, 0.0235);
vec4 shade(vec4 c, vec2 uv, vec2 f) {
  if (uScroll.x == 0.0) return c;
  vec2 rest = uv - uScroll;
  float gone = 1.0 - smoothstep(0.75, 1.0, length((uv - MC) / MR));
  float pin = 1.0 - smoothstep(0.75, 1.0, length((rest - MC) / MR));
  if (gone + pin <= 0.0) return c;
  vec2 o = vec2(0.0, 2.2 * MR.y);
  c.rgb = mix(c.rgb, 0.5 * (texture(map, uv + o).rgb + texture(map, uv - o).rgb), gone);
  return vec4(mix(c.rgb, texture(map, rest).rgb, pin), c.a);
}`;

export default {
  id: "arch",
  planes: [1],
  extras: [Z0, Z3],
  params: { bare: 0 },
  lite: false,

  build(ctx) {
    this.z0 = ctx.plane("arch", 0, { wrap: "mirror" });
    this.z0.hook = { glsl: MOON, uniforms: {} };
    this.z1 = ctx.plane("arch", 1);
    this.z3 = hill(ctx, 40);
    this.type = ctx.typePlane({ leg: "arch" });
    this.slope = ctx.data("arch").anchors.slope;
  },

  layout(ctx) {
    this.D = depth(ctx.layout("arch"), ctx.data("arch"));
  },

  update(ctx, p) {
    const L = ctx.layout("arch");
    const tg = this.type?.geo;
    if (tg !== this.geo) { this.geo = tg; this.lift = tg ? nameLift(tg.y - tg.cap) : 0; }
    if (p < 0.25) {
      // the groundrush: the ground rises into a sky already at rest
      const g = ground(p / 0.25, this.D || 0), show = !(this.params.bare > 0.5);
      this.z1.pivot = this.z3.pivot = MID;
      this.z1.set({ s: g.s, y: g.y, visible: show });
      this.z3.set({ s: g.s, y: g.y, visible: show });
      this.z0.set({});
      this.type?.set({ y: this.lift });
      return;
    }
    const o = orbitAt(p) * (ctx.portrait ? 0.5 : 1);
    const t = ease.buoy(span(p, 0.27, 0.75));
    const u = SHADOW.from + (SHADOW.to - SHADOW.from) * t;
    shadow.c[0] = u;
    shadow.c[1] = slopeAt(this.slope, u) + SHADOW.under[0] + (SHADOW.under[1] - SHADOW.under[0]) * t;
    shadow.k = SHADOW.k * smoothstep(0.25, 0.31, p);
    this.z0.set({ scroll: [-(SKY * o * L.fw) / L.rest(0).w, 0] });
    this.type?.set({ x: NAME * o * L.fw, y: this.lift });
    this.z1.set({});
    // the hill swings about the arch's foot: a shear that moves its foot not at all and the frame's foot FORE
    this.z3.pivot = FOOT;
    this.z3.set({ shear: -Math.atan((FORE * o * L.fw) / ((1 - FOOT[1]) * L.fh)), shadow });
  },

  dispose() {},
};

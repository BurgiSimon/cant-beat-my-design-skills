// Wend — #stair: the hill's motion, shared by the arch leg (js/legs/arch.js) and the groundrush (js/seams/groundrush.js),
// so the hill the seam lays over the turning sky and the hill the leg draws at rest are one hill, moving one way.
//
// The groundrush (the seam's s, p 0–0.25): the hill starts at scale 2 about its slope's midpoint, below the screen,
// and rushes up; the scale falls fast while it is big (2 → 1.28 by s 0.35), then settles with the site's one
// overshoot, backOut(1.2) over s 0.35–1, which dips 1.5% under 1 and comes back as the mooring line takes the weight.
// The circle to moor (p 0.25–0.75) is a shear of the hill about the arch's foot: the foreground swings, the hilltop
// under the arch stays, so the painted stair never comes away from its arch.
import { clamp, span, ease } from "./core.js";

export const MID = [0.5, 0.564];               // the slope's midpoint (frame uv): the pivot of the rush
export const FOOT = [0.826, 0.392];            // the arch's foot on the crest: the pivot of the circle
// the hill as a tile wider and deeper than its painting (frame uv), so no move ever shows its edges: mirrored in u by
// the texture, mirrored in v below the painting by the hook
const PAINT = [0, 0.329834, 1, 0.670166];
export const BOX3 = [-0.15, PAINT[1], 1.3, PAINT[3] + 0.06];
export const Z3 = { file: "planes/arch-z3-{tier}.webp", wrap: "mirror" };
const MIRROR_V = /* glsl */ `
vec4 shade(vec4 c, vec2 uv, vec2 f) {
  if (uv.y >= 0.0) return c;
  vec4 m = texture(map, vec2(uv.x, -uv.y));
  return vec4(m.rgb / max(m.a, 1e-4), m.a);
}`;

// the hill, as a Plane (a tile of its own painting): in the leg's scene or in the seam's overlay
export function hill(ctx, order) {
  const B = BOX3;
  const pl = ctx.tile(Z3.file, {
    leg: "arch", order, mirror: true, box: B, repeat: [B[2] / PAINT[2], B[3] / PAINT[3]],
    defaults: { scroll: [B[0] - PAINT[0], (PAINT[1] + PAINT[3] - B[1] - B[3]) / PAINT[3]] },
  });
  pl.hook = { glsl: MIRROR_V, uniforms: {} };
  pl.set({});
  return pl;
}

// the slope's height (frame v) at frame u, from the painting's 32 measured points; mirrored past either edge
export function slopeAt(pts, u) {
  u = Math.abs(u);
  if (u > 1) u = 2 - u;
  const n = pts.length - 1;
  const i = clamp(Math.floor(u * n), 0, n - 1), t = u * n - i;
  return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * clamp(t);
}

const settle = ease.backOut(1.2);
export function scaleAt(s) {
  if (s < 0.35) { const x = s / 0.35; return 2 - 0.72 * (x + 0.12 * x * (1 - x)); }
  return 1 + 0.28 * (1 - settle(span(s, 0.35, 1)));
}
// how far up the hill has come: 0 (below the screen) to 1 (its place), fast, then slow
export const riseAt = (s) => 1 - (1 - clamp(s / 0.55)) ** 2;

// px the hill starts below its place: enough that at scale 2 none of the slope, the arch or the cypress is on screen
export function depth(L, data) {
  const [px, py] = L.toScreen(MID[0], MID[1]);
  const pts = data.anchors.slope;
  const z1 = data.planes.find((q) => q.z === 1).box;
  const probe = [];
  for (let u = -0.15; u <= 1.15; u += 0.01) probe.push([u, slopeAt(pts, u)]);
  probe.push([z1[0], z1[1]], [z1[0] + z1[2], z1[1]]);
  let D = 0;
  for (const [u, v] of probe) {
    const x = px + 2 * (u - MID[0]) * L.fw, y = py + 2 * (v - MID[1]) * L.fh;
    if (x > -24 && x < L.w + 24) D = Math.max(D, L.h + 16 - y);
  }
  return D;
}

// the hill at seam progress s: scale about MID and px up from its place
export const ground = (s, D) => ({ s: scaleAt(s), y: D * (1 - riseAt(s)) });

// the circle to moor: 0 → 1 → 0 over p 0.25–0.75 (--ease-trim out and back)
export const orbitAt = (p) => (p < 0.5 ? ease.trim(span(p, 0.25, 0.5)) : ease.trim(1 - span(p, 0.5, 0.75)));

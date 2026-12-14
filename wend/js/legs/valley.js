// Wend — the valley leg (#departure): Meander at 07:10.
//   rest        the painting as painted; WEND (a type plane after z0) stands in the valley; the ship's shadow on the floor
//   p 0 → 0.3   casting off: every plane pans left by its nearness (trim)
//   p 0.3 → 1   the lift, altitude 0 → 0.5: every plane drops by its depth (buoy); the shadow shrinks and softens
//   params      (the white seam, with role "from") altitude 0.5 → 1 sinks the valley out at the bottom; tilt 0 → 1 tips
//               the sky (z0 × 1.25 about (0.58, 0.28))
//   the post    8 s after the board lifts, a contrail draws itself high across the sky in 6 s, climbing gently to
//               the right and passing behind the cumulus: a thin tip, widening and softening as it ages. It spreads
//               and fades with the scroll (gone by p 0.6). One shot; it starts again after a loop. departure.js keeps
//               its clock and wakes the stage only while someone can see it draw (a wake from inside update would
//               double the frame loop's ticks).
//   the darns   eleven see-through pixels in the pines (z2) that the foliage hides at rest, patched while it moves.
import { ease, span, clamp } from "../core.js";
import { POST, postHead } from "../departure-post.js";

const HAZE = "#D8F1F4";
// WEND's haze at rest: the same as assets/layouts/valley.json (land.type.haze), so a pose at altitude 0 is the rest
export const HAZE0 = 0.05;
// casting off: each plane's pan at castoff 1 (frame widths; negative is left)
export const PAN = { 0: -0.004, 1: -0.015, 2: -0.03, 3: -0.06, type: -0.01 };
// the lift: each plane's drop at altitude 0.5 and at altitude 1 (frame heights; z0 keeps 0.01 of its 0.07 headroom)
export const DROP = { 0: [0.04, 0.06], 1: [0.14, 0.6], 2: [0.3, 0.55], 3: [0.6, 1], type: [0.12, 0.72] };
export const TILT_PIVOT = [0.58, 0.28];

// linear to altitude 0.5, then on to its altitude-1 drop with no kink
const drop = ([d1, d2], a) => (a <= 0.5 ? (d1 * a) / 0.5 : d1 + 2 * d1 * (a - 0.5) + (d2 - 2 * d1) * ((a - 0.5) / 0.5) ** 2);
// the take-off over the section's p: casting off 0 → 1 (p 0–0.3), then the lift, altitude 0 → 0.5 (p 0.3–1)
export const castoffAt = (p) => ease.trim(span(p, 0, 0.3));
export const altitudeAt = (p) => 0.5 * ease.buoy(span(p, 0.3, 1));
// plane k's drop at an altitude, in frame heights (departure.js lets the board fall with the pines)
export const dropOf = (k, a) => drop(DROP[k], clamp(a));

// The valley's pose: castoff 0..1, altitude 0..1 (0.5 at the end of the take-off), tilt 0..1 → one set() object per
// plane ("0"–"3" and "type"), shadow apart. z0's s is about TILT_PIVOT (set pl.pivot to it). The dawn leg may import it.
export function pose(castoff = 0, altitude = 0, tilt = 0) {
  const a = clamp(altitude), lift = Math.min(1, a / 0.5);
  const P = {};
  for (const k of ["0", "1", "2", "3", "type"]) P[k] = { dx: PAN[k] * castoff, dy: drop(DROP[k], a) };
  P[0].s = 1 + 0.25 * clamp(tilt);
  P[1].s = 1 - 0.12 * a;                      // 0.94 at altitude 0.5
  P[1].haze = [HAZE, 0.16 * a];               // the floor goes into the air as we climb
  P[3].lod = 1.2 * lift;                       // the foliage slips out of focus as it falls away
  P.type.tint = [HAZE, HAZE0 + 0.1 * a];      // WEND's haze thickens a little as we climb
  return P;
}

// frame uv (u, v) on plane pl, posed with st (x, y, dx, dy, s about pl.pivot), → CSS px; and back
function geom(pl, st) {
  const R = pl.rest, B = pl.box, pv = pl.pivot;
  const fx = R.w / B[2], fy = R.h / B[3], s = st.s ?? 1;
  const Px = R.x + (pv[0] - B[0]) * fx, Py = R.y + (pv[1] - B[1]) * fy;
  const Tx = (st.x || 0) + (st.dx || 0) * fx, Ty = (st.y || 0) + (st.dy || 0) * fy;
  // X = ox + u * sx (and the same in y)
  const sx = s * fx, sy = s * fy;
  return { ox: Px + Tx + s * (R.x - B[0] * fx - Px), oy: Py + Ty + s * (R.y - B[1] * fy - Py), sx, sy };
}
const fwd = (g, u, v) => [g.ox + u * g.sx, g.oy + v * g.sy];
const inv = (g, x, y) => [(x - g.ox) / g.sx, (y - g.oy) / g.sy];

// z2's pinholes: eleven pixels of its holes mask (512 × 286 over the frame) where the pines are see-through and nothing
// behind them is painted. At rest the foliage (z3) covers them; casting off and lifting, z3 slides away from z2 and
// they would show the clear colour. Each is darned in the pines' own shade, on z2 (order 35, under z3), moving with it.
export const DARNS = [
  [100, 202, 0x26483e], [85, 221, 0x193b40], [86, 221, 0x193b40], [85, 222, 0x193b40], [85, 223, 0x193b40],
  [89, 223, 0x193b40], [85, 224, 0x193b40], [92, 224, 0x193b40], [202, 234, 0x1c3b37], [201, 235, 0x1c3b37],
  [200, 236, 0x1c3b37],
];
export const DARN_GLSL = /* glsl */ `vec4 shade(vec2 uv, vec4 a, vec4 b) { return vec4(a.rgb, 1.0); }`;

// the morning post's route at rest: landscape in frame uv, portrait in viewport fractions (the sky that shows beside
// the head slip). Both climb to the right, so the trail can never run parallel to the header's slips.
const ROUTE = { land: [[-0.03, 0.165], [1.03, 0.09]], port: [[-0.03, 0.235], [1.03, 0.115]] };

// the morning post: a premultiplied trail, hidden where z0 is cloud (unsaturated), so it passes behind the cumulus.
// Its newest stretch is a fine tip that fades in behind the craft; it widens, softens and thins as it ages.
const POST_GLSL = /* glsl */ `
uniform sampler2D uZ0;
uniform vec4 uZ0Xf;   // z0's uv (y down) → px: xy + uv * zw
uniform vec4 uLine;   // the trail's ends, px
uniform float uHead;   // 0..1: how much of the trail is drawn
uniform float uW;      // its grown width, px (2 → 14 with the scroll)
uniform float uA;      // its strength (0.7 → 0)
uniform float uDraw;   // seconds to draw it all
float cloudAt(vec2 uv, float lod) {
  vec3 c = textureLod(uZ0, vec2(uv.x, 1.0 - uv.y), lod).rgb;
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  return smoothstep(0.26, 0.1, (mx - mn) / max(mx, 0.001));
}
vec4 shade(vec2 px, vec2 f) {
  vec2 d = uLine.zw - uLine.xy;
  float len = length(d);
  float t = dot(px - uLine.xy, d) / (len * len);
  if (t < 0.0 || t > uHead) return vec4(0.0);
  float age = (uHead - t) * uDraw;                      // seconds since this stretch was drawn
  // as it ages it spreads (crisp at the craft, a soft band at the far end), loses strength as it spreads, and the
  // air bends it a little
  float bend = 0.45 * age * sin(t * len / 150.0 + 1.3);
  float dist = abs(dot(px - uLine.xy, vec2(-d.y, d.x)) / len - bend);
  float w = uW * mix(0.5, 1.0, smoothstep(0.0, 1.5, age)) + 1.2 * age;   // full width at half strength, px
  float x = 2.0 * dist / w;
  float a = (0.8 * exp(-2.77 * x * x) + 0.2 * exp(-0.9 * x * x)) * min(1.0, w / 1.6);
  a *= smoothstep(0.0, 40.0, (uHead - t) * len);       // the tip: it condenses a little behind the craft
  a /= 1.0 + 0.22 * age;
  vec2 uv = (px - uZ0Xf.xy) / uZ0Xf.zw;
  float cloud = mix(cloudAt(uv, 0.0), cloudAt(uv, 2.5), 0.6);   // a feathered edge where it goes behind the cloud
  a *= (1.0 - cloud) * uA;
  return vec4(vec3(0.996, 0.996, 0.957) * a, a);
}`;

export default {
  id: "valley",
  planes: [0, 1, 2, 3],
  extras: [],
  params: { altitude: 0, tilt: 0 },
  lite: false,

  build(ctx) {
    const { planes, type } = ctx.buildRest("valley");
    this.planes = planes;
    this.type = type;
    this.anchor = ctx.data("valley").anchors.shadow;
    planes[0].pivot = TILT_PIVOT;
    const V2 = ctx.THREE.Vector4;
    this.post = ctx.quad({
      order: 12,
      fragment: POST_GLSL,
      uniforms: {
        uZ0: { value: null }, uZ0Xf: { value: new V2(0, 0, 1, 1) }, uLine: { value: new V2(0, 0, 1, 0) },
        uHead: { value: 0 }, uW: { value: 2 }, uA: { value: 0 }, uDraw: { value: POST.draw },
      },
    });
    this.post.visible = false;
    this.darns = ctx.instances({ count: DARNS.length, fragment: DARN_GLSL, order: 35 });
    this.darns.visible = false;
  },

  layout(ctx) {
    // the trail's ends at rest, as uv on z0 (which carries it from then on: the pan, the drop and the tilt)
    const z0 = this.planes[0];
    if (!z0?.rest) return;
    const L = ctx.layout("valley"), g = geom(z0, {});
    const ends = L.portrait ? ROUTE.port.map(([x, y]) => [x * ctx.w, y * ctx.h]) : ROUTE.land.map(([u, v]) => L.toScreen(u, v));
    this.line = ends.map(([x, y]) => inv(g, x, y));
  },

  update(ctx, p, info) {
    const from = info.role === "from";
    const c = from ? 1 : castoffAt(p);
    const a = from ? Math.max(0.5, this.params.altitude) : altitudeAt(p);
    const P = pose(c, a, from ? this.params.tilt : 0);
    const pl = this.planes;

    // the ship's shadow: on the floor (z1), sliding right by 0.03 as we cast off (against the floor's own pan), shrinking
    // as 1 / (1 + 3·altitude) and softening 0.35 → 0.9; on the pines (z2) at the same place on screen
    const A = this.anchor;
    if (A && pl[1]?.rest && pl[2]?.rest) {
      const k = 1 / (1 + 3 * a), soft = A.soft + (0.9 - A.soft) * Math.min(1, a / 0.5);
      const g1 = geom(pl[1], P[1]), g2 = geom(pl[2], P[2]);
      const c1 = [A.c[0] + (0.03 - PAN[1]) * c, A.c[1]];
      const c2 = inv(g2, ...fwd(g1, ...c1));
      const r1 = [A.r[0] * k, A.r[1] * k];
      P[1].shadow = { c: c1, r: r1, soft, k: A.k };
      P[2].shadow = { c: c2, r: [(r1[0] * g1.sx) / g2.sx, (r1[1] * g1.sy) / g2.sy], soft, k: A.k };
    }
    for (const z of [0, 1, 2, 3]) pl[z]?.set(P[z]);
    this.type?.set(P.type);

    // the darns, whenever z3 has left its rest over z2
    const d = this.darns, moved = (from || c > 0 || a > 0) && !!pl[2]?.rest && !!pl[3]?.rest;
    d.visible = moved;
    if (moved) {
      const g2 = geom(pl[2], P[2]);
      DARNS.forEach(([x, y, rgb], i) => {
        const [x0, y0] = fwd(g2, x / 512, y / 286), [x1, y1] = fwd(g2, (x + 1) / 512, (y + 1) / 286);
        d.set(i, [x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2], [(rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255, 1]);
      });
      d.commit();
    }

    // the morning post
    const q = this.post, z0 = pl[0];
    const head = postHead(ctx.time), fade = span(p, 0, 0.6);
    const on = !from && head > 0 && fade < 1 && !!z0?.texture && !!this.line;
    q.visible = on;
    if (on) {
      const g0 = geom(z0, P[0]), [e0, e1] = this.line.map(([u, v]) => fwd(g0, u, v));
      const U = q.uniforms;
      U.uZ0.value = z0.texture;
      U.uZ0Xf.value.set(g0.ox, g0.oy, g0.sx, g0.sy);
      U.uLine.value.set(e0[0], e0[1], e1[0], e1[1]);
      U.uHead.value = ease.buoy(head) * 0.15 + head * 0.85;
      U.uW.value = 2 + 12 * fade;
      U.uA.value = 0.7 * (1 - fade);
    }
  },

  dispose() {},
};

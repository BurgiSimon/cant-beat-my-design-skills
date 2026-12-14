// Wend — the dawn leg (#arrival): Meander at six, the valley's planes in rose-gold light.
//   p 0 → 0.25   behind the blind: the planes held where the take-off left them (cast off, altitude 0.5), WEND lower still
//                (SUN of the frame), wholly behind the valley floor; only the sun's glow shows over the ridge
//   p 0.25 → 0.45  WEND rises like the sun, top edges first: a little behind the cloth (its silhouette shows in the
//                weave), most of it as the blind goes up, with a warm glow behind it that fades as it arrives
//   p 0.30 → 0.45  the descent: the planes rise into rest and the cast-off is undone (the take-off backwards); the
//                shadow grows and sharpens
//   p 0.45 → 0.72  at rest, at dawn: the low sun on WEND's upper edges
//   p 0.72 → 1   the turnaround: the light warms to the valley's morning; at 1 this is the hero's rest exactly
//                (planes, WEND, shadow, grade). "Go round again" runs the same turnaround as a time-lapse
//                (js/loop.js, through js/arrival-blind.js), so on a phone, where p ends at 0.72, it still gets there.
import { ease, span, clamp, smoothstep } from "../core.js";
import { mixGrade, normGrade } from "../sky/grade.js";
import { pose, PAN, DARNS, DARN_GLSL } from "./valley.js";
import { shared } from "../arrival-blind.js";

// WEND's extra depth at dawn, frame heights: with the floor's own drop it puts the cap tops below the ridge
const SUN = 0.25;
const GLOW = [0xf3 / 255, 0xc9 / 255, 0xa8 / 255];   // #F3C9A8, the bloom (at most 35%)

// the dawn on the painting: d 0..1. The sky's blue goes violet at the top and rose-gold low down, the sun's glow is
// upper left; the land takes a low, rose light (its highlights warm, its shade cooler). d = 0 returns c untouched.
const LIGHT = /* glsl */ `
uniform float uDawn;
uniform float uSky;
vec4 shade(vec4 c, vec2 uv, vec2 f) {
  if (uDawn <= 0.0) return c;
  vec3 col = c.rgb;
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float mx = max(col.r, max(col.g, col.b)), mn = min(col.r, min(col.g, col.b));
  float sat = (mx - mn) / max(mx, 1e-3);
  vec3 dawn;
  if (uSky > 0.5) {
    // blue sky → a dawn gradient that keeps the painting's own light and dark
    float blue = smoothstep(0.02, 0.22, col.b - max(col.r, col.g * 0.92)) * smoothstep(0.1, 0.35, sat);
    vec3 zen = vec3(0.47, 0.42, 0.62), rose = vec3(0.96, 0.70, 0.66), gold = vec3(1.0, 0.86, 0.66);
    vec3 grad = mix(zen, rose, smoothstep(0.02, 0.36, f.y));
    grad = mix(grad, gold, smoothstep(0.3, 0.55, f.y));
    vec3 sky = grad * (0.62 + 0.55 * lum);
    // cloud: lit from below, gold under, rose above
    float cloud = smoothstep(0.55, 0.85, lum) * (1.0 - smoothstep(0.12, 0.3, sat));
    vec3 lit = col * mix(vec3(1.02, 0.86, 0.84), vec3(1.06, 0.93, 0.80), smoothstep(0.1, 0.45, f.y));
    dawn = mix(col * vec3(1.0, 0.9, 0.88), sky, blue);
    dawn = mix(dawn, lit, cloud * (1.0 - blue));
    // the sun, upper left
    float g = exp(-pow(length((f - vec2(0.08, 0.1)) * vec2(1.0, 1.5)) / 0.42, 2.0));
    dawn += vec3(0.20, 0.11, 0.05) * g;
    // the far mountains take the first light
    dawn = mix(dawn, dawn * vec3(1.08, 0.9, 0.86), smoothstep(0.32, 0.5, f.y) * (1.0 - blue) * 0.6);
  } else {
    // the land: low light, rose in the highlights, a cooler shade
    vec3 shadeCol = col * vec3(0.8, 0.78, 0.86);
    vec3 litCol = col * vec3(1.1, 0.9, 0.84);
    dawn = mix(shadeCol, litCol, smoothstep(0.25, 0.7, lum));
  }
  return vec4(mix(col, dawn, uDawn), c.a);
}`;

// WEND at dawn keeps its sage (light at the cap, deep at the foot); the low sun behind it warms the upper part of
// each letter and lights a thin gold rim along the top edges. uCap: the cap line and the baseline in texture v (y up)
const TYPE = /* glsl */ `
uniform float uDawn;
uniform float uRim;
uniform vec2 uCap;
uniform float uRimW;
vec4 shade(vec4 c, vec2 uv, vec2 f) {
  if (uDawn <= 0.0 || c.a <= 0.0) return c;
  float h = clamp((uv.y - uCap.y) / max(uCap.x - uCap.y, 1e-3), 0.0, 1.0);
  vec3 col = mix(c.rgb, c.rgb * vec3(1.16, 1.0, 0.88) + vec3(0.06, 0.03, 0.0), smoothstep(0.35, 1.0, h) * 0.8);
  float above = texture(map, uv + vec2(0.0, uRimW)).a;
  float rim = smoothstep(0.15, 0.9, c.a - above) * smoothstep(0.2, 0.6, h);
  col = mix(col, vec3(1.0, 0.86, 0.66), rim * uRim);
  return vec4(mix(c.rgb, col, uDawn), c.a);
}`;

// the sun's glow, added (premultiplied, alpha 0) after the mountains and before WEND and the floor, so the floor
// hides its lower half: a halo of the letters themselves (their texture's alpha, blurred by its mips) on a wide soft
// glow along their cap line; it goes up with them
const BLOOM = /* glsl */ `
uniform sampler2D uType;
uniform vec4 uRect;   // WEND's box now, px (x, y, w, h)
uniform vec4 uSun;    // the wide glow: centre and radii, px
uniform float uK;
uniform vec3 uGlow;
vec4 shade(vec2 px, vec2 f) {
  vec2 d = (px - uSun.xy) / uSun.zw;
  float g = 0.4 * exp(-1.2 * dot(d, d));
  vec2 t = (px - uRect.xy) / uRect.zw;
  vec2 o = max(abs(t - 0.5) - 0.5, 0.0);
  float edge = exp(-dot(o * vec2(8.0, 3.0), o * vec2(8.0, 3.0)));
  if (edge > 0.01) {
    vec2 tc = vec2(clamp(t.x, 0.0, 1.0), 1.0 - clamp(t.y, 0.0, 1.0));
    g += edge * (0.5 * textureLod(uType, tc, 4.5).a + 0.45 * textureLod(uType, tc, 6.0).a + 0.35 * textureLod(uType, tc, 7.5).a);
  }
  return vec4(uGlow * min(g, 1.0) * uK, 0.0);
}`;

// frame uv (u, v) on a posed plane → CSS px, and back (the shadow crosses from the floor to the pines by them)
function geom(pl, st, out) {
  const R = pl.rest, B = pl.box, pv = pl.pivot;
  const fx = R.w / B[2], fy = R.h / B[3], s = st.s ?? 1;
  const Px = R.x + (pv[0] - B[0]) * fx, Py = R.y + (pv[1] - B[1]) * fy;
  const Tx = (st.x || 0) + (st.dx || 0) * fx, Ty = (st.y || 0) + (st.dy || 0) * fy;
  out.ox = Px + Tx + s * (R.x - B[0] * fx - Px); out.oy = Py + Ty + s * (R.y - B[1] * fy - Py);
  out.sx = s * fx; out.sy = s * fy;
  return out;
}

// how far WEND has risen (0 deep, 1 at rest): the tops come up behind the cloth, the rest as the blind goes up
export const risen = (p) => 0.4 * smoothstep(0.25, 0.37, p) + 0.6 * smoothstep(0.34, 0.45, p);

export default {
  id: "dawn",
  planes: null,
  extras: [],
  params: {},
  lite: false,

  build(ctx) {
    const { planes, type } = ctx.buildRest("dawn");
    this.planes = planes;
    this.type = type;
    const valley = ctx.data("valley");
    this.anchor = valley?.anchors?.shadow || ctx.data("dawn").anchors?.shadow;
    this.morning = valley?.grade || null;
    this.gDawn = normGrade(ctx.data("dawn").grade);
    this.gMorning = normGrade(this.morning);
    this.light = [];
    for (const z of [0, 1, 2, 3]) {
      const pl = planes[z];
      if (!pl) continue;
      const u = { uDawn: { value: 0 }, uSky: { value: z === 0 ? 1 : 0 } };
      pl.hook = { glsl: LIGHT, uniforms: u };
      this.light.push(u.uDawn);
    }
    const V2 = ctx.THREE.Vector2, V3 = ctx.THREE.Vector3, V4 = ctx.THREE.Vector4;
    if (type?.plane) {
      this.tu = { uDawn: { value: 0 }, uRim: { value: 0 }, uCap: { value: new V2(0.8, 0.2) }, uRimW: { value: 0.02 } };
      type.plane.hook = { glsl: TYPE, uniforms: this.tu };
    }
    this.bloom = ctx.quad({
      order: 14,
      fragment: BLOOM,
      uniforms: {
        uType: { value: null }, uRect: { value: new V4(0, 0, 1, 1) }, uSun: { value: new V4(0, 0, 1, 1) },
        uK: { value: 0 }, uGlow: { value: new V3(...GLOW) },
      },
    });
    this.bloom.visible = false;
    // the valley's darns: see-through pixels in the pines that the foliage hides at rest, patched while it moves
    this.darns = ctx.instances({ count: DARNS.length, fragment: DARN_GLSL, order: 35 });
    this.darns.visible = false;
    this.darnC = DARNS.map(([, , rgb]) => [(rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255, 1]);
    this.dr = [0, 0, 0, 0];
    // reused every frame
    this.g1 = {}; this.g2 = {};
    this.sh1 = { c: [0, 0], r: [0, 0], soft: 0, k: 0 };
    this.sh2 = { c: [0, 0], r: [0, 0], soft: 0, k: 0 };
    this.ts = { dx: 0, dy: 0, tint: null };
    this.lastK = -1;
  },

  layout() {},

  update(ctx, p, info) {
    const pl = this.planes;
    // the turnaround: by scroll (p 0.72 → 1) or by the time-lapse
    const k = Math.max(span(p, 0.72, 1), clamp(shared.lapse));
    const d = k >= 1 ? 0 : 1 - ease.trim(k);                  // how much dawn is left in the light
    const a = 0.5 * (1 - ease.trim(span(p, 0.3, 0.45)));      // the altitude: the take-off's 0.5, down to rest
    const c = a / 0.5;                                         // and its cast-off, undone as we come down
    const w = 1 - risen(p);                                    // WEND below its rest (with the floor's drop)
    const P = pose(c, a, 0);

    // the ship's shadow, as the valley has it (sliding back as the cast-off is undone)
    const A = this.anchor;
    if (A && pl[1]?.rest && pl[2]?.rest) {
      const kk = 1 / (1 + 3 * a), soft = A.soft + (0.9 - A.soft) * Math.min(1, a / 0.5);
      const g1 = geom(pl[1], P[1], this.g1), g2 = geom(pl[2], P[2], this.g2);
      const s1 = this.sh1, s2 = this.sh2;
      s1.c[0] = A.c[0] + (0.03 - PAN[1]) * c; s1.c[1] = A.c[1];
      s1.r[0] = A.r[0] * kk; s1.r[1] = A.r[1] * kk;
      // the same point on the pines: floor uv → px → pines uv
      s2.c[0] = (g1.ox + s1.c[0] * g1.sx - g2.ox) / g2.sx;
      s2.c[1] = (g1.oy + s1.c[1] * g1.sy - g2.oy) / g2.sy;
      s2.r[0] = (s1.r[0] * g1.sx) / g2.sx; s2.r[1] = (s1.r[1] * g1.sy) / g2.sy;
      s1.soft = s2.soft = soft; s1.k = s2.k = A.k;
      P[1].shadow = s1; P[2].shadow = s2;
    }
    for (const z of [0, 1, 2, 3]) pl[z]?.set(P[z]);
    for (const u of this.light) u.value = d;

    // the darns, while z3 is off its rest over z2 (as the valley does)
    const dn = this.darns, moved = a > 0 && !!pl[2]?.rest && !!pl[3]?.rest;
    dn.visible = moved;
    if (moved) {
      const g = geom(pl[2], P[2], this.g2), r = this.dr;
      for (let i = 0; i < DARNS.length; i++) {
        const x = DARNS[i][0], y = DARNS[i][1];
        const x0 = g.ox + (x / 512) * g.sx, y0 = g.oy + (y / 286) * g.sy;
        r[0] = x0 - 1; r[1] = y0 - 1; r[2] = g.sx / 512 + 2; r[3] = g.sy / 286 + 2;
        dn.set(i, r, this.darnC[i]);
      }
      dn.commit();
    }

    // WEND: down with the planes, and the sun's depth below that
    const t = this.type;
    if (t) {
      if (w <= 0) t.set(P.type);
      else { this.ts.dx = P.type.dx; this.ts.dy = P.type.dy + SUN * w; this.ts.tint = P.type.tint; t.set(this.ts); }
      const geo = t.geo, r = geo?.rect;
      const tu = this.tu;
      // the rising light: strong while it is low, fading out as it arrives (0 by p 0.45)
      const env = smoothstep(0.15, 0.3, p) * (1 - smoothstep(0.38, 0.45, p));
      if (tu && r) {
        tu.uDawn.value = d;
        tu.uRim.value = d * (0.5 + 0.5 * env);
        tu.uCap.value.set(1 - (geo.y - geo.cap - r.y) / r.h, 1 - (geo.y - r.y) / r.h);
        tu.uRimW.value = 3 / r.h;
      }
      // the glow behind it, on its cap line (the floor hides the lower half)
      const gk = 0.35 * env * d;
      const tex = t.plane?.texture;
      this.bloom.visible = !!r && !!tex && gk > 0.002;
      if (this.bloom.visible) {
        const L = ctx.layout("dawn"), fh = L?.fh || ctx.h, fw = L?.fw || ctx.w, u = this.bloom.uniforms;
        const dx = (P.type.dx || 0) * fw, dy = (P.type.dy + SUN * w) * fh, top = geo.y - geo.cap + dy;
        if (u.uType.value !== tex) u.uType.value = tex;
        u.uRect.value.set(r.x + dx, r.y + dy, r.w, r.h);
        u.uSun.value.set(r.x + dx + r.w / 2, top, 0.55 * r.w, 1.1 * geo.cap);
        u.uK.value = gk;
      }
    }

    // the grade: the dawn's own, warming to the valley's morning over the turnaround (exactly it at the end)
    if (k !== this.lastK) {
      this.lastK = k;
      if (k <= 0) ctx.grade(null);
      else if (k >= 1) ctx.grade(this.morning);
      else ctx.grade(mixGrade(this.gDawn, this.gMorning, ease.trim(k)));
    }
  },

  dispose() {},
};

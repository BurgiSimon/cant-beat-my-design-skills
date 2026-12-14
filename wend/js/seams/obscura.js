// Wend — the obscura seam (astronaut → rome, s over rome's p 0–0.22): the descent, watched in the camera obscura on
// C deck. Clearline, in ink, turns into Rome, in oil, the way view painters made their pictures: a lens image, traced,
// then painted. Its beats, all functions of s (scrolling back replays them exactly):
//   s 0    → 0.20  the dark: Clearline's light leaves from the corners in, closing on the table's centre, to the dark
//                  of the room; the slab of travertine is only just there in the dark
//   s 0.20 → 0.40  upside down: on the slab Rome comes up inverted, soft (the leg holds every plane at lod 3 while
//                  lens is 0), a little barrel-distorted (the bare stone shows in its corners), warm at its edges, with
//                  0.6 px of colour fringe; the stone round it lights with it
//   s 0.40 → 0.62  the mirror: a hard line with a thin cream glint sweeps down the picture; above it Rome is upright,
//                  below it still upside down
//   s 0.62 → 0.80  traced: ink outlines draw on over the soft image, plane by plane from the farthest, each as a hand
//                  working across the table from the left (the line map's own lines, about 1.2 px at any size, kept to
//                  the picture)
//   s 0.76 → 1     painted: lens 0 → 1 brings the colour into focus far to near, and the ink lifts off each plane as it
//                  sharpens. At s 1 every effect is spent and the frame is the leg's own (tTo) exactly.
// The inversion and the mirror are drawn here, on tTo; the leg's `lens` param is set here.
// The designed fallback (kept outside the repo; the stage cross-fades if this fails): the dark closes in and Rome
// comes up the right way round on the table, soft to sharp.
import { ease, span, smoothstep } from "../core.js";
import { table, sharp } from "../rome-room.js";

export default {
  id: "obscura",
  from: "astronaut",
  to: "rome",
  uniforms: {
    uTable: { value: null }, uSlab: { value: null }, uIris: { value: 1 }, uUp: { value: 0 }, uMirror: { value: -1 },
    uGlint: { value: 0 }, uFx: { value: 1 }, uDraw: { value: null }, uInk: { value: null }, tLines: { value: null },
  },
  fragment: /* glsl */ `
uniform vec4 uTable;      // the picture on the table: x, y, w, h (CSS px, y down)
uniform vec4 uSlab;       // the slab of bare stone round it
uniform float uIris;      // how much of Clearline's light is left (1.22 → 0)
uniform float uUp;        // the picture coming up on the slab (0 → 1)
uniform float uMirror;    // the mirror's line, from the picture's top (< 0: all upside down; > 1: all upright)
uniform float uGlint;     // the cream glint on that line
uniform float uFx;        // the lens's faults: barrel, fringe, the warm fall-off (1 → 0 as it comes into focus)
uniform vec4 uDraw;       // each plane's trace drawn so far (z1 … z4)
uniform vec4 uInk;        // the ink left on z1 … z4 (each lifts as its plane sharpens)
uniform sampler2D tLines; // the line map: r z1, g z2, b z3, a z4 (straight, y up)
const vec3 ROOM = vec3(0.0863, 0.0745, 0.0588);
const vec3 SLAB = vec3(0.773, 0.753, 0.561);
const vec3 INK = vec3(0.180, 0.227, 0.271);
const vec3 CREAM = vec3(0.965, 0.918, 0.827);

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 at(vec2 px) { return texture(tTo, vec2(px.x, uRes.y - px.y) / uRes).rgb; }
bool within(vec2 px, vec4 r) { return all(greaterThanEqual(px, r.xy)) && all(lessThanEqual(px, r.xy + r.zw)); }

vec4 blur(vec2 uv, vec2 d) {
  return 0.25 * (textureLod(tLines, uv + d, 0.0) + textureLod(tLines, uv - d, 0.0)
               + textureLod(tLines, uv + vec2(d.x, -d.y), 0.0) + textureLod(tLines, uv + vec2(-d.x, d.y), 0.0));
}
// the line map's strokes drawn as fine centre lines: a narrow blur less a wide one keeps each stroke's middle, about
// a device pixel wide and soft at its edges, however thick the stroke and whether the picture is drawn larger or
// smaller than the map
vec4 lines(vec2 q) {
  vec2 uv = vec2(q.x, 1.0 - q.y), t = 1.0 / vec2(960.0, 540.0);
  float f = max(1.0, 960.0 / (uTable.z * uPr));   // map texels per device pixel
  return smoothstep(0.08, 0.3, blur(uv, 0.5 * f * t) - blur(uv, 1.5 * f * t));
}

vec4 seam(vec2 uv) {
  vec2 px = vec2(uv.x, 1.0 - uv.y) * uRes;
  vec3 col = texture(tTo, uv).rgb;
  vec3 dim = mix(ROOM, SLAB, 0.16);   // the slab, only just there in the dark
  if (within(px, uSlab)) {
    vec2 tl = (px - uTable.xy) / uTable.zw;
    if (within(px, uTable)) {
      // the mirror: above its line the picture is upright, below it still upside down
      float v = tl.y < uMirror ? tl.y : 1.0 - tl.y;
      // the lens: a little barrel (k 0.04, the edges' midpoints held: the bare stone shows in the corners), and a
      // 3-tap colour fringe, 0.6 px at the edges
      vec2 c = vec2(tl.x, v) * 2.0 - 1.0;
      float k = 0.04 * uFx;
      vec2 cb = c * (1.0 + k * dot(c, c)) / (1.0 + k);
      vec2 q = cb * 0.5 + 0.5;
      vec2 sp = uTable.xy + q * uTable.zw, fr = 0.6 * uFx * cb;
      vec2 e = min(q, 1.0 - q) * uTable.zw;            // how far inside the thrown picture (CSS px)
      float img = smoothstep(-0.5, 0.5, min(e.x, e.y));
      vec3 pic = vec3(at(sp + fr).r, at(sp).g, at(sp - fr).b);
      // thrown onto stone: a warm cast, and the light falling off warm toward the edges
      pic *= mix(vec3(1.0), vec3(1.0, 0.975, 0.88), uFx);
      pic *= mix(vec3(1.0), vec3(0.86, 0.78, 0.66), smoothstep(0.6, 1.5, length(cb)) * uFx);
      // the trace: each plane's lines drawn on behind a front moving across from the left (a little ragged, as a hand
      // works), lifting as that plane sharpens; never outside the picture
      vec4 L = lines(q) * vec4(1.0, 1.0, 0.7, 1.0);
      float g = 0.8 * q.x + 0.2 * q.y + 0.09 * (vnoise(q * vec2(13.0, 9.0)) - 0.5) + 0.05 * (vnoise(q * vec2(41.0, 29.0)) - 0.5);
      vec4 shown = smoothstep(vec4(-0.04), vec4(0.0), uDraw * 1.16 - 0.08 - g);
      vec4 ink = L * shown * uInk * smoothstep(0.0, 2.0, min(e.x, e.y));
      pic = mix(pic, INK, 0.85 * max(max(ink.r, ink.g), max(ink.b, ink.a)));
      // where the barrel pulls the picture in from the corners, the bare stone shows (as the leg draws it)
      pic = mix(at(clamp(sp, uTable.xy - 2.0, uTable.xy + uTable.zw + 2.0)), pic, img);
      col = mix(dim, pic, uUp);
      // the glint: a thin cream line on the mirror's edge, and a little bloom off it
      float d = abs(px.y - (uTable.y + uMirror * uTable.w));
      float ends = smoothstep(0.0, 0.06, tl.x) * smoothstep(0.0, 0.06, 1.0 - tl.x);
      col = mix(col, CREAM, clamp(uGlint * ends * (exp(-d * d / 0.9) + 0.22 * exp(-d / 6.0)), 0.0, 1.0));
    } else {
      // the bare stone round the picture lights with it
      col = mix(dim, col, uUp);
    }
  }
  // Clearline's light, leaving from the corners in: a squarish distance from the table's centre, the farthest corner
  // at 1. It has closed before the picture comes up, so the two never lie over each other.
  vec2 m = uTable.xy + 0.5 * uTable.zw;
  vec2 qd = abs(px - m) / max(m, uRes - m);
  float r = pow(pow(qd.x, 4.0) + pow(qd.y, 4.0), 0.25) / pow(2.0, 0.25);
  float lit = (1.0 - smoothstep(uIris - 0.22, uIris, r)) * smoothstep(0.0, 0.08, uIris);
  return vec4(mix(col, texture(tFrom, uv).rgb, lit), 1.0);
}`,

  async build(ctx) {
    const V = ctx.THREE.Vector4;
    this.uniforms.uTable.value = new V();
    this.uniforms.uSlab.value = new V();
    this.uniforms.uDraw.value = new V();
    this.uniforms.uInk.value = new V(1, 1, 1, 1);
    this.uniforms.tLines.value = await ctx.texture("lines/rome-lines.webp", { data: true });
  },
  update(ctx, s, info) {
    const u = this.uniforms, T = table(ctx.w, ctx.h), S = T.slab, g = span(s, 0.4, 0.62);
    u.uTable.value.set(T.x, T.y, T.w, T.h);
    u.uSlab.value.set(S.x, S.y, S.w, S.h);
    u.uIris.value = 1.22 * (1 - ease.trim(span(s, 0, 0.2)));
    u.uUp.value = ease.buoy(span(s, 0.2, 0.4));
    u.uMirror.value = s < 0.4 ? -1 : s >= 0.62 ? 2 : -0.01 + 1.02 * ease.trim(g);
    u.uGlint.value = smoothstep(0, 0.06, g) * (1 - smoothstep(0.9, 1, g));
    // the trace, plane by plane from the farthest (the amphitheatre) to the nearest (the travellers)
    const d = span(s, 0.62, 0.8), draw = (a) => ease.trim(span(d, a, a + 0.55));
    u.uDraw.value.set(draw(0), draw(0.15), draw(0.3), draw(0.45));
    const lens = ease.buoy(span(s, 0.76, 1));
    u.uFx.value = 1 - lens;
    u.uInk.value.set(1 - sharp(lens, 1), 1 - sharp(lens, 2), 1 - sharp(lens, 3), 1 - sharp(lens, 4));
    info.params.rome.lens = lens;
  },
};

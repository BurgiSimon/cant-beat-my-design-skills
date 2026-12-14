// Wend — the nightfall seam: the Stair at blue hour → the Umber (owned by UMBER). s over umber p 0–0.30.
//
// s 0 → 0.5   the colours go out the way they do at dusk: the sky darkens from the zenith down; reds (the poppies) go
//             dark before greens (the grass), weighted by hue, as rods take over from cones (the Purkinje shift), and
//             everything greys toward the blue-green the rods see; the marble of the stair and the arch (bright,
//             unsaturated, and wide: a lone white flower is not marble) keeps its light longest.
// s 0.5 → 0.8 the tenebrist edge: a dark front sweeps from the upper right to the lower left at the angle of the painted
//             shaft in the oil painting (anchors.shaft.angle, 60.2°; the brief's 58° was a reading of the same shaft),
//             hard (8 CSS px) with a warm rim on its lit side. Behind it is the Umber in its dark (umber #16130F with
//             6% of the painting, drawn by the figure leg). The marble outlasts the front, as light on stone does at
//             dusk: a soft-edged mask (dilated a few px and feathered, so the stair and the piers stay whole), whose
//             light falls to a glow as the dark passes over it; its last light retreats up the stair and the arch, top
//             right, is the last thing lit (out at 0.8). The painted name is not marble: it goes out with the front.
// s 0.8 → 1   a beat of dark.
// The designed fallback (and the lite path): the same front as a plain dark wipe, nothing else.
//
// MARBLE, the shader's marble(): first its shape: light here or within uR/3 CSS px (eight taps round it). Their max
// dilates it (a riser's shadow, a pier's fluting, a few px of grass over a step's end are closed over) and their mean
// feathers its edge over some 8 px, so it ends as light falling off, not as a cut. Then what it is, judged round the
// brightest of those taps (so the feather isn't cut off where the test stops): light either across a wide
// neighbourhood or all along a line through it (six axes of taps uR/2 and uR CSS px out on both sides: the stair
// where it narrows to a few px, an arch pier), so a lone white flower (lit only near its centre), or a chain of them,
// doesn't count; the painted name never does.
// The ship's shadow (the Stair's moored hull, k 0.5 across the top of the stair) is divided out before any of this, so
// the stone under it is judged as the stone it is; and it goes as the sun does (gone where night has come, n 1), so
// the stair's last light runs unbroken up to the arch.
const ANGLE = 60.2;   // degrees below the horizontal: anchors.shaft.angle
const EDGE = 4;       // half the front's soft edge, CSS px
const SPREAD = 3;     // the painted name's ink, spread this far (CSS px) before it is kept out of the marble

export default {
  id: "nightfall",
  from: "arch",
  to: "figure",
  // (the stage declares these for the shader; its comments are kept out of the GLSL, which ships as a string)
  uniforms: {
    uDir: { value: [0, 1] },        // across the front (CSS px, y down), toward the lower left
    uSpan: { value: [0, 1] },       // dot(px, uDir) at the upper-right and the lower-left corners
    uLite: { value: 0 },            // 1: the designed fallback, a plain dark wipe
    uEdge: { value: 0.01 },         // half the front's soft edge, in sweeps (EDGE px over the sweep's length)
    uR: { value: 12 },              // the marble's reach, CSS px (12 at a 1440-wide painting)
    uName: { value: [0, 0, 0, 0] }, // the Stair's painted name as drawn at its end: its plane's x0, y0, x1, y1 (CSS px)
    uNameLod: { value: 0 },         // the mip level of its texture that spreads its ink by SPREAD CSS px
    tName: { value: null, type: "sampler2D" }, // its type plane's texture (alpha: the ink)
    uShade: { value: [0, 0, 1, 1] }, // the ship's shadow as the Stair draws it: centre, radii (CSS px)
    uShadeK: { value: [0, 0] },     // its soft edge, its strength (0: none)
  },
  // In the shader: RIM #F2D9A6; GLOW, the marble's light kept behind the front. shadeAt: what the ship's shadow left
  // of the light here. lightness: bright and unsaturated (marble in shade, about 0.45 luminance, counts in part).
  // pale: stone, lit or in shade, rather than grass, sky or a poppy (the mask's feather keeps light, not their
  // colours). inName: the painted name's ink here, spread a little: only the letters, so the arch the R overlaps stays
  // marble (tested at the pixel and at the brightest tap: no light borrowed from a letter). marble: the soft mask,
  // see MARBLE above. dusk: one colour at night n (0..1), keeping as much as it is a light (keep): the cones give up
  // red first, then green, blue holds; then the rods' grey, blue-green and blind to red. seam: f is 0 at the upper
  // right … 1 at the lower left; 1. the colours go out, the zenith first, and the ship's shadow with the sun; 2. the
  // front, at pos (in sweeps) from s 0.5 to 0.8, while the marble's last light retreats the other way (back), 0.72
  // to 0.8; behind the front the marble's light falls to GLOW over 15% of the sweep (lit, but in the dark), and the
  // feather keeps a little of what borders the stone (dusk grass, sky), not an outline of it; the warm rim, a few px
  // on the lit side of the front (d: 0 at the front, 1 at 10 px out), only while it moves and not across the marble.
  fragment: /* glsl */ `
const vec3 RIM = vec3(0.949, 0.851, 0.651);
const float GLOW = 0.4;

float shadeAt(vec2 px) {
  if (uShadeK.y <= 0.0) return 1.0;
  float d = length((px - uShade.xy) / max(uShade.zw, vec2(1e-3)));
  return 1.0 - uShadeK.y * (1.0 - smoothstep(1.0 - uShadeK.x, 1.0, d));
}

float lightness(vec3 c) {
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
  float sat = hi > 0.0 ? (hi - lo) / hi : 0.0;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return smoothstep(0.38, 0.74, lum) * (1.0 - smoothstep(0.24, 0.42, sat));
}
float lightAt(vec2 uv) { return lightness(textureLod(tFrom, uv, 0.0).rgb / shadeAt(vec2(uv.x, 1.0 - uv.y) * uRes)); }
float pale(vec3 c) {
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
  float sat = hi > 0.0 ? (hi - lo) / hi : 0.0;
  return smoothstep(0.25, 0.6, dot(c, vec3(0.2126, 0.7152, 0.0722))) * (1.0 - smoothstep(0.24, 0.42, sat));
}
float inName(vec2 px) {
  if (uName.z <= uName.x) return 0.0;
  vec2 t = (px - uName.xy) / (uName.zw - uName.xy);
  if (t.x < 0.0 || t.y < 0.0 || t.x > 1.0 || t.y > 1.0) return 0.0;
  return smoothstep(0.02, 0.2, textureLod(tName, vec2(t.x, 1.0 - t.y), uNameLod).a);
}
float marble(vec2 uv, vec3 c0, vec2 px) {
  float l0 = lightness(c0), best = l0, sum = l0;
  vec2 at = uv;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7854;
    vec2 o = (uR / 3.0) * vec2(cos(a), sin(a)) / uRes;
    float l = lightAt(uv + o);
    sum += l;
    if (l > best + 1e-4) { best = l; at = uv + o; }
  }
  float shape = smoothstep(0.1, 0.7, 0.5 * (sum / 9.0 + best));
  if (shape <= 0.0) return 0.0;
  float wide = best, line = 0.0;
  for (int i = 0; i < 6; i++) {
    float a = float(i) * 0.5236;
    vec2 d = uR * vec2(cos(a), sin(a)) / uRes;
    float p = lightAt(at + d), q = lightAt(at - d), p2 = lightAt(at + 0.5 * d), q2 = lightAt(at - 0.5 * d);
    wide += p + q + p2 + q2;
    line = max(line, min(min(p, q), min(p2, q2)));
  }
  float name = max(inName(px), inName(vec2(at.x, 1.0 - at.y) * uRes));
  return smoothstep(0.4, 0.62, max(wide / 25.0, line)) * shape * (1.0 - name);
}

vec3 dusk(vec3 c, float n, float keep) {
  float k = n * (1.0 - 0.72 * keep);
  vec3 d = c * (1.0 - vec3(0.93, 0.62, 0.36) * k);
  float L = dot(d, vec3(0.06, 0.53, 0.41));
  return mix(d, L * vec3(0.76, 0.9, 1.06), 0.55 * k);
}

vec4 seam(vec2 uv) {
  vec2 px = vec2(uv.x, 1.0 - uv.y) * uRes;
  float f = (dot(px, uDir) - uSpan.x) / (uSpan.y - uSpan.x);
  vec4 to = texture(tTo, uv);
  vec4 from = texture(tFrom, uv);
  if (uLite > 0.5) {
    float front = mix(-uEdge, 1.0 + uEdge, uS);
    return mix(to, from, smoothstep(front - uEdge, front + uEdge, f));
  }
  float sh = shadeAt(px);
  vec3 c0 = from.rgb / sh;
  float keep = marble(uv, c0, px);
  float a = clamp(uS / 0.5, 0.0, 1.0);
  float h = 1.0 - uv.y;
  float n = smoothstep(0.0, 1.0, clamp(1.3 * a - 0.3 * h, 0.0, 1.0));
  float stone = pale(c0);
  vec3 c = dusk(c0 * mix(sh, 1.0, n), n, keep * stone);
  float pos = mix(-uEdge, 1.0 + uEdge, clamp((uS - 0.5) / 0.3, 0.0, 1.0));
  float back = 1.0 - clamp((uS - 0.72) / 0.08, 0.0, 1.0) * (1.0 + 2.0 * uEdge);
  float dark = smoothstep(-uEdge, uEdge, pos - f);
  float gone = smoothstep(-uEdge, uEdge, f - back - uEdge);
  float lit = keep * mix(0.35, 1.0, stone) * mix(1.0, GLOW, smoothstep(0.0, 0.15, pos - f));
  dark = mix(dark, min(dark, gone), lit);
  float d = (f - pos) / (2.5 * uEdge);
  float rim = (1.0 - smoothstep(0.0, 1.0, d)) * smoothstep(-0.5, 0.0, d) * smoothstep(0.49, 0.52, uS) * (1.0 - smoothstep(0.78, 0.8, uS)) * (1.0 - keep);
  c += rim * 0.3 * RIM;
  return mix(vec4(c, 1.0), to, dark);
}`,

  build(ctx) {},

  // the painted name as the Stair draws it at its end: its type plane's own texture, where the plane is drawn (read
  // only; with no name, nothing is kept out)
  name(ctx) {
    const u = this.uniforms, r = u.uName.value;
    r.fill(0);
    const pl = ctx.leg?.("arch")?.type?.plane, tex = pl?.texture, b = pl?.box, tw = tex?.image?.width;
    if (!pl?.visible || !b || !tw) return;
    const a = pl.project(b[0], b[1]), z = pl.project(b[0] + b[2], b[1] + b[3]);
    if (!(z.x > a.x && z.y > a.y)) return;
    r[0] = a.x; r[1] = a.y; r[2] = z.x; r[3] = z.y;
    u.tName.value = tex;
    u.uNameLod.value = Math.max(0, Math.log2((SPREAD * tw) / (z.x - a.x)));
  },

  // the ship's shadow as the Stair draws it on its hill: an ellipse in the hill's frame uv, placed on the screen (read
  // only; the frame is as painted by then, unturned, so its radii scale with its axes)
  shade(ctx) {
    const u = this.uniforms, S = u.uShade.value, K = u.uShadeK.value;
    K[0] = K[1] = 0;
    const pl = ctx.leg?.("arch")?.z3, sh = pl?.state?.shadow;
    if (!pl?.visible || !pl.rest || !(sh?.k > 0)) return;
    const c = pl.project(sh.c[0], sh.c[1]), e = pl.project(sh.c[0] + sh.r[0], sh.c[1] + sh.r[1]);
    S[0] = c.x; S[1] = c.y; S[2] = Math.abs(e.x - c.x); S[3] = Math.abs(e.y - c.y);
    K[0] = sh.soft ?? 0.35; K[1] = sh.k;
  },

  update(ctx, s, info) {
    const a = (ANGLE * Math.PI) / 180, nx = -Math.sin(a), ny = Math.cos(a);
    const u = this.uniforms;
    u.uDir.value[0] = nx; u.uDir.value[1] = ny;
    u.uSpan.value[0] = nx * ctx.w; u.uSpan.value[1] = ny * ctx.h;
    u.uEdge.value = EDGE / Math.max(1, ny * ctx.h - nx * ctx.w);
    u.uLite.value = ctx.lite ? 1 : 0;
    u.uR.value = Math.min(16, Math.max(10, (12 * (ctx.layout("arch")?.fw || 1440)) / 1440));
    try { this.name(ctx); } catch { u.uName.value.fill(0); }
    try { this.shade(ctx); } catch { u.uShadeK.value.fill(0); }
  },
};

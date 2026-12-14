// Wend — the nightfall seam: the Stair at blue hour → the Umber (owned by UMBER). s over umber p 0–0.30.
//
// s 0 → 0.5   the colours go out the way they do at dusk: the sky darkens from the zenith down; reds (the poppies) go
//             dark before greens (the grass), weighted by hue, as rods take over from cones (the Purkinje shift), and
//             everything greys toward the blue-green the rods see; the marble of the stair and the arch (bright,
//             unsaturated, and wide: a lone white flower is not marble) keeps its light longest.
// s 0.5 → 0.8 the tenebrist edge: a dark front sweeps from the upper right to the lower left at the angle of the painted
//             shaft in the oil painting (anchors.shaft.angle, 60.2°; the brief's 58° was a reading of the same shaft),
//             hard (8 CSS px) with a warm rim on its lit side. Behind it is the Umber in its dark (umber #16130F with
//             6% of the painting, drawn by the figure leg). The marble outlasts the front: its last light retreats up
//             the stair and the arch, top right, is the last thing lit (out at 0.8). The painted name is not marble: it
//             goes out with the front.
// s 0.8 → 1   a beat of dark.
// The designed fallback (and the lite path): the same front as a plain dark wipe, nothing else.
const ANGLE = 60.2;   // degrees below the horizontal: anchors.shaft.angle
const EDGE = 4;       // half the front's soft edge, CSS px
const PAD = 0.12;     // round the painted name's ink, in its size

export default {
  id: "nightfall",
  from: "arch",
  to: "figure",
  uniforms: {
    uDir: { value: [0, 1] }, uSpan: { value: [0, 1] }, uLite: { value: 0 }, uEdge: { value: 0.01 }, uR: { value: 12 },
    uName0: { value: [0, 0, 0, 0] }, uName1: { value: [0, 0, 0, 0] }, uName2: { value: [0, 0, 0, 0] },
  },
  fragment: /* glsl */ `
uniform vec2 uDir;     // across the front (CSS px, y down), toward the lower left
uniform vec2 uSpan;    // dot(px, uDir) at the upper-right and the lower-left corners
uniform float uLite;   // 1: the designed fallback, a plain dark wipe
uniform float uEdge;   // half the front's soft edge, in sweeps (EDGE px over the sweep's length)
uniform float uR;      // the marble's reach, CSS px (12 at a 1440-wide painting)
uniform vec4 uName0;   // the painted name's lines as drawn at the Stair's end: x0, y0, x1, y1 (CSS px, y down)
uniform vec4 uName1;
uniform vec4 uName2;

const vec3 RIM = vec3(0.949, 0.851, 0.651);      // #F2D9A6

// bright and unsaturated
float lightness(vec3 c) {
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
  float sat = hi > 0.0 ? (hi - lo) / hi : 0.0;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return smoothstep(0.5, 0.74, lum) * (1.0 - smoothstep(0.24, 0.42, sat));
}
float inRect(vec2 px, vec4 r) {
  if (r.z <= r.x) return 0.0;
  vec2 a = smoothstep(r.xy - 6.0, r.xy, px) * (1.0 - smoothstep(r.zw, r.zw + 6.0, px));
  return a.x * a.y;
}
// the marble: light here, and light either across a wide neighbourhood or all along a line through it (six axes of
// taps uR/2 and uR CSS px out on both sides: the stair where it narrows to a few px, an arch pier), so a lone white
// flower (lit only near its centre), or a chain of them, doesn't count; the painted name never does.
float marble(vec2 uv, vec3 c0, vec2 px) {
  float l0 = lightness(c0), sum = l0, line = 0.0;
  for (int i = 0; i < 6; i++) {
    float a = float(i) * 0.5236;
    vec2 d = uR * vec2(cos(a), sin(a)) / uRes;
    float p = lightness(texture(tFrom, uv + d).rgb), q = lightness(texture(tFrom, uv - d).rgb);
    float p2 = lightness(texture(tFrom, uv + 0.5 * d).rgb), q2 = lightness(texture(tFrom, uv - 0.5 * d).rgb);
    sum += p + q + p2 + q2;
    line = max(line, min(min(p, q), min(p2, q2)));
  }
  float name = max(inRect(px, uName0), max(inRect(px, uName1), inRect(px, uName2)));
  return smoothstep(0.5, 0.7, max(sum / 25.0, line)) * l0 * (1.0 - name);
}

// dusk on one colour: n is how far night has come here (0..1), keep how much of a light it is
vec3 dusk(vec3 c, float n, float keep) {
  float k = n * (1.0 - 0.72 * keep);
  // the cones give up red first, then green; blue holds
  vec3 d = c * (1.0 - vec3(0.93, 0.62, 0.36) * k);
  // the rods' grey: blue-green, blind to red
  float L = dot(d, vec3(0.06, 0.53, 0.41));
  return mix(d, L * vec3(0.76, 0.9, 1.06), 0.55 * k);
}

vec4 seam(vec2 uv) {
  vec2 px = vec2(uv.x, 1.0 - uv.y) * uRes;
  float f = (dot(px, uDir) - uSpan.x) / (uSpan.y - uSpan.x);     // 0 upper right … 1 lower left
  vec4 to = texture(tTo, uv);
  vec4 from = texture(tFrom, uv);
  if (uLite > 0.5) {
    float front = mix(-uEdge, 1.0 + uEdge, uS);
    return mix(to, from, smoothstep(front - uEdge, front + uEdge, f));
  }
  float keep = marble(uv, from.rgb, px);
  // 1. the colours go out, the zenith first
  float a = clamp(uS / 0.5, 0.0, 1.0);
  float h = 1.0 - uv.y;
  float n = smoothstep(0.0, 1.0, clamp(1.3 * a - 0.3 * h, 0.0, 1.0));
  vec3 c = dusk(from.rgb, n, keep);
  // 2. the front, at pos (in sweeps) from s 0.5 to 0.8; the marble's last light retreats the other way, 0.72 to 0.8
  float pos = mix(-uEdge, 1.0 + uEdge, clamp((uS - 0.5) / 0.3, 0.0, 1.0));
  float back = 1.0 - clamp((uS - 0.72) / 0.08, 0.0, 1.0) * (1.0 + 2.0 * uEdge);
  float dark = smoothstep(-uEdge, uEdge, pos - f);
  float gone = smoothstep(-uEdge, uEdge, f - back - uEdge);
  dark = mix(dark, min(dark, gone), keep);
  // the warm rim: a few px on the lit side of the front, while it moves (not across the marble it leaves lit)
  float d = (f - pos) / (2.5 * uEdge);                           // 0 at the front, 1 at 10 px out
  float rim = (1.0 - smoothstep(0.0, 1.0, d)) * smoothstep(-0.5, 0.0, d) * smoothstep(0.49, 0.52, uS) * (1.0 - smoothstep(0.78, 0.8, uS)) * (1.0 - keep);
  c += rim * 0.3 * RIM;
  return mix(vec4(c, 1.0), to, dark);
}`,

  build(ctx) {},

  // the painted name as the Stair draws it at its end (its leg's own type geometry, down by its lift): one rect a line
  name(ctx) {
    const arch = ctx.leg?.("arch");
    const g = arch?.type?.geo;
    const u = this.uniforms, R = [u.uName0.value, u.uName1.value, u.uName2.value];
    for (const r of R) r.fill(0);
    if (!g) return;
    const dy = arch.lift || 0, pad = PAD * g.size;
    g.lines.slice(0, 3).forEach((_, i) => {
      const x = g.lefts[i], w = g.m.lines[i].width * g.k, base = g.y + i * g.lead + dy;
      const r = R[i];
      r[0] = x - pad; r[1] = base - g.cap - pad; r[2] = x + w + pad; r[3] = base + pad;
    });
    this.geo = g; this.lift = dy;
  },

  update(ctx, s, info) {
    const a = (ANGLE * Math.PI) / 180, nx = -Math.sin(a), ny = Math.cos(a);
    const u = this.uniforms;
    u.uDir.value[0] = nx; u.uDir.value[1] = ny;
    u.uSpan.value[0] = nx * ctx.w; u.uSpan.value[1] = ny * ctx.h;
    u.uEdge.value = EDGE / Math.max(1, ny * ctx.h - nx * ctx.w);
    u.uLite.value = ctx.lite ? 1 : 0;
    u.uR.value = Math.min(16, Math.max(10, (12 * (ctx.layout("arch")?.fw || 1440)) / 1440));
    try {
      const arch = ctx.leg?.("arch");
      if (arch?.type?.geo !== this.geo || (arch?.lift || 0) !== this.lift) this.name(ctx);
    } catch { this.geo = null; }
  },
};

// Wend — the groundrush (verdigris → arch, s over the Stair's p 0–0.25): we come down at blue hour.
//
// They stay up, we come down: the Verdigris's craft rise out of the top of the frame (its param descend) while its
// sky and sun stay where they are (at infinity). The Stair's hill rushes up from below as the wipe (js/stair-rush.js):
// it is drawn here, in the overlay, as real planes over the composite, so its slope (green, poppies) is the edge.
// The rising slope crosses the low sun, so the sun sets behind it; as the slope covers the last sliver of the disc an
// emerald rim shows on its top limb for Δs 0.008, and then it's gone.
// Above the slope, screen print turns into flat paint, in three passes that each run down the sky:
//   1. the lines leave: row by row from the top, each row on its own small delay, an erase front runs right to left
//      and takes the bright inks (the speed lines, the exhaust, the painted name) down to the flat teal under them,
//      so every line retracts toward its tail. Only bright pixels are touched: the dark craft keep their shape;
//   2. the flat teal turns to the Stair's ultramarine;
//   3. the arch's sky, already at rest with its moon and its name, comes through. It starts only once the last row of
//      the Verdigris's name has been erased, so the two names are never on screen together.
// The craft are drawn again over the composite, exactly where the Verdigris draws them, so they keep their ink while
// the sky turns behind them: the three nearer ones leave by the top of the frame; the distant flight by the sun, which
// never leaves, goes into the dusk.
// uFull 0 is the designed fallback: the hill rising over the darkening Verdigris, no unlining, no flash.
import { clamp, smoothstep } from "../core.js";
import { MID, hill, slopeAt, depth, ground } from "../stair-rush.js";

const FLASH = 0.008;      // the green flash's window in s, ending as the disc is covered
// the Verdigris's pass, as js/legs/verdigris.js moves its craft: frame widths per unit of d, and d at its p 1; and
// its documented descend (screen heights each plane rises). The copies here must sit exactly on its own.
const CRAFT = [1, 2, 3, 4], SPEED = { 1: 0.12, 2: 0.8, 3: 1.2, 4: 1.6 }, RISE = { 1: 0.3, 2: 0.6, 3: 0.8, 4: 0.9 }, PASSED = 0.35;
const DARK = [0.02, 0.06, 0.24, 0];   // the dusk the distant flight darkens toward (its amount set each frame)
export const descendAt = (s) => 1 - (1 - clamp(s / 0.5)) ** 2;
// the nearer copies lose their exhaust (the warm, bright inks) as the sky's lines leave; their teal and dark inks stay
const INKLESS = /* glsl */ `
uniform float uGone;
vec4 shade(vec4 c, vec2 uv, vec2 f) {
  float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
  float warm = smoothstep(-0.04, 0.08, 0.5 * (c.r + c.g) - c.b + 0.06);
  c.a *= 1.0 - uGone * smoothstep(0.55, 0.7, l) * warm;
  return c;
}`;

export default {
  id: "groundrush",
  from: "verdigris",
  to: "arch",
  uniforms: { uSun: { value: [0, 0, 1, 0] }, uKeep: { value: 1 }, uFlash: { value: 0 }, uFull: { value: 1 }, uRow: { value: 10 } },
  fragment: /* glsl */ `
const vec3 EMERALD = vec3(0.271, 0.878, 0.541), ULTRA = vec3(0.008, 0.180, 0.702), TEAL = vec3(0.067, 0.510, 0.459);
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash1(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
// how much of a bright ink (a line, the exhaust, a letter) is at uv or a pixel and a half around it, so the erase
// leaves no rim behind; the teal and the dark ink are never touched
float bright(vec2 uv) {
  vec2 o = 1.5 / uRes;
  float g = lum(texture(tFrom, uv).rgb);
  g = max(g, lum(texture(tFrom, uv + vec2(o.x, 0.0)).rgb));
  g = max(g, lum(texture(tFrom, uv - vec2(o.x, 0.0)).rgb));
  g = max(g, lum(texture(tFrom, uv + vec2(0.0, o.y)).rgb));
  g = max(g, lum(texture(tFrom, uv - vec2(0.0, o.y)).rgb));
  return smoothstep(0.46, 0.56, g);
}
// the flat paint under a bright ink: the teal sky around it (taps a stroke's width away, across and along, with the
// bright inks and the dark ones left out, so no craft bleeds into it), or the teal ink where there is none
vec3 fill(vec2 uv) {
  vec3 sum = vec3(0.0);
  float n = 0.0;
  for (int i = 0; i < 8; i++) {
    float r = (i < 4 ? 18.0 : 36.0) * (mod(float(i), 2.0) < 1.0 ? 1.0 : -1.0);
    vec2 o = (i % 4 < 2 ? vec2(r, 0.0) : vec2(0.0, r)) / uRes;
    vec3 t = texture(tFrom, uv + o).rgb;
    float l = lum(t), w = smoothstep(0.24, 0.32, l) * (1.0 - smoothstep(0.42, 0.5, l));
    sum += t * w; n += w;
  }
  return n > 0.5 ? mix(TEAL, sum / n, smoothstep(0.5, 2.0, n)) : TEAL;
}
// row i (counted from the top): its erase starts on its own small delay, and its front runs right to left
float erased(float i, float x) {
  float d = 0.02 + 0.22 * (i * uRow / uRes.y) + 0.015 * hash1(i);
  float front = 1.04 - 1.08 * (uS - d) / 0.10;
  return smoothstep(front - 0.015, front + 0.015, x);
}
vec4 seam(vec2 uv) {
  vec2 px = uv * uRes;
  float yd = uRes.y - px.y, y = yd / uRes.y;           // from the top, in px and in screens
  vec3 a = texture(tFrom, uv).rgb;
  vec3 b = texture(tTo, uv).rgb;
  // the arch's sky comes through last, top first (and never before the Verdigris's name has gone)
  float toTo = smoothstep(0.30 + 0.12 * y, 0.42 + 0.12 * y, uS);
  vec3 c;
  if (uFull < 0.5) {
    c = mix(a * (1.0 - 0.45 * smoothstep(0.0, 0.7, uS)), b, toTo);
  } else {
    // 1. the lines leave, row by row, the rows' edges softened over 2 px
    float i = floor(yd / uRow), f = yd - i * uRow;
    float k = mix(erased(i, uv.x), erased(i + 1.0, uv.x), smoothstep(uRow - 2.0, uRow, f));
    float e = k * bright(uv);
    c = e > 0.001 ? mix(a, fill(uv), e) : a;
    // 2. the flat teal turns ultramarine, a soft band running down the sky behind the erase
    c = mix(c, ULTRA, smoothstep(0.14 + 0.22 * y, 0.26 + 0.22 * y, uS));
    // 3. the Stair's sky
    c = mix(c, b, toTo);
  }
  // the sun stays itself until the hill has it (it is in the Verdigris's sky, at infinity)
  float r = uSun.z, ds = length(px - uSun.xy);
  c = mix(c, a, uKeep * (1.0 - smoothstep(r - 1.0, r + 6.0, ds)));
  // the green flash: an emerald rim on the top limb, over the last sliver
  float up = smoothstep(-0.15, 0.3, (px.y - uSun.y) / r);
  float rim = 1.0 - smoothstep(1.0, 2.4, abs(ds - r + 1.2));
  float inside = 1.0 - smoothstep(r - 1.0, r, ds);
  c = mix(c, EMERALD, uFlash * up * max(rim, 0.3 * inside));
  return vec4(c, 1.0);
}`,

  build(ctx) {
    // under the hill: the nearer craft, as the Verdigris draws them (their textures are its own, shared)
    this.gone = { value: 0 };
    this.craft = CRAFT.map((k, i) => ({ k, pl: ctx.plane("verdigris", k, { order: 0.2 + 0.1 * i }) }));
    for (const { k, pl } of this.craft) if (k > 1) pl.hook = { glsl: INKLESS, uniforms: { uGone: this.gone } };
    this.z1 = ctx.plane("arch", 1, { order: 1 });
    this.z3 = hill(ctx, 2);
    this.z1.pivot = this.z3.pivot = MID;
    this.layout(ctx);     // the stage lays a seam out again on resize only
  },

  // where the sun is, how deep the hill starts, and the s at which the slope covers the whole disc (or none)
  layout(ctx) {
    const A = ctx.layout("arch"), data = ctx.data("arch");
    const V = ctx.layout("verdigris"), sun = ctx.data("verdigris").anchors.sun, R = V.rest(0);
    const cx = R.x + sun.c[0] * R.w, cy = R.y + sun.c[1] * R.h, r = sun.r * R.w;
    this.D = depth(A, data);
    this.uniforms.uSun.value = [cx, ctx.h - cy, r, 0];
    this.uniforms.uRow.value = Math.max(8, Math.floor(ctx.h / 90));
    const [px, py] = A.toScreen(MID[0], MID[1]);
    const rim = Array.from({ length: 64 }, (_, i) => [cx + r * Math.cos((i / 64) * 2 * Math.PI), cy + r * Math.sin((i / 64) * 2 * Math.PI)])
      .filter(([x, y]) => x > 0 && x < ctx.w && y > 0 && y < ctx.h);
    const covered = (s) => {
      const g = ground(s, this.D);
      return rim.every(([x, y]) => y >= py + g.s * (slopeAt(data.anchors.slope, MID[0] + (x - px) / (g.s * A.fw)) - MID[1]) * A.fh + g.y);
    };
    let sc = null;
    for (let s = 0; s <= 1; s += 0.002) {
      if (!covered(s)) continue;
      let lo = Math.max(0, s - 0.002), hi = s;
      for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (covered(m)) hi = m; else lo = m; }
      sc = hi;
      break;
    }
    // once covered it must stay covered (on a tall screen the hill can pass over the sun and let it out again)
    if (sc != null) for (let s = sc; s <= 1; s += 0.01) if (!covered(s)) { sc = null; break; }
    this.sc = rim.length ? sc : null;
  },

  update(ctx, s, info) {
    const g = ground(s, this.D || 0);
    this.z1.set({ s: g.s, y: g.y });
    this.z3.set({ s: g.s, y: g.y });
    info.params.arch.bare = 1;
    const descend = descendAt(s), full = this.uniforms.uFull.value > 0.5;
    info.params.verdigris.descend = descend;
    const V = ctx.layout("verdigris");
    // the distant flight never leaves the frame: it darkens with the sky, then goes into the dusk once the
    // ultramarine has covered its own trace in the composite
    const dusk = 1 - smoothstep(0.36, 0.48, s);
    DARK[3] = 0.8 * smoothstep(0.16, 0.36, s);
    this.gone.value = smoothstep(0.06, 0.2, s);
    for (const { k, pl } of this.craft) {
      const far = k === 1;
      pl.set({ x: SPEED[k] * V.fw * PASSED, y: -RISE[k] * ctx.h * descend, alpha: far ? dusk : 1, tint: far ? DARK : null, visible: full && (!far || dusk > 0) });
    }
    const sc = this.sc;
    this.uniforms.uKeep.value = sc != null ? 1 - smoothstep(sc, sc + 0.03, s) : 1 - smoothstep(0.3, 0.55, s);
    this.uniforms.uFlash.value = full && sc != null && s >= sc - FLASH && s <= sc ? 1 : 0;
  },
};

// Wend — the groundrush (verdigris → arch, s over the Stair's p 0–0.25): we come down at blue hour.
//
// They stay up, we come down: the Verdigris's craft rise out of the top of the frame (its param descend) while its
// sky and sun stay where they are (at infinity). The Stair's hill rushes up from below as the wipe (js/stair-rush.js):
// it is drawn here, in the overlay, as real planes over the composite, so its slope (green, poppies) is the edge.
// The rising slope crosses the low sun, so the sun sets behind it; as the slope covers the last sliver of the disc
// (kept white: the erase never takes it) an emerald rim shows on its top limb for Δs 0.008, and then it's gone.
// First the Verdigris's name goes, as a whole, before any line does: its ink is taken back off the sky under it
// (the sky is z0, sampled here; the name's own coverage is read from a copy of its type plane, offset and leaned as
// the Verdigris draws it), so no erase ever cuts through a letter.
// Then, above the slope, screen print turns into flat paint, in three passes that each run down the sky:
//   1. the lines leave: row by row from the top (rows about the print's line spacing), each row on its own small
//      hashed delay, eased into the next row's so the front has no steps, an erase front with a soft end runs right to
//      left and takes the inks (the bright speed lines first to the eye; every ink but the darkest) down to the flat
//      paint under them: the sky's own colour with its lines smoothed out (z0, averaged across the lines). Every line
//      retracts toward its tail;
//   2. the flat paint turns to the Stair's ultramarine;
//   3. the arch's sky, already at rest with its moon and its name, comes through.
// The craft have one source: they are taken out of the composite (where each is, the sky under it, z0) and drawn
// over it, exactly where the Verdigris draws them, so they keep their ink, never double, and the sky turns behind
// them: the three nearer ones leave by the top of the frame; the distant flight by the sun, which never leaves, goes
// into the dusk.
// uFull 0 is the designed fallback: the hill rising over the darkening Verdigris, no unlining, no flash.
import { clamp, smoothstep, leanOf } from "../core.js";
import { SPEED, RISE, PASSED, TYPE_SPEED, TYPE_RISE } from "../legs/verdigris.js";
import { MID, hill, slopeAt, depth, ground } from "../stair-rush.js";

const FLASH = 0.008;      // the green flash's window in s, ending as the disc is covered
// the Verdigris's craft planes; their pass and descend are its own (js/legs/verdigris.js), so the copies sit exactly
// where it draws them
const CRAFT = [1, 2, 3, 4];
const DARK = [0.02, 0.06, 0.24, 0];   // the dusk the distant flight darkens toward (its amount set each frame)
export const descendAt = (s) => 1 - (1 - clamp(s / 0.5)) ** 2;
// the nearer copies lose their exhaust (the warm, bright inks at the back of the craft) as the sky's lines leave;
// their teal and dark inks, and the light along their noses, stay (uGone, declared by the plane: how far)
const INKLESS = /* glsl */ `
vec4 shade(vec4 c, vec2 uv, vec2 f) {
  float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
  float warm = smoothstep(-0.04, 0.08, 0.5 * (c.r + c.g) - c.b + 0.06);
  c.a *= 1.0 - uGone * smoothstep(0.55, 0.7, l) * warm * (1.0 - smoothstep(0.24, 0.34, uv.x));
  return c;
}`;
const rgb = (hex) => { const n = parseInt(String(hex || "#FFFFFF").slice(1, 7), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const rectOf = (v, r, ox = 0, oy = 0) => { v[0] = r.x + ox; v[1] = r.y + oy; v[2] = r.w; v[3] = r.h; return v; };

export default {
  id: "groundrush",
  from: "verdigris",
  to: "arch",
  uniforms: {
    uSun: { value: [0, 0, 1, 0] }, uKeep: { value: 1 }, uFlash: { value: 0 }, uFull: { value: 1 },
    // the erase: row height, the rows' delay spread (s), the front's soft end (CSS px), the flat paint's tap step
    uRow: { value: 10 }, uJit: { value: 0.004 }, uRamp: { value: 16 }, uStep: { value: 6 },
    // the Verdigris's sky (z0) and where it is drawn (x, y, w, h in CSS px, y down)
    tSky: { value: null }, uSkyR: { value: [0, 0, 1, 1] },
    // its four craft, and where each is drawn now
    tC1: { value: null }, tC2: { value: null }, tC3: { value: null }, tC4: { value: null },
    uC1: { value: [0, 0, 1, 1] }, uC2: { value: [0, 0, 1, 1] }, uC3: { value: [0, 0, 1, 1] }, uC4: { value: [0, 0, 1, 1] },
    // its name: the type plane's texture, its rest rect, its offset now, (rest baseline, lean, mip), ink and alpha,
    // and how far gone it is
    tName: { value: null }, uNameR: { value: [0, 0, 1, 1] }, uNameO: { value: [0, 0] }, uNameP: { value: [0, 0, 0] },
    uNameT: { value: [1, 1, 1, 0] }, uName: { value: 0 },
  },
  // In the shader (the maps, null until the first frame, are declared in it): rectUv() is a texture's uv (y up) at CSS
  // point q (y down) in a rect drawn at r (x, y, w, h), and within() whether q is inside it; sky() is the Verdigris's
  // sky alone (no craft, no name, no streaks): it never moves; nameCover() the name's coverage at q, back through its
  // offset and its lean (a shear about its first baseline); flatPaint() the flat paint, the sky's own colour with its
  // lines smoothed out, taps across the lines (and a little along them), the dark peaks left out; erased() how far the
  // erase has come at q: each row's start is hashed, and eased into the next row's, so the front runs as one soft,
  // slightly ragged edge (right to left, lower rows later) and never as steps.
  // In seam(): q is in CSS px (y down), y from the top in screens; toTo brings the arch's sky through last, top first
  // (long after the Verdigris's name has gone). In the full seam the craft leave the composite (the overlay draws each
  // once, over whatever the sky has become) and the name goes as a whole, its ink taken back off the sky under it;
  // then 1. the lines leave: every ink but the darkest (the peaks, a craft's trail) becomes the flat paint; 2. the flat
  // paint turns ultramarine, a soft band running down the sky behind the erase; 3. the Stair's sky. The sun stays
  // itself, white, until the hill has it (it is in the Verdigris's sky, at infinity); the green flash is a thin emerald
  // rim on the top limb of the last white sliver.
  fragment: /* glsl */ `
uniform sampler2D tSky, tName, tC1, tC2, tC3, tC4;
const vec3 EMERALD = vec3(0.271, 0.878, 0.541), ULTRA = vec3(0.008, 0.180, 0.702);
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash1(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
vec2 rectUv(vec2 q, vec4 r) { vec2 t = (q - r.xy) / r.zw; return vec2(t.x, 1.0 - t.y); }
float within(vec2 t) { return step(0.0, t.x) * step(t.x, 1.0) * step(0.0, t.y) * step(t.y, 1.0); }
float cover(sampler2D t, vec4 r, vec2 q) { vec2 c = rectUv(q, r); return within(c) * textureLod(t, clamp(c, 0.0, 1.0), 0.0).a; }
vec3 sky(vec2 q) { return textureLod(tSky, clamp(rectUv(q, uSkyR), 0.0, 1.0), 0.0).rgb; }
float nameCover(vec2 q) {
  vec2 r = q - uNameO;
  r.x -= uNameP.y * (r.y - uNameP.x);
  vec2 c = rectUv(r, uNameR);
  return within(c) * textureLod(tName, clamp(c, 0.0, 1.0), uNameP.z).a;
}
vec3 flatPaint(vec2 q) {
  vec3 sum = vec3(0.0);
  float n = 0.0;
  for (int i = 0; i < 12; i++) {
    vec2 o = vec2((mod(float(i), 2.0) - 0.5) * 2.0, float(i) - 5.5) * uStep;
    vec3 t = sky(q + o);
    float w = smoothstep(0.16, 0.26, lum(t));
    sum += t * w; n += w;
  }
  return n > 0.05 ? sum / n : sky(q);
}
float erased(vec2 q) {
  float r = q.y / uRow - 0.5, i = floor(r);
  float h = mix(hash1(i), hash1(i + 1.0), smoothstep(0.0, 1.0, r - i));
  float d = 0.02 + 0.22 * q.y / uRes.y + uJit * h;
  float front = uRes.x * (1.04 - 1.08 * (uS - d) / 0.10);
  return smoothstep(front - uRamp, front + uRamp, q.x);
}
vec4 seam(vec2 uv) {
  vec2 px = uv * uRes;
  vec2 q = vec2(px.x, uRes.y - px.y);
  float y = q.y / uRes.y;
  vec3 a = texture(tFrom, uv).rgb;
  vec3 b = texture(tTo, uv).rgb;
  float toTo = smoothstep(0.30 + 0.12 * y, 0.42 + 0.12 * y, uS);
  vec3 c;
  if (uFull < 0.5) {
    c = mix(a * (1.0 - 0.45 * smoothstep(0.0, 0.7, uS)), b, toTo);
  } else {
    vec3 z0 = sky(q);
    float k = max(max(cover(tC1, uC1, q), cover(tC2, uC2, q)), max(cover(tC3, uC3, q), cover(tC4, uC4, q)));
    a = mix(a, z0, smoothstep(0.0, 0.1, k));
    a = clamp(a + uName * uNameT.a * nameCover(q) * (z0 - uNameT.rgb), 0.0, 1.0);
    float e = erased(q) * smoothstep(0.16, 0.26, lum(a));
    c = e > 0.001 ? mix(a, flatPaint(q), e) : a;
    c = mix(c, ULTRA, smoothstep(0.14 + 0.22 * y, 0.26 + 0.22 * y, uS));
    c = mix(c, b, toTo);
  }
  float r = uSun.z, ds = length(px - uSun.xy);
  c = mix(c, a, uKeep * (1.0 - smoothstep(r - 1.0, r + 1.5, ds)));
  float up = smoothstep(0.0, 0.35, (px.y - uSun.y) / r);
  float rim = smoothstep(r - 3.2, r - 1.8, ds) * (1.0 - smoothstep(r - 0.4, r + 0.6, ds));
  c = mix(c, EMERALD, uFlash * up * rim);
  return vec4(c, 1.0);
}`,

  build(ctx) {
    // under the hill: the craft, as the Verdigris draws them (their textures are its own, shared)
    this.gone = { value: 0 };
    this.craft = CRAFT.map((k, i) => ({ k, pl: ctx.plane("verdigris", k, { order: 0.2 + 0.1 * i }) }));
    for (const { k, pl } of this.craft) if (k > 1) pl.hook = { glsl: INKLESS, uniforms: { uGone: this.gone } };
    // never drawn, only read by the fragment: the Verdigris's sky, and its name's coverage
    this.sky = ctx.plane("verdigris", 0, { order: 0 });
    this.sky.visible = false;
    this.name = ctx.layout("verdigris").type ? ctx.typePlane({ leg: "verdigris", order: 0 }) : null;
    if (this.name) this.name.visible = false;
    const T = this.name?.block;
    if (T) {
      const c0 = rgb(T.colors?.[0]), c1 = rgb(T.colors?.[1] || T.colors?.[0]), hz = rgb(T.hazeColor), h = T.haze || 0;
      this.uniforms.uNameT.value = [0, 1, 2].map((i) => ((c0[i] + c1[i]) / 2) * (1 - h) + hz[i] * h).concat(T.alpha ?? 1);
    }
    this.z1 = ctx.plane("arch", 1, { order: 1 });
    this.z3 = hill(ctx, 2);
    this.z1.pivot = this.z3.pivot = MID;
  },

  // where the sun is, how deep the hill starts, and the s at which the slope covers the whole disc (or none)
  layout(ctx) {
    const A = ctx.layout("arch"), data = ctx.data("arch");
    const V = ctx.layout("verdigris"), sun = ctx.data("verdigris").anchors.sun, R = V.rest(0);
    const cx = R.x + sun.c[0] * R.w, cy = R.y + sun.c[1] * R.h, r = sun.r * R.w;
    this.D = depth(A, data);
    this.uniforms.uSun.value = [cx, ctx.h - cy, r, 0];
    // the print's lines are about 0.006 of the frame's width apart (12 px of the 2048 px painting)
    this.uniforms.uRow.value = Math.max(6, 0.006 * V.fw);
    this.uniforms.uStep.value = Math.max(4, 0.0035 * V.fw);
    this.sN = null;       // the s by which the name has gone (once its type plane is laid out)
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
    const V = ctx.layout("verdigris"), u = this.uniforms;
    // the distant flight never leaves the frame: it darkens with the sky, then goes into the dusk once the
    // ultramarine has covered its own trace in the composite
    const dusk = 1 - smoothstep(0.36, 0.48, s);
    DARK[3] = 0.8 * smoothstep(0.16, 0.36, s);
    this.gone.value = smoothstep(0.06, 0.2, s);
    for (let i = 0; i < this.craft.length; i++) {
      const c = this.craft[i], k = c.k, far = k === 1, st = (c.st ||= {});
      st.x = SPEED[k] * V.fw * PASSED; st.y = -RISE[k] * ctx.h * descend;
      st.alpha = far ? dusk : 1; st.tint = far ? DARK : null; st.visible = full && (!far || dusk > 0);
      c.pl.set(st);
      // the fragment takes each craft out of the composite where the Verdigris draws it now (as the copy is drawn)
      u[`tC${k}`].value = c.pl.texture;
      rectOf(u[`uC${k}`].value, V.rest(k), st.x, st.y);
    }
    u.tSky.value = this.sky.texture;
    rectOf(u.uSkyR.value, V.rest(0));
    // the name: where and how the Verdigris draws it now (its pass at p 1, its descend, its lean), and how far gone
    const N = this.name, G = N?.geo, tex = N?.plane.texture;
    if (G && tex?.image) {
      if (this.sN == null) {
        // gone just before the erase front, at the name's cap top, reaches its right-hand end
        const top = (G.y - G.cap) / ctx.h, right = (G.rect.x + G.rect.w) / ctx.w;
        this.sN = Math.max(0.05, 0.02 + 0.22 * top + (0.1 * (1.04 - right)) / 1.08 - 0.008);
      }
      u.tName.value = tex;
      rectOf(u.uNameR.value, G.rect);
      u.uNameO.value[0] = TYPE_SPEED * (V.portrait ? ctx.w : V.fw) * PASSED;
      u.uNameO.value[1] = -TYPE_RISE * ctx.h * descend;
      u.uNameP.value[0] = G.y;
      u.uNameP.value[1] = Math.tan((leanOf(info.V || 0) * Math.PI) / 180);
      u.uNameP.value[2] = Math.max(0, Math.log2(tex.image.width / Math.max(1, G.rect.w * ctx.dpr)));
      u.uName.value = smoothstep(0.012, this.sN, s);
    } else u.uName.value = 0;
    const sc = this.sc;
    this.uniforms.uKeep.value = sc != null ? 1 - smoothstep(sc, sc + 0.03, s) : 1 - smoothstep(0.3, 0.55, s);
    this.uniforms.uFlash.value = full && sc != null && s >= sc - FLASH && s <= sc ? 1 : 0;
  },
};

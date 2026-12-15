// Wend: the verdigris leg. The Verdigris at sunset, screen-printed in five inks: the couriers (the evening post)
// overtake the ship here every evening, five depths passing at five speeds.
//
// Planes: z0 the sky, the sun and the peaks (never moves: the clouds are far and the sun is at infinity); z1 the
// distant flight by the sun; z2 a craft centre right; z3 a craft upper left (cut by the frame's top and left edges,
// so it only ever moves right or up); z4 the largest, lower left. The VERDIGRIS type plane sits after z0, so every
// craft passes in front of the name.
//
// The overtaking (p 0.24–1): plane k moves right by v_k × (frame width) × d(p), where d(p) = p − 0.55 before the
// hold and p − 0.65 after it, eased into and out of the plateau. Inside the plateau (exactly 0.57–0.63) the frame is
// exactly as painted: the painting is one instant of the pass. Where the cover fit crops the frame's left side (any
// landscape window narrower than 16:9), the run-in is shortened just enough that the largest craft's nose is already
// in at p 0.24; the run-out is the law itself. On a phone the frame is far wider than the screen, so the same law
// carries the craft across the narrow screen in well under a screen of scroll.
//
// Speed is a material here (and nowhere else on the stage): the streaks between the planes lengthen, thicken and
// brighten with the scroll speed, each craft leaves a trail by its own speed on screen (the craft itself stays sharp,
// the trail is behind it), and the exhaust brightens by up to 15%. At rest all three are still, and inside the hold
// the streaks are gone, so the hold stays the painting.
//
// Params (reset every frame; set by the seams):
//   arrive   0..1  (whip)        the Verdigris's own smear as the turn decelerates it in from the right; 1 = none
//   descend  0..1  (groundrush)  we go down, they stay up: z4 rises 0.9 of the screen height, z3 0.8, z2 0.6, z1 0.3,
//                                the type 0.12, the streaks with their bands; z0 stays (it is at infinity)
import { clamp, smoothstep, hash } from "../core.js";

// The motion, exported so the next seam (groundrush, js/seams/groundrush.js) carries on exactly from it:
//   plane k (1–4) is at x = SPEED[k] × (frame width) × d(p) and y = −RISE[k] × (screen height) × descend;
//   the type plane at x = TYPE_SPEED × (frame width; screen width in portrait) × d(p), y = −TYPE_RISE × h × descend;
//   PASSED is d at p 1, where the pass leaves the craft as the Verdigris ends (0.35)
export const SPEED = Object.freeze({ 1: 0.12, 2: 0.8, 3: 1.2, 4: 1.6 });   // the pass, frame widths per unit of d
export const RISE = Object.freeze({ 1: 0.3, 2: 0.6, 3: 0.8, 4: 0.9 });     // descend, screen heights
export const TYPE_SPEED = 0.06, TYPE_RISE = 0.12;
const KS = [1, 2, 3, 4];                                 // the craft planes
const HOLD = [0.55, 0.65], EASE_W = 0.04;                // the plateau, and the width of its eased corners
const SHUTTER = 1 / 60;                                  // seconds of motion each frame's smear shows
const ARRIVE_SMEAR = 0.14;                               // the turn's own trail at arrive 0, screen widths
const TRAIL_MAX = 0.05;                                  // the longest trail a craft leaves by speed, screen widths
const NOSE_IN = 0.04;                                    // landscape: the largest craft's nose this far in at p 0.24

// the streaks: three depth bands between the planes, each with its passing speed, weight and stretch. The far two
// keep mostly to the upper sky (`high`), the calm dark teal where a speed line reads; the near one runs anywhere
const BANDS = [
  { order: 17, speed: 0.35, share: 0.3, thick: 1.4, len: [16, 42], stretch: 120, alpha: 0.42, rise: 0.3, high: true },
  { order: 35, speed: 0.95, share: 0.35, thick: 2.0, len: [26, 70], stretch: 220, alpha: 0.55, rise: 0.65, high: true },
  { order: 45, speed: 1.45, share: 0.35, thick: 2.6, len: [40, 108], stretch: 340, alpha: 0.62, rise: 0.85, high: false },
];

// a corner of max(x, 0), rounded over EASE_W so a move never stops dead at the plateau's edge
const soft = (x) => (x <= -EASE_W / 2 ? 0 : x >= EASE_W / 2 ? x : (x * x) / (2 * EASE_W) + x / 2 + EASE_W / 8);
// d(p): how far through the pass, 0 across the hold; `run` scales the run-in (1: the law exactly)
export const pass = (p, run = 1) => soft(p - HOLD[1]) - run * soft(HOLD[0] - p);
export const PASSED = pass(1);
// the turn's own trail (w px, to the right) or none, written into a plane's reused state
const turned = (st, on, w) => {
  if (on) { st.sm[0] = w; st.sm[1] = 0; st.smear = st.sm; } else st.smear = null;
  return st;
};
// d'(p): 1 while the craft move with the scroll (`run` on the way in), 0 inside the hold
const passRate = (p, run = 1) => clamp((p - HOLD[1]) / EASE_W + 0.5) + run * clamp((HOLD[0] - p) / EASE_W + 0.5);

// the craft's own look. While a craft trails by speed (uCrisp 1) the craft itself is laid sharp over its smear, so it
// keeps a crisp nose with the trail behind it. Then the exhaust: the warm, bright trails behind the engines, keyed by
// luminance and hue (never the craft's teal edges), brightened by uHeat (both declared by the plane). s, the craft
// laid sharp, is premultiplied, and nothing when it is not trailing.
const CRAFT = /* glsl */ `
vec4 shade(vec4 c, vec2 uv, vec2 f) {
  vec4 s = texture(map, uv) * uCrisp;
  float a = s.a + c.a * (1.0 - s.a);
  c = vec4(a > 0.0 ? (s.rgb + c.rgb * c.a * (1.0 - s.a)) / a : vec3(0.0), a);
  float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
  float warm = smoothstep(0.0, 0.18, 0.5 * (c.r + c.g) - c.b + 0.06);
  float k = uHeat * smoothstep(0.5, 0.85, l) * warm;
  c.rgb = min(c.rgb * (1.0 + k) + k * vec3(0.10, 0.10, 0.04), vec3(1.0));
  c.a = min(1.0, c.a * (1.0 + 1.5 * k));
  return c;
}`;

// one streak: a teal tail, a yellow-white head, a soft round profile. a = (alpha, heat, 0, 0)
const STREAK = /* glsl */ `
vec4 shade(vec2 uv, vec4 a, vec4 b) {
  float along = uv.x;
  float across = abs(uv.y * 2.0 - 1.0);
  vec3 c = mix(vec3(0.067, 0.510, 0.459), vec3(0.627, 0.816, 0.506), smoothstep(0.0, 0.5, along));
  c = mix(c, vec3(0.878, 0.910, 0.455), smoothstep(0.45, 0.85, along));
  c = mix(c, vec3(1.0, 1.0, 0.992), smoothstep(0.82, 1.0, along) * (0.55 + 0.45 * a.y));
  float k = a.x * smoothstep(0.0, 0.75, along) * (1.0 - smoothstep(0.95, 1.0, along)) * (1.0 - smoothstep(0.25, 1.0, across));
  return vec4(c * k, k);
}`;

export default {
  id: "verdigris",
  planes: [0, 1, 2, 3, 4],
  extras: [],
  params: { descend: 0, arrive: 1 },
  lite: false,

  build(ctx) {
    const { planes, type } = ctx.buildRest("verdigris");
    this.pl = planes;
    this.type = type;
    this.heat = { value: 0 };
    this.crisp = {};
    // one state object (and one smear pair) per plane, rewritten every frame: update() allocates nothing
    this.st = {};
    for (const k of KS) {
      this.crisp[k] = { value: 0 };
      planes[k].hook = { glsl: CRAFT, uniforms: { uHeat: this.heat, uCrisp: this.crisp[k] } };
      this.st[k] = { x: 0, y: 0, smear: null, sm: [0, 0] };
    }
    this.st0 = { smear: null, sm: [0, 0] };
    this.stT = { x: 0, y: 0, smear: null, sm: [0, 0] };
    this.rect = [0, 0, 0, 0];
    this.look = [0, 0, 0, 0];
    this.none = [0, 0, 0, 0];
    this.run = 1;
    this.L = null;
    // the streaks: one instanced mesh per band (three draw calls), 120 in all (60 on phones and in lite)
    const n = ctx.lite || ctx.phone ? 60 : 120;
    this.bands = BANDS.map((B, b) => {
      const count = Math.round(n * B.share);
      const inst = ctx.instances({ count, order: B.order, fragment: STREAK });
      // each streak's own constants: where it sits in the band's loop, its height, its length
      const seeds = Array.from({ length: count }, (_, i) => ({ u: hash(b * 101 + i * 7.13), v: hash(b * 53 + i * 3.71 + 0.5), l: hash(b * 17 + i * 11.3 + 0.25) }));
      return { ...B, inst, seeds };
    });
  },

  // landscape: shorten the run-in only as far as the cover fit's crop needs, so z4's nose is in at p 0.24
  // (also whenever the stage hands update() a new layout, so a resize while this leg was still loading is caught)
  layout(ctx) {
    const L = ctx.layout("verdigris");
    if (!L) return;
    this.L = L;
    const R4 = L.rest(4);
    this.run = L.portrait ? 1 : clamp((R4.x + R4.w - NOSE_IN * ctx.w) / (SPEED[4] * L.fw * (HOLD[0] - 0.24)), 0.8, 1);
  },

  update(ctx, p, info) {
    const L = ctx.layout("verdigris");
    if (L !== this.L) this.layout(ctx);
    const { descend = 0, arrive = 1 } = this.params;
    const V = info.V || 0, aV = Math.abs(V);
    const run = this.run;
    const d = pass(p, run);
    // the leg's scroll rate (p per second) turns each plane's speed law into px per second on screen
    const len = Math.max(1, ctx.h * (ctx.phone ? 1.7 : 1.8));      // data-len-phone 170, data-len 180
    const pRate = (V / len) * passRate(p, run);

    // the planes: the pass (x), the descent (y), the smear by speed (or the turn's own trail while it arrives)
    const turn = (1 - clamp(arrive)) ** 1.5, byTurn = turn > 0.002, tw = turn * ARRIVE_SMEAR * ctx.w;
    for (let j = 0; j < KS.length; j++) {
      const k = KS[j], vx = SPEED[k] * L.fw * pRate;            // px/s on screen
      const trail = Math.min(Math.abs(vx) * SHUTTER, TRAIL_MAX * ctx.w);
      const bySpeed = !byTurn && trail > 0.75;
      const st = turned(this.st[k], byTurn, tw);
      if (bySpeed) { st.sm[0] = trail; st.sm[1] = vx > 0 ? Math.PI : 0; st.smear = st.sm; }
      st.x = SPEED[k] * L.fw * d;
      st.y = -RISE[k] * ctx.h * descend;
      this.crisp[k].value = bySpeed ? 1 : 0;
      this.pl[k].set(st);
    }
    this.pl[0].set(turned(this.st0, byTurn, tw));
    // the name is set across the screen, not the frame: in portrait it passes by the screen's width, or its V would
    // slide off a phone at p 0.24
    if (this.type) {
      const st = turned(this.stT, byTurn, tw);
      st.x = TYPE_SPEED * (L.portrait ? ctx.w : L.fw) * d;
      st.y = -TYPE_RISE * ctx.h * descend;
      this.type.set(st);
    }
    this.heat.value = 0.15 * smoothstep(0, 2500, aV);

    // the streaks: gone inside the hold, short, faint and still at rest; stretched, thickened and brightened by speed
    const show = Math.max(smoothstep(0.0, 0.05, Math.abs(d)), 0.85 * smoothstep(200, 1400, aV)) * (1 - smoothstep(0.75, 1, descend));
    const sp = smoothstep(0, 3000, aV);
    const rect = this.rect, look = this.look;
    for (let b = 0; b < this.bands.length; b++) {
      const B = this.bands[b], inst = B.inst, seeds = B.seeds;
      if (show < 0.002) { inst.visible = false; continue; }
      inst.visible = true;
      const thick = B.thick * (ctx.phone ? 0.85 : 1) * (1 + 0.6 * sp);
      const alpha = Math.min(0.95, B.alpha * (0.7 + 0.5 * sp)) * show;
      const maxLen = B.len[1] + B.stretch;
      const loop = ctx.w + 2 * maxLen;                          // they wrap off screen, never on it
      const shift = B.speed * L.fw * d;
      look[0] = alpha; look[1] = sp;
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i];
        const l = B.len[0] + (B.len[1] - B.len[0]) * s.l + B.stretch * sp * (0.6 + 0.4 * s.l);
        const x = ((((s.u * loop + shift) % loop) + loop) % loop) - maxLen;
        const y = (0.04 + (B.high ? 0.6 * s.v * s.v : 0.92 * s.v)) * ctx.h - B.rise * ctx.h * descend;
        rect[0] = x - l; rect[1] = y - thick; rect[2] = l; rect[3] = thick * 2;
        inst.set(i, rect, look, this.none);
      }
      inst.commit();
    }
  },

  dispose() {},
};

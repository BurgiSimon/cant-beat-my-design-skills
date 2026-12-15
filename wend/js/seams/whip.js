// Wend: the whip (fuji → verdigris, s over the Verdigris's p 0–0.24). The ship turns for home over the sea at the
// end of the Snow Coast. The view whips left: the woodblock print slides out, accelerating, and smears along its
// motion; the smear changes ink into the Verdigris's five, so at the midpoint the screen is nothing but speed lines in
// the new inks; then the Verdigris decelerates in from the right, its own smear shortening to nothing (the leg's
// `arrive`), until only the streaks painted in its sky are left of the turn. z0 lands with the sun exactly where it
// is painted, because the push is done here on the two finished prints, never by moving the sky.
//
// The smear is striated, not soft: the screen is cut into rows 2–7 px tall, and each row gets its own smear length,
// its own small lead or lag, and its own offset for the taps, so the print tears into lines the way a screen print's
// speed lines do. The speed lines are streaks along each row, bright-headed, held to the picture's own value range
// there, so through the fastest moment the frame keeps its darker sky, its horizon and the sun's glow, smeared: a
// whip pan, never a lost signal. The inks follow the motion, never lead it: they come with the speed (a row's long
// smear first) and go with it, so the woodblock is still itself while it begins to slide. Where the two prints
// meet, each row tears at its own place, so the join is ragged, never a ruled edge. Everything is a function of s
// alone (and the screen size): backwards plays it backwards exactly.
//
// Designed fallback (if this ever has to ship): the same push and ink remap with uLen = 0 (no striation).
import { ease, smoothstep } from "../core.js";

// the pan's speed, normalised to 1 at its peak (the whip's ease is fastest near the middle, at PEAK_S)
const H = 1e-3;
const rate = (s) => (ease.whip(Math.min(1, s + H)) - ease.whip(Math.max(0, s - H))) / (Math.min(1, s + H) - Math.max(0, s - H));
let PEAK = 0, PEAK_S = 0.5;
for (let i = 0; i <= 400; i++) { const r = rate(i / 400); if (r > PEAK) { PEAK = r; PEAK_S = i / 400; } }
const speed = (s) => (s <= 0 || s >= 1 ? 0 : rate(s) / PEAK);

export default {
  id: "whip",
  from: "fuji",
  to: "verdigris",
  // (the stage declares these for the shader)
  uniforms: {
    uOff: { value: 0 },      // how far the strip has slid left, in screen widths (ease-whip of s)
    uVel: { value: 0 },      // the pan's speed, 0..1 (1 at the middle of the turn)
    uInk: { value: 0 },      // how far the colours have gone over to the five inks
    uLen: { value: 0.42 },   // the longest smear, in screen widths, at full speed
    uTaps: { value: 12 },    // 12 (6 on phones and in lite)
  },
  // In the shader: inks() is the Verdigris's five inks, darkest to lightest (#183F3E, #118275, #A0D081, #E0E874,
  // #FFFFFD), each placed at its own luminance (0.21, 0.41, 0.75, 0.87, 1.0) and eased into the next: the picture's
  // values come through the change of ink (a darker sky above, a lighter horizon, a glow) instead of being flattened
  // into one ink or barred between two. strip() is the two prints side by side: the Snow Coast on [0, J), the
  // Verdigris from J on, J being this row's tear (near 1); past its own edge a print is read mirrored, so a row torn a
  // little early or late carries on in its own picture.
  // In seam(): rows 2–7 px tall (the screen in bands of 24 px, each band cut into rows of its own height); len is this
  // row's smear (towards where the print has been: it moves left, so its trail lies to the right on screen); J is
  // where this row tears from one print to the other, up to 3 % of the screen either side of the join and never
  // further than the join is from the screen's edge (so s 0 is the Snow Coast exactly, and s 1 the Verdigris). In the
  // taps, w weights the newest position strongest (a head and a fading tail), and lo/hi gather the picture's own value
  // range along this row's smear. Then the speed lines: each row is broken along its length into streaks of its own
  // lengths, which ride with the print; a streak has a sharp bright head at the front of the motion (the left) and a
  // long tail fading back into the row, a few are deep gaps instead, and some stretches of a row have none. A head
  // reaches only a little past the brightest the picture is along that row (a gap a little below its darkest), and
  // each row's own lift is held to the same range, so the sky stays darker above, the horizon and the sun's glow
  // lighter: a pan, not a lost signal. Last, a row goes over to the inks with its own smear: the long streaks first,
  // the whole screen only at full speed.
  fragment: /* glsl */ `
float h11(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

vec3 inks(float l) {
  vec3 c = vec3(0.094, 0.247, 0.243);
  c = mix(c, vec3(0.067, 0.510, 0.459), smoothstep(0.21, 0.41, l));
  c = mix(c, vec3(0.627, 0.816, 0.506), smoothstep(0.41, 0.75, l));
  c = mix(c, vec3(0.878, 0.910, 0.455), smoothstep(0.75, 0.87, l));
  c = mix(c, vec3(1.0, 1.0, 0.992), smoothstep(0.87, 1.0, l));
  return c;
}

vec3 strip(float X, float y, float J) {
  return X < J ? texture(tFrom, vec2(1.0 - abs(1.0 - clamp(X, 0.0, 2.0)), y)).rgb
               : texture(tTo, vec2(abs(clamp(X - 1.0, -1.0, 1.0)), y)).rgb;
}

vec4 seam(vec2 uv) {
  float py = (1.0 - uv.y) * uRes.y;
  float band = floor(py / 24.0);
  float rh = 2.0 + floor(h11(band + 0.37) * 6.0);
  float row = band * 13.0 + floor((py - band * 24.0) / rh);
  float k1 = h11(row + 1.71), k2 = h11(row * 1.37 + 5.13), k3 = h11(row * 0.73 + 9.91);
  float len = uLen * uVel * (0.12 + 0.88 * k1 * k1);
  float X = uv.x + uOff + (k2 - 0.5) * 0.05 * uVel;
  float J = 1.0 + (h11(row * 3.07 + 1.93) - 0.5) * 2.0 * min(0.03, min(uOff, 1.0 - uOff));
  vec3 c = vec3(0.0);
  float wsum = 0.0, lo = 1.0, hi = 0.0;
  for (int i = 0; i < 12; i++) {
    if (float(i) >= uTaps) break;
    float t = (float(i) + k3) / uTaps;
    float w = 1.0 - 0.65 * t;
    vec3 q = strip(X - len * t, uv.y, J);
    float lq = luma(q);
    lo = min(lo, lq); hi = max(hi, lq);
    c += w * q;
    wsum += w;
  }
  c /= wsum;
  float l = luma(c);
  float k4 = h11(row * 2.17 + 3.3);
  float seg = (70.0 + 520.0 * h11(row * 4.11 + 0.7)) / uRes.x;
  float xs = X / seg + h11(row * 5.31 + 2.1);
  float n = floor(xs), f = fract(xs);
  float kind = h11(n * 7.31 + row * 1.91), amp = 0.45 + 0.55 * h11(n * 3.17 + row * 0.37);
  float head = smoothstep(0.0, 0.03, f) * pow(1.0 - f, 2.5);
  float lift = kind < 0.5 ? max(hi + 0.15 - l, 0.2) : kind < 0.68 ? -max(l - lo + 0.08, 0.1) : 0.0;
  l += uVel * ((k4 - 0.5) * min(0.16, 0.5 * (hi - lo) + 0.04) + head * amp * lift);
  float r = uLen > 0.0 ? len / uLen : uVel;
  float ink = uInk * max(smoothstep(0.04, 0.3, r), uVel * uVel);
  return vec4(mix(c, inks(l), ink), 1.0);
}`,

  update(ctx, s, info) {
    const v = speed(s);
    const u = this.uniforms;
    u.uOff.value = ease.whip(s);
    u.uVel.value = v;
    u.uTaps.value = ctx.lite || ctx.phone ? 6 : 12;
    // the ink comes with the speed and goes with it, so it never runs ahead of the motion (the Verdigris lands in
    // its own inks, so letting go there changes little)
    u.uInk.value = smoothstep(0.12, 0.6, v);
    // the Verdigris's own smear shortens to nothing as the turn decelerates it in (from the fastest moment, where
    // 1 - v is 0, so it starts without a step)
    info.params.verdigris.arrive = s < PEAK_S ? 0 : 1 - v;
  },
};

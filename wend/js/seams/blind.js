// Wend — the blind: the seam into #arrival (p 0 → 0.45), the night's figure → Meander at dawn.
//   s 0 → 0.25    a linen blind comes down over the night, its wooden hem bar swaying a little as it lands
//   s 0.25 → 0.70 dawn through the cloth: behind it the night gives way to the valley; the light comes through the
//                 weave (8% → 33%), slate, then rose, then gold, and the mountains and the rising letters show in it
//                 as soft shapes. Under the hem the night goes out, and the morning comes up through the dark
//   s 0.70 → 1    the blind goes up (its cord: js/arrival.js), the hem sweeping and swaying, damped
// Everything is a function of s (js/arrival-blind.js reckons the hem for this and for the DOM's cord). If this seam
// isn't built yet (or never draws), js/arrival.js puts up a flat linen blind of the same average colour.
import { hem, dawnOf, shared } from "../arrival-blind.js";
import { clamp, lerp } from "../core.js";

const SLATE = [0.36, 0.39, 0.47], ROSE = [0.91, 0.6, 0.55], GOLD = [0.97, 0.79, 0.54];

const FRAGMENT = /* glsl */ `
float bh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bh(i), bh(i + vec2(1.0, 0.0)), f.x), mix(bh(i + vec2(0.0, 1.0)), bh(i + vec2(1.0, 1.0)), f.x), f.y);
}
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// the dawn behind the cloth, soft: nine taps on the half-size copy, wide
vec3 behind(vec2 uv) {
  vec2 r = 9.0 / uRes;
  vec3 c = texture(tHalf, uv).rgb * 0.2;
  c += (texture(tHalf, uv + vec2(r.x, 0.0)).rgb + texture(tHalf, uv - vec2(r.x, 0.0)).rgb
      + texture(tHalf, uv + vec2(0.0, r.y)).rgb + texture(tHalf, uv - vec2(0.0, r.y)).rgb) * 0.12;
  c += (texture(tHalf, uv + r * 0.7).rgb + texture(tHalf, uv - r * 0.7).rgb
      + texture(tHalf, uv + vec2(r.x, -r.y) * 0.7).rgb + texture(tHalf, uv + vec2(-r.x, r.y) * 0.7).rgb) * 0.08;
  return c;
}

vec4 seam(vec2 uv) {
  vec2 px = vec2(uv.x * uRes.x, (1.0 - uv.y) * uRes.y);          // CSS px, y down
  float yh = uHem + (px.x - 0.5 * uRes.x) * tan(uTilt);           // the hem's bottom edge here
  float dy = px.y - yh;                                           // > 0 below the hem
  float aa = max(fwidth(dy), 0.35);                               // one device pixel, in CSS px
  vec3 from = texture(tFrom, uv).rgb, to = texture(tTo, uv).rgb;

  // under the hem: the night going out, then (through the dark) the morning coming up rose, then in its own colours;
  // the hem's soft shadow just below it
  float out1 = smoothstep(0.0, 0.45, uDawn), in1 = smoothstep(0.4, 1.0, uDawn);
  vec3 under = from * (1.0 - out1) + to * in1 * mix(uGlowC * 1.15, vec3(1.0), in1);
  under *= 1.0 - 0.32 * exp(-max(dy, 0.0) / 7.0);

  // the bar: dark wood, a lit top edge, a little grain along it
  float t = clamp((dy + uBar) / uBar, 0.0, 1.0);
  float grain = vn(vec2(px.x * 0.05, px.y * 0.9)) * 0.5 + vn(vec2(px.x * 0.4, px.y * 2.0)) * 0.25;
  vec3 wood = mix(vec3(0.2, 0.14, 0.1), vec3(0.3, 0.21, 0.15), grain);
  wood = mix(vec3(0.39, 0.29, 0.21), wood, smoothstep(0.0, 0.22, t));
  wood *= mix(1.0, 0.7, smoothstep(0.6, 1.0, t));
  wood = wood * uFront * 1.12 + uGlowC * 0.05 * uDawn;

  // the cloth: a plain linen weave measured in CSS px (4 px a thread where a CSS px is about one device pixel, 3 px
  // on a denser screen), the threads wandering and uneven. Each cell shows the thread on top, round and lit along its
  // crown, about 7% between crown and edge; the pores (where both threads thin, at the cells' corners) are darker
  // from the front and let the morning through. Too fine for the raster, it turns to its average
  float period = uPr >= 1.5 ? 3.0 : 4.0;
  vec2 q = px / period;
  q.x += 0.35 * (vn(vec2(px.y * 0.021, 3.1)) - 0.5);
  q.y += 0.35 * (vn(vec2(px.x * 0.017, 7.7)) - 0.5);
  vec2 cell = floor(q), fq = fract(q);
  float fade = smoothstep(0.32, 0.5, fwidth(q.x));
  float wx = sin(fq.x * 3.14159), wy = sin(fq.y * 3.14159);
  float over = mod(cell.x + cell.y, 2.0);                         // plain weave: warp over, then weft over
  float tw = 0.85 + 0.3 * bh(vec2(cell.x, 1.3)), tf = 0.85 + 0.3 * bh(vec2(2.7, cell.y));
  float thread = mix(mix(wy * tf, wx * tw, over), 0.64, fade);   // the thread on top, its own weight
  float pore = mix((1.0 - wx) * (1.0 - wy), 0.13, fade);         // 0.13: its average over a cell
  float speck = bh(cell) - 0.5;                                   // fibre: each crossing a little different
  float slub = smoothstep(0.72, 0.95, vn(vec2(px.x * 0.009 + cell.y * 3.7, cell.y * 0.73)));
  float cloud = vn(px * vec2(0.004, 0.012)) * 0.6 + vn(px * vec2(0.013, 0.05)) * 0.4;
  vec3 linen = mix(vec3(0.914, 0.863, 0.761), vec3(0.965, 0.918, 0.827), cloud);
  float lit = 0.95 + 0.12 * (thread - 0.64) - 0.1 * (pore - 0.13) + 0.025 * speck * (1.0 - fade) + 0.04 * slub;
  // the cloth hangs in long, shallow folds
  lit *= 1.0 + 0.025 * sin(px.x * 0.0075 + 2.0 * vn(vec2(px.x * 0.002, 0.5)));
  vec3 front = linen * lit * uFront;
  // the fold where the cloth goes into the hem, and its stitching
  float pocket = -dy - uBar;
  float inPocket = 1.0 - smoothstep(0.0, 9.0, pocket);
  front *= 1.0 - 0.1 * inPocket;
  float stitch = (1.0 - smoothstep(0.35, 0.35 + aa, abs(pocket - 5.0))) * smoothstep(0.42, 0.5, fract(px.x / 7.0)) * (1.0 - smoothstep(0.92, 1.0, fract(px.x / 7.0)));
  front *= 1.0 - 0.16 * stitch;
  // what comes through: 8% at night and 33% at six on average, most of it through the pores, less through a slub.
  // The glow takes its strength from the scene behind (the sky bright, the mountains and the rising letters dark,
  // so their shapes show in the cloth), and through the pores the morning itself shows, less blurred
  vec3 b = behind(uv), sharp = texture(tTo, uv).rgb;
  float bright = mix(0.1, luma(b), uDawn);
  vec3 glow = uGlowC * (0.3 + 1.9 * pow(bright, 1.8));
  vec3 seen = mix(b, sharp, smoothstep(0.15, 0.6, pore)) * (0.45 + 1.3 * bright);
  vec3 through = mix(glow, seen, 0.5 * uDawn);
  float T = clamp(uT * (0.55 + 3.4 * pore) * (1.0 - 0.45 * slub), 0.0, 0.85);
  vec3 cloth = front * (1.0 - T) + through * T;

  // put together, edges antialiased: cloth, then the bar over it, then the scene under the hem
  vec3 c = mix(cloth, wood, smoothstep(-uBar - 0.5 * aa, -uBar + 0.5 * aa, dy));
  c = mix(c, under, smoothstep(-0.5 * aa, 0.5 * aa, dy));
  return vec4(c, 1.0);
}`;

export default {
  id: "blind",
  from: "figure",
  to: "dawn",
  uniforms: {
    uHem: { value: -20 }, uTilt: { value: 0 }, uBar: { value: 14 }, uDawn: { value: 0 },
    uT: { value: 0.08 }, uFront: { value: 0.72 }, uGlowC: { value: [...SLATE] },
  },
  fragment: FRAGMENT,

  build(ctx) {
    void ctx.rt.half;   // the half-size copy of the dawn, for the soft view through the cloth
    shared.built = true;
    shared.n = 0;
  },

  update(ctx, s, info) {
    const h = hem(s, ctx.w, ctx.h), u = this.uniforms;
    const d = dawnOf(s);
    u.uHem.value = h.y;
    u.uTilt.value = (h.tilt * Math.PI) / 180;
    u.uBar.value = h.bar;
    u.uDawn.value = d;
    u.uT.value = lerp(0.08, 0.33, d);
    // the room's lamp on the front of the cloth; as the morning comes through, the eye goes to that instead
    u.uFront.value = lerp(0.74, 0.62, d);
    // slate → rose → gold
    const k = clamp(d * 2), g = d < 0.5 ? SLATE.map((v, i) => lerp(v, ROSE[i], k)) : ROSE.map((v, i) => lerp(v, GOLD[i], clamp(d * 2 - 1)));
    for (let i = 0; i < 3; i++) u.uGlowC.value[i] = g[i];
    shared.gl = performance.now();
    shared.n++;
    shared.onDraw?.();   // (js/arrival.js: the flat stand-in may go)
  },
};

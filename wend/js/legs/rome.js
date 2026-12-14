// Wend — the rome leg: Rome at 12:10, painted in oil, as a view to take home.
//
// The device is focus, the one depth cue nothing else on the site uses. Three passages, all functions of p:
//   p 0.22–0.36  the table: the dark room on C deck, the painting thrown sharp onto a slab of pale travertine, a margin
//                of bare stone round it lit by the picture's own light (the obscura seam brings it here, over
//                p 0–0.22, through `lens`)
//   p 0.36–0.44  ashore: the picture grows from the table to full bleed (by 0.42) as the room falls away; the ship's
//                shadow appears on the road, short and straight down (it's noon); the warm noon grade comes up
//   p 0.44–1     the afternoon, in focus: the lens racks between the shore programme's four depths and holds on each
//                (travellers, arch, amphitheatre, the open country). Planes out of focus mix toward their soft copies,
//                and the ship's shadow on the road softens with the road; the image breathes up to 1.5% as real lenses
//                do; once the focus is past 3.5 the city goes thin and the country painted behind it comes through.
// Where the programme slip covers part of the painting, the painting makes room for it as the slip comes in (p 0.44–
// 0.47) and settles back as the slip is withdrawn (0.95–0.975): on portrait screens the slip is docked at the bottom
// and the painting lifts above it (the road and the country mirrored a little way below the frame, so the lift never
// shows an edge); on short landscape screens the slip is pinned at the right and the picture leans left, scaled about
// the screen's right edge, so what is in focus stays clear of it.
//
// Params (a seam may set them; reset every frame): lens 0..1 (the obscura's far-to-near focus; 1 = as painted),
// frame null | 0..1 (null: from p; 0 on the table, 1 full bleed). The obscura's inversion and mirror are drawn in the
// seam's own fragment, on tTo.
import { ease, span, smoothstep, lerp } from "../core.js";
import { table, DEPTH, sharp, ashore, rack, focusAt, room, slipIn, slipOut } from "../rome-room.js";

const K = 1.6;   // focus blur (lod) per unit of depth away from the focus

// the dark room round the table, and the slab: bare travertine round the picture, lit by the picture's own light
// (brightest at the picture's edge, falling off toward the slab's square arris)
const ROOM = /* glsl */ `
uniform vec4 uWin;     // the picture's window (the table's picture, growing to full bleed): x, y, w, h in CSS px
uniform float uM;      // the slab's margin of bare stone round it (0 once we've stepped out)
const vec3 DARK = vec3(0.0863, 0.0745, 0.0588);
const vec3 SLAB = vec3(0.773, 0.753, 0.561);
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec4 shade(vec2 px, vec2 f) {
  vec2 d = min(px - uWin.xy, uWin.xy + uWin.zw - px);       // > 0 inside the window, per axis
  float inside = smoothstep(-0.5, 0.5, min(d.x, d.y));
  vec2 o = max(-d, 0.0);                                    // how far outside it
  float away = max(o.x, o.y);
  float slab = 1.0 - smoothstep(uM - 0.5, uM + 0.5, away);
  float spill = exp(-length(o) / (0.8 * uM + 1.0));
  float vein = vnoise(vec2(px.x * 0.018, px.y * 0.3)) * 0.6 + vnoise(px * 0.21) * 0.4;   // travertine's bands and pits
  vec3 stone = SLAB * (0.7 + 0.18 * spill) * (0.92 + 0.12 * vein) * (1.0 - 0.28 * smoothstep(uM - 2.0, uM - 0.5, away));
  float a = 1.0 - inside;
  return vec4(mix(DARK, stone, slab) * a, a);
}`;

// a plane's box placed in a 16:9 rectangle (the table holds the whole frame)
const inRect = (box, T) => ({ x: T.x + box[0] * T.w, y: T.y + box[1] * T.h, w: box[2] * T.w, h: box[3] * T.h });
const mixRect = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) });
// a rect scaled by k about (cx, cy)
const about = (r, k, cx, cy) => ({ x: cx + (r.x - cx) * k, y: cy + (r.y - cy) * k, w: r.w * k, h: r.h * k });

// draw a plane over the rect R (CSS px); its pivot sits on its box's top-left corner (set in build). With an axis it
// is mirrored downward about the line y = axis (an apron under the frame)
function put(pl, R, o, axis = null) {
  const r = pl.rest;
  o.x = R.x - r.x;
  o.sx = R.w / r.w;
  if (axis == null) { o.y = R.y - r.y; o.sy = R.h / r.h; }
  else { o.y = 2 * axis - R.y - r.y; o.sy = -R.h / r.h; }
  pl.set(o);
}

// where the lens breathes about at each depth: the road, the arch, the amphitheatre through the middle arch, the view
const PIVOTS = [[0.5, 0.86], [0.5, 0.46], [0.505, 0.72], [0.5, 0.7]];

export default {
  id: "rome",
  planes: [0, 1, 2, 3, 4],
  extras: [],
  params: { lens: 1, frame: null },
  lite: false,

  build(ctx) {
    const { planes } = ctx.buildRest("rome");
    this.pl = [0, 1, 2, 3, 4].map((k) => planes[k]);
    // portrait only: the country and the road mirrored under the frame, each drawn under its own plane, so the frame's
    // cut edge (a band the holes masks mark) shows the mirrored paint and never the apron's own edge
    this.aprons = { 0: ctx.plane("rome", 0, { order: 9 }), 3: ctx.plane("rome", 3, { order: 35 }) };
    for (const pl of [...this.pl, this.aprons[0], this.aprons[3]]) pl.pivot = [pl.box[0], pl.box[1]];
    this.room = ctx.quad({ order: 60, fragment: ROOM, uniforms: { uWin: { value: new ctx.THREE.Vector4(0, 0, 1, 1) }, uM: { value: 0 } } });
    this.base = ctx.data("rome").grade;
    this.gk = -1;
  },

  layout() {},

  // the warm noon grade comes up as we step out; in the dark room the picture is exactly as painted
  grade(ctx, k) {
    k = Math.round(k * 50) / 50;
    if (k === this.gk) return;
    this.gk = k;
    const g = this.base, v = (x, one) => (Array.isArray(x) ? x.map((c) => lerp(one, c, k)) : lerp(one, x, k));
    ctx.grade({ lift: v(g.lift, 0), gamma: v(g.gamma, 1), gain: v(g.gain, 1), tint: [...g.tint.slice(0, 3), g.tint[3] * k] });
  },

  update(ctx, p, info) {
    const L = ctx.layout(), T = table(ctx.w, ctx.h), port = L.portrait, dock = room.dock;
    const fr = this.params.frame ?? ashore(p);
    const lens = this.params.lens;
    const a = rack(p), f = focusAt(p);
    const cap = ctx.phone || ctx.lite ? 2.5 : 3.0;
    const thin = a * ease.buoy(span(f, 3.5, 4.0));
    // focus breathing: nearer focus, a slightly larger image, about the in-focus depth's centre
    const b = 1 + 0.005 * a * (4 - f);
    const i = Math.min(2, Math.floor(f - 1)), t = f - 1 - i;
    const [cx, cy] = L.toScreen(lerp(PIVOTS[i][0], PIVOTS[i + 1][0], t), lerp(PIVOTS[i][1], PIVOTS[i + 1][1], t));
    // making room for the programme slip while it is in
    const held = slipIn(p) * (1 - slipOut(p));
    let lift = 0, lean = 1;
    if (port && dock.top > 0) {
      // docked at the bottom: the painting lifts, the travellers' feet just clear of the slip's top edge, following
      // that edge down as the slip is withdrawn (so the frame's cut edge stays under the paper, never in its perforation)
      const feet = L.toScreen(0.5, 0.955)[1], top = dock.top + slipOut(p) * (ctx.h - dock.top + 8);
      lift = Math.min(0.3 * ctx.h, Math.max(0, feet + 14 - top)) * slipIn(p);
    } else if (!port && dock.left > 0) {
      // pinned at the right: lean the picture left until the focus sits mid-way across the clear part (at most 1.25×)
      const want = (ctx.w - dock.left / 2) / Math.max(1, ctx.w - cx);
      lean = 1 + (Math.min(1.25, Math.max(1, want)) - 1) * held;
    }
    for (let k = 0; k < 5; k++) {
      const pl = this.pl[k];
      let r = mixRect(inRect(pl.box, T), pl.rest, fr);
      r = about(about(r, b, cx, cy), lean, ctx.w, cy);
      r.y -= lift;
      const lod = Math.max(3 * (1 - sharp(lens, k)), a * Math.min(cap, K * Math.abs(DEPTH[k] - f)));
      // Rome goes thin as the country comes through; on portrait screens the amphitheatre, which fills the middle of
      // the strip there, thins further so the view behind it reads
      const n = port && k === 1 ? 1.5 : 0.75;
      const alpha = DEPTH[k] < f ? 1 - n * smoothstep(0.5, 1.5, f - DEPTH[k]) * thin : 1;
      const o = { lod, alpha };
      if (k === 3) {
        // the ship's shadow on the road: noon, short and straight down; soft as the road goes out of focus
        const s = Math.min(1, lod / 3);
        o.shadow = { c: [0.5, 0.94], r: [0.08 * (1 + 0.12 * s), 0.0175 * (1 + 0.45 * s)], soft: Math.min(1, 0.55 + 0.45 * s), k: 0.5 * fr * (1 - 0.3 * s) };
      }
      put(pl, r, o);
      const ap = this.aprons[k];
      if (ap) {
        if (port && lift > 0.5) put(ap, r, { lod, alpha }, r.y + r.h - (1.5 * r.h) / (pl.box[3] * 288));
        else ap.set({ visible: false });
      }
    }
    // the room: dark outside the picture, the slab's bare stone round it, falling away as the picture grows to full
    // bleed (inset by the frame's cut edge, the band the holes masks mark: the room covers it while the frame shows,
    // and lets go of it as the picture reaches the screen's edges)
    const win = mixRect(T, { x: L.origin[0], y: L.origin[1], w: L.fw, h: L.fh }, fr);
    const e = ((2 * win.h) / 288) * Math.min(1, 10 * (1 - fr));
    this.room.uniforms.uWin.value.set(win.x + e, win.y + e, win.w - 2 * e, win.h - 2 * e);
    this.room.uniforms.uM.value = (T.m + e) * (1 - fr);
    this.room.visible = fr < 1;
    this.grade(ctx, fr);
  },

  dispose() {},
};

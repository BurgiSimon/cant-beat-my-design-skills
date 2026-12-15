// Wend — the figure leg: the Umber, 23:50, oil on a dark ground (owned by UMBER).
//
// Planes: z0 the dark, brushy ground with its painted shaft of light; THE UMBER, a type plane after z0 (#5F574C at
// 70%, weight 800), so the figure's head rises in front of it; z1 the draped figure, looking up, reaching. On portrait
// screens the figure is drawn to a head-and-arm crop in the upper part of the screen (layouts/figure.json) and his
// drape dissolves into the ground above its cut edge, so the night slips at the screen's foot sit on the painting.
//
// It is driven by three sections (info.sec):
//   umber    p 0–0.30    the dark: everything is umber with 6% of the painting in it (the nightfall plays over this)
//            p 0.30–0.70 the searchlight: the ship's lamp, a hard-edged ellipse of warm light the shape of the ship,
//                        enters beyond the right edge (the top on portrait screens), travels once across the dark, over
//                        his open hand at 0.55, and comes to rest exactly over the painted shaft, turned to its angle
//                        (`lamp`)
//            p 0.72–0.82 the eyes adjust: the ambient rises 6% → 100% and the lamp's warmth fades, so from 0.82 the
//                        frame is exactly as painted (the rest, 0.9): the lamp has joined the painted light
//            p 0.94–1    he turns toward the fares (below) and the painted name goes out
//   fares    the rest dimmed 50% toward umber, without the name; on landscape screens he steps 12% of the frame left and
//            grows 1.08 so his reach points into the fares' column. Still from p 0; over the section's last 60% of a
//            screen (at most its second half) he goes back to his place and the dark deepens toward the gangway's look
//   gangway  the rest dimmed 75%, without the name, in his place. Still.
// Every frame is a pure function of (p, sec) and the sizes. The lamp is lit in screen space by one hook on all three
// planes, so a portrait composition (the figure and the ground at different scales) is lit as one picture. His spot
// sits 1.5% of the frame higher and further left than the wall's: he is nearer the lamp.
import { span, clamp, lerp, ease } from "../core.js";
import { journey } from "../journey.js";
import { nameLift, place } from "../umber-name.js";
import { FARES_POSE } from "../umber-pose.js";

const UMBER = "#16130F";
const AMBIENT = 0.06;           // the light outside the lamp
const WARM = 0.06;              // the lamp's tint toward #F2D9A6, at most
const SOFT = 0.015;             // the lamp's edge, as a fraction of its radius
const GAIN = 0.3;               // the lamp lights what it falls on: up to 1.3× at its centre, 1× at its rim (a shoulder
                                // keeps pale skin from burning out); eased back to 1× as the eyes adjust
const NEAR = 0.015;             // his spot's offset toward the lamp, in frames
const ADJUST = [0.72, 0.82];    // the eyes adjust; from its end to ASIDE[0] the frame is exactly as painted
const ASIDE = [0.94, 1];        // the turn into the fares' look
const NAME_OUT = 0.6;           // the name is gone by this far into the turn (before his head reaches it)
const SETTLE = 0.6;             // screens of scrolling over which the fares look gives way to the gangway's
const CUT = 0.14;               // portrait: the drape dissolves over the last 14% of the frame above its cut edge

// the lamp's travel over p 0.30–0.70, as the curve's parameter: it slides in from beyond the edge (in sight by 0.40),
// gathers speed, is over his open hand at 0.55 (the curve's midpoint) and settles onto the shaft (a buoy's long tail)
const travel = hermite([[0, 0, 0.4], [0.25, 0.15, 0.8], [0.625, 0.5, 1.5], [1, 1, 0]]);

// the lamp, in screen space: inside the ellipse the painting, lit (a modest gain falling off from the centre, a touch
// warm), outside it the ambient, mixed toward umber (the dark the nightfall left behind) rather than black. uCut
// dissolves a plane above the frame's foot.
const HOOK = /* glsl */ `
uniform vec4 uLampA;   // centre x, y and radii (CSS px)
uniform vec4 uLampB;   // cos and sin of its turn, edge softness, ambient
uniform vec4 uLampC;   // warmth, this plane's offset x, y (CSS px), on
uniform float uLampG;  // its gain at the centre (0: none)
uniform vec2 uScr;     // the render target's height in device px, device px per CSS px
uniform float uCut;    // 0, or the band (frame v) over which this plane dissolves above its cut foot
vec4 shade(vec4 c, vec2 uv, vec2 f) {
  if (uCut > 0.0) c.a *= 1.0 - smoothstep(1.0 - uCut, 1.0, f.y);
  if (uLampC.w < 0.5) return c;
  vec2 px = vec2(gl_FragCoord.x, uScr.x - gl_FragCoord.y) / uScr.y;
  vec2 q = px - uLampA.xy - uLampC.yz;
  q = vec2(uLampB.x * q.x + uLampB.y * q.y, -uLampB.y * q.x + uLampB.x * q.y);
  float r = length(q / uLampA.zw), m = 1.0 - smoothstep(1.0 - uLampB.z, 1.0, r);
  // light falling on something: brightest at the centre, falling off to the rim; the darks gain most, the pale least
  float g = uLampG * max(0.0, 1.0 - r * r) * m;
  vec3 lit = c.rgb * (1.0 + g) / (1.0 + g * c.rgb);
  lit = mix(lit, vec3(0.949, 0.851, 0.651), uLampC.x * m);
  c.rgb = mix(vec3(0.0863, 0.0745, 0.0588), lit, mix(uLampB.w, 1.0, m));
  return c;
}`;

export default {
  id: "figure",
  planes: [0, 1],
  extras: [],
  params: {},
  lite: false,

  build(ctx) {
    const { planes, type } = ctx.buildRest("figure");
    this.z0 = planes[0];
    this.z1 = planes[1];
    this.type = type;
    this.nameAlpha = type?.block?.alpha ?? 0.7;
    // he steps aside and grows about his feet, so the cut at the frame's foot stays below the screen
    this.z1.pivot = [...FARES_POSE.pivot];
    // one lamp, shared; each plane has its own offset (and z1 its own dissolve on portrait screens)
    this.lampA = { value: [0, 0, 1, 1] };
    this.lampB = { value: [1, 0, SOFT, AMBIENT] };
    this.scr = { value: [1, 1] };
    this.gain = { value: 0 };
    this.own = new Map();
    this.cut = { value: 0 };
    for (const pl of [this.z0, this.z1, this.type].filter(Boolean)) {
      const c = { value: [0, 0, 0, 0] };
      this.own.set(pl, c);
      pl.hook = { glsl: HOOK, uniforms: { uLampA: this.lampA, uLampB: this.lampB, uLampC: c, uLampG: this.gain, uScr: this.scr, uCut: pl === this.z1 ? this.cut : { value: 0 } } };
    }
  },

  layout(ctx) {
    const L = ctx.layout("figure"), d = ctx.data("figure"), A = d.anchors;
    const r0 = L.rest(0), r1 = L.rest(1), b1 = d.planes.find((q) => q.z === 1).box;
    const on0 = (u, v) => [r0.x + u * r0.w, r0.y + v * r0.h];
    const on1 = (u, v) => [r1.x + ((u - b1[0]) / b1[2]) * r1.w, r1.y + ((v - b1[1]) / b1[3]) * r1.h];
    const fw = r0.w, fh = r0.h, w = ctx.w, h = ctx.h;
    const palm = on1(...A.palm), rest = on0(...A.shaft.at);
    const port = ctx.portrait;
    // where the lamp comes from (portrait: just above the screen's top, under the header, so its whole pass down the
    // screen is in sight from 0.30), and a point a little above his palm that it passes over
    const from = port ? [0.8 * w, -0.04 * h] : on0(1.25, 0.55);
    const via = port ? [palm[0] - 0.06 * w, palm[1] - 0.05 * h] : [palm[0], palm[1] - 0.03 * fh];
    // a quadratic Bézier from `from` to `rest` that passes `via` halfway
    const ctl = [2 * via[0] - (from[0] + rest[0]) / 2, 2 * via[1] - (from[1] + rest[1]) / 2];
    const k = port ? 0.72 : 1;
    // his spot, nearer the lamp: up and left, measured on his own plane's scale
    const s1 = r1.w / b1[2];
    this.geo = {
      from, ctl, rest, port,
      rx: 0.19 * fw * k, ry: 0.13 * fh * k,
      angle: (A.shaft.angle * Math.PI) / 180,
      near: [-NEAR * s1, -NEAR * s1 * (fh / fw)],
    };
    this.own.get(this.z1).value[1] = this.geo.near[0];
    this.own.get(this.z1).value[2] = this.geo.near[1];
    // portrait: his drape is cut at the frame's foot, which is on screen; it dissolves into the ground above the cut
    this.cut.value = port && r1.y + r1.h < h ? CUT : 0;
    // the cut is dissolved, never seen: ?holes skips that edge (only while uCut dissolves it)
    this.z1.fadeEdges = this.cut.value ? { bottom: true } : null;
  },

  // the lamp at p (the umber section): { x, y, rot, amb, warm } or null once the eyes have adjusted
  lampAt(p) {
    const g = this.geo;
    const adjust = ease.buoy(span(p, ADJUST[0], ADJUST[1]));
    if (adjust >= 1) return null;
    const u = travel(span(p, 0.3, 0.7)), v = 1 - u;
    return {
      x: v * v * g.from[0] + 2 * u * v * g.ctl[0] + u * u * g.rest[0],
      y: v * v * g.from[1] + 2 * u * v * g.ctl[1] + u * u * g.rest[1],
      // level at first (the ship's own shape), turning to the shaft's angle as it settles
      rot: g.angle * ease.trim(span(u, 0.15, 1)),
      amb: lerp(AMBIENT, 1, adjust),
      warm: WARM * (1 - adjust),
      gain: GAIN * (1 - adjust),
    };
  },

  // how far through the fares section's hand-over to the gangway's look (0..1), by scrolled distance: the section's
  // last SETTLE screens (at most its second half)
  handover(p) {
    const s = journey.sec("fares"), vh = journey.vh || innerHeight;
    const len = s?.len || 2 * vh, d = Math.min(SETTLE * vh, 0.5 * len);
    return ease.trim(clamp((p * len - (len - d)) / d));
  },

  update(ctx, p, info) {
    if (!this.geo) this.layout(ctx);
    const g = this.geo;
    // the look: 0 the rest, 1 the fares' (dimmed 50%, aside), 2 the gangway's (dimmed 75%, in his place)
    let lamp = null, look;
    if (info.sec === "fares") look = 1 + this.handover(p);
    else if (info.sec === "gangway") look = 2;
    else { lamp = this.lampAt(p); look = ease.trim(span(p, ASIDE[0], ASIDE[1])); }
    const dim = look <= 1 ? FARES_POSE.dim * look : lerp(FARES_POSE.dim, 0.75, look - 1);
    const aside = g.port || ctx.phone ? 0 : look <= 1 ? look : 2 - look;
    // the painted name belongs to the rest: it goes out as he turns, before his head crosses it, and stays out under
    // the fares' and the questions' headlines
    const name = 1 - clamp(look / NAME_OUT);

    this.scr.value[0] = Math.round(ctx.h * ctx.dpr);
    this.scr.value[1] = ctx.dpr;
    if (lamp) {
      this.lampA.value[0] = lamp.x; this.lampA.value[1] = lamp.y;
      this.lampA.value[2] = g.rx; this.lampA.value[3] = g.ry;
      this.lampB.value[0] = Math.cos(lamp.rot); this.lampB.value[1] = Math.sin(lamp.rot);
      this.lampB.value[3] = lamp.amb;
    }
    this.gain.value = lamp ? lamp.gain : 0;
    for (const c of this.own.values()) { c.value[0] = lamp ? lamp.warm : 0; c.value[3] = lamp ? 1 : 0; }

    const tint = dim > 0 ? [UMBER, dim] : undefined;
    this.z0.set({ tint });
    // the name comes down out from under the header on short screens (js/umber-name.js)
    const tg = this.type?.geo;
    if (tg !== this.tgeo) {
      this.tgeo = tg; this.lift = tg ? nameLift(tg.y - tg.cap) : 0;
      if (tg) place(tg.y + this.lift);
    }
    // alpha is always passed: keys left out of set() return to rest
    this.type?.set({ alpha: this.nameAlpha * name, visible: name > 0.001, y: this.lift || 0, ...(tint ? { tint } : {}) });
    this.z1.set({ tint, dx: FARES_POSE.dx * aside, s: 1 + (FARES_POSE.s - 1) * aside });
  },

  dispose() { this.geo = null; this.tgeo = null; },
};

// a monotone cubic Hermite curve through [x, y, slope] keys (x ascending, 0..1)
function hermite(K) {
  return (x) => {
    if (x <= 0) return K[0][1];
    if (x >= 1) return K[K.length - 1][1];
    let i = 0;
    while (x > K[i + 1][0]) i++;
    const [x0, y0, m0] = K[i], [x1, y1, m1] = K[i + 1], d = x1 - x0, t = (x - x0) / d, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * d * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * d * m1;
  };
}

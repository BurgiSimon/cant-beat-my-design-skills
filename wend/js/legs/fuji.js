// Wend: the fuji leg. The Snow Coast at 15:05, printed in four blocks, and the handscroll.
//
// p 0.24–0.32  `printed`: the print exactly as printed (the skein brings it in over p 0–0.18 and it is already at
//              rest; the cranes of the skein are the seam's, drawn over it).
// p 0.32–0.88  the handscroll. Like an emaki, the view travels right to left along a strip that runs on to the left
//              of the painting, while you scroll down. Each block moves at its own speed against the pines (1.0):
//              the seigaiha sky 0.15, the SNOW COAST type 0.38, Fuji and the low hills 0.55 (Fuji is out of sight
//              by p 0.6). Past the painting's cut edge the forest and the hills are carried on by their own blocks,
//              then each comes to its natural end, the hills in a spit and the forest in its last trees, and only
//              the seigaiha is left on the left: the sea the print was drawing all along.
//              The eight painted cranes overtake us (they fly 1.4 × our distance, so on screen they move left at
//              0.4), rising and falling with the distance they fly and beating one page of their flipbook per
//              distance flown, each on its own beat. The painted name drifts right at 0.38 and fades as it reaches
//              the right edge, so it never stands in pieces beside the crew.
// p 0.74–1     a small skein of seven comes up from behind and flies on out over the sea while the land comes to rest
//              (the land's speed ramps down to 0.88, the skein's eases into p 1): the section ends as it began, with
//              cranes in a V.
// p 0.88–1     `coast`: the sea, the last of the land on the right (the hills' foot sinks into the sea in a bokashi),
//              the skein going out ahead. The ship turns for home here (the whip, in the next section, starts from
//              the p 1 frame).
// The pan is one smooth function of p: it eases out of `printed` and settles into `coast` (its speed ramps up over
// p 0.32–0.40 and down over 0.62–0.88), so a move never stops dead at a plateau.
//
// Params: none (the skein draws over the rest; the whip reads p 1).
import { hash, smoothstep } from "../core.js";
import { ATLAS, CRANE, PAGE, PAIR_SECOND, pageOf, putCrane, paintedBeak } from "../snowcoast-cranes.js";

// speeds against the pines, and how far the pines travel (frame widths)
const SKY = 0.15, TYPE = 0.38, LAND = 0.55, OVER = 0.4;
const TRAVEL = { land: 2.6, port: 1.35 };
// the pan's speed ramps: up over a0–a1, down over d0–d1
const [A0, A1, D0, D1] = [0.32, 0.4, 0.62, 0.88];
// the cranes' rise and fall: amplitude and wavelength, L px of flight
const RISE = 12, WAVE = 1100;

// ∫ smoothstep: 0 → 1/2 over t 0..1
const S = (t) => t * t * t - (t * t * t * t) / 2;
const TOTAL = (A1 - A0) / 2 + (D0 - A1) + (D1 - D0) / 2;
// how far along the handscroll, 0 at `printed` → 1 at `coast` (the integral of the speed ramps, normalised)
export function pan(p) {
  let x;
  if (p <= A0) x = 0;
  else if (p < A1) x = (A1 - A0) * S((p - A0) / (A1 - A0));
  else if (p < D0) x = (A1 - A0) / 2 + (p - A1);
  else if (p < D1) { const t = (p - D0) / (D1 - D0); x = (A1 - A0) / 2 + (D0 - A1) + (D1 - D0) * (t - S(t)); }
  else x = TOTAL;
  return x / TOTAL;
}

// the sky: the seigaiha, mirrored where the strip runs on past its left edge. Not about the cut edge itself but about
// the axis of a scallop just inside it (the pattern is symmetric there, so the mirror is nearly invisible); the few
// columns left of that axis go over to their mirror image in the first moments of the move, while they are still at
// the far left and barely moving (at rest: exactly as painted; a slower change shows as a ghosted band). uSky (declared
// by the plane): how far the sky has moved right (frame widths); AXIS: 200 px of 2048, a scallop's axis.
const SEA = /* glsl */ `
const float AXIS = 0.097656;
vec4 shade(vec4 c, vec2 uv, vec2 f) {
  if (uSky <= 0.0) return c;
  float w = f.x - uSky, v = 1.0 - f.y;
  vec4 m = texture(map, vec2(2.0 * AXIS - w, v));
  if (w < 0.0) return m;
  vec4 o = texture(map, vec2(w, v));
  return w < AXIS ? mix(o, m, smoothstep(0.0, 0.3 * AXIS, uSky)) : o;
}`;

// The strips. Each is a chain of pieces of the painting's own block, laid right to left from its cut edge: a piece
// is a run of columns read forwards or backwards (a mirrored run is a different stand of trees, not an inkblot), and
// the chains only join where the two sides agree (the forest at canopy valleys of the same height, the hills where
// their ridge and snow line meet). Each join is an overlap: over F px the piece on the left runs on under its
// neighbour and the two are mixed, the darker ink winning in the middle, so the seam wanders along the drawing
// instead of standing as a straight cut. The last piece is the block's own natural end, turned to face the coast.
// Past it: nothing (the seigaiha). At rest the painting is exactly as printed; its cut edge opens as the strip moves.
// uShift: how far the strip has moved right (frame widths); uEdge: how far the chain runs on under the painting's cut
// edge (L px; 0 at rest); both declared by the plane. uSeg[32] (declared here: its value is a Float32Array): the pieces,
// right to left, (left end x, source column there, direction, row shift), L px. gx, gy: the source's uv gradients (one
// for every piece: they only move or mirror it); lap: whether the pieces being read are in a join's overlap.
const CHAIN = (F, gain) => /* glsl */ `
uniform vec4 uSeg[32];
vec2 gx, gy;
bool lap;
vec4 straight(vec4 c) { return c.a > 1e-4 ? vec4(c.rgb / c.a, c.a) : vec4(0.0); }
float ink(vec4 q) { return (q.r + q.g + q.b) / 3.0 + 1.0 - q.a; }
vec4 join(vec4 l, vec4 r, float t) {
  float k = clamp(t + (ink(l) - ink(r)) * ${gain.toFixed(2)} * 4.0 * t * (1.0 - t), 0.0, 1.0);
  return mix(l, r, k * k * (3.0 - 2.0 * k));
}
vec4 piece(int i, float x, float row);
vec4 chain(float x, float row) {
  int i = 31;
  for (int j = 0; j < 31; j++) if (x >= uSeg[j].x) { i = j; break; }
  float t = (x - uSeg[i].x) / ${F.toFixed(1)};
  lap = t < 1.0 && i < 31;
  vec4 r = piece(i, x, row);
  r = lap ? join(piece(i + 1, x, row), r, t) : r;
  lap = false;
  return r;
}
void grads(vec2 f, float W, float H) {
  gx = vec2(dFdx(f.x) * 2048.0 / W, dFdx(f.y) * 1143.0 / H);
  gy = vec2(dFdy(f.x) * 2048.0 / W, dFdy(f.y) * 1143.0 / H);
}`;

// the pines: z3 as painted, then the forest (cols 0–622 of z3, without the gnarled pine) carried on. A piece leaves out
// the gnarled pine (its tuft and the tips of its lowest boughs), and, in a join's overlap, the tips of the big tree
// that a valley join cuts (inside a piece that tree is whole).
const PINES = /* glsl */ `
${CHAIN(24, 1.2)}
const float W = 2048.0, H = 592.0, TOP = 551.0;
vec4 at(float col, float row) {
  return textureGrad(map, vec2(col / W, 1.0 - row / H), gx, gy) * step(0.0, row) * step(row, H);
}
vec4 piece(int i, float x, float row) {
  vec4 s = uSeg[i];
  float col = s.y + s.z * (x - s.x);
  bool off = s.z == 0.0 || col > 622.0 || (col >= 528.0 && row < 545.0) || (col >= 605.0 && row < 575.0)
    || (lap && col > 136.0 && col < 145.0 && row < 481.0);
  return off ? vec4(0.0) : at(col, row - s.w);
}
vec4 shade(vec4 c, vec2 uv, vec2 f) {
  if (uShift <= 0.0) return c;
  grads(f, W, H);
  float x = (f.x - uShift) * 2048.0, row = f.y * 1143.0 - TOP;
  if (x < 0.0) return straight(chain(x, row));
  vec4 o = at(x, row);
  return straight(x < uEdge ? join(chain(x, row), o, x / uEdge) : o);
}`;

// the land: Fuji and the low hills (z1), then the hills (cols 922–1464 of z1) carried on. z1's cut edge is lower
// and softer than the hills further right, so the first piece is eased into its profile (ridge, snow line, foot)
// over its last R px. foot(): the hills' foot (z1's own bottom edge, flat, which the painting hides behind the forest)
// is never shown as a cut: out past the cut edge it sinks into the sea in a bokashi over its last rows.
const LANDS = /* glsl */ `
${CHAIN(48, 1.0)}
const float W = 1592.0, H = 425.0, TOP = 619.0, R = 240.0, FOOT = 409.0;
const vec3 S = vec3(263.0, 333.0, 408.0), D = vec3(260.0, 302.0, 407.0);
vec4 at(float col, float row) {
  return textureGrad(map, vec2(col / W, 1.0 - row / H), gx, gy) * step(0.0, row) * step(row, H) * step(0.0, col) * step(col, W);
}
float foot(float x, float r) { return 1.0 - smoothstep(FOOT - 36.0, FOOT, r) * smoothstep(0.0, -360.0, x); }
vec4 piece(int i, float x, float row) {
  vec4 s = uSeg[i];
  return s.z == 0.0 ? vec4(0.0) : at(s.y + s.z * (x - s.x), row - s.w) * foot(x, row - s.w);
}
float ease(float y, float x) {
  vec3 d = mix(S, D, smoothstep(-R, 0.0, x));
  if (y < d.x) return y - d.x + S.x;
  if (y < d.y) return S.x + (y - d.x) * (S.y - S.x) / (d.y - d.x);
  if (y < d.z) return S.y + (y - d.y) * (S.z - S.y) / (d.z - d.y);
  return y - d.z + S.z;
}
vec4 shade(vec4 c, vec2 uv, vec2 f) {
  grads(f, W, H);
  float x = (f.x - uShift) * 2048.0, row = f.y * 1143.0 - TOP;
  if (x < 0.0) return uShift > 0.0 ? straight(chain(x, ease(row, x))) : vec4(0.0);
  vec4 o = at(x, row);
  return straight(x < uEdge ? join(chain(x, ease(row, x)), o, x / uEdge) : o);
}`;

// the chains (source columns, L px): [left end, right end] of each piece, right to left; the hills also shift
// their piece's rows. A piece runs forwards where left < right. The joins are matched in the middle of each overlap.
const FOREST = [[18, 225], [382, 222], [485, 261], [147, 362], [18, 261], [442, 222], [254, 513], [147, 388], [18, 254],
  [388, 222], [254, 485], [147, 362], [442, 261], [310, 513], [18, 261], [382, 222], [485, 310], [147, 362], [18, 254],
  [382, 222], [442, 282], [282, 513], [176, 428], [18, 282], [382, 222], [485, 282], [147, 362]];
const HILLS = [[1190, 922, 0], [1428, 1192, -1], [1260, 1052, 24], [1176, 1464, 14], [1080, 1268, 6], [1188, 1412, -8],
  [1092, 1280, -11], [1464, 1284, -24], [1088, 1280, -10], [1464, 1284, -24], [1088, 1268, -13], [1172, 1408, -24],
  [968, 1168, -23]];
// the ends: after piece k, the block's natural end can follow from this column (and row shift) of the source; the
// forest's end is its last trees (z3 col 630 → the valley), the hills' their spit (z1 col 1600 → the column)
const FOREST_END = [0, 428, 442, 0, 0, 442, 428, 0, 0, 428, 428, 0, 442, 428, 0, 428, 442, 0, 0, 428, 442, 428, 0, 0, 428, 442, 0];
const HILLS_END = [[1268, -6], [1364, 0], [1260, 24], [1268, 6], [1416, -10], [1268, -14], [1416, -24], [1268, -13],
  [1416, -24], [1268, -13], [1416, -27], [1280, -30], null];
// where the coast is at p 1 (fractions of the view's width): the forest's last trees, the hills' spit
// (the forest reaches further out than the hills behind it, so its tall trees hide the hills' foot)
const COAST = { forest: 0.3, hills: 0.4 };

// the chain whose natural end lands nearest `target` (strip x, L px), as the hook's uniform: (x0, col, dir, dy) × 32
function strip(chain, ends, half, tail, tip, target) {
  let J = 0, best = null;
  chain.forEach((p, k) => {
    J -= Math.abs(p[1] - p[0]);
    const e = ends[k];
    if (!e) return;
    const col = Array.isArray(e) ? e[0] : e;
    const at = J - (tip - col);
    if (!best || Math.abs(at - target) < Math.abs(best.at - target)) best = { at, k, e };
  });
  const pieces = chain.slice(0, best.k + 1);
  pieces.push(Array.isArray(best.e) ? [tail, ...best.e] : [tail, best.e]);
  const out = new Float32Array(128);
  J = 0;
  pieces.forEach(([va, vb, dy = 0], i) => {
    const d = vb > va ? 1 : -1;
    J -= Math.abs(vb - va);
    out.set([J, va - half * d, d, dy], 4 * i);
  });
  for (let i = pieces.length; i < 32; i++) out.set([-1e6, 0, 0, 0], 4 * i);
  return out;
}

// the painted cranes: sprite, flipbook, page at rest, and where in its beat it is (L px of flight; it turns its
// first page after PAGE − beat). Sprite 3 is a pair: entry 4 is its second crane; the two share a beat and split at
// their first page.
const PAINTED = [
  { i: 0, book: 1, phase: 0, beat: 0 }, { i: 1, book: 1, phase: 1, beat: 31 }, { i: 2, book: 0, phase: 2, beat: 13 },
  { i: 3, book: 2, phase: 0, beat: 40, pair: "lead" }, { i: 3, book: 1, phase: 2, beat: 40, pair: "second" },
  { i: 4, book: 0, phase: 1, beat: 22 }, { i: 5, book: 2, phase: 0, beat: 7 }, { i: 6, book: 0, phase: 0, beat: 35 },
];
// seven more come up from behind once Fuji has gone, a small skein of their own, and when the land has come to rest
// at the coast they fly on out over the sea: over p FLY they cross a further FLY_W of the view and climb FLY_UP of
// it, easing into the coast at p 1 (so the end of the scroll is never a held, empty frame; the section opens and
// closes with a skein). AT: the lead's place at the coast (fractions of the view); each crane's place behind it
// (L px back and out, so the V keeps its shape at every size) and its flipbook.
const FLY = [0.74, 1], FLY_W = 0.8, FLY_UP = 0.07, AT = [0.17, 0.4];
const LATE = [
  { at: [0, 0], book: 2, phase: 1, k: 1.05, beat: 18 }, { at: [84, -30], book: 0, phase: 3, k: 0.95, beat: 44 },
  { at: [78, 38], book: 1, phase: 0, k: 1.0, beat: 3 }, { at: [170, -64], book: 0, phase: 2, k: 0.9, beat: 27 },
  { at: [160, 72], book: 1, phase: 1, k: 0.95, beat: 11 }, { at: [262, -92], book: 2, phase: 3, k: 0.85, beat: 36 },
  { at: [236, 110], book: 0, phase: 0, k: 0.9, beat: 8 },
];

export default {
  id: "fuji",
  planes: [0, 3],
  // z1 is drawn by the land's own surface (it carries the hills on past the cut edge), so it is preloaded for it
  extras: [{ file: "planes/fuji-z1-{tier}.webp", wrap: "mirror" }, ATLAS],
  params: {},
  lite: false,

  build(ctx) {
    const { planes, type } = ctx.buildRest("fuji");
    this.type = type;
    const seg = () => ({ value: new Float32Array(128) });
    this.u = {
      sky: { uSky: { value: 0 } },
      pines: { uShift: { value: 0 }, uEdge: { value: 0 }, uSeg: seg() },
      land: { uShift: { value: 0 }, uEdge: { value: 0 }, uSeg: seg() },
    };
    planes[0].hook = { glsl: SEA, uniforms: this.u.sky };
    this.pines = planes[3];
    this.pines.hook = { glsl: PINES, uniforms: this.u.pines };
    // the land: one surface over the whole width the strip can cover (and a little above and below z1's box, for
    // the pieces whose rows are shifted), whose map is z1
    this.land = ctx.tile("planes/fuji-z1-{tier}.webp", { order: 20, box: [-0.3, 0.51, 1.6, 0.435] });
    this.land.hook = { glsl: LANDS, uniforms: this.u.land };
    this.data = ctx.data("fuji");
    this.cranes = ctx.instances({ count: PAINTED.length + LATE.length, map: ctx.extra(ATLAS), order: 30, fragment: CRANE });
  },

  layout(ctx) {
    const L = ctx.layout("fuji");
    const uL = L.fromScreen(0, 0)[0], vw = L.fromScreen(ctx.w, 0)[0] - uL;
    this.travel = L.portrait ? TRAVEL.port : TRAVEL.land;
    // each strip ends where its natural end lands nearest its place at the coast (strip x at p 1, L px)
    const W = this.data.frame.l[0];
    this.u.pines.uSeg.value = strip(FOREST, FOREST_END, 12, 630, 620, (uL + COAST.forest * vw - this.travel) * W);
    this.u.land.uSeg.value = strip(HILLS, HILLS_END, 24, 1600, 1575, (uL + COAST.hills * vw - LAND * this.travel) * W);
    // the painted cranes' beaks at rest; the late skein's lead at rest (off to the right), in frame uv
    this.rest = PAINTED.map((c) => paintedBeak(L, this.data, c.i, c.pair === "second" ? PAIR_SECOND : undefined));
    this.late = [uL + (AT[0] + FLY_W) * vw + OVER * this.travel, AT[1]];
  },

  update(ctx, p, info) {
    const L = ctx.layout("fuji"), d = this.data, k = L.scale, W = d.frame.l[0];
    const P = pan(p) * (this.travel || TRAVEL.land);
    this.u.sky.uSky.value = SKY * P;
    // the painted name drifts right as the view travels, and fades as it reaches the right edge (faint once a
    // letter's width has gone over, gone at an eighth), so it is never left on screen in pieces
    const t = this.type;
    if (t) {
      const x = TYPE * P * L.fw, g = t.geo;
      let a = 1;
      if (g) {
        if (this.ink?.g !== g) {
          const r = g.lefts.map((l, i) => [l, l + g.m.lines[i].width * g.k]);
          this.ink = { g, l: Math.min(...r.map((e) => e[0])), r: Math.max(...r.map((e) => e[1])) };
        }
        a = 1 - smoothstep(-0.03, 0.12, (this.ink.r + x - ctx.w) / (this.ink.r - this.ink.l));
      }
      t.set({ x, alpha: a * (t.block?.alpha ?? 1) });
    }
    // the cut edges open as the strips move (at rest the chains are not drawn at all)
    this.u.pines.uShift.value = P;
    this.u.pines.uEdge.value = Math.min(24, P * W);
    this.u.land.uShift.value = LAND * P;
    this.u.land.uEdge.value = Math.min(48, LAND * P * W);

    // the cranes: dist is how far each has flown past us, in L px (the same at every size)
    const dist = OVER * P * W;
    const dx = -OVER * P * L.fw;
    let n = 0;
    PAINTED.forEach((c, j) => {
      const [bx, by] = this.rest[j];
      // the pair rises and falls as one
      const ph = hash((c.pair ? 3 : j) * 3.1 + 0.4) * 6.283;
      const y = by + RISE * k * (Math.sin((6.283 * dist) / WAVE + ph) - Math.sin(ph));
      const f = dist + c.beat;
      if (f < PAGE) {
        // before its first page each crane is drawn as painted (the pair in one piece, by its leader)
        if (c.pair === "second") this.cranes.set(n, [0, 0, 0, 0], [0, 0, 0, 0]);
        else putCrane(this.cranes, n, d, c.i, bx + dx, y, k);
      } else putCrane(this.cranes, n, d, pageOf(c.book, c.phase, f), bx + dx, y, k);
      n++;
    });
    // the late skein flies on past the land's end: FLY_W of the view further, climbing a little, into the coast at p 1
    const fly = smoothstep(FLY[0], FLY[1], p), fx = -FLY_W * ctx.w * fly, fy = FLY_UP * ctx.h * (1 - fly);
    const fdist = dist - fx / k;
    const [lx, ly] = L.toScreen(...this.late);
    LATE.forEach((c, j) => {
      const bx = lx + c.at[0] * k, by = ly + c.at[1] * k;
      const ph = hash(j * 5.7 + 1.3) * 6.283;
      const kk = k * c.k;
      putCrane(this.cranes, n++, d, pageOf(c.book, c.phase, fdist + c.beat), bx + dx + fx,
        by + fy + RISE * kk * Math.sin((6.283 * fdist) / WAVE + ph), kk);
    });
    this.cranes.commit();
  },

  dispose() {},
};

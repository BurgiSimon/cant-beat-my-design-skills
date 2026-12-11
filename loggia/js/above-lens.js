// Room II — the lens: what the ring's numbers mean to the camera, and what the camera does to each plane.
//
// The engine's dolly zoom (d.set({ dolly: k })) backs the camera off to k times its distance from the lookout and
// narrows the lens to match, so his plane (the scene's focusZ) keeps its size and place, and a plane hung b behind him
// is scaled by S = k(a + b) / (ak + b), a being the camera's rest distance from him (negative b: in front, it shrinks).
// The farther a plane, the nearer S comes to k itself: a thing a long way off grows exactly with the focal length.
//
// As painted, the planet and the sky hang only a few units behind him, so the most a dolly zoom could do to them was
// a third again. They are not a few units off: they are a long way off. So they are hung where they belong (pose.z,
// moved with the camera so that they appear exactly as at that distance, FAR), the sky farther than the planet, and
// at 300 mm the planet is more than twice the size it was painted. A long lens grows a far thing about the point it
// is aimed at; past 50 mm the camera is aimed at the planet (its far planes are scaled about the planet's centre,
// AXIS), so the planet grows where it hangs and fills the sky behind him instead of sliding out of the panel's corner.
// The cloud sea is the near ground: it keeps the scene's own depths, hung half as deep again (d.set({ depth })).
//
// The limits are the planes' edges, not taste. The panel shows the middle 1 / OVERSCAN of the painting across (and,
// on short screens, a little less of its top), so in any plane the window is his window scaled by 1/S:
//   wide (k < 1)   the far planes shrink about the centre: the sky's top and sides, then the planet's top   → k ≥ 0.77
//   long (k > 1)   the cloud sea's front shrinks: its bottom edge and front corners (with the wires' swing)  → k ≤ 3
// (past 3 the cloud sea's front edge would rise into the panel; the engine's dolly is meant to stop there too). The
// model that found these numbers is in the report; a sweep of the real camera at every size checks every edge.
import { SCENES } from "./scenes.js";

const SC = SCENES.astronaut;
const D = 5; // the engine's camera rest distance from z = 0
const AF = D - SC.focusZ; // the camera's rest distance from him
export const A = SC.frame[0] / SC.frame[1];
export const OVERSCAN = 1.3; // the window on his plane: the middle 1 / 1.3 = 77% of the painting, each way
export const DEPTH = 1.5; // the cloud sea hung half as deep again (its front edge is the long end's limit)
export const K_MIN = 0.77; // 18 mm: the camera at 0.77 of its painted distance (the sky's edges are just out of sight)
export const K_MAX = 3; // 300 mm: three times as far (the cloud sea's front edge is just out of sight)
const FAR = [80, 30]; // world units behind him: the sky (z 0) and the planet (z 1), "a long way off"
// the planet's centre, on the screen (his plane's frame heights from the frame's centre, x right, y up): the far planes
// grow about it once the lens is long (fitted to the planet's painted disc: frame uv 0.766, 0.236, radius 0.335)
const AXIS = [(0.766 - 0.5) * A, 0.5 - 0.236];

// the ring, as engraved on a zoom lens; and the four stops where a caption is lettered in
export const F_MIN = 18;
export const F_MAX = 300;
export const F_AS_PAINTED = 50; // the planes compose exactly as painted here (k = 1)
export const MARKS = [18, 24, 28, 35, 50, 70, 85, 105, 135, 200, 300];
export const STOPS = [18, 50, 135, 300];

// the ring turns evenly in the logarithm of the focal length, as zoom rings are engraved
const LN = Math.log(F_MAX / F_MIN);
export const ringOf = (f) => Math.log(f / F_MIN) / LN; // focal length → ring position 0..1
export const focalOf = (t) => F_MIN * Math.exp(t * LN); // and back

// the camera's distance (k) along the ring: a smooth, monotone curve (in ln k) through the four stops. A real lens
// would need k = f / 50, from 0.36 to 6; the planes allow 0.77 to 3, so the ring's scale is compressed to fit,
// keeping 50 mm exactly as painted and 135 mm at twice the distance.
const KNOTS = [
  [ringOf(18), Math.log(K_MIN)],
  [ringOf(50), 0],
  [ringOf(135), Math.log(2)],
  [ringOf(300), Math.log(K_MAX)],
];
const TANGENTS = (() => {
  // Fritsch–Carlson: tangents that keep a cubic Hermite curve from overshooting between the knots
  const s = KNOTS.slice(1).map(([x, y], i) => (y - KNOTS[i][1]) / (x - KNOTS[i][0]));
  return KNOTS.map((_, i) => (i === 0 ? s[0] : i === KNOTS.length - 1 ? s[s.length - 1] : (2 * s[i - 1] * s[i]) / (s[i - 1] + s[i])));
})();
export function dollyOf(t) {
  t = Math.min(1, Math.max(0, t));
  let i = 0;
  while (i < KNOTS.length - 2 && t > KNOTS[i + 1][0]) i++;
  const [x0, y0] = KNOTS[i];
  const [x1, y1] = KNOTS[i + 1];
  const h = x1 - x0;
  const u = (t - x0) / h;
  const u2 = u * u;
  const u3 = u2 * u;
  const y = (2 * u3 - 3 * u2 + 1) * y0 + (u3 - 2 * u2 + u) * h * TANGENTS[i] + (-2 * u3 + 3 * u2) * y1 + (u3 - u2) * h * TANGENTS[i + 1];
  return Math.exp(y);
}

// how large a plane hung b behind him appears at dolly k, against how it was painted (his plane: exactly 1)
const scaleAt = (k, b) => (k * (AF + b)) / (AF * k + b);
// and the cloud sea, at frame height v (it recedes: 0.35 in front of him at the bottom, 2.6 behind at its horizon)
export function cloudScaleAt(k, v) {
  const L = SC.layers[2];
  const q = (v - L.box[1]) / L.box[3];
  const z = L.zTop + (L.zBottom - L.zTop) * q;
  return scaleAt(k, (SC.focusZ - z) * DEPTH);
}

/**
 * Where a far plane (0 the sky, 1 the planet) is put at dolly k so that it appears exactly as a plane FAR[z] behind him
 * would, grown about AXIS on long lenses: its scale S and its pose (x, y in its own frame widths and heights, z in world
 * units toward the camera).
 */
export function farPose(z, k) {
  const b = (SC.focusZ - SC.layers[z].z) * DEPTH; // where it rests (the engine scales every depth by DEPTH)
  const S = scaleAt(k, FAR[z]);
  // toward the camera by as much as it takes to appear at S from where it rests (at k = 1: nothing)
  const pz = AF * k + b - (k * (AF + b)) / S;
  // past 50 mm the axis comes over to the planet, smoothly (the offset grows as (k - 1)² from rest)
  const w = Math.min(1, Math.max(0, (k - 1) / 0.6));
  const ox = (1 - S) * AXIS[0] * w;
  const oy = (1 - S) * AXIS[1] * w;
  return { S, x: ox / (A * S), y: -oy / S, z: pz };
}
/** Undo farPose for a point on the screen (his plane's frame uv) → the frame uv it lands on in far plane z. */
export function farFrame(z, k, u, v) {
  const p = farPose(z, k);
  const X = ((u - 0.5) * A - p.x * A * p.S) / p.S;
  const Y = (0.5 - v + p.y * p.S) / p.S;
  return [0.5 + X / A, 0.5 - Y];
}

// where the stops sit on the ring, and which caption (if any) is lettered in at a ring position
export const STOP_T = STOPS.map(ringOf);
const BAND = 0.05; // how near a stop the ring must be for its caption (ring units)
export function stopAt(t) {
  for (let i = 0; i < STOP_T.length; i++) if (Math.abs(t - STOP_T[i]) <= BAND) return i;
  return -1;
}

// ── the scroll through the pin, as the ring feels it: it moves between the stops and rests a beat at each, like the
// click stops of a lens, so every caption can be read; the moves have the camera's ease ──
const HOLD = [0.08, 0.1, 0.1, 0.08]; // of the pin, resting at 18, 50, 135 and 300 mm
const MOVE = 1 - HOLD.reduce((s, h) => s + h, 0);
const SEGS = (() => {
  const out = [];
  let p = 0;
  for (let i = 0; i < STOP_T.length; i++) {
    out.push({ p0: p, p1: (p += HOLD[i]), t0: STOP_T[i], t1: STOP_T[i] });
    if (i < STOP_T.length - 1) {
      const span = STOP_T[i + 1] - STOP_T[i];
      out.push({ p0: p, p1: (p += MOVE * span), t0: STOP_T[i], t1: STOP_T[i + 1] });
    }
  }
  return out;
})();
export const inOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
/** The ring position for a progress through the pin (0..1). */
export function ringAtScroll(p) {
  p = Math.min(1, Math.max(0, p));
  for (const s of SEGS) {
    if (p > s.p1 && s !== SEGS[SEGS.length - 1]) continue;
    if (s.t0 === s.t1) return s.t0;
    return s.t0 + (s.t1 - s.t0) * inOut((p - s.p0) / (s.p1 - s.p0));
  }
  return 1;
}
/** The progress through the pin that brings the ring to t (the middle of a rest, if t is a stop). */
export function scrollAtRing(t) {
  t = Math.min(1, Math.max(0, t));
  for (const s of SEGS) if (s.t0 === s.t1 && Math.abs(t - s.t0) < 1e-4) return (s.p0 + s.p1) / 2;
  for (const s of SEGS) {
    if (s.t0 === s.t1 || t < s.t0 || t > s.t1) continue;
    // invert the eased move (it is monotone): a few halvings are plenty for a scroll position
    let lo = 0;
    let hi = 1;
    const x = (t - s.t0) / (s.t1 - s.t0);
    for (let i = 0; i < 24; i++) {
      const m = (lo + hi) / 2;
      if (inOut(m) < x) lo = m;
      else hi = m;
    }
    return s.p0 + ((s.p1 - s.p0) * (lo + hi)) / 2;
  }
  return t <= 0 ? 0 : 1;
}

// ── where a point of a near plane lands on the canvas, from the camera the engine drew its last frame with ──
// The same sums as the engine's project() (Diorama.#world, for his plane and the cloud sea: no hinges, no explode),
// but in the canvas's own CSS px and without asking the page where the canvas is: the frame loop reads no layout.
// cam: d.cam (its view-projection), cw/ch: d.cw/d.ch (the canvas's CSS size, kept by the engine), time: d.time (his
// rock floats), swing: d.view.swing (the shell's wires), pose: d.pose(z) or null for the plane at rest.
export function worldOf(z, u, v, { pose = null, swing = 0, time = 0 } = {}) {
  const L = SC.layers[z];
  const zt = SC.focusZ + ((L.z ?? L.zTop) - SC.focusZ) * DEPTH;
  const zb = SC.focusZ + ((L.z ?? L.zBottom) - SC.focusZ) * DEPTH;
  const zAt = (q) => zt + (zb - zt) * q;
  const zz = zAt(Math.min(1, Math.max(0, (v - L.box[1]) / L.box[3])));
  const s = (D - zz) / D;
  let x = (u - 0.5) * A * s;
  let y = (0.5 - v) * s;
  // the swing: its own roll and the wires' (stronger toward the front), about a pivot on the plane (top centre)
  const roll = (pose?.roll ?? 0) + (z > 0 ? swing * (0.5 + z / (SC.layers.length - 1)) : 0);
  if (roll) {
    const pv = pose?.roll ? pose.pivot ?? [0.5, 0] : [0.5, 0];
    const sp = (D - zAt(pv[1])) / D;
    const px = (L.box[0] + pv[0] * L.box[2] - 0.5) * A * sp;
    const py = (0.5 - (L.box[1] + pv[1] * L.box[3])) * sp;
    const c = Math.cos(roll);
    const sn = Math.sin(roll);
    const qx = x - px;
    const qy = y - py;
    x = px + qx * c - qy * sn;
    y = py + qx * sn + qy * c;
  }
  // his island floats (the engine's "float" drift, in world units)
  if (L.fx === "float") {
    x += Math.sin(time * 0.31) * 0.004;
    y += Math.sin(time * 0.7) * 0.008;
  }
  return [x + (pose?.x ?? 0) * A * s, y - (pose?.y ?? 0) * s, zz + (pose?.z ?? 0)];
}
export function screenOf(cam, cw, ch, [x, y, z]) {
  const m = cam.vp;
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  return {
    x: (((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) / 2) * cw,
    y: ((1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) / 2) * ch,
  };
}

/** The lens at a ring position: focal length, camera distance, the far planes' poses, and how large things appear. */
export function lensAt(t) {
  const f = focalOf(t);
  const k = dollyOf(t);
  const sky = farPose(0, k);
  const planet = farPose(1, k);
  return { t, f, k, sky, planet, scale: planet.S, lookout: 1 };
}

// Depot: the company. Four engravings drawn in code (a signal box, a semaphore, a pocket watch, a truss bridge), each
// living a little: the signal box's chimney smokes and its signal clears; the Journal's semaphore drops to clear when
// you reach for its note, the watch keeps real time and beats five times a second, a train crosses the bridge. The
// line so far is scrubbed by the scroll, station by station. Notes open in a drawer. The telegram is validated,
// counted, pasted up as tape, "sent" and comes back stamped RECEIVED. Under reduced motion it all rests (the watch
// and the depots' clocks still keep the time, set on the minute). Without scripts each drawing is a print (85-depot).
import { $, $$, calm, fine, gsap, ScrollTrigger, loopWhileVisible, onScreen, once, scrollTo, stopScroll, resumeScroll } from "./core.js";
import { INK, INK_DEEP, PAPER, rng, makeTrain, drawTrain, Steam, TRAIN } from "./engraving.js";

const TAU = Math.PI * 2;
const css = getComputedStyle(document.documentElement);
const RED = css.getPropertyValue("--signal").trim() || "#c8412f";
const GREEN = css.getPropertyValue("--go").trim() || "#2f7a4b";

export default function init(root) {
  arts(root);
  route(root);
  readers(root);
  clocks(root);
  telegram(root);
}

// ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Engraving helpers (everything in u, the drawing's own units)
// ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

const rect = (x, y, w, h) => (c) => c.rect(x, y, w, h);
const poly = (pts) => (c) => {
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
};
const disc = (x, y, r) => (c) => c.arc(x, y, r, 0, TAU);
function bounds(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1];
}

/** Fill a shape with paper and ink its edge. */
function shape(ctx, path, { fill = PAPER, stroke = INK, lw = 1, alpha = 1 } = {}) {
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  path(ctx);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Parallel lines at `angle`, `step` apart, inside `path` (whose box is `box`). */
function hatch(ctx, path, box, step, angle, { lw = 0.6, alpha = 1, color = INK, r = Math.random, jit = 0.18, broken = 0 } = {}) {
  const [x0, y0, x1, y1] = box;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const R = Math.hypot(x1 - x0, y1 - y0) / 2 + 2;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  ctx.save();
  ctx.beginPath();
  path(ctx);
  ctx.clip();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  for (let o = -R; o <= R; o += step) {
    const oo = o + (r() - 0.5) * step * jit;
    const px = cx - dy * oo;
    const py = cy + dx * oo;
    if (broken) {
      let s = -R + r() * 10;
      while (s < R) {
        const len = 6 + r() * broken;
        ctx.moveTo(px + dx * s, py + dy * s);
        ctx.lineTo(px + dx * (s + len), py + dy * (s + len));
        s += len + 1.5 + r() * 3.5;
      }
    } else {
      ctx.moveTo(px - dx * R, py - dy * R);
      ctx.lineTo(px + dx * R, py + dy * R);
    }
  }
  ctx.stroke();
  ctx.restore();
}

/** An engraved sky: ruled lines, broken here and there, fading toward the horizon. */
function sky(ctx, x0, x1, y0, y1, r, { step = 4, a0 = 0.46, a1 = 0.04, lw = 0.55, vignette = 0.3 } = {}) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  for (let y = y0; y < y1; y += step) {
    const t = (y - y0) / (y1 - y0);
    ctx.globalAlpha = a0 + (a1 - a0) * Math.pow(t, 0.8);
    ctx.beginPath();
    // a vignette: the sky is an arch, its lines ending raggedly at the sides
    const inset = Math.pow(1 - t, 1.7) * (x1 - x0) * vignette;
    const a0x = x0 + inset + r() * 18 * (1 - t * 0.5);
    const a1x = x1 - inset - r() * 18 * (1 - t * 0.5);
    let x = a0x;
    while (x < a1x) {
      const len = 24 + r() * 150 * (1 - t * 0.6);
      const yy = y + (r() - 0.5) * 0.4;
      ctx.moveTo(x, yy);
      ctx.lineTo(Math.min(a1x, x + len), yy);
      x += len + (r() < 0.6 ? 1.5 + r() * 4 : 6 + r() * 30 * t);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Grass: short strokes, thicker and closer toward the viewer. */
function grass(ctx, x0, x1, y0, y1, r, n, { lw = 0.6 } = {}) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const t = Math.sqrt(r());
    const y = y0 + (y1 - y0) * t;
    const x = x0 + (x1 - x0) * r();
    const h = 1.6 + t * 4 + r() * 2;
    const lean = (r() - 0.5) * 2.2;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + lean * 0.3, y - h * 0.6, x + lean, y - h);
  }
  ctx.globalAlpha = 0.75;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function stipple(ctx, x0, x1, y0, y1, r, n, size = 0.55, alpha = 0.7) {
  ctx.fillStyle = INK;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const x = x0 + (x1 - x0) * r();
    const y = y0 + (y1 - y0) * r();
    const s = size * (0.6 + r() * 0.8);
    ctx.moveTo(x + s, y);
    ctx.arc(x, y, s, 0, TAU);
  }
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Masonry: courses and staggered joints in a clipped region. */
function masonry(ctx, path, box, course, block, r, { alpha = 0.55, lw = 0.5 } = {}) {
  const [x0, y0, x1, y1] = box;
  ctx.save();
  ctx.beginPath();
  path(ctx);
  ctx.clip();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  let row = 0;
  for (let y = y0 + course; y < y1 + course; y += course, row++) {
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    const off = (row % 2) * block * 0.5 + (r() - 0.5) * 2;
    for (let x = x0 + off; x < x1; x += block * (0.8 + r() * 0.4)) {
      ctx.moveTo(x, y - course);
      ctx.lineTo(x, y);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function line(ctx, x0, y0, x1, y1, lw = 1, color = INK, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

// ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
// A lower-quadrant semaphore signal, in its own units: ground at y 0, post up to y -216, arm on the left.
// `a` is the arm's angle: 0 at danger, about -0.7 (40° down) when clear.
// ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

const PIVOT = -188;
const RED_AT = [24, 14]; // the red glass sits in front of the lamp at danger…
const GREEN_AT = (() => {
  // …and the green glass swings in front of it when the arm drops
  const t = 0.7;
  return [RED_AT[0] * Math.cos(t) - RED_AT[1] * Math.sin(t), RED_AT[0] * Math.sin(t) + RED_AT[1] * Math.cos(t)];
})();
const rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

function signal(ctx, a, { lw = 1, r = rng(3) } = {}) {
  ctx.lineJoin = "round";
  // footing
  shape(ctx, poly([[-10, 0], [10, 0], [8, -6], [-8, -6]]), { lw });
  hatch(ctx, poly([[0, 0], [10, 0], [8, -6], [0, -6]]), [0, -6, 10, 0], 1.4, Math.PI / 2, { lw: 0.5 * lw, r });
  // the post, tapering, shaded on its right
  const post = [[-5, -6], [5, -6], [3.5, -216], [-3.5, -216]];
  shape(ctx, poly(post), { lw });
  hatch(ctx, poly([[0.6, -6], [5, -6], [3.5, -216], [0.4, -216]]), [0, -216, 5, -6], 1.25, Math.PI / 2, { lw: 0.45 * lw, r, jit: 0.05 });
  // cap and finial
  shape(ctx, rect(-6, -222, 12, 6), { lw });
  hatch(ctx, rect(0, -222, 6, 6), [0, -222, 6, -216], 1.2, Math.PI / 2, { lw: 0.45 * lw, r });
  shape(ctx, poly([[-2.6, -222], [0, -238], [2.6, -222]]), { lw: 0.9 * lw });
  shape(ctx, disc(0, -226, 2.8), { lw: 0.9 * lw });
  // the lamp platform and its ladder, on the right
  shape(ctx, rect(2, -161, 36, 3), { lw: 0.9 * lw });
  line(ctx, 38, -161, 38, -176, 0.8 * lw);
  line(ctx, 20, -176, 38, -176, 0.8 * lw);
  line(ctx, 29, -161, 29, -176, 0.6 * lw);
  line(ctx, 6, -158, 22, -142, 0.8 * lw); // bracket
  line(ctx, 9, 0, 9, -158, 0.8 * lw);
  line(ctx, 15, 0, 15, -158, 0.8 * lw);
  ctx.beginPath();
  for (let y = -6; y > -158; y -= 7) {
    ctx.moveTo(9, y);
    ctx.lineTo(15, y);
  }
  ctx.lineWidth = 0.6 * lw;
  ctx.stroke();
  // the balance lever near the foot, and the rod up to the arm (it moves with the arm)
  const lever = [-16, -40 + Math.sin(-a) * 10];
  line(ctx, 3, -40, lever[0], lever[1], 1.2 * lw);
  shape(ctx, disc(lever[0], lever[1], 4.2), { lw: 0.9 * lw });
  hatch(ctx, disc(lever[0], lever[1], 4.2), [lever[0] - 5, lever[1] - 5, lever[0] + 5, lever[1] + 5], 1.1, 0.8, { lw: 0.5 * lw, r });
  const top = rot([7, 5], a);
  line(ctx, top[0], PIVOT + top[1], 5.5, -46, 0.7 * lw);
  line(ctx, 5.5, -46, 3, -40, 0.7 * lw);
  // the lamp: lit, seen through whichever glass is in front of it
  const L = [RED_AT[0], PIVOT + RED_AT[1]];
  shape(ctx, rect(L[0] - 6, L[1] - 9, 12, 17), { lw: 0.9 * lw });
  shape(ctx, poly([[L[0] - 6, L[1] - 9], [L[0] + 6, L[1] - 9], [L[0] + 2, L[1] - 14], [L[0] - 2, L[1] - 14]]), { lw: 0.8 * lw });
  shape(ctx, rect(L[0] - 1.5, L[1] - 18, 3, 4), { lw: 0.7 * lw });
  hatch(ctx, rect(L[0] + 1, L[1] - 9, 5, 17), [L[0], L[1] - 9, L[0] + 6, L[1] + 8], 1.1, Math.PI / 2, { lw: 0.45 * lw, r });
  // the arm and its spectacle, turning about the pivot
  ctx.save();
  ctx.translate(0, PIVOT);
  ctx.rotate(a);
  // spectacle: a casting with two rings of coloured glass
  ctx.strokeStyle = INK;
  ctx.lineCap = "round";
  ctx.lineWidth = 3.2 * lw;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(RED_AT[0], RED_AT[1]);
  ctx.moveTo(0, 0);
  ctx.lineTo(GREEN_AT[0], GREEN_AT[1]);
  ctx.stroke();
  const clear = Math.min(1, Math.max(0, -a / 0.7));
  for (const [[gx, gy], colour, lit] of [
    [RED_AT, RED, 1 - clear],
    [GREEN_AT, GREEN, clear],
  ]) {
    ctx.globalAlpha = 0.35 + 0.6 * lit;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(gx, gy, 5.2, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2.2 * lw;
    ctx.stroke();
    if (lit > 0.5) {
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      ctx.arc(gx - 1.6, gy - 1.6, 1.2, 0, TAU);
      ctx.fill();
    }
  }
  // the blade: dark (it is red), with a white stripe near its end
  const blade = [[-4, -5.5], [-104, -6.8], [-104, 6.8], [-4, 5.5]];
  shape(ctx, poly(blade), { lw: 1.1 * lw });
  const inner = poly([[-4, -5.5], [-86, -6.6], [-86, 6.6], [-4, 5.5]]);
  const tip = poly([[-94, -6.7], [-104, -6.8], [-104, 6.8], [-94, 6.7]]);
  for (const p of [inner, tip]) {
    hatch(ctx, p, [-104, -7, -4, 7], 1.15, 0, { lw: 0.6 * lw, r, jit: 0.05 });
    hatch(ctx, p, [-104, -7, -4, 7], 1.7, 1.1, { lw: 0.45 * lw, r, alpha: 0.8 });
  }
  line(ctx, -86, -6.6, -86, 6.6, 0.8 * lw);
  line(ctx, -94, -6.7, -94, 6.7, 0.8 * lw);
  ctx.restore();
  shape(ctx, disc(0, PIVOT, 3.4), { fill: INK_DEEP, stroke: null });
  shape(ctx, disc(-0.8, PIVOT - 0.8, 1), { fill: "rgba(255,255,255,0.6)", stroke: null });
}

/** A signal arm on a spring: it overshoots and settles, as the real ones bounce. */
function arm(state, target, dt) {
  const k = 110;
  const c = 10;
  state.v += ((target - state.a) * k - state.v * c) * dt;
  state.a += state.v * dt;
  const moving = Math.abs(state.v) > 0.0008 || Math.abs(target - state.a) > 0.0008;
  if (!moving) {
    state.a = target;
    state.v = 0;
  }
  return moving;
}

// ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
// The drawings
// ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

const ARTS = {
  // About: the signal box at Meridian Junction, its chimney smoking, its signal clearing as you arrive
  signalbox: {
    w: 560,
    h: 440,
    state: () => ({ a: 0, v: 0, target: 0, steam: new Steam(21), next: 0, settled: false }),
    rest(s) {
      s.a = s.target = -0.7;
      // a still plume
      for (let i = 0; i < 4; i++) {
        s.steam.emit(330, 84, { vx: 4, vy: -14, size: 0.36 });
        for (let j = 0; j < 30; j++) s.steam.update(1 / 20, { wind: 9 });
      }
    },
    base(ctx, r, lw) {
      sky(ctx, 0, 560, 6, 330, r, { step: 4.2 });
      // telegraph pole and wires, behind everything
      ctx.lineCap = "round";
      const wires = [62, 70, 84, 92];
      for (const y of wires) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 0.55 * lw;
        ctx.beginPath();
        ctx.moveTo(-10, y + 12);
        ctx.quadraticCurveTo(20, y + 16, 46, y);
        ctx.quadraticCurveTo(300, y + 40, 570, y + 18);
        ctx.stroke();
      }
      shape(ctx, poly([[42, 360], [50, 360], [48.5, 50], [43.5, 50]]), { lw });
      hatch(ctx, poly([[46.5, 360], [50, 360], [48.5, 50], [46.2, 50]]), [46, 50, 50, 360], 1.2, Math.PI / 2, { lw: 0.45 * lw, r });
      for (const y of [64, 86]) {
        shape(ctx, rect(28, y, 38, 4), { lw: 0.9 * lw });
        for (const x of [31, 39, 54, 62]) shape(ctx, poly([[x - 1.6, y], [x - 1.2, y - 4], [x + 1.2, y - 4], [x + 1.6, y]]), { lw: 0.6 * lw });
      }
      // distant trees and hedges along the horizon
      ctx.save();
      const hz = [];
      for (let x = -10; x <= 570; x += 6) hz.push([x, 318 - Math.abs(Math.sin(x * 0.021) * 16) - Math.abs(Math.sin(x * 0.057 + 1)) * 9 - r() * 3]);
      const hill = [...hz, [570, 362], [-10, 362]];
      shape(ctx, poly(hill), { stroke: null });
      ctx.beginPath();
      ctx.moveTo(hz[0][0], hz[0][1]);
      for (const p of hz) ctx.lineTo(p[0], p[1]);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.7 * lw;
      ctx.globalAlpha = 0.6;
      ctx.stroke();
      ctx.globalAlpha = 1;
      hatch(ctx, poly(hill), [-10, 280, 570, 362], 1.9, Math.PI / 2 + 0.05, { lw: 0.4 * lw, r, alpha: 0.42, broken: 6 });
      ctx.restore();

      // ── the box (front face from x 150 to 392; its side recedes up and right) ──
      const D = [36, -16];
      const side = (x, y0, y1) => [[x, y0], [x + D[0], y0 + D[1]], [x + D[0], y1 + D[1]], [x, y1]];
      // locking room: brick
      shape(ctx, rect(156, 262, 230, 96), { lw });
      masonry(ctx, rect(156, 262, 230, 96), [156, 262, 386, 358], 5.4, 14, r, { alpha: 0.5, lw: 0.45 * lw });
      shape(ctx, poly(side(386, 262, 358)), { lw });
      hatch(ctx, poly(side(386, 262, 358)), bounds(side(386, 262, 358)), 1.25, Math.PI / 2, { lw: 0.5 * lw, r });
      hatch(ctx, poly(side(386, 262, 358)), bounds(side(386, 262, 358)), 2.6, -0.42, { lw: 0.45 * lw, r, alpha: 0.7 });
      // its arched windows
      for (const x of [178, 254, 330]) {
        const w = 34;
        const arch = (c) => {
          c.moveTo(x, 334);
          c.lineTo(x, 296);
          c.quadraticCurveTo(x + w / 2, 284, x + w, 296);
          c.lineTo(x + w, 334);
          c.closePath();
        };
        shape(ctx, arch, { lw: 1.6 * lw });
        hatch(ctx, arch, [x, 284, x + w, 334], 1.2, 0.9, { lw: 0.5 * lw, r });
        hatch(ctx, arch, [x, 284, x + w, 334], 1.8, -0.9, { lw: 0.45 * lw, r, alpha: 0.8 });
        line(ctx, x + w / 2, 290, x + w / 2, 334, 1.2 * lw, PAPER);
        line(ctx, x, 312, x + w, 312, 1.2 * lw, PAPER);
        shape(ctx, rect(x - 3, 334, w + 6, 3.2), { lw: 0.8 * lw });
      }
      // the operating floor: timber, glazed all round
      shape(ctx, rect(148, 182, 246, 82), { lw });
      shape(ctx, poly(side(394, 182, 264)), { lw });
      hatch(ctx, poly(side(394, 182, 264)), bounds(side(394, 182, 264)), 1.3, Math.PI / 2, { lw: 0.5 * lw, r });
      // the windows: levers seen through the glass, the glass itself
      const win = rect(156, 190, 230, 52);
      ctx.save();
      ctx.beginPath();
      win(ctx);
      ctx.clip();
      hatch(ctx, win, [156, 190, 386, 242], 1.6, Math.PI / 2, { lw: 0.45 * lw, r, alpha: 0.55 });
      // the lever frame: a row of levers leaning at rest, a few pulled
      for (let x = 160, i = 0; x < 384; x += 5.6, i++) {
        const pulled = [6, 7, 15, 23, 31].includes(i);
        const lean = pulled ? -7 : 2.5;
        line(ctx, x, 244, x + lean, 222, 1.1 * lw, INK_DEEP);
        shape(ctx, rect(x + lean - 1.1, 220, 2.2, 3), { fill: PAPER, stroke: INK, lw: 0.5 * lw });
      }
      // a lamp hanging from the ceiling, and the block shelf
      shape(ctx, rect(156, 198, 230, 5), { fill: PAPER, stroke: INK, lw: 0.6 * lw });
      for (let x = 170; x < 380; x += 22) shape(ctx, rect(x, 193, 9, 5), { fill: PAPER, stroke: INK, lw: 0.6 * lw });
      line(ctx, 300, 190, 300, 208, 0.6 * lw);
      shape(ctx, disc(300, 212, 3.4), { lw: 0.7 * lw });
      ctx.restore();
      // glazing bars
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8 * lw;
      ctx.strokeRect(156, 190, 230, 52);
      ctx.beginPath();
      for (let x = 156 + 28.75; x < 386; x += 28.75) {
        ctx.moveTo(x, 190);
        ctx.lineTo(x, 242);
      }
      ctx.moveTo(156, 207);
      ctx.lineTo(386, 207);
      ctx.stroke();
      ctx.lineWidth = 0.6 * lw;
      ctx.beginPath();
      for (let x = 156 + 14.4; x < 386; x += 28.75) {
        ctx.moveTo(x, 190);
        ctx.lineTo(x, 207);
      }
      ctx.stroke();
      // weatherboarding under the windows
      ctx.beginPath();
      for (let y = 245.5; y < 264; y += 3.6) {
        ctx.moveTo(148, y);
        ctx.lineTo(394, y);
      }
      ctx.lineWidth = 0.55 * lw;
      ctx.globalAlpha = 0.8;
      ctx.stroke();
      ctx.globalAlpha = 1;
      // the nameboard
      shape(ctx, rect(198, 248, 146, 13), { lw: 1.1 * lw });
      ctx.fillStyle = INK_DEEP;
      ctx.font = "600 8.6px Newsreader, Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if ("letterSpacing" in ctx) ctx.letterSpacing = "1.6px";
      ctx.fillText("MERIDIAN JUNCTION", 271, 255);
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
      // the floor's beam on brackets
      shape(ctx, rect(146, 262, 250, 4), { lw });
      for (let x = 166; x < 386; x += 36) shape(ctx, poly([[x, 266], [x + 6, 266], [x + 3, 274]]), { lw: 0.7 * lw });
      // the roof: a hipped roof of slate, with a fretted valance under the eaves
      const roof = [[134, 182], [408, 182], [356, 136], [186, 136]];
      const roofSide = [[408, 182], [408 + D[0], 182 + D[1]], [356 + D[0] * 0.6, 136 + D[1] * 0.6], [356, 136]];
      shape(ctx, poly(roofSide), { lw });
      hatch(ctx, poly(roofSide), bounds(roofSide), 1.2, -0.3, { lw: 0.5 * lw, r });
      shape(ctx, poly(roof), { lw });
      ctx.save();
      ctx.beginPath();
      poly(roof)(ctx);
      ctx.clip();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.5 * lw;
      ctx.beginPath();
      let row = 0;
      for (let y = 180; y > 136; y -= 4.4, row++) {
        ctx.moveTo(130, y);
        ctx.lineTo(412, y);
        for (let x = 132 + (row % 2) * 4.5; x < 410; x += 9) {
          ctx.moveTo(x, y);
          ctx.lineTo(x, y - 4.4);
        }
      }
      ctx.globalAlpha = 0.6;
      ctx.stroke();
      ctx.globalAlpha = 1;
      // the light falls from the left: shade the roof's right end
      hatch(ctx, poly([[330, 136], [356, 136], [408, 182], [360, 182]]), [330, 136, 408, 182], 1.6, 0.9, { lw: 0.45 * lw, r, alpha: 0.7 });
      ctx.restore();
      shape(ctx, rect(132, 181, 278, 4.4), { lw: 0.9 * lw });
      ctx.beginPath();
      for (let x = 135; x < 408; x += 6) {
        ctx.moveTo(x, 185.4);
        ctx.arc(x + 3, 185.4, 3, Math.PI, 0, true);
      }
      ctx.lineWidth = 0.6 * lw;
      ctx.strokeStyle = INK;
      ctx.stroke();
      line(ctx, 186, 136, 356, 136, 1.4 * lw);
      for (const x of [186, 356]) shape(ctx, poly([[x - 2, 136], [x, 124], [x + 2, 136]]), { lw: 0.8 * lw });
      // the chimney
      const ch = [[320, 150], [320, 100], [336, 100], [336, 150]];
      shape(ctx, poly(ch), { lw });
      masonry(ctx, poly(ch), [320, 100, 336, 150], 4.4, 8, r, { alpha: 0.55, lw: 0.45 * lw });
      hatch(ctx, rect(330, 100, 6, 50), [330, 100, 336, 150], 1.1, Math.PI / 2, { lw: 0.45 * lw, r });
      shape(ctx, rect(317, 96, 22, 5), { lw: 0.9 * lw });
      shape(ctx, poly([[323, 96], [324.5, 86], [331.5, 86], [333, 96]]), { lw: 0.9 * lw });
      hatch(ctx, rect(329, 86, 4, 10), [329, 86, 333, 96], 1, Math.PI / 2, { lw: 0.45 * lw, r });
      // the outside stair up to the landing
      shape(ctx, rect(108, 262, 42, 4), { lw: 0.9 * lw });
      const stair = [[60, 358], [70, 358], [124, 266], [114, 266]];
      hatch(ctx, poly([[70, 358], [124, 266], [124, 358]]), [70, 266, 124, 358], 2.2, 0.55, { lw: 0.4 * lw, r, alpha: 0.5 });
      shape(ctx, poly(stair), { lw: 0.9 * lw });
      ctx.beginPath();
      for (let i = 1; i < 12; i++) {
        const t = i / 12;
        const x = 70 + (124 - 70) * t;
        const y = 358 + (266 - 358) * t;
        ctx.moveTo(x - 10, y);
        ctx.lineTo(x + 2, y);
      }
      ctx.lineWidth = 0.7 * lw;
      ctx.stroke();
      // handrail and balusters
      line(ctx, 62, 336, 112, 244, 1 * lw);
      line(ctx, 112, 244, 148, 244, 1 * lw);
      ctx.beginPath();
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        ctx.moveTo(62 + 50 * t, 336 - 92 * t);
        ctx.lineTo(66 + 54 * t, 358 - 92 * t);
      }
      for (let x = 112; x <= 148; x += 6) {
        ctx.moveTo(x, 244);
        ctx.lineTo(x, 262);
      }
      ctx.lineWidth = 0.6 * lw;
      ctx.stroke();
      // the shadow the box casts across the ground
      hatch(ctx, poly([[386, 358], [422, 342], [500, 342], [470, 362], [386, 362]]), [386, 340, 500, 362], 1.8, -0.2, { lw: 0.45 * lw, r, alpha: 0.6 });
      // ground: a line, grass, the point rodding along the front, the track in the foreground
      line(ctx, 0, 358, 560, 358, 0.8 * lw, INK, 0.7);
      grass(ctx, 0, 560, 360, 376, r, 260, { lw: 0.5 * lw });
      ctx.beginPath();
      for (const y of [368, 371.5]) {
        ctx.moveTo(150, y);
        ctx.lineTo(560, y);
      }
      ctx.lineWidth = 0.7 * lw;
      ctx.stroke();
      for (let x = 170; x < 560; x += 34) shape(ctx, rect(x, 366, 4, 8), { lw: 0.5 * lw });
      // the running line
      stipple(ctx, 0, 560, 380, 414, r, 900, 0.5, 0.55);
      ctx.beginPath();
      for (let x = -4; x < 560; x += 13) {
        ctx.moveTo(x, 383);
        ctx.lineTo(x + 7, 383);
        ctx.lineTo(x + 5.5, 408);
        ctx.lineTo(x - 2.5, 408);
        ctx.closePath();
      }
      ctx.fillStyle = PAPER;
      ctx.fill();
      ctx.lineWidth = 0.6 * lw;
      ctx.stroke();
      for (const [y, h] of [
        [386, 3],
        [400, 3.6],
      ]) {
        shape(ctx, rect(-2, y, 564, h), { fill: INK_DEEP, stroke: null });
        line(ctx, -2, y + 0.6, 562, y + 0.6, 0.5 * lw, PAPER, 0.7);
      }
      grass(ctx, 0, 560, 416, 440, r, 420, { lw: 0.55 * lw });
    },
    live(ctx, s, lw) {
      // the home signal, beyond the box
      ctx.save();
      ctx.translate(518, 378);
      ctx.scale(0.8, 0.8);
      signal(ctx, s.a, { lw: lw / 0.8, r: rng(8) });
      ctx.restore();
      s.steam.draw(ctx, { lw: 0.6 * lw });
    },
    step(s, t, dt) {
      arm(s, s.target, dt);
      if (t > s.next) {
        s.next = t + 1.3 + Math.random() * 0.9;
        s.steam.emit(328 + Math.random() * 2, 84, { vx: 3, vy: -12 - Math.random() * 6, size: 0.3 + Math.random() * 0.12 });
      }
      s.steam.update(dt, { wind: 9 });
      return true;
    },
  },

  // Journal 1: a signal at red, that drops to clear when you reach for the note
  semaphore: {
    w: 400,
    h: 300,
    state: () => ({ a: 0, v: 0, target: 0 }),
    base(ctx, r, lw) {
      sky(ctx, 0, 400, 8, 222, r, { step: 3.8 });
      // the far side of the valley
      const hz = [];
      for (let x = -10; x <= 410; x += 8) hz.push([x, 214 - Math.sin(x * 0.012 + 0.6) * 12 - Math.sin(x * 0.04) * 4 - r() * 2]);
      const hill = [...hz, [410, 252], [-10, 252]];
      shape(ctx, poly(hill), { stroke: null });
      hatch(ctx, poly(hill), [-10, 190, 410, 252], 2, 0.02, { lw: 0.45 * lw, r, alpha: 0.42, broken: 14 });
      ctx.beginPath();
      ctx.moveTo(hz[0][0], hz[0][1]);
      for (const p of hz) ctx.lineTo(p[0], p[1]);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.6 * lw;
      ctx.globalAlpha = 0.65;
      ctx.stroke();
      ctx.globalAlpha = 1;
      // a far telegraph line
      for (let x = 20; x < 400; x += 92) {
        line(ctx, x, 236, x, 214, 0.7 * lw, INK, 0.7);
        line(ctx, x - 3, 216, x + 3, 216, 0.6 * lw, INK, 0.7);
      }
      ctx.beginPath();
      for (let x = 20; x < 380; x += 92) {
        ctx.moveTo(x, 216);
        ctx.quadraticCurveTo(x + 46, 222, x + 92, 216);
      }
      ctx.lineWidth = 0.4 * lw;
      ctx.globalAlpha = 0.6;
      ctx.stroke();
      ctx.globalAlpha = 1;
      // the line: ballast, sleepers, a rail
      shape(ctx, poly([[-10, 262], [410, 262], [410, 252], [-10, 252]]), { stroke: null });
      stipple(ctx, -10, 410, 250, 268, r, 520, 0.5, 0.55);
      ctx.beginPath();
      for (let x = -6; x < 404; x += 12) ctx.rect(x, 246, 7, 5);
      ctx.fillStyle = PAPER;
      ctx.fill();
      ctx.lineWidth = 0.6 * lw;
      ctx.strokeStyle = INK;
      ctx.stroke();
      hatch(ctx, rect(-10, 246, 420, 5), [-10, 246, 410, 251], 1.1, Math.PI / 2, { lw: 0.4 * lw, r, alpha: 0.6 });
      shape(ctx, rect(-10, 241.5, 420, 4.5), { fill: INK_DEEP, stroke: null });
      line(ctx, -10, 242.3, 410, 242.3, 0.5 * lw, PAPER, 0.75);
      grass(ctx, -10, 410, 264, 300, r, 520, { lw: 0.55 * lw });
    },
    live(ctx, s, lw) {
      ctx.save();
      ctx.translate(262, 252);
      signal(ctx, s.a, { lw, r: rng(4) });
      ctx.restore();
    },
    step(s, t, dt) {
      return arm(s, s.hot ? -0.7 : 0, dt);
    },
  },

  // Journal 2: a pocket watch keeping the reader's own time, beating five times a second
  watch: {
    w: 400,
    h: 300,
    C: [214, 160],
    R: 92,
    state: () => ({ last: -1 }),
    // at rest it still keeps the time, to the minute (redrawn on the minute, see arts()), its small seconds at the top
    rest(s) {
      s.still = true;
    },
    base(ctx, r, lw) {
      const [cx, cy] = this.C;
      const R = this.R;
      // the shadow it casts on the table
      const sh = (c) => c.ellipse(cx + 12, cy + 16, R + 2, R - 2, 0, 0, TAU);
      hatch(ctx, sh, [cx - R, cy - R + 10, cx + R + 20, cy + R + 20], 1.9, -0.75, { lw: 0.45 * lw, r, alpha: 0.6 });
      // the chain, from the bow out of the frame
      const P = (t) => {
        const p0 = [cx, 33], p1 = [cx - 110, -20], p2 = [40, 150], p3 = [-20, 280];
        const u = 1 - t;
        return [
          u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
          u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
        ];
      };
      let prev = P(0);
      let d = 0;
      let k = 0;
      for (let t = 0.004; t <= 1; t += 0.004) {
        const p = P(t);
        d += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
        if (d >= 6.2) {
          d = 0;
          const ang = Math.atan2(p[1] - prev[1], p[0] - prev[0]);
          ctx.save();
          ctx.translate(p[0], p[1]);
          ctx.rotate(ang);
          if (k++ % 2) {
            shape(ctx, (c) => c.ellipse(0, 0, 4.6, 2.7, 0, 0, TAU), { lw: 0.9 * lw });
            shape(ctx, (c) => c.ellipse(0, 0, 2.4, 0.9, 0, 0, TAU), { fill: INK, stroke: null });
          } else {
            shape(ctx, rect(-4.6, -1, 9.2, 2), { lw: 0.8 * lw });
          }
          ctx.restore();
        }
        prev = p;
      }
      // bow and crown
      shape(ctx, (c) => c.ellipse(cx, 44, 15, 12, 0, 0, TAU), { fill: null, lw: 3 * lw });
      ctx.strokeStyle = PAPER;
      ctx.lineWidth = 1.2 * lw;
      ctx.beginPath();
      ctx.ellipse(cx, 44, 15, 12, 0, 0, TAU);
      ctx.stroke();
      shape(ctx, rect(cx - 4, cy - R - 8, 8, 9), { lw: 0.9 * lw });
      shape(ctx, rect(cx - 8, 50, 16, cy - R - 58), { lw: 0.9 * lw });
      ctx.beginPath();
      for (let x = cx - 6.5; x < cx + 8; x += 1.8) {
        ctx.moveTo(x, 51);
        ctx.lineTo(x, cy - R - 9);
      }
      ctx.lineWidth = 0.5 * lw;
      ctx.stroke();
      // the case: a band of polished metal, shaded lower right
      shape(ctx, disc(cx, cy, R), { lw: 1.6 * lw });
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.arc(cx, cy, R - 9, 0, TAU, true);
      ctx.clip();
      ctx.strokeStyle = INK;
      for (let rr = R - 8.4; rr < R; rr += 1.05) {
        const w = 0.6 + Math.sin(((rr - (R - 9)) / 9) * Math.PI) * 0.9;
        ctx.lineWidth = 0.45 * lw;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, -0.35 - w * 0.3, 2.3 + w * 0.3);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      shape(ctx, disc(cx, cy, R - 9), { fill: null, lw: 1.1 * lw });
      shape(ctx, disc(cx, cy, R - 12), { fill: PAPER, lw: 0.6 * lw });
      // the dial: minute track, numerals, a small seconds dial
      const D = R - 12;
      ctx.strokeStyle = INK;
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * TAU;
        const big = i % 5 === 0;
        ctx.lineWidth = (big ? 1.3 : 0.55) * lw;
        ctx.beginPath();
        ctx.moveTo(cx + Math.sin(a) * (D - 4), cy - Math.cos(a) * (D - 4));
        ctx.lineTo(cx + Math.sin(a) * (D - (big ? 10 : 7.5)), cy - Math.cos(a) * (D - (big ? 10 : 7.5)));
        ctx.stroke();
      }
      shape(ctx, disc(cx, cy, D - 7.5), { fill: null, lw: 0.45 * lw });
      shape(ctx, disc(cx, cy, D - 3.4), { fill: null, lw: 0.45 * lw });
      ctx.fillStyle = INK_DEEP;
      ctx.font = "italic 500 14px Newsreader, Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let h = 1; h <= 12; h++) {
        if (h === 6) continue;
        const a = (h / 12) * TAU;
        ctx.fillText(String(h), cx + Math.sin(a) * (D - 21), cy - Math.cos(a) * (D - 21) + 0.6);
      }
      ctx.font = "500 5.4px 'JetBrains Mono', monospace";
      if ("letterSpacing" in ctx) ctx.letterSpacing = "1.2px";
      ctx.fillText("MERIDIAN", cx, cy - 26);
      ctx.font = "italic 500 6px Newsreader, Georgia, serif";
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0.6px";
      ctx.fillText("Leeds", cx, cy - 18);
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
      const sc = [cx, cy + 34];
      shape(ctx, disc(sc[0], sc[1], 17), { fill: PAPER, lw: 0.7 * lw });
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * TAU;
        const big = i % 15 === 0;
        if (i % 5 && !big) continue;
        ctx.lineWidth = (big ? 1 : 0.5) * lw;
        ctx.beginPath();
        ctx.moveTo(sc[0] + Math.sin(a) * 16, sc[1] - Math.cos(a) * 16);
        ctx.lineTo(sc[0] + Math.sin(a) * (big ? 12 : 13.5), sc[1] - Math.cos(a) * (big ? 12 : 13.5));
        ctx.stroke();
      }
      // a glint on the glass, upper left
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, D - 1, 0, TAU);
      ctx.clip();
      hatch(
        ctx,
        (c) => {
          c.arc(cx, cy, D - 2, Math.PI * 1.06, Math.PI * 1.44);
          c.arc(cx - 9, cy - 9, D - 12, Math.PI * 1.44, Math.PI * 1.06, true);
          c.closePath();
        },
        [cx - D, cy - D, cx, cy],
        1.6,
        -0.8,
        { lw: 0.4 * lw, r, alpha: 0.32 },
      );
      ctx.restore();
    },
    live(ctx, s, lw) {
      const [cx, cy] = this.C;
      const now = new Date(s.still ? Math.floor(Date.now() / 60000) * 60000 : (s.time ?? Date.now()));
      const sec = Math.floor((now.getSeconds() + now.getMilliseconds() / 1000) * 5) / 5;
      const min = now.getMinutes() + sec / 60;
      const hr = (now.getHours() % 12) + min / 60;
      const hand = (a, len, ring, rr, w) => {
        const sx = Math.sin(a);
        const sy = -Math.cos(a);
        ctx.strokeStyle = INK_DEEP;
        ctx.lineWidth = w * lw;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(cx - sx * 9, cy - sy * 9);
        ctx.lineTo(cx + sx * (ring - rr), cy + sy * (ring - rr));
        ctx.moveTo(cx + sx * (ring + rr), cy + sy * (ring + rr));
        ctx.lineTo(cx + sx * len, cy + sy * len);
        ctx.stroke();
        // the Breguet ring
        ctx.lineWidth = w * 0.8 * lw;
        ctx.beginPath();
        ctx.arc(cx + sx * ring, cy + sy * ring, rr, 0, TAU);
        ctx.stroke();
        // a fine taper to the tip
        ctx.fillStyle = INK_DEEP;
        ctx.beginPath();
        ctx.moveTo(cx + sx * len, cy + sy * len);
        ctx.lineTo(cx + sx * (len - 9) - sy * 1.5, cy + sy * (len - 9) + sx * 1.5);
        ctx.lineTo(cx + sx * (len - 9) + sy * 1.5, cy + sy * (len - 9) - sx * 1.5);
        ctx.fill();
      };
      hand((hr / 12) * TAU, 44, 31, 4.6, 1.9);
      hand((min / 60) * TAU, 66, 50, 3.6, 1.5);
      shape(ctx, disc(cx, cy, 3.6), { fill: INK_DEEP, stroke: null });
      shape(ctx, disc(cx - 0.9, cy - 0.9, 1), { fill: "rgba(255,255,255,0.7)", stroke: null });
      // the small seconds, ticking in fifths
      const sc = [cx, cy + 34];
      const a = (sec / 60) * TAU;
      line(ctx, sc[0] - Math.sin(a) * 4, sc[1] + Math.cos(a) * 4, sc[0] + Math.sin(a) * 14.5, sc[1] - Math.cos(a) * 14.5, 0.8 * lw, INK_DEEP);
      shape(ctx, disc(sc[0], sc[1], 1.6), { fill: INK_DEEP, stroke: null });
    },
    step(s) {
      s.time = Date.now();
      const beat = Math.floor(s.time / 200);
      if (beat === s.last) return false;
      s.last = beat;
      return true;
    },
  },

  // Journal 3: a truss bridge on a stone pier; a train crosses when you reach for the note
  bridge: {
    w: 400,
    h: 300,
    S: 0.3, // the train's scale
    RAIL: 149,
    state: () => ({ x: -760, run: false, turn: 0, steam: new Steam(12), next: 0, sprites: null }),
    rest(s) {
      s.x = 200 / this.S - TRAIN.length / 2 - 40;
    },
    truss(ctx, dx, dy, lw, outer, inner, alpha) {
      const members = [];
      const nodes = [];
      for (const [xa, xb] of [
        [40, 198],
        [202, 360],
      ]) {
        const w = (xb - xa) / 6;
        const B = (i) => [xa + i * w + dx, 150 + dy];
        const T = (i) => [xa + i * w + dx, 116 + dy];
        members.push([B(0), B(6)], [T(1), T(5)], [B(0), T(1)], [B(6), T(5)]);
        for (let i = 1; i <= 5; i++) members.push([B(i), T(i)]);
        members.push([T(1), B(2)], [T(2), B(3)], [T(4), B(3)], [T(5), B(4)]);
        for (let i = 0; i <= 6; i++) nodes.push(B(i));
        for (let i = 1; i <= 5; i++) nodes.push(T(i));
      }
      ctx.globalAlpha = alpha;
      ctx.lineCap = "butt";
      ctx.lineJoin = "miter";
      for (const [w, colour] of [
        [outer, INK],
        [inner, PAPER],
      ]) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = w * lw;
        ctx.beginPath();
        for (const [a, b] of members) {
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
        }
        ctx.stroke();
      }
      for (const [x, y] of nodes) {
        ctx.beginPath();
        ctx.arc(x, y, outer * 0.62, 0, TAU);
        ctx.fillStyle = PAPER;
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 0.7 * lw;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, 0.6, 0, TAU);
        ctx.fillStyle = INK;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
    base(ctx, r, lw) {
      sky(ctx, 0, 400, 8, 176, r, { step: 3.8 });
      // the far bank
      const hz = [];
      for (let x = -10; x <= 410; x += 8) hz.push([x, 178 - Math.sin(x * 0.016 + 2) * 9 - r() * 2]);
      const far = [...hz, [410, 216], [-10, 216]];
      shape(ctx, poly(far), { stroke: null });
      hatch(ctx, poly(far), [-10, 160, 410, 216], 1.9, 0, { lw: 0.42 * lw, r, alpha: 0.4, broken: 18 });
      ctx.beginPath();
      ctx.moveTo(hz[0][0], hz[0][1]);
      for (const p of hz) ctx.lineTo(p[0], p[1]);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.6 * lw;
      ctx.globalAlpha = 0.6;
      ctx.stroke();
      ctx.globalAlpha = 1;
      // the river: ruled, darker toward us, the pier's reflection broken in it
      const water = rect(-10, 214, 420, 90);
      ctx.save();
      ctx.beginPath();
      water(ctx);
      ctx.clip();
      for (let y = 216; y < 302; y += 2.6) {
        const t = (y - 214) / 86;
        ctx.strokeStyle = INK;
        ctx.lineWidth = (0.4 + t * 0.35) * lw;
        ctx.globalAlpha = 0.28 + t * 0.5;
        ctx.beginPath();
        let x = -10 + r() * 20;
        while (x < 410) {
          const len = 10 + r() * 60;
          ctx.moveTo(x, y);
          ctx.lineTo(x + len, y);
          x += len + 2 + r() * 10;
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 1.1 * lw;
      ctx.beginPath();
      for (let y = 224; y < 282; y += 2.6) {
        const w = 26 - (y - 224) * 0.18;
        const x = 200 - w / 2 + (r() - 0.5) * 5;
        ctx.moveTo(x, y);
        ctx.lineTo(x + w * (0.5 + r() * 0.5), y);
      }
      for (const bx of [14, 360]) {
        for (let y = 224; y < 260; y += 2.6) {
          ctx.moveTo(bx + r() * 4, y);
          ctx.lineTo(bx + 18 + r() * 8, y);
        }
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();
      // the far truss, faint behind the deck
      this.truss(ctx, -5, -6, lw, 2.4, 1, 0.45);
      // the banks, the abutments and the pier
      for (const [x0, x1, bank] of [
        [-10, 18, true],
        [382, 410, true],
      ]) {
        const p = x0 < 0 ? [[x0, 140], [x1, 146], [x1 + 4, 222], [x0, 222]] : [[x0 - 4, 222], [x0, 146], [x1, 140], [x1, 222]];
        shape(ctx, poly(p), { stroke: null });
        grass(ctx, x0, x1, 146, 222, r, 120, { lw: 0.5 * lw });
        if (bank) hatch(ctx, poly(p), bounds(p), 2.2, 0.9, { lw: 0.4 * lw, r, alpha: 0.45 });
      }
      for (const x of [18, 360]) {
        shape(ctx, rect(x, 150, 22, 72), { lw });
        masonry(ctx, rect(x, 150, 22, 72), [x, 150, x + 22, 222], 6, 11, r, { alpha: 0.6, lw: 0.45 * lw });
        hatch(ctx, rect(x + 13, 150, 9, 72), [x + 13, 150, x + 22, 222], 1.2, Math.PI / 2, { lw: 0.45 * lw, r });
      }
      const pier = [[191, 156], [209, 156], [214, 222], [186, 222]];
      shape(ctx, poly(pier), { lw });
      masonry(ctx, poly(pier), [186, 156, 214, 222], 6.2, 10, r, { alpha: 0.6, lw: 0.45 * lw });
      hatch(ctx, poly([[201, 156], [209, 156], [214, 222], [202, 222]]), [201, 156, 214, 222], 1.15, Math.PI / 2, { lw: 0.45 * lw, r });
      shape(ctx, rect(186, 152, 28, 5), { lw: 0.9 * lw });
      // the deck: a plate girder, riveted, and the rail along it
      shape(ctx, rect(36, 150, 328, 8), { lw: 0.9 * lw });
      hatch(ctx, rect(36, 150, 328, 8), [36, 150, 364, 158], 1.25, 0, { lw: 0.5 * lw, r, jit: 0.05, alpha: 0.85 });
      ctx.fillStyle = PAPER;
      for (let x = 39; x < 362; x += 5.2) {
        ctx.beginPath();
        ctx.arc(x, 151.8, 0.55, 0, TAU);
        ctx.arc(x, 156.2, 0.55, 0, TAU);
        ctx.fill();
      }
      line(ctx, -10, 148.6, 410, 148.6, 1.4 * lw, INK_DEEP);
      // the shore line where the banks meet the water
      line(ctx, -10, 214.5, 410, 214.5, 0.5 * lw, INK, 0.6);
    },
    over(ctx, r, lw) {
      this.truss(ctx, 0, 0, lw, 3.3, 1.5, 1);
    },
    live(ctx, s, lw, art) {
      const S = this.S;
      if (!s.sprites || s.spritesK !== art.k) {
        s.sprites = makeTrain(art.k * S);
        s.spritesK = art.k;
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, 400, 214);
      ctx.clip();
      ctx.translate(0, this.RAIL);
      ctx.scale(S, S);
      drawTrain(ctx, s.sprites, s.x, 0, s.turn, { lw: lw / S });
      s.steam.draw(ctx, { lw: (0.8 * lw) / S, top: -this.RAIL / S });
      ctx.restore();
    },
    step(s, t, dt) {
      const S = this.S;
      const end = 400 / S + 40;
      if (!s.run && (s.hot || s.auto) && s.x < -600) s.run = true;
      if (!s.run && !s.steam.puffs.length) return false;
      if (s.run) {
        const v = 210;
        s.x += v * dt;
        s.turn += v * dt;
        if (t > s.next && s.x + TRAIN.chimney.x > -20 && s.x + TRAIN.chimney.x < end) {
          s.next = t + 0.32;
          s.steam.emit(s.x + TRAIN.chimney.x, TRAIN.chimney.y - 6, { vx: v * 0.4, vy: -60 - Math.random() * 20, size: 0.55 });
        }
        if (s.x > end) {
          s.x = -760;
          s.run = false;
        }
      }
      s.steam.update(dt, { wind: -30 });
      return true;
    },
  },
};

class Art {
  constructor(canvas, kind) {
    this.c = canvas;
    this.ctx = canvas.getContext("2d");
    this.spec = ARTS[kind];
    this.seed = { signalbox: 31, semaphore: 7, watch: 19, bridge: 23 }[kind] || 1;
    this.s = this.spec.state();
    if (calm) this.spec.rest?.call(this.spec, this.s);
    this.k = 0;
    new ResizeObserver(() => this.resize()).observe(canvas);
  }
  /** Device px per u, and a hairline that stays near 0.6 css px however small the drawing. */
  resize(force = false) {
    const cw = this.c.clientWidth;
    if (!cw) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const k = (cw / this.spec.w) * dpr;
    if (!force && Math.abs(k - this.k) < 0.001) return;
    this.k = k;
    this.lw = Math.max(1, 0.62 / (cw / this.spec.w));
    const W = Math.round(this.spec.w * k);
    const H = Math.round(this.spec.h * k);
    this.c.width = W;
    this.c.height = H;
    const layer = (fn) => {
      if (!fn) return null;
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const x = c.getContext("2d");
      x.setTransform(k, 0, 0, k, 0, 0);
      fn.call(this.spec, x, rng(this.seed), this.lw);
      return c;
    };
    this.base = layer(this.spec.base);
    this.over = layer(this.spec.over);
    this.draw();
  }
  draw() {
    if (!this.base) return;
    const { ctx } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.c.width, this.c.height);
    ctx.drawImage(this.base, 0, 0);
    ctx.setTransform(this.k, 0, 0, this.k, 0, 0);
    this.spec.live?.call(this.spec, ctx, this.s, this.lw, this);
    if (this.over) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.over, 0, 0);
    }
  }
  tick(t, dt) {
    if (this.spec.step.call(this.spec, this.s, t, dt)) this.draw();
  }
}

function arts(root) {
  const all = $$("canvas[data-art]", root).map((c) => {
    const art = new Art(c, c.dataset.art);
    c.__art = art;
    // the Journal's drawings answer the hand reaching for their note
    const host = c.closest(".post__open");
    if (host) {
      const on = () => (art.s.hot = true);
      const off = () => (art.s.hot = false);
      host.addEventListener("pointerenter", on);
      host.addEventListener("pointerleave", off);
      host.addEventListener("focus", on);
      host.addEventListener("blur", off);
    }
    // in the reader the signal clears and the train runs on its own
    if (c.closest(".reader")) art.s.auto = true;
    if (!calm) loopWhileVisible(c, (t, dt) => art.tick(t, dt), "60px 0px");
    // at rest the watch is set once a minute, on the minute, while it is on screen (no frame loop)
    else if (art.spec === ARTS.watch) everyMinute(c, () => art.draw());
    return art;
  });
  // the numerals are type: redraw once the fonts are in
  document.fonts?.ready.then(() => all.forEach((a) => a.resize(true)));
  if (calm) return;
  // the bridge sees one train across when it first comes into view, so you know it runs
  for (const a of all) if (a.spec === ARTS.bridge && !a.s.auto) once(a.c, () => setTimeout(() => (a.s.run = a.s.x < -600 || a.s.run), 1200), "0px 0px -25% 0px");
  // the signal box's signal clears as you arrive
  const box = all.find((a) => a.spec === ARTS.signalbox);
  if (box) once(box.c, () => setTimeout(() => (box.s.target = -0.7), 900), "0px 0px -20% 0px");
  // the reader's semaphore clears a moment after the drawer opens
  for (const a of all) {
    if (a.spec === ARTS.semaphore && a.s.auto) {
      const d = a.c.closest("dialog");
      new MutationObserver(() => {
        a.s.hot = false;
        if (d.open) setTimeout(() => (a.s.hot = d.open), 700);
      }).observe(d, { attributes: true, attributeFilter: ["open"] });
    }
  }
}

// ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
// The line so far: the scroll runs an engine along the route and each year's station is passed in turn
// ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

function route(root) {
  const el = $("[data-route]", root);
  if (!el || calm || !gsap || !ScrollTrigger) return;
  const stations = $$(".depot__station", el);
  const stops = stations.map((s) => $(".depot__stop", s));
  const track = $(".depot__track", el);
  let marks = [];
  let vertical = false;
  let length = 1;
  const measure = () => {
    vertical = matchMedia("(max-width: 720px)").matches;
    const tr = track.getBoundingClientRect();
    length = vertical ? tr.height : tr.width;
    marks = stops.map((s) => {
      const b = s.getBoundingClientRect();
      return vertical ? (b.top + b.height / 2 - tr.top) / length : (b.left + b.width / 2 - tr.left) / length;
    });
  };
  el.classList.add("is-live");
  measure();
  addEventListener("resize", measure);
  const o = { p: 0 };
  const apply = () => {
    el.style.setProperty("--run", o.p.toFixed(4));
    el.style.setProperty("--x", `${(o.p * length).toFixed(1)}px`);
    stations.forEach((s, i) => s.classList.toggle("is-passed", o.p >= marks[i] - 0.004));
  };
  apply();
  gsap.to(o, {
    p: 1,
    ease: "none",
    onUpdate: apply,
    scrollTrigger: { trigger: el, start: "top 88%", end: () => (vertical ? "bottom 60%" : "top 40%"), scrub: 0.9, invalidateOnRefresh: true, onRefresh: measure },
  });
}

// ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
// The reader: notes open in a drawer (native <dialog>; invoker commands where the browser has them)
// ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

function readers(root) {
  const dialogs = $$("dialog.reader", root);
  if (!dialogs.length) return;
  const native = "command" in HTMLButtonElement.prototype;
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[commandfor]");
    if (b && !native) {
      const d = document.getElementById(b.getAttribute("commandfor"));
      if (!d) return;
      if (b.getAttribute("command") === "show-modal" && !d.open) d.showModal();
      if (b.getAttribute("command") === "close") d.close();
    }
    // a call to action in a note: put the note away first, then the ticket dialog opens over the page
    const cta = e.target.closest(".reader [data-open]");
    if (cta) cta.closest("dialog").close();
  });
  for (const d of dialogs) {
    // the page holds still while a note is open, and until its drawer has slid out again (calm has no slide): letting
    // go sooner would bring the scrollbar back under the moving drawer, which sits against the window's edge
    new MutationObserver(() => {
      if (d.open) return stopScroll(d);
      if (calm) return resumeScroll(d);
      let gone = false;
      const go = () => {
        if (gone) return;
        gone = true;
        d.removeEventListener("transitionend", end);
        if (!d.open) resumeScroll(d);
      };
      const end = (e) => e.target === d && e.propertyName === "translate" && go();
      d.addEventListener("transitionend", end);
      setTimeout(go, 700);
    }).observe(d, { attributes: true, attributeFilter: ["open"] });
    // light dismiss where the browser has no closedby
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      d.addEventListener("click", (e) => {
        if (e.target !== d) return;
        const b = d.getBoundingClientRect();
        if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) d.close();
      });
    }
    d.addEventListener("close", () => (d.scrollTop = 0));
  }
}

// ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
// The depots' clocks: Leeds and Lisbon, which keep the same time, and whether the office is open
// ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

function clocks(root) {
  const els = $$("[data-tz]", root);
  if (!els.length) return;
  const fmt = new Map();
  const parts = (tz) => {
    if (!fmt.has(tz)) fmt.set(tz, new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false }));
    const p = Object.fromEntries(fmt.get(tz).formatToParts(new Date()).map((x) => [x.type, x.value]));
    return p;
  };
  let last = "";
  const update = () => {
    const key = new Date().getMinutes();
    if (key === last) return;
    last = key;
    for (const el of els) {
      let p;
      try {
        p = parts(el.dataset.tz);
      } catch {
        continue;
      }
      const h = +p.hour % 24;
      const open = !["Sat", "Sun"].includes(p.weekday) && h >= 9 && h < 18;
      el.innerHTML = `<span class="visually-hidden">Local time </span>${p.hour}:${p.minute} <i>${open ? "open" : "closed"}</i>`;
    }
  };
  update();
  // the time changes once a minute: set it on the minute while the clocks are on screen (no frame loop)
  everyMinute(els[0].closest("ul") || els[0], update);
}

/** Call fn on every minute (and as el comes on screen) while el is on screen. */
function everyMinute(el, fn) {
  let id = 0;
  const next = () => {
    fn();
    id = setTimeout(next, 60000 - (Date.now() % 60000) + 50);
  };
  onScreen(el, (vis) => {
    clearTimeout(id);
    if (vis) next();
  });
}

// ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
// The telegram: counted, pasted up as tape, checked, "sent", stamped RECEIVED. No backend: nothing leaves the page.
// ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** Plain text into telegraphese: capitals, and STOP where the sentences end. */
function telegraphese(text) {
  let t = text
    .replace(/\s+/g, " ")
    .replace(/[.!?;]+(\s|$)/g, " STOP ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
  if (t && !/STOP$/.test(t)) t += " STOP";
  return t;
}
const tape = (t) => esc(t).replace(/\bSTOP\b/g, '<span class="stop">STOP</span>');

const REPLY = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** What a reply-to address lacks or has wrong, said as the fix. The three gaps read as the ticket slip's (dialogs.js). */
function replyGap(v) {
  if (!v) return "We need an address to answer to.";
  if (REPLY.test(v)) return "";
  if (/\s/.test(v)) return "Take out the spaces.";
  const at = v.indexOf("@");
  if (at < 0) return "Add the @ and your company’s domain.";
  if (at !== v.lastIndexOf("@")) return "Keep just one @.";
  if (at === 0) return "Add your name before the @.";
  const domain = v.slice(at + 1);
  if (!domain || domain.startsWith(".")) return "Add the domain after the @, like crew.studio.";
  return "Add the ending, like .com.";
}

function telegram(root) {
  const form = $("[data-telegram]", root);
  if (!form) return;
  const slip = $("[data-tg-slip]", root);
  const name = $("#tg-name", form);
  const email = $("#tg-email", form);
  const msg = $("#tg-message", form);
  const words = $("[data-tg-words]", form);
  const count = $("#tg-count", form);
  const preview = $("[data-tg-preview]", form);
  const send = $(".telegram__send", form);
  const sendHTML = send.innerHTML;
  const noEls = [$("[data-tg-no]", form), $("[data-tg-no-slip]", slip)];
  let no = 417;
  let tried = false;
  let busy = false;

  const wc = () => (msg.value.trim() ? msg.value.trim().split(/\s+/).length : 0);
  const render = () => {
    const n = wc();
    words.textContent = n;
    count.lastChild.textContent = n === 1 ? " word" : " words";
    const t = telegraphese(msg.value);
    preview.parentElement.classList.toggle("is-empty", !t);
    preview.innerHTML = t ? tape(t) : "YOUR MESSAGE HERE STOP";
  };
  msg.addEventListener("input", render);
  render();

  const rules = [
    [name, () => (name.value.trim().length >= 2 ? "" : "Who is it from? A name, please.")],
    [email, () => replyGap(email.value.trim())],
    [msg, () => (wc() >= 3 ? (wc() > 250 ? "Under 250 words, please: it’s a telegram." : "") : "A telegram needs at least three words.")],
  ];
  const check = (input, rule) => {
    const err = rule();
    input.setAttribute("aria-invalid", err ? "true" : "false");
    $(`#${input.id}-error`, form).textContent = err;
    return !err;
  };
  for (const [input, rule] of rules) {
    input.addEventListener("blur", () => tried && check(input, rule));
    input.addEventListener("input", () => input.getAttribute("aria-invalid") === "true" && check(input, rule));
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (busy) return;
    tried = true;
    const bad = rules.filter(([input, rule]) => !check(input, rule));
    if (bad.length) {
      bad[0][0].focus();
      if (!calm && gsap) gsap.fromTo(form, { x: 0 }, { keyframes: [{ x: -6 }, { x: 5 }, { x: -3 }, { x: 0 }], duration: 0.4, ease: "power1.inOut" });
      return;
    }
    // busy: the key taps out the message
    busy = true;
    form.classList.add("is-busy");
    form.setAttribute("aria-busy", "true");
    send.setAttribute("aria-disabled", "true");
    send.innerHTML = '<span>Sending</span><span class="telegram__dots" aria-hidden="true"><i></i><i></i><i></i></span>';
    for (const [input] of rules) input.readOnly = true;
    setTimeout(received, calm ? 300 : 1700);
  });

  function received() {
    const now = new Date();
    $("[data-tg-from]", slip).textContent = name.value.trim();
    $("[data-tg-to]", slip).textContent = email.value.trim();
    $("[data-tg-when]", slip).textContent = now.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    $("[data-tg-text]", slip).innerHTML = tape(telegraphese(msg.value));
    $("[data-tg-stamp-date]", slip).textContent = now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();
    form.hidden = true;
    slip.hidden = false;
    slip.classList.remove("is-stamped");
    slip.focus({ preventScroll: true });
    // the slip is shorter than the form: on a phone its head (and the stamp) can now be above the screen or under
    // the header, so bring it down into view
    const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    if (slip.getBoundingClientRect().top < pad) scrollTo(slip, { offset: -12 });
    if (calm) return;
    if (gsap) gsap.fromTo(slip, { y: 14, rotate: -0.6, opacity: 0 }, { y: 0, rotate: 0, opacity: 1, duration: 0.7, ease: "power3.out" });
    setTimeout(() => {
      slip.classList.add("is-stamped");
      if (gsap) gsap.fromTo(slip, { y: 0 }, { keyframes: [{ y: 2.5, duration: 0.06 }, { y: -0.8, duration: 0.12 }, { y: 0, duration: 0.18 }], delay: 0.28 });
    }, 650);
  }

  $("[data-tg-again]", slip).addEventListener("click", () => {
    busy = false;
    tried = false;
    form.reset();
    for (const [input] of rules) {
      input.readOnly = false;
      input.removeAttribute("aria-invalid");
      $(`#${input.id}-error`, form).textContent = "";
    }
    form.classList.remove("is-busy");
    form.removeAttribute("aria-busy");
    send.removeAttribute("aria-disabled");
    send.innerHTML = sendHTML;
    no += 1;
    noEls.forEach((el) => el && (el.textContent = String(no).padStart(4, "0")));
    render();
    slip.hidden = true;
    form.hidden = false;
    name.focus();
  });
}

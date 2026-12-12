// Room II — two small true things drawn over the painting, in a 2D canvas laid on the live one:
//   his mark    a T of spike tape in the suit's orange on the rock at his heels, where a stage manager would put it.
//               It is stuck to the rock, so it goes where the rock goes; while he is off his mark a hairline ghost of
//               it stays where he belongs (as a camera operator marks a monitor), and he comes home onto it.
//   the pebble  about every 20 s a pebble works loose at the rock's right-hand lip, tips over and falls. It falls in
//               his plane, so it passes in front of the far cloud sea and goes behind the near clouds at the first
//               outline below the depth where the sea's surface comes level with him (frame v ≈ 0.885); on short
//               lenses that outline is below the panel, and the pebble simply falls out of the picture.
// Both are placed by the caller (it owns the Diorama): rest(u, v) and now(u, v) give the canvas px of a point of his
// plane where it rests and where it is now (dragged, swinging), edge(u) the canvas y of that cloud outline.
import { rnd, clamp } from "./core.js";

// his plane's crop of the frame (SCENES.astronaut.layers[3].box), to turn the plane's own pixels into frame uv
const BOX = [0.12744, 0.53106, 0.16699, 0.39983];
const IMG = [342, 457]; // the plane's large file, in px: the measurements below were taken on it
const at = (x, y) => [BOX[0] + (x / IMG[0]) * BOX[2], BOX[1] + (y / IMG[1]) * BOX[3]];

export const MARK = at(206, 271); // the T's crossbar, just behind his heels (his boots end at y ≈ 266)
const MARK_W = (44 / IMG[0]) * BOX[2]; // the crossbar's length (frame widths): about 20 cm at his height
const LIP = at(330, 262); // where the pebble sits before it goes (the lip's corner is at 333, 265)
const OVER = at(337, 266); // and where it tips off
export const EDGE_V = 0.8915; // the cloud outline it vanishes behind (on the cloud sea at u ≈ 0.292)
const GRAVITY = 0.485; // frame heights / s² (he is ~0.22 of the frame tall: this is a light gravity, not Earth's)
const EVERY = 20; // s, about
const LOOSE = 0.42; // s it takes to tip over the lip

export class Marks {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.w = this.h = 0;
    this.dpr = 1;
    this.next = 12; // s on the room's clock before the first pebble
    this.pebble = null; // { t0, du, vx }
    this.n = 0;
    this.color = { mark: "#e0662a", stone: "#33282a" };
  }

  /** The canvas's CSS size (read by the caller on resize, never in the frame loop). */
  resize(w, h) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.color.mark = getComputedStyle(this.canvas).getPropertyValue("--accent").trim() || this.color.mark;
  }

  /** Forget any pebble in the air (the room was left, or calm). */
  reset(clock) {
    this.pebble = null;
    this.next = clock + 12;
  }

  /**
   * Draw a frame. clock: the room's own seconds (only counted while it is in view); live: may a pebble fall (not calm,
   * he is on his mark); away: 0 on his mark .. 1 well off it; rest / now / edge: see above.
   */
  draw(clock, { live, away, rest, now, edge }) {
    const { ctx, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    if (away > 0.01) this.drawMark(rest, false, Math.min(1, away * 2) * 0.8);
    this.drawMark(now, true, 0.96);
    this.stone(clock, live, rest, edge);
  }

  // spike tape: a crossbar and a stem toward you, foreshortened because it lies on the rock and you look down on it.
  // Placed by its two ends on his plane, so it turns with him as he swings.
  drawMark(place, solid, alpha) {
    const { ctx } = this;
    const a = place(MARK[0] - MARK_W / 2, MARK[1]);
    const b = place(MARK[0] + MARK_W / 2, MARK[1]);
    const half = Math.max(3.5, Math.hypot(b.x - a.x, b.y - a.y) / 2);
    const tape = clamp(half * 0.13, 1.25, 2.6); // the tape's width (about 2.5 cm on a 20 cm bar)
    ctx.save();
    ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
    ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    ctx.globalAlpha = alpha;
    if (solid) {
      ctx.fillStyle = this.color.mark;
      ctx.fillRect(-half, -tape * 0.35, half * 2, tape * 0.7);
      ctx.fillRect(-tape / 2, 0, tape, half * 0.62);
    } else {
      // the ghost: the T's outline in a hairline, a little larger than the tape so the two register when he lands
      const g = 1.5;
      ctx.strokeStyle = this.color.mark;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const x0 = -half - g;
      const x1 = half + g;
      const y0 = -tape * 0.35 - g;
      const y1 = tape * 0.35 + g;
      const s0 = -tape / 2 - g;
      const s1 = tape / 2 + g;
      const yb = half * 0.62 + g;
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(s1, y1);
      ctx.lineTo(s1, yb);
      ctx.lineTo(s0, yb);
      ctx.lineTo(s0, y1);
      ctx.lineTo(x0, y1);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  stone(clock, live, place, edge) {
    let p = this.pebble;
    if (!p && live && clock >= this.next) {
      // a pebble works loose; each one a little different
      const i = this.n++;
      p = this.pebble = { t0: clock, du: (rnd(i * 7 + 1) - 0.5) * 0.0012, vx: 0.0012 + rnd(i * 7 + 2) * 0.0016 };
    }
    if (!p) return;
    const e = clock - p.t0;
    let u;
    let v;
    if (e < LOOSE) {
      // tipping: it creeps to the corner and over, gathering speed
      const k = (e / LOOSE) ** 2;
      u = LIP[0] + p.du + (OVER[0] - LIP[0]) * k;
      v = LIP[1] + (OVER[1] - LIP[1]) * k;
    } else {
      const f = e - LOOSE;
      u = OVER[0] + p.du + p.vx * f;
      v = OVER[1] + 0.5 * GRAVITY * f * f + 0.006 * f; // it leaves the lip already moving down a little
    }
    const s = place(u, v);
    const cut = edge(u);
    const a = place(MARK[0] - MARK_W / 2, MARK[1]);
    const b = place(MARK[0] + MARK_W / 2, MARK[1]);
    const size = clamp(Math.hypot(b.x - a.x, b.y - a.y) * 0.08, 2, 3); // a 2–3 px stone
    if (s.y > cut + size || s.y > this.h + size || v > 1.05) {
      this.pebble = null;
      this.next = clock + EVERY * (0.8 + rnd(this.n * 13) * 0.4);
      return;
    }
    // behind the outline: only the part above it is drawn
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.w, cut);
    ctx.clip();
    ctx.fillStyle = this.color.stone;
    ctx.fillRect(s.x - size / 2, s.y - size / 2, size, size);
    ctx.restore();
  }
}

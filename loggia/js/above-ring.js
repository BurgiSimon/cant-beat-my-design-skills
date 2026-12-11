// Room II — the lens ring: a zoom ring seen from the side, a cylinder turning under a fixed index. Its focal lengths
// are engraved as on a real lens (18 … 300), spaced by their logarithm as a slide rule's are, with fine graduations
// between them whose pitch steps up at round numbers (half millimetres at the short end, five at the long) so they
// stay evenly legible; all of it foreshortens and dims as it goes round the barrel, so the ruler reads as a ring.
// The element is a role="slider" (the focal length, 18–300 mm): drag it, click a number, or use the keys:
//   ← →  ↑ ↓   the next engraved focal length      Page Up / Down   the next caption stop      Home / End   18 / 300
// A drag that lets go while still moving carries on a little and slows, as a ring with some grease in it does.
// It does not decide where the lens goes: it reports a wish (onInput) and is told where the lens is (set).
import { clamp } from "./core.js";
import { MARKS, STOPS, F_MIN, F_MAX, ringOf, focalOf } from "./above-lens.js";

// the part of the whole scale in sight on the half of the barrel that faces you: more of it on a narrow ring (a phone),
// so that one swipe across it turns the lens through about two thirds of its range
const SHOWN = 0.62;
const SHOWN_NARROW = 0.95;
const PITCH = 8.5; // px: the closest the graduations may come where they face you
const STEPS = [0.5, 1, 2, 5, 10]; // mm between graduations, the finest that keeps PITCH
const BREAKS = [18, 20, 30, 50, 100, 200, 300]; // where the pitch may change (round numbers, as engravers do)
const CLICK = 6; // px a press may travel and still be a click on a number
const EDGE = Math.PI / 2 - 0.04; // round the side of the barrel: out of sight
const FLING_MS = 620; // how long a let-go ring takes to come to rest
const FLING_MIN = 0.25; // px/ms: slower than this at the let-go, the ring simply stops where the finger left it

export class Ring {
  constructor(el, { onInput }) {
    this.el = el;
    this.canvas = el.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.onInput = onInput;
    this.t = ringOf(50);
    this.drawn = -1;
    this.colors = null;
    this.drag = null;
    this.aim = null; // where the last key or click sent the lens: the next key counts from there, not from mid-glide
    this.ticks = [];
    this.events();
  }

  // ── where the lens is (from the scroll, a glide, a drag): redraw only when it has turned ──
  set(t) {
    this.t = t;
    if (Math.abs(this.drawn - t) > 1e-5) this.draw();
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.R = this.w / 2; // the barrel's radius: its visible half-turn spans the ring's width
    this.small = this.w < 560;
    this.L = (Math.PI * this.R) / (this.small ? SHOWN_NARROW : SHOWN); // the whole scale, unrolled (px)
    const cs = getComputedStyle(this.el);
    const v = (n) => cs.getPropertyValue(n).trim();
    this.colors = { ink: v("--ink"), muted: v("--muted"), accent: v("--accent"), line: v("--line-strong") };
    this.ticks = this.graduate();
    this.draw();
  }

  // the graduations for this size of ring: [{ f, t, size: 2 (numbered) | 1 (a ten) | 0 }]
  graduate() {
    const out = [];
    const pxPerMm = (f) => this.L / (Math.log(F_MAX / F_MIN) * f);
    for (let i = 0; i < BREAKS.length - 1; i++) {
      const a = BREAKS[i];
      const b = BREAKS[i + 1];
      const step = STEPS.find((s) => s * pxPerMm(b) >= PITCH) ?? STEPS[STEPS.length - 1];
      for (let f = a; f < b - 1e-6; f += step) {
        const r = Math.round(f * 2) / 2;
        out.push({ f: r, t: ringOf(r), size: MARKS.includes(r) ? 2 : r % 10 === 0 || (r < 30 && r % 5 === 0) ? 1 : 0 });
      }
    }
    out.push({ f: F_MAX, t: 1, size: 2 });
    return out;
  }

  // a point of the ring (ring units) → its angle round the barrel from the index (radians)
  angle(tau) {
    return ((tau - this.t) * this.L) / this.R;
  }

  draw() {
    if (!this.colors || !this.w) return;
    this.drawn = this.t;
    const { ctx, w, h, dpr, R, colors, small } = this;
    const cx = w / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const joint = 9; // the joint between the fixed barrel (the index) and the turning ring
    const yNum = small ? 37 : 39; // the numbers' baseline
    const here = focalOf(this.t);

    // the graduations: hung from the joint, foreshortened by the curve of the barrel
    ctx.fillStyle = colors.ink;
    for (const g of this.ticks) {
      const th = this.angle(g.t);
      if (Math.abs(th) >= EDGE) continue;
      const c = Math.cos(th);
      const x = cx + R * Math.sin(th);
      const len = g.size === 2 ? 10 : g.size === 1 ? 6.5 : 4;
      ctx.globalAlpha = Math.pow(c, 1.3) * (g.size ? 0.9 : 0.6);
      ctx.fillRect(x - 0.5 * c, joint + 2, Math.max(0.5, c), len);
    }

    // the engraved numbers
    ctx.font = `500 ${small ? 10.5 : 11.5}px "DM Mono", ui-monospace, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    for (const f of MARKS) {
      const th = this.angle(ringOf(f));
      if (Math.abs(th) >= EDGE) continue;
      const c = Math.cos(th);
      const x = cx + R * Math.sin(th);
      const near = clamp(1 - Math.abs(Math.log(f / here)) / 0.1); // the number at the index is inked
      ctx.globalAlpha = Math.pow(c, 1.2) * (0.88 + 0.12 * near);
      ctx.fillStyle = near > 0.4 ? colors.ink : colors.muted;
      ctx.save();
      ctx.translate(x, yNum);
      ctx.scale(Math.max(0.05, c), 1);
      ctx.fillText(String(f), 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // the joint, and the index: a short mark in the suit's orange on the fixed barrel above it
    ctx.fillStyle = colors.line;
    ctx.fillRect(0, joint, w, 1);
    ctx.fillStyle = colors.accent;
    ctx.fillRect(Math.round(cx) - 1, 0, 2, joint + 1);
  }

  // ── input ──
  events() {
    const el = this.el;
    el.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      el.setPointerCapture?.(e.pointerId);
      this.aim = null;
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: this.t, moved: false, trail: [[e.clientX, e.timeStamp]] };
      el.classList.add("is-turning");
    });
    el.addEventListener("pointermove", (e) => {
      const g = this.drag;
      if (!g || e.pointerId !== g.id) return;
      g.trail.push([e.clientX, e.timeStamp]);
      if (g.trail.length > 6) g.trail.shift();
      const dx = e.clientX - g.x;
      if (!g.moved && Math.abs(dx) < CLICK) return;
      g.moved = true;
      // the surface under the finger goes with it: drag right and the shorter focal lengths come to the index
      this.onInput(clamp(g.t - dx / this.L), { drag: true });
    });
    const end = (e) => {
      const g = this.drag;
      if (!g || e.pointerId !== g.id) return;
      this.drag = null;
      el.classList.remove("is-turning");
      if (!g.moved) {
        if (e.type === "pointerup") this.clickAt(e.clientX);
        return;
      }
      // let go while moving: it carries on and slows (an ease-out whose first speed is the finger's)
      const v = e.type === "pointerup" ? this.speed(g.trail, e.timeStamp) : 0;
      if (Math.abs(v) < FLING_MIN) return this.onInput(this.t, { drag: false, done: true });
      const to = clamp(this.t - (v * FLING_MS) / 3 / this.L);
      this.aim = { t: to, at: performance.now() };
      this.onInput(to, { drag: false, done: true, fling: FLING_MS });
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    // a vertical swipe across the ring still scrolls the page (touch-action: pan-y); a cancelled drag is let go

    el.addEventListener("keydown", (e) => {
      const t = this.keyed(e.key);
      if (t == null) return;
      e.preventDefault();
      this.glideTo(t);
    });
  }

  // px/ms of the finger over its last few moves (none if it stood still before letting go)
  speed(trail, now) {
    const recent = trail.filter(([, t]) => now - t < 90);
    if (recent.length < 2) return 0;
    const [x0, t0] = recent[0];
    const [x1, t1] = recent[recent.length - 1];
    return t1 > t0 ? (x1 - x0) / (t1 - t0) : 0;
  }

  // a click on an engraved number turns the ring to it; anywhere else, by a stop toward the click
  clickAt(clientX) {
    const r = this.canvas.getBoundingClientRect();
    const x = clientX - r.left - r.width / 2;
    let best = null;
    for (const f of MARKS) {
      const th = this.angle(ringOf(f));
      if (Math.abs(th) >= EDGE) continue;
      const d = Math.abs(this.R * Math.sin(th) - x);
      if (d < 22 && (!best || d < best.d)) best = { f, d };
    }
    if (best) this.glideTo(ringOf(best.f));
    else if (Math.abs(x) > 12) this.glideTo(this.keyed(x > 0 ? "ArrowRight" : "ArrowLeft"));
  }
  glideTo(t) {
    this.aim = { t, at: performance.now() };
    this.onInput(t, { glide: true });
  }

  // the ring position a key asks for, or null
  keyed(key) {
    const aim = this.aim && performance.now() - this.aim.at < 1500 && Math.abs(this.aim.t - this.t) > 1e-3;
    const f = focalOf(aim ? this.aim.t : this.t);
    const up = (list) => list.find((m) => m > f * 1.004) ?? list[list.length - 1];
    const down = (list) => [...list].reverse().find((m) => m < f / 1.004) ?? list[0];
    switch (key) {
      case "ArrowRight":
      case "ArrowUp":
        return ringOf(up(MARKS));
      case "ArrowLeft":
      case "ArrowDown":
        return ringOf(down(MARKS));
      case "PageUp":
        return ringOf(up(STOPS));
      case "PageDown":
        return ringOf(down(STOPS));
      case "Home":
        return 0;
      case "End":
        return 1;
    }
    return null;
  }
}

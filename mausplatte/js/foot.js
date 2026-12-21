// The foot of the page: the Matterhorn before sunrise, mirrored in the Stellisee. Always July, always this hour, in both
// themes. In a minute and three quarters the night goes, the lamps on the ridge climb, the summit takes the first red
// (at 05:45, as it does on the fourteenth of July), and the lamps go out one by one; then it is night again. The worker
// paints and lights the picture (scene/lake.js), this file moves the clock and puts it on the screen, twelve times a
// second at most and only while somebody can see it.

import { plan, lakeLight, paintDusk, Night } from "./scene/lake.js";
import { bayer, clamp } from "./scene/noise.js";

const FRAME = 1000 / 12, NIGHT = 84, SUNRISE = 24, REST = 9; // seconds
const AGAIN = 2.6; // seconds of dither from the morning back to the night
const STILL = NIGHT + 6.6; // for a picture that must not move: the red on the summit, the lamps still lit

/** The minute of the morning, t seconds into the run: from 04:08, slower once the sun is there. */
const minute = (t) => (t < NIGHT ? 248 + (t / NIGHT) * 98 : 346 + Math.min(t - NIGHT, SUNRISE) * 0.45);

class Foot {
  constructor(app, el, canvas) {
    Object.assign(this, { app, el, canvas, t: 0, run: app.paused ? STILL : 0, id: 0, shown: false, asked: -1, wide: 0, high: 0 });
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.loop = this.loop.bind(this);
    this.fit();
    try {
      const url = new URL("./lake.worker.js", import.meta.url);
      url.search = new URL(import.meta.url).search; // the same version as this script
      this.worker = new Worker(url, { type: "module" });
      this.worker.onmessage = ({ data }) => this.hear(data);
      this.worker.onerror = (e) => this.fail(e.message || "worker");
      this.paint();
    } catch (e) {
      this.fail(e);
    }
    new IntersectionObserver(([e]) => ((this.shown = e.isIntersecting), this.wake())).observe(canvas);
    new ResizeObserver(() => this.resized()).observe(el);
    addEventListener("resize", () => this.resized());
    document.addEventListener("visibilitychange", () => this.wake());
    app.addEventListener("pause", () => this.wake());
  }

  /** Reduced motion starts the page paused; who presses the button after that wants to see it move. */
  get go() {
    return !this.app.paused;
  }

  fail(e) {
    console.warn("lake:", e);
    this.worker?.terminate();
    this.worker = null;
    this.busy = false; // the open lake under the stars stays
    this.wake();
  }

  /** Divides the footer's width into whole pixels, as the hero does, and draws an open lake until there is more. */
  fit() {
    const dpr = devicePixelRatio || 1, w = this.el.clientWidth, vh = innerHeight, dw = Math.round(w * dpr), dh = Math.round(vh * dpr), tall = dw < dh * 0.8;
    const s = Math.max(1, Math.round(tall ? dw / 380 : Math.min(dh / 455, dw / 600)));
    const h = tall ? (w < 600 ? clamp(w * 0.92, 300, 380) : 540) : clamp(vh * 0.6, Math.min(420, vh * 0.9), Math.max(560, vh * 0.46));
    Object.assign(this, { wide: w, high: vh, dpr, next: { P: plan(Math.ceil(dw / s), Math.round((h * dpr) / s), tall), s, dpr } });
    if (this.night) return;
    this.size(this.next);
    this.night = new Night(this.P);
    this.L = lakeLight(minute(this.run));
    paintDusk((this.base = new Uint32Array(this.P.W * this.P.H)), this.P, this.L);
    this.draw();
  }

  size({ P, s, dpr }) {
    this.P = P;
    this.canvas.width = P.W;
    this.canvas.height = P.H;
    Object.assign(this.canvas.style, { width: `${(P.W * s) / dpr}px`, height: `${(P.H * s) / dpr}px`, imageRendering: "pixelated" });
    this.img = this.ctx.createImageData(P.W, P.H);
    this.out = new Uint32Array(this.img.data.buffer);
    this.old = this.free = null;
    // one picture gives way to the next from the top of the sky and from the shore, until they meet at the waterline
    this.order = new Float32Array(P.W * P.H);
    for (let y = 0, i = 0; y < P.H; y++) {
      const far = y < P.wl ? y / P.wl : (P.H - y) / (P.H - P.wl);
      for (let x = 0; x < P.W; x++, i++) this.order[i] = far * 0.6 + 0.4 * (bayer(x, y) * 0.94 + bayer(x >> 2, y >> 2) * 0.06);
    }
  }

  /** The window has another width, or a very different height: the old picture is stretched until the new one is there. */
  resized() {
    const w = this.el.clientWidth;
    if (!w || (w === this.wide && Math.abs(innerHeight - this.high) < 160 && this.dpr === (devicePixelRatio || 1))) return;
    this.canvas.style.width = "100%";
    clearTimeout(this.later);
    this.later = setTimeout(() => {
      if (!this.painted) this.night = null; // nothing but sky and water: that is done again at once
      this.fit();
      if (this.worker) this.paint();
    }, 180);
  }

  paint() {
    this.worker.postMessage({ t: "paint", id: ++this.id, P: this.next.P });
  }

  hear(m) {
    if (m.t === "error") return this.fail(m.text);
    if (m.t === "late") return void (this.busy = false);
    if (m.id !== this.id) return;
    if (m.t === "ready") {
      this.found = m;
      this.busy = false;
      return this.ask(minute(this.run), true);
    }
    this.busy = false;
    const px = new Uint32Array(m.px), fresh = this.found;
    if (fresh) {
      if (this.painted) this.size(this.next);
      else if (this.go && this.shown) this.fade(1.2); // the land comes up out of the dither
      this.night = new Night(this.P, fresh);
      this.found = null;
      this.painted = true;
    } else if (this.turning) {
      this.fade(AGAIN);
      this.run = 0;
      this.turning = false;
    } else this.free = this.base;
    this.base = px;
    this.L = m.L;
    if (fresh) this.draw(); // a canvas of another size is black until then
    else this.stale = true;
    this.wake();
  }

  /** Whatever is on the screen now gives way to what comes, in `dur` seconds of dither. */
  fade(dur) {
    this.old = this.out.slice();
    this.mix = 0;
    this.speed = 1 / (dur * 12);
  }

  ask(min, now = false) {
    if (!this.worker || this.busy || this.found && !now || (!now && (!this.painted || Math.abs(min - this.asked) < 0.3))) return;
    this.busy = true;
    this.asked = min;
    const buf = this.free?.buffer;
    this.free = null;
    this.worker.postMessage({ t: "light", id: this.id, min, buf }, buf ? [buf] : []);
  }

  wake() {
    if (this.on || !this.shown || document.hidden) return;
    this.on = true;
    this.last = null;
    requestAnimationFrame(this.loop);
  }

  loop(now) {
    if (!this.shown || document.hidden || !(this.go || this.stale || this.old)) return void (this.on = false);
    requestAnimationFrame(this.loop);
    if (this.last !== null && now - this.last < FRAME - 3) return;
    const dt = Math.min(0.2, (now - (this.last ?? now)) / 1000);
    this.last = now;
    if (this.go) {
      this.t += dt;
      if (this.painted && !this.turning) this.run += dt;
      if (this.run > NIGHT + SUNRISE + REST && !this.turning) {
        if (!this.busy) (this.turning = true), this.ask(minute(0), true);
      } else if (!this.turning) this.ask(minute(this.run));
    }
    this.draw();
  }

  draw() {
    const { out, old, order } = this;
    this.stale = false;
    this.night.draw(out, this.base, { min: minute(this.run), t: this.t, L: this.L, wind: this.app.plant.wind });
    if (old) {
      this.mix += this.go ? this.speed : 1;
      for (let i = 0; i < out.length; i++) if (order[i] > this.mix) out[i] = old[i];
      if (this.mix >= 1) this.old = null;
    }
    this.ctx.putImageData(this.img, 0, 0);
  }
}

export function mount(app, el) {
  const canvas = el.querySelector("[data-lake]");
  if (canvas) app.foot = new Foot(app, el, canvas);
}

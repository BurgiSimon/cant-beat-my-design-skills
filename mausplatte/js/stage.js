// The stage shows a window of the world and keeps it alive. The worker paints and lights the picture; the stage puts
// that on the screen fifteen times a second with everything that moves on top, and asks for new light whenever the
// clock has moved on. One pixel of the picture is always a whole number of pixels of the screen.

import { Brush } from "./live/brush.js";
import { Sky } from "./live/sky.js";
import { Far } from "./live/far.js";
import { Fore } from "./live/fore.js";
import { FORE, SKY, NEAR } from "./scene/span.js";
import { lightAt } from "./scene/light.js";
import { sunAt } from "./scene/sun.js";
import { paintSky, BASE, HIGH } from "./scene/sky.js";
import { hash, clamp, smooth } from "./scene/noise.js";
import { UP } from "./timetable.js";

const WORLD = { W: 1088, H: 680 }, PEAK = { x: 620, y: 44 }, FRAME = 1000 / 15;
const PASSING = 3; // minutes from the valley station until a train passes the barn
const DEEP = 0.92; // how deep the blue has to be for light words on it

export class Stage extends EventTarget {
  constructor({ canvas, clock, plant, still = false }) {
    super();
    Object.assign(this, { canvas, clock, plant, still, t: 0, awake: true, shown: true, dirty: true, free: [], id: 0 });
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.b = new Brush();
    try {
      const url = new URL("./paint.worker.js", import.meta.url);
      url.search = new URL(import.meta.url).search; // the same version as this script
      this.worker = new Worker(url, { type: "module" });
      this.worker.onmessage = ({ data }) => this.hear(data);
      this.worker.onerror = (e) => this.fail(e.message || "worker");
    } catch (e) {
      queueMicrotask(() => this.fail(e)); // when somebody listens
    }
    clock.addEventListener("tick", () => (this.dirty = true));
    this.season(clock.season);
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  /** Without the worker the plain sky stays, and goes on following the clock. */
  fail(text) {
    this.busy = false;
    this.failed = this.dirty = !this.ready;
    this.dispatchEvent(new CustomEvent("error", { detail: text }));
  }

  season(s) {
    this.clock.season = s;
    this.ready = false;
    this.worker?.postMessage({ t: "paint", season: s });
  }

  /** Fits the window to a box of w × h CSS pixels; desk: how much of its foot is covered; words: where the text on it ends
   *  ({ right, foot }, and read: the last line of it that stands on the bare sky). */
  fit(w, h, desk, words) {
    const dpr = devicePixelRatio || 1, dw = Math.round(w * dpr), dh = Math.round(h * dpr), tall = dw < dh * 0.8;
    let s = Math.max(1, Math.round(tall ? dw / 380 : Math.min(dh / 455, dw / 600)));
    while (Math.ceil(dw / s) > WORLD.W) s++;
    const W = Math.ceil(dw / s), H = Math.ceil(dh / s), k = dpr / s;
    const foot = Math.floor(desk * k), top = words.foot * k;
    let X = Math.round(PEAK.x - W * (tall ? 0.64 : 0.62)), Y = Math.round(PEAK.y - (tall ? top + 10 : Math.max(26, H * 0.076)));
    X = Math.max(0, Math.min(WORLD.W - W, X));
    Y = Math.min(Y, WORLD.H - (H - foot));
    const fx = tall ? Math.min(0, Math.round(W * 0.3 - 122)) : 0, fy = H - foot - FORE.H;
    // in a tall window the words stand over the summit, where neither ink reads well on the blue of noon: there the sky
    // deepens faster, as it does on a mountain, and has got dark enough where they end
    const high = tall ? clamp((BASE - Y - words.read * k) / DEEP, 200, HIGH) : HIGH;
    Object.assign(this, { s, dpr, W, H, X, Y, fx, fy, k, tall, high, words: { x: words.right * k, y: words.foot * k } });
    this.canvas.width = W;
    this.canvas.height = H;
    this.canvas.style.width = `${(W * s) / dpr}px`;
    this.canvas.style.height = `${(H * s) / dpr}px`;
    this.img = this.ctx.createImageData(W, H);
    this.out = new Uint32Array(this.img.data.buffer);
    this.base = this.old = this.rows = null;
    this.dep = new Uint16Array(W * H).fill(SKY);
    this.fresh = this.stale = true;
    this.free = [];
    this.id++;
    this.first();
    this.dispatchEvent(new Event("fit"));
  }

  /** Until the worker has something: the sky of the hour. */
  first() {
    this.L = lightAt(sunAt(this.clock.season, this.clock.min), { snow: this.clock.season === "winter" });
    this.base = new Uint32Array(this.W * this.H);
    paintSky(this.base, this.X, this.Y, this.W, this.H, this.L, { high: this.high });
  }

  /** Lets the sky keep more or less of its light in some rows, all across the window: [from, to, how much] in CSS pixels. */
  shade(bands) {
    const soft = 72; // it fades out over so many rows
    this.rows = Float32Array.from({ length: this.H }, (_, y) => bands.reduce((v, [a, b, f]) => v * (1 + (f ** 0.4545 - 1) * smooth(soft, 0, Math.max(a * this.k - y, y - b * this.k, 0))), 1));
    if (this.rows.every((v) => v === 1)) this.rows = null;
    this.poke = true;
  }

  ask() {
    if (this.busy || !this.W) return;
    if (!this.dirty && !this.fresh) return;
    if (this.failed) {
      this.dirty = this.fresh = false;
      this.stale = true;
      return this.first();
    }
    const m = { t: "frame", id: this.id, min: this.clock.min, X: this.X, Y: this.Y, W: this.W, H: this.H, fx: this.fx, fy: this.fy, high: this.high, dep: this.fresh, buf: this.free.pop()?.buffer };
    this.busy = true;
    this.dirty = this.fresh = false;
    this.worker.postMessage(m, m.buf ? [m.buf] : []);
  }

  hear(m) {
    if (m.t === "error") return this.fail(m.text);
    if (m.t === "pick") return this.picked?.(m);
    if (m.t === "ready") {
      this.sky = null;
      this.far = new Far(m.season, m.routes);
      this.fore = new Fore(m.season, m.fore, (id, d) => this.dispatchEvent(new CustomEvent("life", { detail: { id, ...d } })));
      this.routes = m.routes;
      this.next = m.season;
      this.fresh = true;
      this.busy = false;
      return;
    }
    if (m.t !== "frame") return;
    this.busy = false;
    if (m.id !== this.id) return;
    const px = new Uint32Array(m.px);
    if (m.dep) this.dep = new Uint16Array(m.dep);
    // the land, the village and then the barn come up out of the dither
    const grown = m.dep || !this.seen;
    if (grown && this.base && !this.still) {
      this.old = this.base.slice();
      this.mix = 0;
    } else if (this.base && this.free.length < 2 && this.base.length === px.length) this.free.push(this.base);
    this.base = px;
    this.L = m.L;
    this.sun = m.sun;
    if (this.next) {
      this.sky = new Sky(this.next, this.routes.horizon);
      this.sky.top = this.routes.summit;
      this.next = null;
      this.ready = this.seen = true;
      this.dispatchEvent(new Event("ready"));
    }
    this.stale = true;
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    if (!this.W || now - (this.last ?? -1e9) < FRAME - 3) return;
    const dt = Math.min(0.2, (now - (this.last ?? now)) / 1000);
    this.last = now;
    if (document.hidden) return;
    // time and the gondola go on when the picture is out of sight: the sections further down show them too
    const go = this.awake && !this.still, was = Math.floor(this.clock.min);
    if (go || this.clock.lapse) this.clock.tick(dt);
    if (go) this.t += dt;
    this.plant.tick(dt, this.t, this.clock.min);
    if (this.shown) {
      const min = Math.floor(this.clock.min);
      if (min === was + 1 && !this.clock.lapse && UP.includes(min - PASSING)) this.fore?.call();
      this.ask();
      if (go || this.stale || this.old || this.poke) this.draw(go ? dt : 0);
    }
    this.dispatchEvent(new Event("frame"));
  }

  draw(dt) {
    const { out, base, old, W, H, L } = this;
    if (!base || base.length !== out.length) return;
    this.stale = this.poke = false;
    out.set(base);
    if (this.rows)
      for (let y = 0; y < H; y++) {
        const f = this.rows[y];
        if (f !== 1) for (let i = y * W; i < (y + 1) * W; i++) if (this.dep[i] === SKY) out[i] = 0xff000000 | (Math.min(255, ((out[i] >> 16) & 255) * f) << 16) | (Math.min(255, ((out[i] >> 8) & 255) * f) << 8) | Math.min(255, (out[i] & 255) * f);
      }
    const s = { t: this.t, dt, min: this.clock.min, L, wind: this.plant.wind, plant: this.plant, sun: this.sun };
    this.b.set(out, W, H, this.dep, L);
    if (this.ready) {
      const v = this;
      this.sky.draw(this.b, v, s);
      this.sky.mist(this.b, v, s);
      this.sky.banner(this.b, v, s);
      this.far.draw(this.b, v, s);
      this.fore.draw(this.b, v, s);
    }
    if (old) {
      this.mix += 1 / 9;
      const k = this.mix;
      for (let i = 0; i < out.length; i++) if (hash(i % W, (i / W) | 0, 5) > k) out[i] = old[i];
      if (k >= 1) this.old = null;
    }
    this.ctx.putImageData(this.img, 0, 0);
  }

  /** From a place on the page to a pixel of the window. */
  at(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    return [Math.floor((clientX - r.left) * this.k), Math.floor((clientY - r.top) * this.k)];
  }

  /** What was clicked: something alive if there is one close by, else a place, else nothing to speak of (the sky, the
   *  meadow in front), else null: perhaps a house. */
  hit(x, y) {
    if (!this.ready) return null;
    const near = (list, m) => list.toReversed().find((q) => x >= q.x - m && y >= q.y - m && x <= q.x + q.w + m && y <= q.y + q.h + m);
    const f = near(this.fore.spots, 2) ?? near(this.far.spots, 2);
    if (f) return f;
    const place = this.places().find((p) => x >= p.x - p.r && x <= p.x + p.r && y >= p.y - p.ru && y <= p.y + p.rd);
    if (place) return place;
    const fx = x - this.fx, fy = y - this.fy;
    if (fx > 18 && fx < 182 && fy > 38 && fy < 178) return { id: "barn" };
    const d = this.dep[y * this.W + x];
    return d < NEAR || d === SKY ? { id: "" } : null;
  }

  /** The named places inside the window: middle, and how far their touch reaches. */
  places() {
    const R = this.routes, P = ([x, y], id, r, ru, rd) => ({ id, x: x - this.X, y: y - this.Y, r, ru, rd });
    return [P(R.tower, "church", 7, 34, 20), P(R.hut, "hut", 7, 6, 6), P(R.schwarzsee, "schwarzsee", 12, 6, 6), P([R.summit[0], R.summit[1]], "matterhorn", 60, 6, 150)].filter((p) => p.x > 0 && p.x < this.W && p.y > -10 && p.y < this.H && this.dep[Math.max(0, p.y) * this.W + p.x] > 800); // and not behind the barn
  }

  house(x, y) {
    return new Promise((ok) => {
      this.picked = ok;
      this.worker.postMessage({ t: "pick", id: 0, x: x + this.X, y: y + this.Y });
    });
  }

  /** One picture now, though nothing runs (for reduced motion and the pause). */
  nudge() {
    this.poke = true;
    this.dirty = true;
  }
}

import { H, W } from "./scene/geometry.js";

// The Stage shows the window of the world main.js frames, and keeps it alive. Each frame it puts the picture
// together for the window on screen only: the sky with the clouds where they have drifted to and the land over them
// (kept ready in one buffer, and put together again only when a cloud has moved a whole pixel or the land has
// changed), then whatever the passes draw on it, back to front: the shadows of the clouds, the fog's wisps, the
// people, the tractor, the cars and the birds, the smoke, the tower's top, the chestnut's crown, the rain and the snow
// (js/live/). Then the window is magnified by whole device pixels. The picture steps at 15 frames a second, like an
// old game; it stops while the hero is off screen or the tab is hidden, and with reduced motion it shows one still
// moment and moves only when the visitor does something.
//
// The windows below the hero (js/windows.js) look into the same frame: each is a viewer, called on every frame after
// the hero with the moment's time, and puts its own small rectangle together with render(). While the hero is off
// screen (showHero false) only they are drawn, and the stage runs for them alone.
//
// A tall screen may look up past the world's top, into more of the same sky: the frame has ABOVE rows over row 0,
// so the rain and the snow fall there too. A world pixel (x, y) is the frame's pixel F0 + y * W + x.

export const ABOVE = 180;
export const F0 = ABOVE * W;
export const FPS = 15;

export class Stage {
  constructor(canvas, { still = 6 } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    const buffer = new ArrayBuffer(W * (H + ABOVE) * 4);
    this.F = new Uint32Array(buffer);
    this.image = new ImageData(new Uint8ClampedArray(buffer), W, H + ABOVE);
    this.pic = document.createElement("canvas");
    this.pic.width = W;
    this.pic.height = H + ABOVE;
    this.pctx = this.pic.getContext("2d");
    this.base = new Uint32Array(W * H); // the sky, the clouds and the land, put together
    this.above = new Uint32Array(W * ABOVE); // the sky over the world's top
    this.sky = null;
    this.land = null;
    this.clouds = [];
    this.cloudKey = null;
    this.passes = [];
    this.still = still; // the moment a still picture shows
    this.elapsed = still;
    this.running = false;
    this.view = null;
    this.viewers = new Set(); // (t) => void: the windows into the world, drawn after the hero
    this.showHero = true;
    this.cost = { frames: 0, total: 0, worst: 0, last: 0 };
  }

  /** The layers to put together: sky and land as Uint32Arrays of W × H (the land clear where the sky shows), and the clouds. */
  set({ sky, land, clouds }) {
    if (sky) this.sky = sky;
    if (land) this.land = land;
    if (clouds) this.clouds = clouds;
    this.cloudKey = null;
    if (this.view) this.skyAbove();
  }

  /** One pixel of the land has changed (the tractor's furrows, the snow settling): the buffer follows. */
  landAt(i) {
    const c = this.land[i];
    if (c >>> 24) this.base[i] = c;
  }

  /** Where each cloud is at time t: it drifts at its speed and comes round again at the other side. */
  cloudsAt(t) {
    return this.clouds.map((c) => {
      const span = W + c.L.w + 80;
      return Math.floor(mod(c.x + c.L.w + 40 + c.speed * t, span) - c.L.w - 40);
    });
  }

  /** The sky, the clouds and the land in one buffer; only the clouds' rows are done again when one has moved. */
  compose(t) {
    const at = this.cloudsAt(t);
    const key = at.join();
    if (key === this.cloudKey) return;
    let y0 = 0;
    let y1 = H;
    if (this.cloudKey !== null && this.clouds.length) {
      y0 = Math.max(0, Math.min(...this.clouds.map((c) => c.y)));
      y1 = Math.min(H, Math.max(...this.clouds.map((c) => c.y + c.L.h)));
    }
    this.cloudKey = key;
    const b = this.base;
    b.set(this.sky.subarray(y0 * W, y1 * W), y0 * W);
    this.clouds.forEach((c, k) => {
      const { w, h, d } = c.L;
      for (let j = 0; j < h; j++) {
        const y = c.y + j;
        if (y < y0 || y >= y1) continue;
        const row = y * W;
        for (let x = 0; x < w; x++) {
          const v = d[j * w + x];
          const X = at[k] + x;
          if (v >>> 24 && X >= 0 && X < W) b[row + X] = v;
        }
      }
    });
    const l = this.land;
    for (let p = y0 * W, end = y1 * W; p < end; p++) if (l[p] >>> 24) b[p] = l[p];
  }

  /** The sky over the world's top: from its first rows, deepening a little row by row, as it deepens over them. */
  skyAbove() {
    const v = this.view;
    if (!this.sky || !v || v.y >= 0) return;
    const cx = Math.round(Math.max(8, Math.min(W - 9, v.x + v.cols / 2)));
    const strip = (y) => {
      const c = [0, 0, 0];
      for (let x = cx - 8; x < cx + 8; x++) {
        const p = this.sky[y * W + x];
        c[0] += (p & 255) / 16;
        c[1] += ((p >>> 8) & 255) / 16;
        c[2] += ((p >>> 16) & 255) / 16;
      }
      return c;
    };
    const top = strip(0);
    const below = strip(40);
    for (let k = 1; k <= ABOVE; k++) {
      const t = Math.min(1.5, k / 40);
      const [r, g, b] = top.map((c, i) => Math.round(Math.max(0, Math.min(255, c + (c - below[i]) * t))));
      this.above.fill(((255 << 24) | (b << 16) | (g << 8) | r) >>> 0, (ABOVE - k) * W, (ABOVE - k + 1) * W);
    }
  }

  /** Take the window main.js has framed ({ x, y, cols, rows, scale }), size the canvas for it and draw. */
  layout(view, dpr) {
    this.view = view;
    const c = this.canvas;
    c.width = view.cols * view.scale;
    c.height = view.rows * view.scale;
    c.style.width = `${(view.cols * view.scale) / dpr}px`;
    c.style.height = `${(view.rows * view.scale) / dpr}px`;
    this.skyAbove();
    this.draw(this.elapsed);
  }

  /** Put together the frame at time t for the hero (while it is on screen) and for each window into it, and show them. */
  draw(t) {
    if (this.showHero) this.drawHero(t);
    if (this.sky) for (const show of this.viewers) show(t);
  }

  /** The hero's own frame at time t. */
  drawHero(t) {
    const v = this.view;
    if (!v || !this.sky) return;
    const started = performance.now();
    this.render(t, v.x, v.y, v.cols, v.rows);
    this.pctx.putImageData(this.image, 0, 0, v.x, v.y + ABOVE, v.cols, v.rows);
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(this.pic, v.x, v.y + ABOVE, v.cols, v.rows, 0, 0, v.cols * v.scale, v.rows * v.scale);
    const ms = performance.now() - started;
    const c = this.cost;
    c.frames++;
    c.total += ms;
    c.last = ms;
    if (c.frames > 3) c.worst = Math.max(c.worst, ms);
  }

  /** The frame for a rectangle of the world (x0, y0 its top left; y0 may be up to ABOVE rows over the world's top). */
  render(t, x0, y0, cols, rows) {
    this.compose(t);
    const F = this.F;
    const x1 = x0 + cols;
    const y1 = y0 + rows;
    for (let y = Math.max(y0, -ABOVE); y < Math.min(0, y1); y++) {
      const row = (y + ABOVE) * W;
      F.set(this.above.subarray(row + x0, row + x1), row + x0);
    }
    for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) F.set(this.base.subarray(y * W + x0, y * W + x1), F0 + y * W + x0);
    const r = { x0, y0: Math.max(-ABOVE, y0), x1, y1: Math.min(H, y1) };
    for (const pass of this.passes) pass(t, r);
  }

  /** Run while on screen and while motion is welcome; otherwise hold the moment it is at. */
  setActive(on) {
    if (on === this.running) return;
    this.running = on;
    if (!on) {
      cancelAnimationFrame(this.raf);
      return;
    }
    const base = performance.now() - this.elapsed * 1000;
    let last = -1;
    const loop = (now) => {
      if (!this.running) return;
      // the next frame is asked for first, so that one pass that throws costs one frame, not the picture's life
      this.raf = requestAnimationFrame(loop);
      this.elapsed = (now - base) / 1000;
      const tick = Math.floor(this.elapsed * FPS);
      if (tick !== last) {
        last = tick;
        this.draw(tick / FPS);
      }
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** The time the picture shows now (stage seconds). */
  now() {
    return Math.floor(this.elapsed * FPS) / FPS;
  }

  /** Draw again at the moment shown (after something changed while the stage is still). */
  redraw() {
    if (!this.running) this.draw(this.now());
  }

  /** The whole world at the moment shown, as a canvas of its own (for windows into it, and for tools). */
  whole(t = this.now()) {
    this.render(t, 0, 0, W, H);
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    c.getContext("2d").putImageData(this.image, 0, -ABOVE, 0, ABOVE, W, H);
    return c; // the canvas on screen is left as it was: only draw() writes to it
  }
}

const mod = (a, n) => ((a % n) + n) % n;

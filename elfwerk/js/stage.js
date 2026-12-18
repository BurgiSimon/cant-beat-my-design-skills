import { Layer } from "./scene/layer.js";
import { H, W, WATER } from "./scene/geometry.js";

// A Stage shows one view of the world in a canvas and keeps it alive. Each frame it puts the painted layers back
// together for the window on screen only: the sky with the clouds where they have drifted to, the land over them,
// whatever walks on the land, the river (which mirrors all that), whatever floats, the bridge, and whatever crosses
// it. The picture steps at FPS frames a second, like a game's, and stops whenever it is out of sight.

const FPS = 15;

export class Stage {
  /**
   * parts: { sky, clouds, land, over, river, path?, onLand?, onWater?, onTop?, framing, onLayout?, still }
   * framing(box, dpr) returns { left, top, cols, rows, scale }; `still` is the moment shown when nothing may move.
   */
  constructor(canvas, parts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.parts = parts;
    this.upper = new Layer(W, H);
    this.frame = new Layer(W, H);
    this.image = this.frame.toImageData();
    this.pic = document.createElement("canvas");
    this.pic.width = W;
    this.pic.height = H;
    this.pctx = this.pic.getContext("2d");
    this.elapsed = parts.still ?? 0;
    this.running = false;
    this.visible = false;
    this.take(parts);
  }

  /** Learn a version of the world: where its bridge and its clouds are, and put its sky and land together. */
  take(parts) {
    this.parts = parts;
    this.cloudKey = "";
    this.overBox = bounds(parts.over);
    const ys = parts.clouds.map((c) => [c.y, c.y + c.L.h]);
    this.cloudRows = [Math.max(0, Math.min(...ys.map((v) => v[0]))), Math.min(WATER, Math.max(...ys.map((v) => v[1])))];
    this.compose(this.elapsed, true);
  }

  /**
   * Show another version of the same world (the day or the night) in the same window, keeping the framing. Held
   * still, it shows that version's own still moment; running, time simply goes on.
   */
  use(parts) {
    const { framing, onLayout } = this.parts;
    if (!this.running) this.elapsed = parts.still ?? this.elapsed;
    this.take({ ...parts, framing, onLayout });
    this.draw(this.elapsed);
  }

  /** Sky, clouds and land, rows 0 … WATER; only redone when a cloud has moved a whole pixel. */
  compose(t, all = false) {
    const { sky, clouds, land } = this.parts;
    const at = clouds.map((c) => {
      const span = W + c.L.w + 80;
      return Math.floor(mod(c.x + c.L.w + 40 + c.speed * t, span) - c.L.w - 40);
    });
    const key = at.join();
    if (key === this.cloudKey && !all) return;
    this.cloudKey = key;
    const [y0, y1] = all ? [0, WATER] : this.cloudRows;
    const u = this.upper.d;
    u.set(sky.d.subarray(y0 * W, y1 * W), y0 * W);
    clouds.forEach((c, i) => {
      const { w, h, d } = c.L;
      for (let j = 0; j < h; j++) {
        const y = c.y + j;
        if (y < y0 || y >= y1) continue;
        for (let x = 0; x < w; x++) {
          const v = d[j * w + x];
          const X = at[i] + x;
          if (v >>> 24 && X >= 0 && X < W) u[y * W + X] = v;
        }
      }
    });
    const l = land.d;
    for (let p = y0 * W, end = y1 * W; p < end; p++) if (l[p] >>> 24) u[p] = l[p];
  }

  /** Work out the window for the canvas's box, size the canvas, and draw. */
  layout() {
    const dpr = window.devicePixelRatio || 1;
    const box = this.canvas.parentElement.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const v = this.parts.framing(box, dpr);
    this.view = v;
    this.canvas.width = v.cols * v.scale;
    this.canvas.height = v.rows * v.scale;
    this.canvas.style.width = `${(v.cols * v.scale) / dpr}px`;
    this.canvas.style.height = `${(v.rows * v.scale) / dpr}px`;
    this.canvas.dataset.view = `${v.left},${v.top},${v.cols},${v.rows},${v.scale}`;
    this.parts.onLayout?.(v, v.scale / dpr);
    this.draw(this.elapsed);
  }

  /** Put together the frame at time t for the current window and show it. */
  draw(t) {
    const v = this.view;
    if (!v) return;
    this.renderRect(t, v.left, v.top, v.cols, v.rows);
    this.pctx.putImageData(this.image, 0, 0, v.left, v.top, v.cols, v.rows);
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(this.pic, v.left, v.top, v.cols, v.rows, 0, 0, v.cols * v.scale, v.rows * v.scale);
  }

  renderRect(t, left, top, cols, rows) {
    const p = this.parts;
    const f = this.frame;
    const bottom = Math.min(H, top + rows);
    this.compose(t);
    // the land, from as high up as the river's reflection reaches
    const from = Math.max(0, Math.min(top, 2 * WATER - bottom - 1));
    if (from < WATER) f.d.set(this.upper.d.subarray(from * W, WATER * W), from * W);
    p.onLand?.(f, t);
    if (bottom > WATER) p.river.render(f, t, left, left + cols, bottom, p.path);
    p.onWater?.(f, t);
    // the bridge over all of it
    const b = this.overBox;
    if (b) {
      const o = p.over.d;
      const x0 = Math.max(left, b[0]);
      const x1 = Math.min(left + cols, b[2]);
      for (let y = Math.max(top, b[1]); y < Math.min(bottom, b[3]); y++) {
        for (let x = x0, i = y * W + x0; x < x1; x++, i++) if (o[i] >>> 24) f.d[i] = o[i];
      }
    }
    p.onTop?.(f, t);
  }

  /** Run while on screen and while motion is welcome; otherwise hold the still. */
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
      this.elapsed = (now - base) / 1000;
      const tick = Math.floor(this.elapsed * FPS);
      if (tick !== last) {
        last = tick;
        this.draw(tick / FPS);
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** The whole world at time t, in a canvas of its own (for the still windows below the hero). */
  still(t = this.elapsed) {
    this.renderRect(t, 0, 0, W, H);
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    c.getContext("2d").putImageData(this.image, 0, 0);
    this.draw(this.elapsed);
    return c;
  }

  /** The whole world at time t, as a PNG data URL (for tools/shoot.mjs). */
  snapshot(t = this.elapsed) {
    this.renderRect(t, 0, 0, W, H);
    this.pctx.putImageData(this.image, 0, 0);
    const url = this.pic.toDataURL("image/png");
    this.draw(this.elapsed);
    return url;
  }
}

const mod = (a, n) => ((a % n) + n) % n;

/** The box [x0, y0, x1, y1) a layer paints in, or null if it is empty. */
function bounds(L) {
  let x0 = W;
  let y0 = H;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (L.d[y * W + x] >>> 24) {
        if (x < x0) x0 = x;
        if (x >= x1) x1 = x + 1;
        if (y < y0) y0 = y;
        y1 = y + 1;
      }
    }
  }
  return x1 > x0 ? [x0, y0, x1, y1] : null;
}

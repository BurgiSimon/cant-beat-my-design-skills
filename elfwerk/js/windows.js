import { H, W } from "./scene/geometry.js";

// Small windows into the same world, for the sections below the hero. Each canvas names the point it looks at and
// roughly how many picture pixels wide it should be: data-window="x,y,span". It is magnified by a whole number of
// device pixels, like the hero. Most are stills of the world as it is now, by day or by night; a `data-live` one gets
// a stage of its own (main.js).

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function windowFraming(fx, fy, span) {
  return (box, dpr) => {
    const dw = Math.round(box.width * dpr);
    const dh = Math.round(box.height * dpr);
    const scale = Math.max(1, Math.round(dw / span));
    const cols = Math.min(W, Math.ceil(dw / scale));
    const rows = Math.min(H, Math.ceil(dh / scale));
    const left = clamp(Math.round(fx - cols / 2), 0, W - cols);
    const top = clamp(Math.round(fy - rows / 2), 0, H - rows);
    return { left, top, cols, rows, scale };
  };
}

const parse = (s) => s.split(",").map(Number);

/** A map pin, in picture pixels, its tip at (0, 0). */
const PIN = ["..xxx..", ".xrrrx.", "xrrwrrx", "xrwwwrx", "xrrwrrx", ".xrrrx.", "..xrx..", "..xrx..", "...x..."];
const PIN_KEYS = { x: "#1f2433", r: "#d63a2f", w: "#fbf8f1" };

function drawPin(ctx, x, y, s) {
  PIN.forEach((row, j) => {
    [...row].forEach((ch, i) => {
      if (ch === ".") return;
      ctx.fillStyle = PIN_KEYS[ch];
      ctx.fillRect(x + (i - 3) * s, y + (j - PIN.length + 1) * s, s, s);
    });
  });
}

/**
 * Set up every window: live ones are handed to makeStage(canvas, framing); the rest are drawn from still(), a canvas
 * holding the whole world as it is now. Returns the still windows' canvases, each with a redraw() of its own, and a
 * function that redraws them all (on resize, or when the day turns to night).
 */
export function openWindows(still, makeStage) {
  const flat = [];
  for (const c of document.querySelectorAll("canvas[data-window]")) {
    const [fx, fy, span] = parse(c.dataset.window);
    const framing = windowFraming(fx, fy, span);
    if ("live" in c.dataset) makeStage(c, framing);
    else flat.push({ c, framing, pin: c.dataset.pin ? parse(c.dataset.pin) : null });
  }
  for (const w of flat) {
    w.redraw = () => {
      const { c, framing, pin } = w;
      const dpr = window.devicePixelRatio || 1;
      const box = c.parentElement.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const v = framing(box, dpr);
      w.scale = v.scale;
      c.width = v.cols * v.scale;
      c.height = v.rows * v.scale;
      c.style.width = `${c.width / dpr}px`;
      c.style.height = `${c.height / dpr}px`;
      const ctx = c.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(still(), v.left, v.top, v.cols, v.rows, 0, 0, c.width, c.height);
      if (pin) drawPin(ctx, (pin[0] - v.left) * v.scale, (pin[1] - v.top) * v.scale, v.scale);
    };
    w.redraw();
  }
  return { flat, redraw: () => flat.forEach((w) => w.redraw()) };
}

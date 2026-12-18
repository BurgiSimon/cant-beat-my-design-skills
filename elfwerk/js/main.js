import { paintWorld } from "./scene/world.js";
import { H, W, WATER, SPOT } from "./scene/geometry.js";

// The hero shows a window of the world, magnified by a whole number of device pixels so every pixel of the
// picture is a crisp square. Landscape screens put the cathedral right of centre and leave the sky on the left for
// the headline; tall screens centre it and give more room to the sky and the river.

const canvas = document.querySelector("[data-scene]");
const ctx = canvas.getContext("2d", { alpha: false });
const { world } = paintWorld();
const picture = document.createElement("canvas");
picture.width = W;
picture.height = H;
picture.getContext("2d").putImageData(world.toImageData(), 0, 0);

const FOCUS_X = SPOT.cathedral.x;

const SPIRE = 266; // the top of St. Ursen's cross, in world rows

function frame() {
  const dpr = window.devicePixelRatio || 1;
  const box = canvas.parentElement.getBoundingClientRect();
  const dw = Math.round(box.width * dpr);
  const dh = Math.round(box.height * dpr);
  const portrait = box.height > box.width * 1.1;
  // device pixels per picture pixel: about 340 rows on a landscape screen, about 200 columns (or 400 rows) on a tall one
  const scale = Math.max(1, Math.round(portrait ? Math.min(dw / 200, dh / 400) : Math.min(dh / 340, dw / 520)));
  const cols = Math.min(W, Math.ceil(dw / scale));
  const rows = Math.min(H, Math.ceil(dh / scale));
  // the waterline sits low enough to leave clear sky above the spire (for the bar, and on a phone the headline),
  // high enough to leave the river for the copy
  const px = scale / dpr;
  const headroom = Math.ceil((portrait ? 236 : 100) / px);
  const waterRow = Math.min(rows - Math.ceil(150 / px), Math.max(Math.round(rows * (portrait ? 0.6 : 0.62)), WATER - SPIRE + headroom));
  const focusAt = portrait ? 0.62 : 0.58;
  const left = Math.max(0, Math.min(W - cols, Math.round(FOCUS_X - cols * focusAt)));
  const top = Math.max(0, Math.min(H - rows, WATER - waterRow));

  canvas.width = cols * scale;
  canvas.height = rows * scale;
  canvas.style.width = `${(cols * scale) / dpr}px`;
  canvas.style.height = `${(rows * scale) / dpr}px`;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(picture, left, top, cols, rows, 0, 0, cols * scale, rows * scale);
  document.documentElement.style.setProperty("--px", `${px}px`);
  // the copy lives on the river: tell the stylesheet where the water starts
  document.documentElement.style.setProperty("--water", `${(WATER - top) * px}px`);
  canvas.dataset.view = `${left},${top},${cols},${rows},${scale}`;
}

frame();
let pending = 0;
window.addEventListener("resize", () => {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(frame);
});
document.documentElement.classList.add("is-drawn");

// for tools/shoot.mjs: the whole world at 1:1
window.__elfwerk = { world: () => picture.toDataURL("image/png") };

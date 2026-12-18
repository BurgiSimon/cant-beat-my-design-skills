// When the day turns to night (or back), a picture does not cross-fade: it dissolves the way old games faded, in
// ordered-dither steps. A copy of the old picture is laid over the canvas, the canvas is redrawn underneath, and the
// copy is eaten away one picture pixel at a time, in the order of a 4 × 4 Bayer matrix, at the picture's own 15 frames
// a second. With reduced motion there is no copy: the new picture is simply there.

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const STEPS = 8;
const FPS = 15;

/**
 * Dissolve `canvas` from what it shows now to what redraw() paints. `cell` is the size of one picture pixel in the
 * canvas's own pixels, so the dither falls on the picture's grid. Returns at once; the dissolve runs on its own.
 */
export function dissolve(canvas, cell, redraw, still = false) {
  if (still || !canvas.width || !canvas.height || !canvas.isConnected) {
    redraw();
    return;
  }
  const cover = document.createElement("canvas");
  cover.width = canvas.width;
  cover.height = canvas.height;
  cover.setAttribute("aria-hidden", "true");
  Object.assign(cover.style, {
    position: "absolute",
    left: `${canvas.offsetLeft}px`,
    top: `${canvas.offsetTop}px`,
    width: canvas.style.width || `${canvas.clientWidth}px`,
    height: canvas.style.height || `${canvas.clientHeight}px`,
    imageRendering: "pixelated",
    pointerEvents: "none",
  });
  const ctx = cover.getContext("2d");
  ctx.drawImage(canvas, 0, 0);
  canvas.after(cover);
  redraw();

  // the mask, one cell per picture pixel: a cell turns opaque (and erases the copy) once its threshold is passed
  const cols = Math.ceil(cover.width / cell);
  const rows = Math.ceil(cover.height / cell);
  const mask = document.createElement("canvas");
  mask.width = cols;
  mask.height = rows;
  const mctx = mask.getContext("2d");
  const img = mctx.createImageData(cols, rows);
  ctx.imageSmoothingEnabled = false;
  ctx.globalCompositeOperation = "destination-out";

  let step = 0;
  const tick = () => {
    step++;
    const level = (step * 16) / STEPS;
    const a = img.data;
    for (let y = 0, i = 3; y < rows; y++) {
      const row = (y & 3) << 2;
      for (let x = 0; x < cols; x++, i += 4) if (BAYER[row | (x & 3)] < level) a[i] = 255;
    }
    mctx.putImageData(img, 0, 0);
    ctx.drawImage(mask, 0, 0, cols * cell, rows * cell);
    if (step < STEPS) setTimeout(tick, 1000 / FPS);
    else cover.remove();
  };
  setTimeout(tick, 1000 / FPS);
}

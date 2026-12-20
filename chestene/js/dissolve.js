// A new season or a new weather does not cross-fade into the picture: it dissolves in, the way old games changed
// their pictures, in ordered-dither steps. A copy of the old picture is laid over the canvas, the canvas is drawn anew
// underneath, and the copy is eaten away one picture pixel at a time, in the order of a 4 × 4 Bayer matrix, in eight
// steps at the picture's own 15 frames a second. With reduced motion there is no copy: the new picture is simply there.

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const STEPS = 8;
const FPS = 15;
const covers = new Map(); // the copies still being eaten away → the canvas each lies over

/**
 * Dissolve `canvas` from what it shows now to what redraw() paints. `cell` is the size of one picture pixel in the
 * canvas's own pixels, so the dither falls on the picture's grid. Returns at once; the dissolve runs on its own.
 */
export function dissolve(canvas, cell, redraw, still = false) {
  if (still || !canvas.width || !canvas.height || !canvas.isConnected) {
    redraw();
    return;
  }
  // a dissolve still running on this canvas ends where it is going (the windows below the hero dissolve alongside it)
  for (const [c, over] of covers) {
    if (over !== canvas) continue;
    c.remove();
    covers.delete(c);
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
  covers.set(cover, canvas);
  try {
    redraw();
  } catch (e) {
    // the new picture failed: the copy of the old one must not stay over the canvas
    cover.remove();
    covers.delete(cover);
    throw e;
  }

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
    if (!cover.isConnected) return; // settled early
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
    else {
      cover.remove();
      covers.delete(cover);
    }
  };
  setTimeout(tick, 1000 / FPS);
}

/**
 * End every dissolve at once, showing the new pictures. Called when the page is laid out again: a copy keeps the old
 * size and framing, and would otherwise lie askew over the picture drawn anew beneath it.
 */
export function settle() {
  for (const c of covers.keys()) c.remove();
  covers.clear();
}

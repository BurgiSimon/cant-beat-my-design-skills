// ASCII, from a picture: a grid of characters chosen by brightness, each cell keeping the picture's colour there.
//
//   const g = await asciiGrid(url, { cols: 140, aspect: 0.55 });   // → { cols, rows, chars, rgb, lum }
//   drawAscii(ctx, g, { cell: [w, h], font, ramp, reveal: 0..1, seed, tint, alpha })
//
// `reveal` develops the picture: at 0 every cell is noise (characters cycling from the ramp's thin end), at 1 each
// cell has settled on its own character; cells settle in an order set by a noise field and their brightness (the
// light comes first), so a picture "develops" rather than wipes.

export const RAMP = " .,:;-~=+*cxo%#&@";

const cache = new Map();

/** Sample a picture (URL or image) into a grid of cells. aspect: a cell's width / height (monospace ≈ 0.55–0.6). */
export async function asciiGrid(src, { cols = 120, aspect = 0.56, ramp = RAMP, gamma = 1 } = {}) {
  const key = `${typeof src === "string" ? src : src.src}|${cols}|${aspect}|${ramp}|${gamma}`;
  if (cache.has(key)) return cache.get(key);
  const img = typeof src === "string" ? await load(src) : src;
  const rows = Math.max(1, Math.round((cols * img.naturalHeight * aspect) / img.naturalWidth));
  const c = document.createElement("canvas");
  c.width = cols;
  c.height = rows;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0, cols, rows);
  const d = x.getImageData(0, 0, cols, rows).data;
  const n = cols * rows;
  const chars = new Uint8Array(n);
  const lum = new Float32Array(n);
  const rgb = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    const l = Math.pow((0.299 * r + 0.587 * g + 0.114 * b) / 255, gamma);
    lum[i] = l;
    chars[i] = Math.min(ramp.length - 1, Math.round(l * (ramp.length - 1)));
    rgb[i * 3] = r;
    rgb[i * 3 + 1] = g;
    rgb[i * 3 + 2] = b;
  }
  const grid = { cols, rows, chars, lum, rgb, ramp };
  cache.set(key, grid);
  return grid;
}

function load(url) {
  return new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = no;
    i.src = url;
  });
}

const h = (i) => {
  let t = Math.imul(i + 1, 0x9e3779b9);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/**
 * Draw a grid. ctx is a 2D context already sized; the grid is laid over [x, y, w, h] (default the whole canvas).
 * opts: font (CSS font family), reveal 0..1, time (s, for the cycling of unsettled cells), colour: "image" | a CSS
 * colour, alpha 0..1, dim (0..1 toward the background), bg (CSS colour or null to keep what is there).
 */
export function drawAscii(ctx, g, o = {}) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const [x0, y0, w, hgt] = o.rect ?? [0, 0, W, H];
  const cw = w / g.cols, ch = hgt / g.rows;
  const reveal = o.reveal ?? 1;
  const time = o.time ?? 0;
  const ramp = g.ramp;
  if (o.bg) {
    ctx.fillStyle = o.bg;
    ctx.fillRect(x0, y0, w, hgt);
  }
  ctx.font = `${Math.round(ch * 0.92)}px ${o.font ?? "ui-monospace, monospace"}`;
  ctx.textBaseline = "top";
  ctx.textAlign = "center";
  ctx.globalAlpha = o.alpha ?? 1;
  const fixed = typeof o.colour === "string" && o.colour !== "image" ? o.colour : null;
  if (fixed) ctx.fillStyle = fixed;
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const i = r * g.cols + c;
      // the order cells settle in: a soft noise, lighter cells first
      const order = h(i) * 0.55 + (1 - g.lum[i]) * 0.45;
      const settle = (reveal * 1.25 - order) / 0.25;
      let k = g.chars[i];
      if (settle < 1) {
        if (settle <= 0 && reveal < 0.02) continue;
        k = Math.floor(h(i * 7 + Math.floor(time * 14 + h(i) * 9)) * Math.min(ramp.length, 6)) + 1;
        if (settle <= -0.6) k = Math.min(k, 2);
      }
      const chr = ramp[k];
      if (!chr || chr === " ") continue;
      if (!fixed) ctx.fillStyle = `rgb(${g.rgb[i * 3]},${g.rgb[i * 3 + 1]},${g.rgb[i * 3 + 2]})`;
      ctx.fillText(chr, x0 + (c + 0.5) * cw, y0 + r * ch);
    }
  }
  ctx.globalAlpha = 1;
}

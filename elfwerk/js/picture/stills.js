/* The picture for browsers that cannot draw the live one: a finished still for every stop. The same handle as createPicture gives, as far
   as a still can answer, so the page need not know which of the two it has.

     const picture = createStills({ canvas });      // a canvas nobody has asked for a WebGL context
     picture.resize(...); picture.view = { s }; picture.hour = "night"; picture.step(now); picture.project([x, y, z]);

   The stills lie in assets/stills: wide-01-day.png to wide-10-day.png, the same with -night, and wide-11.png, 704 x 400 pixels; and all of
   it again as tall-, 312 x 480. They stand in the window as the live picture does (camera.js), so in most windows they are drawn in whole
   pixels. From one stop to the next there is a cut half way. Only what is needed is fetched: this stop, and the next one as soon as the
   page moves towards it. */

import { MASTER, cells, standing, viewAt, axesOf, sceneMatrix, lensMatrix, mul } from "./camera.js";

const FOLDER = new URL("../../assets/stills/", import.meta.url), VERSION = new URL(import.meta.url).search;
/* The window a still was made for */
const USUAL = { wide: { width: 1440, height: 900, layout: "wide" }, tall: { width: 390, height: 844, layout: "tall" } };

export function createStills({ canvas }) {
  const g = canvas.getContext("2d"), images = new Map();
  let kind = "wide", size = { k: 1, px: 1, w: 0, h: 0 }, low = 0, s = 1, hour = "day", shown = "";

  const nameOf = (stop) => stop === 11 ? `${kind}-11` : `${kind}-${String(stop).padStart(2, "0")}-${hour}`;
  function image(stop) {
    const name = nameOf(stop);
    if (!images.has(name)) {
      const picture = new Image();
      images.set(name, picture);
      picture.onload = () => { shown = ""; draw(); };
      picture.onerror = () => setTimeout(() => images.delete(name), 2000); // then it is asked for again
      picture.src = new URL(`${name}.png${VERSION}`, FOLDER).href;
    }
    return images.get(name);
  }

  /* Where the still of a stop lies in the window, in device pixels, and how large its dots are: at least so large that it covers it. */
  function place(stop) {
    const m = MASTER[kind], { k, w, h } = size, { below, scale, left } = standing({ layout: kind, cols: w, rows: h, low });
    const dot = k * Math.max(scale, w / m.w, (h - below) / (m.h - m.below)), y = (h - below) * k - (m.h - m.below) * dot, middle = (w * k - m.w * dot) / 2;
    if (stop > 1 && stop < 11) return { dot, x: Math.ceil(middle / k) * k, y };
    return { dot, x: Math.min(0, Math.max(w * k - m.w * dot, left * k - standing({ layout: kind, cols: m.w, rows: m.h }).left * dot)), y };
  }

  function draw() {
    const stop = Math.round(s), picture = image(stop), off = s - stop;
    if (Math.abs(off) > 0.12) image(Math.min(11, Math.max(1, stop + Math.sign(off))));
    const key = `${nameOf(stop)} ${size.k} ${size.w} ${size.h}`, { w, h } = MASTER[kind], { x, y, dot } = place(stop);
    if (key === shown || !picture.complete || !picture.naturalWidth) return; // until it is here, the last one stays
    shown = key;
    g.imageSmoothingEnabled = false;
    g.drawImage(picture, x, y, w * dot, h * dot);
  }

  return {
    resize({ width, height, dpr, layout, short = 0 }) {
      let k = Math.max(1, Math.round((layout === "tall" ? height / 420 : Math.min(width / 480, height / 290)) * dpr));
      while (cells(width, k / dpr) > 700) k++;
      const px = k / dpr;
      kind = layout;
      size = { k, px, w: cells(width, px), h: cells(height, px) };
      low = short / px;
      canvas.width = size.w * k; canvas.height = size.h * k;
      canvas.style.width = `${canvas.width / dpr}px`; canvas.style.height = `${canvas.height / dpr}px`;
      shown = "";
      draw();
      return size;
    },
    step: draw,
    /* CSS px of a place in the town, in the still that is on the screen */
    project(p) {
      const stop = Math.round(s), { cols, rows, w: wide, h: high, below } = MASTER[kind], v = viewAt(stop, USUAL[kind], hour), m = mul(lensMatrix(v, cols / rows), sceneMatrix(v.eye, axesOf(v)));
      const at = (i) => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i], w = at(3), { k, px } = size, { x: x0, y: y0, dot } = place(stop);
      const left = stop > 1 && stop < 11 ? Math.floor((wide - cols) / 2) : standing({ layout: kind, cols: wide, rows: high }).left;
      const x = x0 + (Math.round((at(0) / w + 1) / 2 * cols) + left) * dot, y = y0 + (high - below - Math.round((at(1) / w + 1) / 2 * rows)) * dot;
      return { x: x / k * px, y: y / k * px, seen: w > 1.5 && x >= 0 && y >= 0 && x <= size.w * k && y <= size.h * k };
    },
    pick: () => null,
    once() {},
    cut() {},
    free() { images.clear(); },
    calm: [], visible: null, paused: false, fountains: new Set(), quality: 0,
    get view() { return { s }; }, set view(v) { if ("s" in v) s = v.s; },
    get hour() { return hour; }, set hour(v) { hour = v; },
  };
}

// Wend — type planes (foundation; read-only): a section's name painted into its sky.
//
// Words are drawn on a 2D canvas in "Archivo X" (Archivo at wdth 125) at the requested weight (quantised to 25),
// rasterised at 2× their displayed size (capped at 3072 px wide), uploaded premultiplied with mipmaps. At most three
// weights are cached per word (LRU); changing the weight swaps the texture (when it is ready), never the layout.
//
// Placement (the layout's "type" block; frame space, or view space under "view"):
//   x0, x1      where the INK of the widest line starts and ends (frame u, or viewport fractions under "view")
//   baseline    the alphabetic baseline of the FIRST line (frame v, or viewport fraction)
//   cap         optional, used only when x1 is missing: the cap height (frame v / viewport fraction) sets the size
//   lines       ["SNOW", "COAST"]: one line each, all at one size (the widest line's ink spans x0–x1)
//   leading     line pitch in font sizes (default 1.0)
//   align       "center" (default) | "left" | "right": where each narrower line sits between x0 and x1
//   after       the plane it is drawn in front of (order 10 × (after + 1) + 5)
//   colors      [top, bottom]: a vertical gradient from the cap top of the first line to the baseline of the last
//   alpha       0..1, multiplies
//   haze        0..1: a plain mix toward hazeColor (default #FFFFFF), before alpha
//   weight      100..900
// The plane's pivot is the centre of the first line's baseline, so the lean (--lean, a skewX) is about the baseline.
// This is the same geometry tools/stills.py draws with PIL (ink measured, not advance boxes), so a still that carries
// its type plane (the valley, dawn) matches the live rest.
import * as THREE from "three";

const FONT = '"Archivo X"';
const REF = 200;            // px, for measuring
const PAD = 0.08;           // canvas padding, in font sizes

const hexRGB = (h) => { const s = String(h).replace("#", ""); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) / 255); };
let fontP = null;
export const fontReady = () => (fontP ||= (document.fonts?.load(`400 100px ${FONT}`, "WENDCLAR") || Promise.resolve()).catch(() => {}));
export const quantWeight = (w) => Math.max(100, Math.min(900, Math.round((w || 400) / 25) * 25));

let mctx = null;
function measure(lines, weight) {
  mctx ||= document.createElement("canvas").getContext("2d");
  mctx.font = `${weight} ${REF}px ${FONT}`;
  const ms = lines.map((t) => mctx.measureText(t));
  const H = mctx.measureText("H");
  return {
    // per line, at REF px: ink left offset (from the pen origin) and ink width; ascent/descent of the ink
    lines: ms.map((m) => ({ left: -m.actualBoundingBoxLeft, width: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, asc: m.actualBoundingBoxAscent, desc: m.actualBoundingBoxDescent })),
    cap: H.actualBoundingBoxAscent,
  };
}

// → { size (CSS px font size), x (ink left, px), y (first baseline, px), lead, lines, rect {x,y,w,h} (the canvas, px) }
export function typeGeometry(block, lay, w, h) {
  const lines = block.lines?.length ? block.lines : [block.text || ""];
  const weight = quantWeight(block.weight);
  const m = measure(lines, weight);
  const v = block.view;
  const X = (u) => (v ? u * w : lay.origin[0] + u * lay.fw);
  const Y = (t) => (v ? t * h : lay.origin[1] + t * lay.fh);
  const src = v || block;
  const x0 = X(src.x0 ?? 0.1), base = Y(src.baseline ?? 0.5);
  let size;
  if (src.x1 != null) {
    const widest = Math.max(...m.lines.map((l) => l.width), 1);
    size = ((X(src.x1) - x0) / widest) * REF;
  } else if (src.cap != null) size = ((v ? src.cap * h : src.cap * lay.fh) / m.cap) * REF;
  else size = 0.1 * (v ? h : lay.fh);
  const k = size / REF;
  const lead = (block.leading ?? block.lead ?? 1.0) * size;
  const pad = PAD * size;
  const asc = Math.max(...m.lines.map((l) => l.asc)) * k, desc = Math.max(...m.lines.map((l) => l.desc)) * k;
  const widest = Math.max(...m.lines.map((l) => l.width)) * k;
  // room on the sides for a heavier weight's wider ink (the texture is swapped, never re-laid out)
  const padX = pad + 0.06 * widest;
  const rect = { x: x0 - padX, y: base - asc - pad, w: widest + 2 * padX, h: asc + desc + lead * (lines.length - 1) + 2 * pad };
  const x1 = x0 + widest, align = block.align || "center";
  // each line's ink left edge
  const lefts = m.lines.map((l) => { const lw = l.width * k; return align === "left" ? x0 : align === "right" ? x1 - lw : (x0 + x1) / 2 - lw / 2; });
  return { size, k, x: x0, y: base, lead, lines, weight, m, rect, cap: m.cap * k, pad, lefts };
}

// draws the block into a canvas at `scale` device px per CSS px
function raster(geo, weight, colors, scale) {
  const { rect, lines, m, lead } = geo;
  let s = scale;
  if (rect.w * s > 3072) s = 3072 / rect.w;
  const cw = Math.max(2, Math.ceil(rect.w * s)), ch = Math.max(2, Math.ceil(rect.h * s));
  const c = document.createElement("canvas");
  c.width = cw; c.height = ch;
  const g = c.getContext("2d");
  g.scale(cw / rect.w, ch / rect.h);
  g.font = `${weight} ${geo.size}px ${FONT}`;
  g.textBaseline = "alphabetic";
  const top = geo.y - geo.cap - rect.y, bottom = geo.y + lead * (lines.length - 1) - rect.y;
  const grad = g.createLinearGradient(0, top, 0, bottom);
  grad.addColorStop(0, colors[0]);
  grad.addColorStop(1, colors[1] || colors[0]);
  g.fillStyle = grad;
  // re-measure at this weight: the ink offset moves a little with the weight; the layout doesn't
  const mm = measure(lines, weight);
  lines.forEach((t, i) => {
    const left = mm.lines[i].left * geo.k, inkW = mm.lines[i].width * geo.k, laidW = geo.m.lines[i].width * geo.k;
    // keep the line's ink centred where the layout put it, whatever the weight does to its width
    const x = geo.lefts[i] + (laidW - inkW) / 2;
    g.fillText(t, x - left - rect.x, geo.y + i * lead - rect.y);
  });
  return { canvas: c, scale: s };
}

async function upload(canvas) {
  const bmp = await createImageBitmap(canvas, { imageOrientation: "flipY", premultiplyAlpha: "premultiply", colorSpaceConversion: "none" });
  const tex = new THREE.Texture(bmp);
  tex.colorSpace = THREE.NoColorSpace;
  tex.flipY = false;
  tex.premultiplyAlpha = false;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  tex.userData.bytes = bmp.width * bmp.height * 4 * (4 / 3);
  return tex;
}

// A type plane: a Plane (plane.js) plus its own textures. Built by the stage's ctx.typePlane().
export class TypePlane {
  constructor({ plane, block, sky, dpr }) {
    this.plane = plane;           // the Plane (created by the stage with a placeholder texture)
    this.block = { ...block };
    this.weight = quantWeight(block.weight);
    this.cache = new Map();       // weight → { tex, scale, w }  (LRU of three)
    this.sky = sky;               // [r, g, b] haze colour
    this.dpr = dpr;
    this.ready = Promise.resolve();
    this._want = this.weight;
  }
  // the Plane's interface, for convenience
  set(o) { this.plane.set(o); return this; }
  get visible() { return this.plane.visible; }
  set visible(v) { this.plane.visible = v; }
  get pivot() { return this.plane.pivot; }
  set pivot(p) { this._userPivot = p; this.plane.pivot = p; }
  set hook(h) { this.plane.hook = h; }
  get order() { return this.plane.order; }
  set order(o) { this.plane.order = o; }
  project(u, v) { return this.plane.project(u, v); }
  get colors() { return this.block.colors || ["#ffffff", "#ffffff"]; }

  // called by the stage on build and resize with the leg's layout and the viewport
  async relayout(lay, w, h, dpr) {
    this.dpr = dpr;
    await fontReady();
    this.geo = typeGeometry({ ...this.block, weight: this.weight }, lay, w, h);
    const r = this.geo.rect;
    // the plane's frame-uv box from its screen rect (so dx/dy/pivot work in frame units like any plane)
    this.plane.box = [(r.x - lay.origin[0]) / lay.fw, (r.y - lay.origin[1]) / lay.fh, r.w / lay.fw, r.h / lay.fh];
    this.plane.pivot = this._userPivot || [(r.x + r.w / 2 - lay.origin[0]) / lay.fw, (this.geo.y - lay.origin[1]) / lay.fh];
    this.plane.relayout();
    // re-raster when the displayed size moved by more than 20%
    for (const [wt, c] of this.cache) if (Math.abs(c.w / r.w - 1) > 0.2) { c.tex.dispose(); this.cache.delete(wt); }
    this.ready = this._use(this.weight);
    return this.ready;
  }

  setWeight(w) {
    const q = quantWeight(w);
    if (q === this._want) return this.ready;
    this._want = q;
    return (this.ready = this._use(q));
  }

  async _use(weight) {
    let c = this.cache.get(weight);
    if (!c) {
      const { canvas, scale } = raster(this.geo, weight, this.colors, 2 * this.dpr);
      c = { tex: null, scale, w: this.geo.rect.w, p: upload(canvas) };
      this.cache.set(weight, c);
      c.tex = await c.p;
      while (this.cache.size > 3) {
        const [old, oc] = this.cache.entries().next().value;
        if (old === this._want) { this.cache.delete(old); this.cache.set(old, oc); continue; }
        this.cache.delete(old); oc.tex?.dispose();
      }
    } else {
      this.cache.delete(weight); this.cache.set(weight, c); // LRU touch
      if (!c.tex) c.tex = await c.p;
    }
    if (this._want === weight) { this.weight = weight; this.plane.setTexture(c.tex); }
  }

  // the haze is a plain mix toward the sky colour; it rides on the plane's tint
  get rest() {
    const out = { alpha: this.block.alpha ?? 1 };
    const hz = this.block.haze ?? 0;
    if (hz > 0) out.tint = [...this.sky, hz];
    return out;
  }

  dispose() {
    for (const c of this.cache.values()) c.tex?.dispose();
    this.cache.clear();
    this.plane.dispose();
  }
}

export { hexRGB };

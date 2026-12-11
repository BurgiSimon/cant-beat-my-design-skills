// Room III — the press. Four blocks, back to front, printed one after another onto one sheet in a 2D canvas.
//
// Each block carries only the part of its plane that will be seen: its alpha × (1 − the cover of every plane in front
// of it). For the ink that cover is made at the plate's own resolution, straight from the planes' alphas
// (destination-out), because the brief's 512-px cover masks are soft at their edges and would leave a hairline of bare
// paper round every pine. Made this way the four blocks butt exactly: their alphas add up to one everywhere, and
// printed with "lighter" (added, as ink is) they add up to the painting itself, pixel for pixel, which is what lets the
// live Diorama take over without a seam. The masks themselves (fuji-cover-z<k>.png) are used where softness does not
// matter: to weigh how much of each part of the sheet a block has to print, for its coverage.
//
// The plate is the painting framed as the live Diorama frames it: OVER larger than the frame, about its centre (the
// overscan that keeps the planes' edges out of sight when the painting turns with the pointer).
//
// The block on the bench prints through a pressure mask: every pass of the baren lays down a soft pad of pressure,
// modulated by the block's grain (its figure, and the specks in which paper first takes ink), so a lightly rubbed block
// shows its grain and a well rubbed one is solid.
//
// The work of putting a block on the bench (its grain, where it prints, its ink) is done ahead, in idle moments, so
// the hand-over from one block to the next never stalls the registration steps that play over it.
import { SCENES } from "./scenes.js";
import { canvas, paintGrain, paintBrush, speckle } from "./print-paper.js";

export const ID = "fuji";
const SC = SCENES[ID];
export const BLOCKS = SC.layers.length;
export const OVER = 1.06;
// each block is cut from its own board: how far its grain runs off the horizontal (radians)
const ANGLES = [0.035, -0.06, 0.085, -0.03];

// the coverage map: coarse, but every cell of a block counts in proportion to how much of it the block prints
const CW = 160;
const CH = 90;

/** Draw plane z (an image of its crop) into a frame of W × H, where it sits in the painting, framed `over` × larger
 *  about the centre. */
function place(x, img, z, W, H, over = 1) {
  const [bx, by, bw, bh] = SC.layers[z].box;
  x.drawImage(img, ((bx - 0.5) * over + 0.5) * W, ((by - 0.5) * over + 0.5) * H, bw * over * W, bh * over * H);
}

/** Block k's ink, into canvas c (W × H): plane k where none of the planes in front of it covers the frame. */
export function blockInk(imgs, k, W, H, c = canvas(W, H), over = 1) {
  if (c.width !== W || c.height !== H) (c.width = W), (c.height = H);
  const x = c.getContext("2d");
  x.save();
  x.clearRect(0, 0, W, H);
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = "high";
  place(x, imgs[k], k, W, H, over);
  x.globalCompositeOperation = "destination-out";
  for (let j = k + 1; j < BLOCKS; j++) place(x, imgs[j], j, W, H, over);
  x.restore();
  return c;
}

/** The impression after blocks 0..k (a proof), into canvas c (W × H), transparent where no block has printed. */
export function proof(imgs, k, W, H, c = canvas(W, H)) {
  if (c.width !== W || c.height !== H) (c.width = W), (c.height = H);
  const x = c.getContext("2d");
  x.clearRect(0, 0, W, H);
  const ink = canvas(W, H);
  x.globalCompositeOperation = "lighter";
  for (let j = 0; j <= k; j++) x.drawImage(blockInk(imgs, j, W, H, ink), 0, 0);
  x.globalCompositeOperation = "source-over";
  return c;
}

/** A small copy of block k's ink or of the proof after k, drawn large then halved down to w × h, so the seigaiha does
 *  not alias into moiré as one bilinear step from the plate would. */
export function small(imgs, k, w, h, kind = "proof") {
  let W = w * 4, H = h * 4;
  let c = kind === "proof" ? proof(imgs, k, W, H) : blockInk(imgs, k, W, H);
  while (W > w) {
    const nw = Math.max(w, Math.round(W / 2)), nh = Math.max(h, Math.round(H / 2));
    const n = canvas(nw, nh);
    const x = n.getContext("2d");
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = "high";
    x.drawImage(c, 0, 0, nw, nh);
    (c = n), (W = nw), (H = nh);
  }
  return c;
}

/** The cover masks of the planes that have something in front of them (the last has none), or null where one did not
 *  come. Never rejects: the press can work without them. */
export function covers(base = "assets/scenes/") {
  return Promise.all(
    SC.layers.slice(0, -1).map((_, k) => {
      const im = new Image();
      im.src = `${base}${ID}-cover-z${k}.png`;
      return im.decode().then(() => im, () => null);
    }),
  );
}

// a little work at a time, when the page has nothing better to do (or soon, where idle callbacks don't exist)
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 300 }) : setTimeout(fn, 16));

export class Press {
  /**
   * @param {HTMLImageElement[]} imgs  the four planes (decoded, one tier)
   * @param {HTMLCanvasElement} out    the visible impression (sized here to the plate)
   * @param {object} o  W, H: the plate (the frame at the planes' own resolution); masks: the cover masks (covers())
   */
  constructor(imgs, out, { W, H, masks = [] }) {
    this.imgs = imgs;
    this.masks = masks;
    this.W = W;
    this.H = H;
    this.PW = Math.round(W / 2);
    this.PH = Math.round(H / 2);
    out.width = W;
    out.height = H;
    this.out = out;
    this.oc = out.getContext("2d");
    this.ink = canvas(W, H); // the block on the bench, inked
    this.next = { k: -1, ink: canvas(W, H) }; // the block after it, inked ahead
    this.base = canvas(W, H); // the blocks already printed, added up
    this.pressure = canvas(this.PW, this.PH); // how hard the baren has bitten, everywhere (alpha)
    this.stroke = canvas(this.PW, this.PH); // this frame's passes, before the grain
    this.grain = canvas(this.PW, this.PH); // the block on the bench: its figure × the specks
    this.cov = canvas(CW, CH);
    this.cc = this.cov.getContext("2d", { willReadFrequently: true });
    this.brush = paintBrush(96);
    this.figures = []; // each block's figure, a quarter of the plate
    this.cells = []; // each block's { w: weights per coverage cell, sum, bounds }
    this.specks = null;
    this.stamps = [];
    this.k = -1;
  }

  /** Make ready, in idle moments, everything the four blocks need; resolves once block 0 can go on the bench (the
   *  others carry on). */
  prepare() {
    const jobs = [() => (this.specks = speckle(this.PW, this.PH, 104))];
    for (let k = 0; k < BLOCKS; k++) jobs.push(() => this.#figure(k), () => this.#cells(k));
    return new Promise((ready) => {
      const run = () => {
        const t0 = performance.now();
        // a job or two per idle moment, never much more than a frame's worth
        while (jobs.length && performance.now() - t0 < 12) jobs.shift()();
        if (this.figures[0] && this.cells[0]) ready();
        if (jobs.length) idle(run);
      };
      idle(run);
    });
  }

  #figure(k) {
    if (!this.figures[k]) this.figures[k] = paintGrain(canvas(1, 1), this.PW / 2, this.PH / 2, 11 + k * 7, ANGLES[k]);
    return this.figures[k];
  }

  // where block k prints, coarsely: how much of each cell of the coverage map it carries (its plane's alpha × (1 − the
  // cover mask), the mask framed as the plate is), their sum, and the bounds of the cells it prints in (plate px)
  #cells(k) {
    if (this.cells[k]) return this.cells[k];
    const x = this.cc;
    x.save();
    x.clearRect(0, 0, CW, CH);
    x.imageSmoothingEnabled = true;
    const mask = this.masks[k];
    let alpha, cover = null;
    if (k < BLOCKS - 1 && !mask) {
      blockInk(this.imgs, k, CW, CH, this.cov, OVER); // no mask came: the block's own ink, small
      alpha = x.getImageData(0, 0, CW, CH).data;
    } else {
      place(x, this.imgs[k], k, CW, CH, OVER);
      alpha = x.getImageData(0, 0, CW, CH).data;
      if (mask) {
        x.clearRect(0, 0, CW, CH);
        x.drawImage(mask, (0.5 - OVER / 2) * CW, (0.5 - OVER / 2) * CH, OVER * CW, OVER * CH);
        cover = x.getImageData(0, 0, CW, CH).data;
      }
    }
    x.restore();
    const w = new Float32Array(CW * CH);
    let sum = 0, x0 = CW, y0 = CH, x1 = 0, y1 = 0;
    for (let i = 0; i < w.length; i++) {
      const a = (alpha[i * 4 + 3] / 255) * (cover ? 1 - cover[i * 4] / 255 : 1);
      w[i] = a;
      sum += a;
      if (a > 0.06) {
        const cx = i % CW, cy = (i / CW) | 0;
        x0 = Math.min(x0, cx);
        x1 = Math.max(x1, cx + 1);
        y0 = Math.min(y0, cy);
        y1 = Math.max(y1, cy + 1);
      }
    }
    const sx = this.W / CW, sy = this.H / CH;
    const bounds = x1 > x0 ? [x0 * sx, y0 * sy, (x1 - x0) * sx, (y1 - y0) * sy] : [0, 0, this.W, this.H];
    return (this.cells[k] = { w, sum, bounds });
  }

  /** Put block k on the bench: inked (ahead, if the idle moments allowed), its grain laid; nothing of it printed yet. */
  bench(k) {
    this.k = k;
    this.pressure.getContext("2d").clearRect(0, 0, this.PW, this.PH);
    if (k >= BLOCKS) return this.#redraw();
    if (this.next.k === k) [this.ink, this.next.ink] = [this.next.ink, this.ink];
    else blockInk(this.imgs, k, this.W, this.H, this.ink, OVER);
    this.next.k = -1;
    // the grain: the board's figure, laid in smooth, through the specks (turned another way for each block)
    const g = this.grain.getContext("2d");
    g.save();
    g.clearRect(0, 0, this.PW, this.PH);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(this.#figure(k), 0, 0, this.PW, this.PH);
    if (this.specks) {
      g.globalCompositeOperation = "destination-in";
      g.translate(k & 1 ? this.PW : 0, k & 2 ? this.PH : 0);
      g.scale(k & 1 ? -1 : 1, k & 2 ? -1 : 1);
      g.drawImage(this.specks, 0, 0);
    }
    g.restore();
    const c = this.#cells(k);
    this.wmap = c.w;
    this.wsum = c.sum;
    this.bounds = c.bounds;
    this.#redraw();
    // and ink the one after it while this one is rubbed
    if (k + 1 < BLOCKS)
      idle(() => {
        if (this.k !== k) return;
        blockInk(this.imgs, k + 1, this.W, this.H, this.next.ink, OVER);
        this.next.k = k + 1;
      });
  }

  /** The block on the bench as it shows through the sheet, into canvas c (half the plate; the CSS greys and softens
   *  it). With `from`, a copy of another ghost already drawn. */
  ghost(c, from = null) {
    if (c.width !== this.PW || c.height !== this.PH) (c.width = this.PW), (c.height = this.PH);
    const x = c.getContext("2d");
    x.clearRect(0, 0, this.PW, this.PH);
    if (this.k >= BLOCKS) return c;
    x.imageSmoothingEnabled = true;
    x.drawImage(from || this.ink, 0, 0, this.PW, this.PH);
    return c;
  }

  /** One touch of the baren at plate px (x, y), radius r (plate px), biting `a` (0..1) before the grain. */
  stamp(x, y, r, a) {
    if (this.k < BLOCKS && a > 0) this.stamps.push(x, y, r, a);
  }

  /** Press this frame's stamps into the sheet and redraw what changed. Returns whether anything did. */
  flush() {
    const s = this.stamps;
    if (!s.length) return false;
    // their bounds, in pressure px (half the plate)
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < s.length; i += 4) {
      const r = s[i + 2];
      x0 = Math.min(x0, s[i] - r);
      y0 = Math.min(y0, s[i + 1] - r);
      x1 = Math.max(x1, s[i] + r);
      y1 = Math.max(y1, s[i + 1] + r);
    }
    const b = [Math.max(0, Math.floor(x0 / 2) - 1), Math.max(0, Math.floor(y0 / 2) - 1)];
    b[2] = Math.min(this.PW, Math.ceil(x1 / 2) + 1) - b[0];
    b[3] = Math.min(this.PH, Math.ceil(y1 / 2) + 1) - b[1];
    if (b[2] <= 0 || b[3] <= 0) return (this.stamps = []), false;
    const st = this.stroke.getContext("2d");
    st.save();
    st.beginPath();
    st.rect(b[0], b[1], b[2], b[3]);
    st.clip();
    st.clearRect(b[0], b[1], b[2], b[3]);
    for (let i = 0; i < s.length; i += 4) {
      const r = s[i + 2] / 2;
      st.globalAlpha = Math.min(1, s[i + 3]);
      st.drawImage(this.brush, s[i] / 2 - r, s[i + 1] / 2 - r, r * 2, r * 2);
    }
    st.globalAlpha = 1;
    st.globalCompositeOperation = "destination-in"; // the grain decides how much of each pass the block gives up
    st.drawImage(this.grain, 0, 0);
    st.restore();
    const pc = this.pressure.getContext("2d");
    pc.drawImage(this.stroke, b[0], b[1], b[2], b[3], b[0], b[1], b[2], b[3]);
    this.stamps = [];
    this.#redraw([b[0] * 2, b[1] * 2, b[2] * 2, b[3] * 2]);
    return true;
  }

  /** Bite everywhere by `a` (0..1) at once: the last firm passes, once the block has mostly printed. */
  fill(a) {
    const pc = this.pressure.getContext("2d");
    pc.globalAlpha = Math.min(1, a);
    pc.fillStyle = "#000";
    pc.fillRect(0, 0, this.PW, this.PH);
    pc.globalAlpha = 1;
    this.#redraw();
  }

  /** How much of the block on the bench has printed (0..1): each cell weighed by how much of it the block prints, and
   *  counted as printed once the pressure there reaches `full`. */
  coverage(full = 0.55) {
    if (this.k >= BLOCKS || !this.wsum) return 1;
    this.cc.clearRect(0, 0, CW, CH);
    this.cc.drawImage(this.pressure, 0, 0, CW, CH);
    const d = this.cc.getImageData(0, 0, CW, CH).data;
    const m = this.wmap;
    const top = 255 * full;
    let s = 0;
    for (let i = 0; i < m.length; i++) if (m[i] > 0) s += m[i] * Math.min(1, d[i * 4 + 3] / top);
    return s / this.wsum;
  }

  /** The block is printed: its ink joins the impression for good, and the bench is cleared for the next. */
  commit() {
    if (this.k >= BLOCKS) return;
    const bx = this.base.getContext("2d");
    bx.globalCompositeOperation = "lighter";
    bx.drawImage(this.ink, 0, 0);
    bx.globalCompositeOperation = "source-over";
    this.bench(this.k + 1);
  }

  /** A fresh sheet: nothing printed, the first block on the bench. */
  reset() {
    this.base.getContext("2d").clearRect(0, 0, this.W, this.H);
    this.next.k = -1;
    this.bench(0);
  }

  /** A route for the baren over the block on the bench, as a printer in a hurry rubs it: rows along the grain, back
   *  and forth, top to bottom. Returns { at(p) → [x, y], length } in plate px, p in 0..1 of the way. */
  route(r) {
    const [bx, by, bw, bh] = this.bounds;
    const step = r * 1.15;
    const rows = Math.max(1, Math.ceil(bh / step));
    const y0 = by + Math.min(bh / 2, r * 0.6), y1 = by + bh - Math.min(bh / 2, r * 0.6);
    const pts = [];
    for (let i = 0; i <= rows; i++) {
      const y = rows ? y0 + ((y1 - y0) * i) / rows : (y0 + y1) / 2;
      const ltr = i % 2 === 0;
      pts.push([ltr ? bx : bx + bw, y], [ltr ? bx + bw : bx, y]);
    }
    const seg = [];
    let length = 0;
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      seg.push(l);
      length += l;
    }
    return {
      length,
      at(p) {
        let d = Math.max(0, Math.min(1, p)) * length;
        for (let i = 0; i < seg.length; i++) {
          if (d <= seg[i] || i === seg.length - 1) {
            const q = seg[i] ? Math.min(1, d / seg[i]) : 1;
            return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * q, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * q];
          }
          d -= seg[i];
        }
        return pts[pts.length - 1];
      },
    };
  }

  // the impression: the blocks printed, plus the block on the bench as far as the baren has pressed it (rect: plate px)
  #redraw(rect = [0, 0, this.W, this.H]) {
    const o = this.oc;
    const [x, y, w, h] = rect;
    o.save();
    o.beginPath();
    o.rect(x, y, w, h);
    o.clip(); // source-in clears everything outside what it draws: keep it to the rect
    o.clearRect(x, y, w, h);
    o.imageSmoothingEnabled = true;
    if (this.k >= 0 && this.k < BLOCKS) {
      o.drawImage(this.pressure, 0, 0, this.W, this.H);
      o.globalCompositeOperation = "source-in";
      o.drawImage(this.ink, 0, 0);
    }
    o.globalCompositeOperation = "lighter";
    o.drawImage(this.base, 0, 0);
    o.restore();
  }
}

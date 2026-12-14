// Wend — Rome's shared measures: the camera obscura's table, the shore programme's focus stops and the planes'
// depths. The leg (js/legs/rome.js), the obscura seam (js/seams/obscura.js) and the section module (js/rome.js) all
// read them, so the table the Sky draws and the paperwork laid beside it agree to the pixel, and the lens racks to the
// same depth the programme's punched hole points at.
import { ease, span } from "./core.js";

// the day grid as 00-tokens.css and 01-base.css draw it (24 columns from 1200 px, 12 from 700, 4 below)
export function grid(w) {
  const phone = w < 700, cols = w >= 1200 ? 24 : phone ? 4 : 12;
  const margin = phone ? 20 : 0.035 * w, inner = Math.min(w, 1680);
  const left = (w - inner) / 2 + margin, width = inner - 2 * margin, gutter = 16;
  const col = (width - (cols - 1) * gutter) / cols;
  return {
    cols, left, right: left + width, col, gutter,
    at: (c) => left + (c - 1) * (col + gutter),
    span: (n) => n * col + (n - 1) * gutter,
    // the first column edge at or after x (on the 4-column phone grid a column is too wide to snap to: x itself)
    after: (x) => (cols === 4 ? x : left + Math.ceil(Math.max(0, x - left) / (col + gutter) - 1e-6) * (col + gutter)),
  };
}

export const header = (w) => (w < 700 ? 56 : 64);
// Portrait screens stack the room (the caption above the table, the notes below it) and dock the programme at the
// bottom. Everything else sets the room side by side, landscape phones included.
export const portrait = (w, h) => w / h < 0.8;
// the caption's size (--t-rome: clamp(56px, 8vw, 160px))
const capSize = (w) => Math.min(160, Math.max(56, 0.08 * w));
// the slab's stone round the picture (its sides and far edge split a little ragged about this)
const margin = (pw) => Math.round(Math.min(36, Math.max(10, 0.03 * pw)));
// The table is a horizontal slab seen from its near edge: the far edge, and everything thrown on it, is drawn KEY of
// the width narrower (a keystone about the picture's centre line, measured from the slab's near edge). It goes as the
// picture grows to full bleed (frame 0 → 1). The picture's edge is soft (SOFT of its width): thrown light, not a print.
// (The ?holes test checks every plane's masks where they lie unwarped, so it sees the table without the keystone.)
export const KEY = /[?&]holes(&|=|$)/.test(location.search) ? 0 : 0.05, SOFT = 0.02;
// the keystone at frame fr, for a shader: [centre x, k per px of y above the near edge, the near edge's y] (CSS px)
export const keyOf = (T, fr = 0) => [T.x + T.w / 2, (KEY * (1 - fr)) / T.slab.h, T.slab.y + T.slab.h];

// What the section module measured and the Sky follows: `fit` narrows the side-by-side table until the notes beside
// it fit on a short screen ({ w, h, sw }: the viewport it was measured for and the slab's width); `dock` is where the
// programme slip sits over the painting (viewport px): its top edge when docked at the bottom (portrait), its left
// edge when pinned compact at the right (short screens); 0 when it sits elsewhere.
export const room = { fit: null, dock: { top: 0, left: 0 } };

// The table: a slab of pale travertine in the dark room, where the lens throws the picture. Returns the picture's
// rectangle (16:9; the leg draws the frame into it, the seam inverts and traces it) with the slab round it
// (`slab`, a margin `m` of bare stone each side). Side by side, the slab takes the day grid's first 17 of 24 columns
// (8 of 12), its top at 9% of the height, with room under it for the caption; stacked, the picture runs the full
// width a little above the middle, the stone showing above and below it.
export function table(w, h) {
  if (portrait(w, h)) {
    const y = Math.round(Math.max(header(w) + 150, 0.27 * h)), m = margin(w);
    const P = { x: 0, y, w, h: (w * 9) / 16, m };
    return { ...P, slab: { x: -m, y: y - m, w: w + 2 * m, h: P.h + 2 * m } };
  }
  const g = grid(w), top = Math.max(0.09 * h, header(w) + 12);
  const below = h < 520 ? capSize(w) + 40 : Math.max(150, 0.2 * h);
  let sw = g.cols === 24 ? g.span(17) : g.cols === 12 ? g.span(8) : 0.56 * (g.right - g.left);
  const f = room.fit;
  if (f && f.w === w && f.h === h) sw = Math.min(sw, f.sw);
  let m = margin(sw), pw = sw - 2 * m, ph = (pw * 9) / 16;
  if (top + ph + 2 * m > h - below) { ph = Math.max(120, h - below - top - 2 * m); pw = (ph * 16) / 9; m = margin(pw); }
  const S = { x: g.left, y: top, w: pw + 2 * m, h: ph + 2 * m };
  return { x: S.x + m, y: S.y + m, w: pw, h: ph, m, slab: S };
}

// the planes' depths (z0 … z4: the open country, the amphitheatre, the arch, the road, the travellers)
export const DEPTH = [4.0, 3.0, 2.0, 1.3, 1.0];

// The obscura's lens (0 → 1) brings the colour into focus far to near: each plane sharpens over its own part of it,
// the country first and the travellers last. The seam lifts each plane's ink as that plane sharpens.
export const LENS = [[0.0, 0.42], [0.12, 0.56], [0.26, 0.7], [0.42, 0.84], [0.58, 1.0]];
export const sharp = (lens, k) => ease.buoy(span(lens, LENS[k][0], LENS[k][1]));

// The shore programme: four stops, each a plateau where the lens holds one depth.
export const STOPS = [
  { id: "f1215", at: 0.46, to: 0.54, p: 0.5, focus: 1 },
  { id: "f1230", at: 0.58, to: 0.66, p: 0.62, focus: 2 },
  { id: "f1310", at: 0.7, to: 0.78, p: 0.74, focus: 3 },
  { id: "f1330", at: 0.82, to: 1.0, p: 0.9, focus: 4 },
];

// The room: the paperwork beside the table fades first (0.335–0.36), then the picture grows to full bleed by 0.42
// (we've stepped out), so it never grows under the text.
export const paperwork = (p) => 1 - span(p, 0.335, 0.36);
export const ashore = (p) => ease.buoy(span(p, 0.36, 0.42));
// The lens engages as we step out (0: the painting, everything sharp; 1: racked to one depth) …
export const rack = (p) => ease.buoy(span(p, 0.4, 0.46));
// … and the depth it holds: on each stop's plateau, and between them it moves with the buoy ease
export function focusAt(p) {
  let f = STOPS[0].focus;
  for (let i = 1; i < STOPS.length; i++) {
    const a = STOPS[i - 1], b = STOPS[i];
    f += (b.focus - a.focus) * ease.buoy(span(p, a.to, b.at));
  }
  return f;
}
// the stop the programme marks (its punched hole): the nearer plateau, switching halfway through each rack
export function stopAt(p) {
  if (p < 0.43 || p >= 0.975) return -1;
  for (let i = STOPS.length - 1; i > 0; i--) if (p >= (STOPS[i - 1].to + STOPS[i].at) / 2) return i;
  return 0;
}
// The programme slip comes in with the afternoon's pane (held from 0.44) and is withdrawn at the end of the afternoon,
// before the pane lets go (slid off the screen, as paper goes, never faded): 0 in place, 1 gone. The painting makes
// room for it once it is held, and gives the room back as it goes.
export const slipIn = (p) => ease.trim(span(p, 0.44, 0.47));
export const slipOut = (p) => ease.trim(span(p, 0.95, 0.975));

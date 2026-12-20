// The world is one fixed picture, W × H pixels; the page shows a window of it (see main.js).
//
// The drone hovers about 160 m above the north-east slope of the Chöpfli, over the Rain quarter (47.2776 N,
// 7.7578 E, about 650 m above the sea), and looks north-west (317°) over the church and the Gäu plain to the Klus.
// It is a long-lens picture, like the one of Solothurn: rows are projected from the true distances, so the church,
// the chapel, the motorway and the foot of the Jura land where they would, but bearings are packed closer together so
// the Klus, Neu-Bechburg, the Roggenflue, the chapel and the church all fit one wide frame, landmarks are drawn larger
// than life and the Jura is drawn almost twice as high.

export const W = 1024;
export const H = 720;

export const HY = 330; // eye level: the horizon, were the Jura not in the way
export const F = 420; // the lens: pixels per radian, vertically
export const KX = 0.7; // across the view, ground lengths are packed by this much
export const VPX = 520; // where the furrows of the plain converge
export const CAM = { alt: 650, heading: 317, lat: 47.2776, lon: 7.7578 };
export const PLAIN = 450; // the plain and the village street, metres above the sea

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** The ground's height above the sea at a row: the flat plain, then the Rain slope rising towards the drone. */
export function groundElev(y) {
  return y <= 456 ? PLAIN : PLAIN + Math.min(1, (y - 456) / 264) * 45;
}

/** How far away (metres) the ground is at a row. */
export function distAt(y) {
  return ((CAM.alt - groundElev(y)) * F) / Math.max(0.5, y - HY);
}

/** The row where ground at distance d (and elevation e) lies. */
export const rowAt = (d, e = PLAIN) => HY + (F * (CAM.alt - e)) / d;

/** Screen x of a point u metres to the side of the line of sight, d metres away, and back again. */
export const xAt = (u, d) => VPX + (u * F * KX) / d;
export const uAt = (x, d) => ((x - VPX) * d) / (F * KX);

/** Pixels per metre at distance d, across and (for heights) up. */
export const scaleAt = (d) => F / d;

// ── Where things are, in world pixels. The rows come from the true distances; the columns from the packed bearings.
export const SPOT = {
  klus: { x: 420, y: 340 }, // the notch through the first chain
  bechburg: { x: 446, y: 322 }, // Schloss Neu-Bechburg on its spur
  roggenflue: { x: 520, y: 266 }, // the summit, 998 m
  oensingen: { x: 404, y: 336 }, // the tip of Oensingen's church spire
  chapel: { x: 526, y: 397 }, // St. Peter und Paul, alone in the fields
  chaeppeli: { x: 246, y: 410 }, // the Zahnwehchäppeli, a wayside chapel in the fields
  bridge: { x: 214, y: 432 }, // a stone arch bridge over the Mittelgäubach
  church: { x: 592, y: 450 }, // St. Urs und Viktor: the middle of its front, on the ground
  tower: { x0: 620, x1: 638 },
  pfarrhof: { x0: 644, x1: 674, y: 446 },
  gasthof: { x0: 690, x1: 734, y: 432 },
  barn: { x0: 466, x1: 552, y: 470 }, // the Chestene barn
  spycher: { x: 458, y: 470 },
  chestnut: { x: 716, y: 504, rx: 72, ry: 54, trunk: 584 },
  pole: { x: 632, top: 548, y: 590 },
  marker: { x: 580, y: 642 },
};

/** The village street, the Gäustrasse: dead straight, a little farther away at its north-east end. */
export const street = (x) => 441 - (6 * (x - 180)) / 720;

// ── The Rain, below the village: shapes the painters draw there, which the page also keeps its almanac off.

/** The footpath from the bottom of the view up to the churchyard gate: its middle and its width at a row. */
export const PATH = { x0: 560, y0: H, x1: 606, y1: 468 };
export const pathX = (y) => PATH.x1 + ((y - PATH.y1) * (PATH.x0 - PATH.x1)) / (PATH.y0 - PATH.y1);
export const pathW = (y) => 2 + ((y - PATH.y1) / (PATH.y0 - PATH.y1)) ** 1.3 * 11;

/**
 * The road from the church up to the Rain farms: it leaves the churchyard's corner, runs behind the chestnut and
 * bends a little nearer on its way to the farm at the right edge, above the pasture's fence. Its middle row at a column.
 */
export const ROAD = { x0: 648, y0: 456, x1: W, y1: 502 };
export function roadY(x) {
  const t = (x - ROAD.x0) / (ROAD.x1 - ROAD.x0);
  return ROAD.y0 + (ROAD.y1 - ROAD.y0) * (0.86 * t + 0.14 * t * t);
}

/** The pasture, fenced: a quadrilateral on the slope below the road. */
export const PASTURE = [[790, 500], [944, 506], [956, 556], [782, 552]];

/** The Rain orchard: [x, foot, crown radius, species], loose rows either side of the path and round the pasture. */
export const RAIN_TREES = [
  [574, 482, 8, "pear"],
  [620, 478, 8, "apple"],
  [664, 486, 9, "cherry"],
  [548, 512, 9, "apple"],
  [626, 508, 9, "plum"],
  [522, 541, 10, "apple"],
  [571, 544, 10.5, "walnut"],
  [806, 464, 8, "walnut"],
  [846, 487, 8.5, "apple"],
  [893, 476, 8, "pear"],
  [926, 499, 8.5, "apple"],
  [812, 536, 10, "apple"],
  [880, 524, 10, "cherry"],
  [915, 566, 11.5, "pear"],
  [992, 594, 13, "apple"],
];

/** Whether a point lies inside a polygon [[x, y], …]. */
export function inPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// The world is one fixed picture, W × H pixels; the page shows a window of it (see main.js).
//
// The drone hovers over the Eigenmatten fields north-north-west of Kestenholz (LV95 E 2623480, N 1237510, 560 m above
// the sea, about 110 m above the fields) and looks south-south-east (148°), straight down the length of the football
// pitch to the church of St. Urs und Viktor and the Rain, the hill behind the village, covered in houses up to the
// Chöpfli. On the left the wooded Chilchban; far behind, the Bernese Alps over the Napf hills.
//
// It is a long-lens picture. Ground positions are true (metres to the side, u, and ahead, v, in the drone's frame), but
// the view packs them: distances beyond the pitch are shortened (vp), so the village and the hill come forward; far to
// the sides, bearings are packed (pack), so the Chilchban and the Rain's west end fit one frame; the hills' relief is
// drawn EX times as high, so the houses stack up the Rain row above row; and buildings and trees are drawn larger
// than life (G is the gain of an object's size against the lens of the rows).

export const W = 1024;
export const H = 720;

export const PLAIN = 448; // the fields, the pitch and the village street, metres above the sea
export const CAM = { alt: 560, heading: 148, E: 2623480, N: 1237510 };

export const VPX = 590; // the pitch's axis: where the furrows and the touchlines converge
export const HY = 249; // the row the plain would vanish into, behind the hills
export const K = 100000; // rows: ground d metres ahead lies K / vp(d) rows below HY
export const G = 700; // an object 1 m wide, vp metres away, is G / vp pixels wide (and tall)
export const EX = 2.15; // the hills' relief, drawn this many times as high
export const HG = 1.35; // and houses and trees this many times as large as the ground they stand on

// how distances are shortened beyond the pitch: the slope of vp falls smoothly from 1 to KV past V0
const V0 = 470;
const KV = 0.5;
const VD = 220;

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** A distance, shortened as the long lens sees it. */
export function vp(v) {
  if (v <= V0) return v;
  const t = v - V0;
  return V0 + t * KV + (1 - KV) * VD * (1 - Math.exp(-t / VD));
}

// Bearings far to the side are packed: metres beyond U0 of the axis count KU times.
const U0 = 230;
const KU = 0.55;
export function pack(u) {
  const a = Math.abs(u);
  return a <= U0 ? u : Math.sign(u) * (U0 + (a - U0) * KU);
}
export function unpack(p) {
  const a = Math.abs(p);
  return a <= U0 ? p : Math.sign(p) * (U0 + (a - U0) / KU);
}

// The Unterdorf, left of the pitch, is set back a little (as if the Gäustrasse ran a little more across the view),
// so the fields at the lower left stay open for the words: beyond the pitch, the ground left of it moves away by up
// to SETBACK metres, and further on it comes back to its place, so the quarters climbing the Chilchban's foot close
// up behind the Unterdorf as they do in life.
const SETBACK = 235;
const setBack = (u) => smooth((-u - 20) / 280) * SETBACK;
const B0 = 340; // the set-back grows from here
const B1 = 260; // over this many metres
const B2 = 820; // and fades again from here
const B3 = 520; // over this many
const dsmooth = (t) => (t <= 0 || t >= 1 ? 0 : 6 * t * (1 - t));
const band = (v) => smooth((v - B0) / B1) * (1 - smooth((v - B2) / B3));
const dband = (v) => (dsmooth((v - B0) / B1) / B1) * (1 - smooth((v - B2) / B3)) - smooth((v - B0) / B1) * (dsmooth((v - B2) / B3) / B3);
/** How far away a point of the map is, as the view has it. */
export const viewV = (u, v) => v + setBack(u) * band(v);
/**
 * And back: the map's v at view distance w, u metres to the side (Newton's method, kept inside its bracket; a guess
 * near the answer, such as the last step's, saves most of the work).
 */
export function mapV(u, w, guess) {
  const s = setBack(u);
  if (s === 0) return w;
  let lo = w - s;
  let hi = w;
  let v = guess > lo && guess < hi ? guess : w - s * band(w);
  for (let i = 0; i < 8; i++) {
    const f = v + s * band(v) - w;
    if (f > 0) hi = v;
    else lo = v;
    const step = f / (1 + s * dband(v));
    if (Math.abs(step) < 0.01) break;
    v -= step;
    if (v < lo || v > hi) v = (lo + hi) / 2;
  }
  return v;
}

/** The row where ground at (u, v), e metres above the sea, lies. */
export const rowAt = (u, v, e = PLAIN) => HY + (K - G * EX * (e - PLAIN)) / vp(viewV(u, v));
/** Screen x of a point u metres to the side, v metres ahead. */
export const xAt = (u, v) => VPX + (pack(u) * G) / vp(viewV(u, v));
/** Pixels per metre of the ground at (u, v), across and (for objects standing there) up. */
export const scaleAt = (u, v) => G / vp(viewV(u, v));

// ── The terrain: the plain, and the hills as smooth bumps (metres above the plain, true height; EX lifts them).
// Shaped after swissALTI3D: the Chilchban on the left, the Rain rising behind the village to the Chöpfli (518 m),
// a lower ridge behind, and the hill west of the Rain on the right.
export const HILLS = [
  { name: "chilchban", u: -640, v: 1080, ru: 560, rv: 330, h: 58 },
  { name: "chilchban-back", u: -560, v: 1330, ru: 330, rv: 260, h: 30 },
  { name: "rain", u: 60, v: 1230, ru: 560, rv: 470, h: 44 },
  { name: "choepfli", u: 150, v: 1310, ru: 300, rv: 300, h: 30 },
  { name: "west", u: 820, v: 1640, ru: 640, rv: 760, h: 56 },
  { name: "back", u: -150, v: 1880, ru: 940, rv: 680, h: 48 },
  { name: "east", u: -930, v: 1560, ru: 420, rv: 860, h: 46 },
];

/** The ground's height above the sea at (u, v). */
export function elev(u, v) {
  let h = 0;
  for (const b of HILLS) {
    const du = (u - b.u) / b.ru;
    const dv = (v - b.v) / b.rv;
    const r2 = du * du + dv * dv;
    if (r2 < 1) h += b.h * (1 - r2) * (1 - r2);
  }
  return PLAIN + h;
}

// ── Where things are, on the map (metres, u to the right, v ahead). The pitch is the yardstick: 100 × 64 m, its
// axis on the line of sight. Everything else is placed from the federal map and the aerial photographs, a little
// shifted where the picture needs it (the chestnut and the barn are invented).
export const PITCH = { u0: -32, u1: 32, v0: 400, v1: 500 }; // touchline to touchline, goal line to goal line
export const TRAINING = { u0: 50, u1: 122, v0: 392, v1: 486 }; // the second field, unlined, west of the first
export const CLUBHOUSE = { u: -26, v: 386, L: 17, S: 10 }; // at the pitch's near corner, on the St. Peterstrasse
export const CARPARK = { u0: -69, u1: -55, v0: 394, v1: 420 }; // beside the clubhouse, across the road from the pitch
export const SCHOOL = { u: -132, v: 616, L: 30, S: 20, a: 100 }; // the school house, by the Gäustrasse
export const GYM = { u: -108, v: 566, L: 32, S: 24, a: 5 }; // the sports hall, flat-roofed
export const COURT = { u0: -94, u1: -58, v0: 520, v1: 546 }; // the hard court beside it
export const KINDERGARTEN = { u: 22, v: 556, L: 30, S: 13, a: 2 };
export const CHURCH = { u: -18, v: 690, a: 6 }; // the middle of the nave; the tower stands at its near left corner
export const CHAPEL = { u: 168, v: 352 }; // St. Peter und Paul, alone in the fields
export const CHESTNUT = { u: 104, v: 340 }; // the firm's tree, in the meadow by the field road
export const BARN = { u: 76, v: 1262 }; // the Chestene barn, at the top of the Rain below the Chöpfli
export const CHOEPFLI = { u: 130, v: 1296 };

/**
 * The roads, as map polylines [[u, v], …] with their width in metres: the Gäustrasse through the village in front of
 * the church; the St. Peterstrasse across the fields in front of the pitch, past the clubhouse; the gravel field roads
 * (one from the pitch to the chapel, one along the village's foot to the school); and the streets that climb the Rain.
 */
export const ROADS = [
  { id: "gaeustrasse", kind: "main", w: 9, pts: [[-760, 492], [-400, 560], [-120, 612], [-20, 634], [140, 668], [420, 728], [900, 830]] },
  { id: "peterstrasse", kind: "road", w: 6, pts: [[700, 432], [330, 404], [160, 391], [60, 383], [-20, 374], [-46, 378], [-50, 410], [-50, 470], [-52, 560], [-44, 628]] },
  { id: "chapelroad", kind: "gravel", w: 3.5, pts: [[134, 389], [144, 372], [148, 352], [156, 332], [190, 302], [250, 262], [330, 218]] },
  { id: "schoolroad", kind: "gravel", w: 3.2, pts: [[-900, 494], [-620, 500], [-430, 505], [-260, 512], [-176, 520], [-160, 538]] },
  { id: "rainstrasse", kind: "road", w: 6, pts: [[220, 690], [190, 780], [150, 880], [110, 980], [90, 1080], [80, 1160], [96, 1230]] },
  { id: "barnweg", kind: "gravel", w: 3.5, pts: [[96, 1230], [86, 1246], [80, 1252]] },
  { id: "rainweg", kind: "road", w: 5, pts: [[-200, 880], [-60, 930], [80, 970], [240, 1010], [420, 1040]] },
  { id: "hoehenweg", kind: "road", w: 5, pts: [[-150, 1050], [0, 1080], [140, 1110], [300, 1130], [480, 1160]] },
  { id: "kirchbannstrasse", kind: "road", w: 5, pts: [[-110, 720], [-200, 800], [-290, 900], [-380, 960]] },
  { id: "oberdorf", kind: "road", w: 5, pts: [[300, 710], [330, 820], [380, 920], [420, 1020]] },
];

/**
 * The fields of the Eigenmatten in front of the village, as map polygons, nearest first within each strip: each with
 * its crop, and where a season has another there, that one.
 */
export const PARCELS_MAP = [
  // left of the pitch, under the words: two big quiet parcels, one behind the other, their edge across the view, the
  // far one reaching from the field road along the village's foot to the St. Peterstrasse; mid-toned in every season
  // (ploughed, or potatoes in July) and smooth under the snow, so the words stand on calm ground
  { id: 1, crop: "plough", autumn: "meadow", spring: "wheat", summer: "wheat", q: [[-600, 150], [-40, 150], [-40, 286], [-600, 286]] },
  { id: 2, crop: "plough", summer: "potatoes", winter: "meadow", q: [[-600, 286], [-40, 286], [-40, 360], [-80, 366], [-80, 506], [-176, 512], [-600, 496]] },
  // in front of the pitch and right of it
  { id: 3, crop: "meadow", spring: "mown", q: [[-40, 150], [70, 150], [70, 370], [-40, 370]] }, // mown in April: the almanac's
  { id: 4, crop: "pasture", q: [[70, 150], [150, 150], [150, 378], [70, 378]] },
  { id: 5, crop: "maize", q: [[150, 150], [420, 150], [420, 220], [262, 288], [150, 380]] },
  { id: 6, crop: "beet", q: [[262, 292], [420, 224], [700, 160], [700, 420], [330, 400]] },
  { id: 7, crop: "meadow", summer: "wheat", q: [[128, 396], [330, 408], [330, 560], [128, 520]] },
  { id: 8, crop: "stubble", q: [[330, 410], [700, 432], [700, 600], [330, 560]] },
];

/** The point d along a polyline, and its direction (for the roads). */
export function along(pts, d) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = pts[i];
    const [c, e] = pts[i + 1];
    const len = Math.hypot(c - a, e - b);
    if (d <= len || i + 2 === pts.length) {
      const t = Math.min(1, d / len);
      return { u: a + (c - a) * t, v: b + (e - b) * t, du: (c - a) / len, dv: (e - b) / len };
    }
    d -= len;
  }
  return null;
}

export const polyLength = (pts) => pts.slice(1).reduce((s, [u, v], i) => s + Math.hypot(u - pts[i][0], v - pts[i][1]), 0);

/** Where a map point shows in the picture: { x, y, s } (s: pixels per metre there). */
export function at(u, v, e = elev(u, v)) {
  return { x: xAt(u, v), y: rowAt(u, v, e), s: scaleAt(u, v) };
}

// ── The same places in world pixels, for the page (main.js) and the marks. The church's box is where it is painted
// (church.js, drawn larger than life), with its tower.
const CHURCH_BOX = [515, 284, 606, 412];
const spot = (u, v) => {
  const p = at(u, v);
  return { x: Math.round(p.x), y: Math.round(p.y) };
};
export const SPOT = {
  pitch: {
    ...spot(0, 450),
    near: spot(0, PITCH.v0),
    far: spot(0, PITCH.v1),
    corners: [[PITCH.u0, PITCH.v0], [PITCH.u1, PITCH.v0], [PITCH.u1, PITCH.v1], [PITCH.u0, PITCH.v1]].map(([u, v]) => [spot(u, v).x, spot(u, v).y]),
  },
  church: { ...spot(CHURCH.u, CHURCH.v), box: [CHURCH_BOX[0], CHURCH_BOX[1], CHURCH_BOX[2], CHURCH_BOX[3]] },
  chestnut: spot(CHESTNUT.u, CHESTNUT.v),
  chapel: spot(CHAPEL.u, CHAPEL.v),
  clubhouse: spot(CLUBHOUSE.u, CLUBHOUSE.v),
  barn: spot(BARN.u, BARN.v),
  choepfli: spot(CHOEPFLI.u, CHOEPFLI.v),
  school: spot(GYM.u, GYM.v),
};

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

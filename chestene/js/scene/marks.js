// What the painters leave behind for later: the hit areas a click will find, the anchors the weather and the living
// scene need, and the lists of windows, chimneys, orchard trees and routes. Everything is in world pixels; points that
// stand somewhere in the scene also carry their distance from the drone, so a sprite can hide behind nearer things.
// world.js clears it all before each paint.

/** Hit codes, as recorded in the land's hit plane. */
export const HIT = {
  NONE: 0,
  CHESTNUT: 1,
  TOWER: 2, // the church tower: the bell, the clock
  CHAPEL: 3, // St. Peter und Paul in the fields
  BARN: 4, // the Chestene barn, its solar strip and the Spycher
  PITCH: 5, // the football pitch and its surroundings: obj 1 the pitch, 2 the training field, 3 the car park
  GOAL: 6, // a goal: obj 1 the near one, 2 the far one
  SKY: 7,
  PARCEL: 8, // a field: look the parcel up in obj
  ORCHARD: 9, // a fruit tree: look the tree up in obj
  ALMANAC: 10, // the almanac's own box, on the screen rather than in the world
  CHURCH: 11, // St. Urs und Viktor: the nave, the choir, the churchyard
  FLOODLIGHT: 12, // a floodlight mast: obj is its number
  CLUBHOUSE: 13,
  SCHOOL: 14, // the school, the sports hall and the hard court
  ALPS: 15, // a summit (obj: its place in alps.js's PEAKS, plus one; 0 the chain between them) or the hills (obj 99)
  HOUSE: 16, // a house of the village: obj is its row in BUILDINGS (a farm's later buildings 5000 + 4 × row + k)
  FOREST: 17, // the Chilchban
  RAIN: 18, // the meadow and the orchard on the crest of the Rain
};

/** Hotspots: { id, hit, label, box: [x0, y0, x1, y1], anchor: { x, y }, seasons } */
export const HOTSPOTS = [];
/** Windows: { x, y, w, h, d } (lit at night, later). */
export const WINDOWS = [];
/** Chimney tops: { x, y, d } (smoke, and how the Bise bends it). */
export const CHIMNEYS = [];
/** Orchard trees: { id, x, y (foot), r, species, d, crown: { x, y, rx, ry }, where } — the Rain's ids from 500, the village's from 2000. */
export const ORCHARD = [];
/** Houses: { id, x, y (foot), box: [x0, y0, x1, y1], d, kind, roof } — ids as their obj in the hit plane (HIT.HOUSE). */
export const HOUSES = [];
/** Ridges and wires birds can sit on: [x0, y, x1] */
export const ROOSTS = [];
/** Parcels of the Eigenmatten: see fields.js. */
export const PARCELS = [];
/** Named points and shapes. */
export const SPOTS = {};
/** Paths things travel along: polylines of [x, y]. */
export const ROUTES = {};

export function hotspot(id, hit, label, box, anchor, seasons = "all") {
  HOTSPOTS.push({ id, hit, label, box: box.map(Math.round), anchor, seasons });
}

export function resetMarks() {
  for (const list of [HOTSPOTS, WINDOWS, CHIMNEYS, ORCHARD, HOUSES, ROOSTS, PARCELS]) list.length = 0;
  for (const key of Object.keys(SPOTS)) delete SPOTS[key];
  for (const key of Object.keys(ROUTES)) delete ROUTES[key];
}

/** A copy of everything, to hand on with the painted layers. */
export function snapshot() {
  return {
    hotspots: HOTSPOTS.slice(),
    windows: WINDOWS.slice(),
    chimneys: CHIMNEYS.slice(),
    orchard: ORCHARD.slice(),
    houses: HOUSES.slice(),
    roosts: ROOSTS.slice(),
    parcels: PARCELS.slice(),
    spots: { ...SPOTS },
    routes: { ...ROUTES },
  };
}

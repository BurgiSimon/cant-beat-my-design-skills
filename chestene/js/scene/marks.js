// What the painters leave behind for later: the hit areas a click will find, the anchors the weather and the living
// scene need, and the lists of windows, chimneys, orchard trees and routes. Everything is in world pixels; points that
// stand somewhere in the scene also carry their distance from the drone, so a sprite can hide behind nearer things.
// world.js clears it all before each paint.

/** Hit codes, as recorded in the land's hit plane. */
export const HIT = {
  NONE: 0,
  CHESTNUT: 1,
  TOWER: 2,
  CHAPEL: 3,
  BARN: 4, // the barn, its roof (the drone's pad) and the Spycher
  KLUS: 5, // the Klus and the railway along the foot of the Jura
  A1: 6,
  SKY: 7,
  PARCEL: 8, // look the parcel up in obj
  ORCHARD: 9, // look the tree up in obj
  ALMANAC: 10, // the almanac's own box, on the screen rather than in the world
};

/** Hotspots: { id, hit, label, box: [x0, y0, x1, y1], anchor: { x, y }, seasons } */
export const HOTSPOTS = [];
/** Windows: { x, y, w, h, d } (lit at night, later). */
export const WINDOWS = [];
/** Chimney tops: { x, y, d } (smoke, and how the Bise bends it). */
export const CHIMNEYS = [];
/** Orchard trees: { id, x, y (foot), r, species, d, crown: { x, y, rx, ry }, where } — the Rain's ids from 500, the village's from 2000. */
export const ORCHARD = [];
/** Ridges and wires birds can sit on: [x0, y, x1] */
export const ROOSTS = [];
/** Parcels of the plain: see plain.js. */
export const PARCELS = [];
/** Named points and shapes. */
export const SPOTS = {};
/** Paths things travel along: polylines of [x, y]. */
export const ROUTES = {};

export function hotspot(id, hit, label, box, anchor, seasons = "all") {
  HOTSPOTS.push({ id, hit, label, box: box.map(Math.round), anchor, seasons });
}

export function resetMarks() {
  for (const list of [HOTSPOTS, WINDOWS, CHIMNEYS, ORCHARD, ROOSTS, PARCELS]) list.length = 0;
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
    roosts: ROOSTS.slice(),
    parcels: PARCELS.slice(),
    spots: { ...SPOTS },
    routes: { ...ROUTES },
  };
}

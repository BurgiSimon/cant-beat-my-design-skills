// The world is one fixed picture, W × H pixels; the page shows a window of it (see main.js).
// The drone hangs over the south bank of the Aare, looking north across the river at the old town, with the Jura
// on the horizon. Depth z runs north from the quay wall; a point (x, height, z) lands on screen through a plain
// perspective camera with its vanishing point at (VPX, HY).

export const W = 1024;
export const H = 640;

export const VPX = 512; // vanishing point (straight ahead of the drone)
export const HY = 326; // the horizon
export const GROUND = 420; // the promenade along the north quay, at z = 0
export const WATER = 431; // the Aare's surface along the quay wall
export const DIST = 300; // the drone's distance from the quay, in the same units as depth

/** Scale at depth z (1 at the quay). */
export const k = (z) => DIST / (DIST + z);
/** Screen x of a point x (as it would be at the quay) set back to depth z. */
export const sx = (x, z) => VPX + (x - VPX) * k(z);
/** Screen y of a point `height` above the ground at depth z. */
export const sy = (height, z) => HY + (GROUND - HY) * k(z) - height * k(z);

/** Where the landmarks stand (screen x at the quay, depth z). */
export const SPOT = {
  landhaus: 322,
  theater: 372,
  palais: 470,
  cathedral: { x: 556, z: 120 },
  zytglogge: { x: 402, z: 78 },
  franciscans: { x: 352, z: 112 },
  buristurm: { x: 262, z: 96 },
  riedholz: { x: 770, z: 128 },
  bridge: 712,
};

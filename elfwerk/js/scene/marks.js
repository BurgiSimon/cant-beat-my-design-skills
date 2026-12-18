// What the painters leave behind for later: where the windows are (the night lights some of them), where the lamps
// stand on the quay, and a few named points the living things need, such as the Landhaus flag. world.js clears it
// before each paint.

/** Window panes: { x, y, w, h, panes: [colours it was painted in], shop } */
export const WINDOWS = [];
/** Quay lamps: { x, y } of the lantern. */
export const LAMPS = [];
/** Named points. */
export const SPOTS = {};

export function addWindow(x, y, w, h, panes, shop = false) {
  WINDOWS.push({ x, y, w, h, panes, shop });
}

export function resetMarks() {
  WINDOWS.length = 0;
  LAMPS.length = 0;
  for (const key of Object.keys(SPOTS)) delete SPOTS[key];
}

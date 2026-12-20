import { paintWorld } from "./scene/world.js";
import { pack } from "./scene/pack.js";
import { nightOf, nightTransfer } from "./scene/night.js";
import { seasonCrops } from "./scene/crops.js";

// Paints the world off the main thread: the page shows its words and the sky's gradient meanwhile, then gets the
// marks, how long the painting took, and the world itself: every layer and the land's planes (scene/pack.js), from
// which the stage puts each frame together. All the pixels are handed over, not copied.
//
// The worker stays: the page asks it again, when it is idle, for the next season (so a turn of the almanac's dial
// has nothing left to wait for), and for the night (scene/night.js). Each request carries an id, and its answer the
// same id: { id, season, day: true|false, night: true|false }. The night is made from the day's land and planes; so
// that it can be asked for later without painting the day again, the worker keeps a copy of what it needs of the
// last few days it painted (the land's colours and planes, the marks: about 10 MB each).
//
// The windows below the hero ask for pieces of the other seasons ({ id, season, crops: [[x, y, w, h], …] }): the
// answer is { id, season, crops: { day, night } } (scene/crops.js). Nothing of those worlds is kept.

const KEEP = 3;
const kept = new Map(); // season → { season, land: { d, g }, marks }

function keep(world) {
  const g = world.land.g;
  const copy = { season: world.season.key, land: { d: world.land.d.slice(), g: {} }, marks: structuredClone(world.marks) };
  for (const k of ["depth", "foot", "flags", "hit", "obj", "shadow", "noise"]) copy.land.g[k] = g[k].slice();
  kept.delete(copy.season);
  kept.set(copy.season, copy);
  while (kept.size > KEEP) kept.delete(kept.keys().next().value);
}

self.onmessage = (event) => {
  if (event.data.crops) {
    const { id, season, crops: rects } = event.data;
    const got = seasonCrops(season, rects);
    self.postMessage({ id, season, crops: got }, [...got.day, ...got.night].map((a) => a.buffer));
    return;
  }
  const { id = 0, season, day = true, night = false } = event.data;
  const out = { id, season };
  const transfer = [];
  let world = null;
  if (day || !kept.has(season)) {
    const started = performance.now();
    world = paintWorld(season);
    out.paintMs = Math.round(performance.now() - started);
    if (!night) keep(world); // its night may be asked for later
  }
  if (night) {
    const n = nightOf(world || kept.get(season));
    out.night = n;
    out.nightMs = n.ms;
    transfer.push(...nightTransfer(n));
  }
  if (day && world) {
    const { tree, transfer: t } = pack(world);
    out.marks = tree.marks;
    out.world = tree;
    transfer.push(...t);
  }
  self.postMessage(out, transfer);
};

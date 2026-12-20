import { paintWorld } from "./scene/world.js";
import { compose } from "./scene/compose.js";
import { pack } from "./scene/pack.js";

// Paints the world off the main thread: the page shows its words and the sky's gradient meanwhile, then gets the
// finished picture, the marks, how long the painting took, and the world itself: every layer and the land's planes
// (scene/pack.js). All the pixels are handed over, not copied.

self.onmessage = (event) => {
  const { season } = event.data;
  const started = performance.now();
  const world = paintWorld(season);
  const frame = compose(world);
  const paintMs = Math.round(performance.now() - started);
  const pixels = frame.buffer;
  const { tree, transfer } = pack(world);
  self.postMessage({ season, w: frame.w, h: frame.h, pixels, paintMs, marks: tree.marks, world: tree }, [pixels, ...transfer]);
};

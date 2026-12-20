import { paintWorld } from "./world.js";
import { compose } from "./compose.js";
import { nightOf, nightPost } from "./night.js";

/**
 * Pieces of a season's picture for the windows below the hero (js/windows.js), by day and by night: { crops: [[x, y,
 * w, h], …] } asks for them; each comes back as a Uint32Array of w × h. The day is the whole picture put together
 * (scene/compose.js); the night the worker's own night of it, its sky, its land in moonlight and lamplight, the tower's
 * top and the chestnut's crown graded as they stand. Nothing of this world is kept: the windows want it once.
 */
export function seasonCrops(season, rects) {
  const world = paintWorld(season);
  const W = world.land.w;
  const day = compose(world).d;
  const n = nightOf(world);
  const dark = new Uint32Array(day.length);
  dark.set(n.sky);
  for (let i = 0; i < dark.length; i++) if (n.land[i] >>> 24) dark[i] = n.land[i];
  const post = nightPost(world, n, { halo: 0.3 });
  const { depth, flags } = world.land.g;
  const tree = world.marks.spots.chestnut;
  for (const [s, d] of [[world.tower, null], [world.crown, tree ? tree.d : null]]) {
    const { L, x: sx, y: sy } = s;
    for (let y = 0; y < L.h; y++) {
      for (let x = 0; x < L.w; x++) {
        const c = L.d[y * L.w + x];
        const X = sx + x;
        const Y = sy + y;
        if (!(c >>> 24) || X < 0 || Y < 0 || X >= W || Y >= world.land.h) continue;
        const i = Y * W + X;
        dark[i] = post(c, i, d ?? depth[i], flags[i], 0, 0, 0, -2);
      }
    }
  }
  const cut = (src, [x, y, w, h]) => {
    const out = new Uint32Array(w * h);
    for (let j = 0; j < h; j++) out.set(src.subarray((y + j) * W + x, (y + j) * W + x + w), j * w);
    return out;
  };
  return { day: rects.map((r) => cut(day, r)), night: rects.map((r) => cut(dark, r)) };
}

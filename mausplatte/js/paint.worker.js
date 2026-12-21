// Paints and lights the picture away from the page, so that scrolling never waits for it. The page asks for a window of
// the world at a minute of the day and gets its pixels back; the buffers travel to and fro and are never copied.

import { loadMap } from "./scene/data.js";
import { World } from "./scene/world.js";

const MAP = new URL("../assets/zermatt.bin.gz", import.meta.url);
MAP.search = new URL(import.meta.url).search; // the same version as this script
let map = null, world = null, turn = 0, want = null;

const load = () => (map ??= loadMap(MAP).catch((e) => {
  map = null;
  throw e;
}));

const paint = async (season) => {
  const mine = ++turn, w = new World(await load().catch(load), season), steps = w.paint(); // a map that did not come is asked for once more
  for (;;) {
    const s = steps.next();
    if (mine !== turn) return;
    if (s.done) break;
    world = w;
    if (want) frame(want); // what there is so far
    await new Promise((r) => setTimeout(r));
  }
  postMessage({ t: "ready", season, fore: w.fore, routes: w.routes });
  if (want) frame({ ...want, dep: true });
};

const frame = (q) => {
  want = { ...q, buf: null };
  if (!world?.R) return;
  const { id, min, X, Y, W, H, fx, fy, high, buf, dep } = q;
  const px = buf && buf.byteLength === W * H * 4 ? new Uint32Array(buf) : new Uint32Array(W * H);
  const L = world.light(min), sun = world.frame(px, X, Y, W, H, fx, fy, high);
  const m = { t: "frame", id, min, W, H, px: px.buffer, L, sun }, send = [px.buffer];
  if (dep) send.push((m.dep = world.depth(X, Y, W, H, fx, fy).buffer));
  postMessage(m, send);
};

onmessage = ({ data: q }) => {
  if (q.t === "paint") paint(q.season).catch((e) => postMessage({ t: "error", text: String(e?.stack || e) }));
  else if (q.t === "frame") frame(q);
  else if (q.t === "pick" && world) postMessage({ t: "pick", id: q.id, ...world.pick(q.x, q.y) });
};

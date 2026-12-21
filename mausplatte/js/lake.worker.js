// Paints the lake at the foot of the page and lights it for each minute, away from the page. The map comes from the
// browser's cache, for the hero has loaded it already.

import { loadMap } from "./scene/data.js";
import { LakeWorld } from "./scene/lake.js";

const MAP = new URL("../assets/zermatt.bin.gz", import.meta.url);
MAP.search = new URL(import.meta.url).search; // the same version as this script, and so the file the hero has loaded
let map = null, world = null, turn = 0;

const paint = async ({ id, P }) => {
  turn = id;
  map ??= loadMap(MAP);
  const m = await map;
  if (turn !== id) return; // the window has changed again
  world = new LakeWorld(m, P).paint();
  const g = world.give();
  postMessage({ t: "ready", id, ...g }, [g.sky.buffer]);
};

const light = ({ id, min, buf }) => {
  if (!world || turn !== id) return postMessage({ t: "late" });
  const n = world.P.W * world.P.H, px = buf && buf.byteLength === n * 4 ? new Uint32Array(buf) : new Uint32Array(n), L = world.light(min);
  world.frame(px);
  postMessage({ t: "frame", id, min, L, px: px.buffer }, [px.buffer]);
};

const fail = (e) => postMessage({ t: "error", text: String(e?.stack || e) });
onmessage = ({ data }) => {
  if (data.t === "paint") paint(data).catch(fail);
  else if (data.t === "light") try { light(data); } catch (e) { fail(e); }
};

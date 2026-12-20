import { Layer, Planes } from "./layer.js";

// The painted world crosses from the paint worker to the page whole: every layer's pixels and the land's planes (depth,
// foot, flags, hit, obj, shadow, noise) are handed over, not copied, so the weather, the night and the living scene
// can work on the page from what was painted, without painting again. pack() makes the message and its transfer list;
// revive() turns the message back into Layers and Planes, with their methods.

const PLANES = ["depth", "foot", "flags", "hit", "obj", "shadow", "noise"];

/** The world as a message: { tree, transfer }. Functions are left behind; the season travels as its key. */
export function pack(world) {
  const transfer = new Set();
  const walk = (v) => {
    if (v instanceof Layer) {
      transfer.add(v.buffer);
      const out = { $layer: true, w: v.w, h: v.h, buffer: v.buffer, planes: null };
      if (v.g) {
        out.planes = {};
        for (const k of PLANES) {
          out.planes[k] = v.g[k];
          transfer.add(v.g[k].buffer);
        }
      }
      return out;
    }
    if (ArrayBuffer.isView(v)) {
      transfer.add(v.buffer);
      return v;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      const out = {};
      for (const [k, x] of Object.entries(v)) if (typeof x !== "function") out[k] = walk(x);
      return out;
    }
    return v;
  };
  const { season, ...rest } = world;
  return { tree: { ...walk(rest), season: season && season.key }, transfer: [...transfer] };
}

/** The message back as a world of Layers (season: its key). */
export function revive(tree) {
  const walk = (v) => {
    if (v && v.$layer) {
      const L = Object.create(Layer.prototype);
      Object.assign(L, { w: v.w, h: v.h, buffer: v.buffer, d: new Uint32Array(v.buffer), g: null });
      if (v.planes) {
        const g = Object.create(Planes.prototype);
        Object.assign(g, v.planes, { s: { depth: 0, foot: 0, flags: 0, hit: 0, obj: 0 } });
        L.g = g;
      }
      return L;
    }
    if (ArrayBuffer.isView(v)) return v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      const out = {};
      for (const [k, x] of Object.entries(v)) out[k] = walk(x);
      return out;
    }
    return v;
  };
  return walk(tree);
}

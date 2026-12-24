/* Puts hand-drawn bitmaps side by side into textures. A bitmap is rows of characters, the first row on top; a key says what the characters
   mean. fronts.js and sprites.js hold the drawings, this file knows how the shaders want them. */

import { R } from "./ramps.js";

const rowsOf = (text) => text.replace(/^\n+|\s+$/g, "").split("\n").map((line) => line.trim());

/* Shelves: every bitmap gets a place, the texture grows downwards */
function shelve(bitmaps, width) {
  let x = 0, y = 0, high = 0;
  const places = bitmaps.map(({ w, h }) => {
    if (x + w > width) { x = 0; y += high; high = 0; }
    const place = [x, y];
    x += w; high = Math.max(high, h);
    return place;
  });
  return { places, height: Math.max(1, y + high) };
}

/* key: { "#": { ramp: "pane", light: 0, box: true } }. light is added to the light the wall has there. A character that is not in the key
   is plain wall. See fronts.js for what the fields do.

   The answer, for shaders.js:
     atlas   RGBA8UI: ramp + 1 (0 plain wall, 255 the wall's own ramp in another light), light * 20 + 128, number of the box in two bytes, the
             lower one first, with 32768 added where the box is only near; the lowest row first
     fronts  RGBA32F, four texels a front: [normal x, normal y, foot x, foot y] [foot z, nearest, furthest, texels a metre] [x, y, w, h in the atlas] [eaves, seen from, seen to, how much finer upwards]
     boxes   RGBA32F, 256 wide: [x, y, w, h] in texels from the front's left foot
     of      house number -> [first front, how many] */
export function packFronts(fronts, key) {
  const sorted = [...fronts].sort((a, b) => a.house - b.house), width = 512;
  const drawn = sorted.map((f) => { const rows = rowsOf(f.rows).reverse(); return { ...f, rows, w: Math.max(...rows.map((r) => r.length)), h: rows.length }; });
  const { places, height } = shelve(drawn, width), atlas = new Uint8Array(width * height * 4), data = new Float32Array(Math.max(1, drawn.length) * 16), boxes = [[0, 0, 0, 0]], of = new Map();
  drawn.forEach(({ house, bearing, at, depth = [-1.5, 1.5], scale = 4, eaves = 1e6, from = 0, to = 1e6, light = 0, wall, rows, w, h }, i) => {
    const [ax, ay] = places[i], a = bearing * Math.PI / 180, [wide, high] = [scale].flat(), put = (x, y, v) => atlas.set(v, ((ay + y) * width + ax + x) * 4);
    data.set([Math.sin(a), Math.cos(a), at[0], at[1], at[2], ...depth, wide, ax, ay, w, h, eaves, from, to, (high ?? wide) / wide], i * 16);
    of.set(house, [of.get(house)?.[0] ?? i, (of.get(house)?.[1] ?? 0) + 1]);
    const look = (x, y) => key[rows[y]?.[x]], number = new Uint16Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // what touches is one box
      if (!look(x, y)?.box || number[y * w + x]) continue;
      const id = boxes.length, open = [[x, y]], box = [x, y, x, y];
      number[y * w + x] = id;
      while (open.length) {
        const [u, v] = open.pop();
        box[0] = Math.min(box[0], u); box[1] = Math.min(box[1], v); box[2] = Math.max(box[2], u); box[3] = Math.max(box[3], v);
        for (let p = Math.max(0, u - 1); p <= Math.min(w - 1, u + 1); p++) for (let q = Math.max(0, v - 1); q <= Math.min(h - 1, v + 1); q++)
          if (look(p, q)?.box && !number[q * w + p]) { number[q * w + p] = id; open.push([p, q]); }
      }
      boxes.push([box[0], box[1], box[2] - box[0] + 1, box[3] - box[1] + 1]);
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = look(x, y);
      let id = number[y * w + x];
      // set on whole pixels a box may reach a little beyond its drawing, so its number does too
      for (let d = 1; d < 4 && !id; d++) id = number[y * w + Math.min(w - 1, x + d)] || number[y * w + Math.max(0, x - d)] || number[Math.min(h - 1, y + d) * w + x] || number[Math.max(0, y - d) * w + x];
      const own = wall ? R[wall] + 1 : k || light ? 255 : 0, ramp = k?.ramp === undefined ? own : R[k.ramp] + 1;
      put(x, y, [ramp, Math.round(((k?.light ?? 0) + (k?.ramp ? 0 : light)) * 20) + 128, id & 255, id >> 8 | (id && !number[y * w + x] ? 128 : 0)]);
    }
  });
  const rows = Math.ceil(boxes.length / 256), boxData = new Float32Array(256 * rows * 4);
  boxes.forEach((b, i) => boxData.set(b, i * 4));
  return { atlas: { width, height, data: atlas }, fronts: { width: 4, height: Math.max(1, drawn.length), data }, boxes: { width: 256, height: rows, data: boxData }, of };
}

/* sprites: { name: { tall: metres, sizes: [{ frames: [rows, rows] }] } }, key: { "#": ["ink", 3] }: ramp and step.
   The answer: one RG8UI sheet, and for every name its sizes with the places of their frames. */
export function packSprites(sprites, key) {
  const all = [];
  const sizes = Object.entries(sprites).map(([name, { tall, sizes }]) => [name, { tall, sizes: sizes.map((frames) => frames.map((text) => {
    const rows = rowsOf(text).reverse(), bitmap = { rows, w: Math.max(...rows.map((r) => r.length)), h: rows.length };
    all.push(bitmap);
    return bitmap;
  })) }]);
  const width = 256, { places, height } = shelve(all, width), data = new Uint8Array(width * height * 2);
  all.forEach((b, i) => {
    [b.x, b.y] = places[i];
    b.rows.forEach((row, y) => [...row].forEach((c, x) => { const k = key[c]; if (k) data.set([R[k[0]] + 1, k[1]], ((b.y + y) * width + b.x + x) * 2); }));
    delete b.rows;
  });
  return { sheet: { width, height, data }, sprites: Object.fromEntries(sizes) };
}

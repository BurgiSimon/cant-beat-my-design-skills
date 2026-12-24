/* The live picture of Solothurn: the only door to the renderer.

     const town = fetchTown();                                    // unpacked in a worker
     const picture = await createPicture({ canvas, town, onQuality });   // throws without WebGL2; prepares itself while the town is coming
     const { k, px, w, h } = picture.resize({ width, height, dpr, layout, beyond, short });   // CSS px, "wide" or "tall"; px goes to --px on <html>.
                                                                  // beyond: so much more to the right, for when the scrollbar goes;
                                                                  // short: so much of the height a phone's address bar may cover
     picture.view = { s: 1 };                                     // 1 to 11, or { eye, bearing, pitch, fov } while somebody flies
     picture.hour = "night";                                      // the theme, "day" or "night"; late and dusk follow from s
     picture.calm = [[left, top, right, bottom]];                 // CSS px, up to four: still water under words
     picture.visible = [left, top, right, bottom];                // CSS px: the part no opaque panel covers; null for all of it
     picture.room = 0.8;                                          // the last stop: the upper part of the window that is left to the picture
     picture.paused = true;                                       // river, clouds, life and hover stand still
     picture.time = 3;                                            // the picture's own seconds; to freeze a frame, set it and pause
     picture.fountains = new Set(["fischbrunnen"]);               // the found ones run higher
     picture.once("pigeons");                                     // passed on to life.js
     picture.cut();                                               // before a view far from the last: dissolves instead of moving
     picture.step(performance.now());                             // draws one step; the caller keeps the clock, 15 a second, 20 in flight
     picture.project([39, 147, 82]);                              // { x, y, seen }: CSS px in the last picture, on its pixels
     picture.pick(x, y);                                          // [x, y, z] in the town under these CSS px, or null
     picture.still({ stop: 1, hour: "day", w: 480, h: 300, layout: "wide", calm, sprites });   // ImageData; stop may be { eye, at, fov, sun, hour }
     picture.free();

   onQuality(q) is called with 3, 2 or 1 when the picture changes its fineness, and with 0 when it gives up: the caller shows stills then.
   On localhost ?q=1|2|3 in the address keeps one fineness.

   TWO MODULES MAY BE CHANGED WITHOUT KNOWING ANY OF THIS
     fronts.js            facades drawn by hand, one entry a wall. atlas.js puts them where the shaders look for them.
     life.js, sprites.js  what moves. Once a step the picture asks life.things({ t, s, hour, ... }) for a list and draws every
                          thing as a sprite: on whole pixels, hidden behind what stands before it, in the haze its distance has.
   Both files explain their format at the top and hold a working example.

   At dusk the lamps come on when the drone has reached the last stop, from west to east, and then the windows. Nobody has to ask for it.

   HOW IT SAVES WORK   The town is drawn only when the view, the light or the window has changed. While the drone hovers it is not: the
   whole picture moves by single pixels, and only river, sky and life are made anew. */

import { ask } from "../town/data.js";
import { viewAt, freeView, lens, lookAt, axesOf, sceneMatrix, lensMatrix, mul, STOPS, MASTER, cells, standing, corner, DISC, directionOf } from "./camera.js";
import { programs, texture, target, vertices } from "./gl.js";
import { SOURCES } from "./shaders.js";
import { palette, R, HOURS } from "./ramps.js";
import { packFronts, packSprites } from "./atlas.js";
import { FRONTS, KEY as FRONT_KEY, PLASTER } from "./fronts.js";
import { SPRITES, KEY as SPRITE_KEY } from "./sprites.js";
import { figures, NEAR } from "./figures.js";
import { createLife } from "./life.js";

const VERSION = new URL(import.meta.url).search;

export async function fetchTown() {
  const worker = new Worker(new URL(`../town/worker.js${VERSION}`, import.meta.url), { type: "module" });
  try {
    const { town, error, heights, lamps, lanes, forest, folds } = await new Promise((done, fail) => {
      worker.onmessage = ({ data }) => done(data);
      worker.onerror = (e) => fail(new Error(e.message || "the worker did not start"));
      worker.postMessage({ url: new URL(`../../assets/solothurn.bin.gz${VERSION}`, import.meta.url).href });
    });
    if (error) throw new Error(error);
    return Object.assign(town, ask(town), { heights, lampLight: lamps, lanes, forest, folds });
  } finally { worker.terminate(); }
}

// ---------------------------------------------------------------- what wears what

const ROOFS = ["tile", "tileBrown", "tileDark", "roofSlate", "copper", "flat", "grass", "slate", "flat", "glass", "gold", "flat"];
const FACADES = ["lime", "cream", "ochre", "rose", "stone", "cream", "sage", "terra", "grey", "timber", "grey", "slate", "terra", "rubble", "ink"];
const GROUNDS = ["pave", "aare", "pave", "road", "pave", "grass", "grass", "meadow", "field", "wood", "road", "rock", "stone", "road", "rock"];
const SINGLE = { 96: "ink", 97: "ink", 98: "terra", 100: "terra", 101: "gold", 102: "ink", 103: "lime", 104: "stone", 105: "ink", 106: "stone", 107: "slate", 108: "stone", 110: "stone", 111: "cream" };
const RAMP_OF = new Int32Array(128).fill(R.grey);
[[0, ROOFS], [32, FACADES], [64, GROUNDS]].forEach(([first, names]) => names.forEach((name, i) => { RAMP_OF[first + i] = R[name]; }));
for (const m in SINGLE) RAMP_OF[m] = R[SINGLE[m]];

/* Lit from below at night: the town's own list, where the Palais, the theatre and the town hall are not on it, and the Bieltor, which
   closes the view down the lane at stop 5 */
const FLOODLIT = ["st-ursen", "jesuitenkirche", "st-peterskapelle", "landhaus", "krummturm", "zeitglockenturm", "riedholzturm", "baseltor", "bieltor"];
/* Of these only the face to the north is, and what stands over the roof: the lamps are in the lane before the church */
const FROM_NORTH = ["jesuitenkirche"];
/* Shutters flamed in red and white: our house, and the old hospital on the other bank */
const FLAMED = [1258, 188, 192];

/* The colours a sprite's mirror image has in the river */
const WET = new Int32Array(48).fill(R.wetLeaf);
for (const name of ["lime", "stone", "cream", "ochre", "rose", "grey", "pave", "rubble", "sage", "flat"]) WET[R[name]] = R.wetStone;
for (const name of ["tile", "tileBrown", "tileDark", "terra", "shutRed", "timber"]) WET[R[name]] = R.wetTile;
WET[R.glow] = R.glow;

// ---------------------------------------------------------------- numbers

/* samples: along the side of a pixel, in the town and in the mirror; trees: metres up to which they are drawn (beyond, the ground has their colour) */
const QUALITY = {
  3: { samples: 3, mirror: 2, shadow: 4096, trees: 1e9 },
  2: { samples: 2, mirror: 1, shadow: 4096, trees: 1e9 },
  1: { samples: 2, mirror: 1, shadow: 2048, trees: 1400 },
};
const SLOW = 28, TOO_SLOW = 70;      // milliseconds a drawn frame may take
const STEP = 1 / 15;                 // seconds a dissolve needs for one of its steps
const HOUR = 11, JUMP = 6;           // steps of a dissolve into another hour, and to another place
const BALLS = 230;                   // metres up to which a tree has a body
const MIRRORED = 900;                // metres up to which the river mirrors things
const MOON = [12, 9.6];              // bearing and height
const SPIRE = [52.8, 164, 60];       // the tower of St. Ursen
const SHADE = { x: -80, y: 0, reach: 600 }; // the square that has shadows: the old town, both banks
const LIT = 1e9;                     // all lamps
const rad = Math.PI / 180;

/* The half spaces a view sees through a window of the picture: [x0, y0, x1, y1], -1 to 1 */
function planes(m, [x0, y0, x1, y1] = [-1, -1, 1, 1]) {
  const row = (i) => [m[i], m[4 + i], m[8 + i], m[12 + i]], [x, y, z, w] = [0, 1, 2, 3].map(row), of = (a, k, b, l) => a.map((v, i) => v * k + b[i] * l);
  return [of(x, 1, w, -x0), of(w, x1, x, -1), of(y, 1, w, -y0), of(w, y1, y, -1), of(w, 1, z, 1)];
}
const sees = (sides, b) => sides.every(([x, y, z, w]) => (x > 0 ? b[3] : b[0]) * x + (y > 0 ? b[4] : b[1]) * y + (z > 0 ? b[5] : b[2]) * z + w > 0);

const invert = (m) => new Float32Array(new DOMMatrix(Array.from(m)).inverse().toFloat32Array());

/* Trees in squares of 96 metres, so that whole squares can be left out */
function plant(...lists) {
  const squares = new Map();
  for (const list of lists) for (let i = 0; i < list.length; i += 8) {
    const key = Math.floor(list[i] / 96) * 1000 + Math.floor(list[i + 1] / 96);
    if (!squares.has(key)) squares.set(key, []);
    squares.get(key).push(list.subarray(i, i + 8));
  }
  return [...squares.values()].map((trees) => {
    const data = new Float32Array(trees.length * 8), box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    trees.forEach((t, i) => {
      data.set(t, i * 8);
      for (let k = 0; k < 3; k++) { const r = k === 2 ? 0 : t[4]; box[k] = Math.min(box[k], t[k] - r); box[k + 3] = Math.max(box[k + 3], t[k] + (k === 2 ? t[3] : r)); }
    });
    return { data, box, x: (box[0] + box[3]) / 2, y: (box[1] + box[4]) / 2, z: (box[2] + box[5]) / 2 };
  });
}

/* A ball of 9 x 6 sides */
function ball() {
  const points = [], index = [];
  for (let i = 0; i <= 6; i++) for (let j = 0; j < 9; j++) {
    const a = (i / 6 - 0.5) * Math.PI, b = j / 9 * 2 * Math.PI;
    points.push(Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a));
  }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) {
    const a = i * 9 + j, b = i * 9 + (j + 1) % 9;
    if (i) index.push(a, b, a + 9);
    if (i < 5) index.push(a + 9, b, b + 9);
  }
  return { points: new Float32Array(points), index: new Uint16Array(index) };
}

/* ---------------------------------------------------------------- everything on the graphics chip */

async function load(gl, coming, fronts, sheet) {
  const [program, town] = await Promise.all([programs(gl, SOURCES), coming]); // the shaders are made while the town is still on its way
  const solidAt = [[0, 3, "FLOAT", 0], [1, 3, "BYTE", 12, "normal"], [2, 4, "UNSIGNED_BYTE", 16, "whole"], [3, 4, "SHORT", 20, "whole"], [4, 2, "UNSIGNED_SHORT", 28, "whole"]];
  const treeAt = [[1, 4, "FLOAT", 0], [2, 4, "FLOAT", 16]], b = ball(), squares = plant(town.trees, town.forest);
  const crowd = new Float32Array(squares.reduce((n, s) => n + s.data.length, 0)), disc = new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]);
  const grove = (shape, index) => vertices(gl, [{ data: shape, at: [[0, 3, "FLOAT"]] }, { data: crowd, stride: 32, each: true, at: treeAt, usage: gl.DYNAMIC_DRAW }], index);
  const mesh = {
    solid: { ...vertices(gl, [{ data: town.solid.data, stride: 32, at: solidAt }], town.solid.index), chunks: town.solid.chunks },
    see: { ...vertices(gl, [{ data: town.see.data, stride: 32, at: solidAt }], town.see.index), chunks: town.see.chunks },
    ground: { ...vertices(gl, [{ data: town.ground.data, stride: 16, at: [[0, 3, "FLOAT", 0], [1, 3, "BYTE", 12, "normal"], [2, 1, "UNSIGNED_BYTE", 15, "whole"]] }], town.ground.index), chunks: town.ground.chunks },
    water: vertices(gl, [{ data: town.water.data, stride: 32, at: [[0, 3, "FLOAT", 0], [1, 4, "FLOAT", 12], [2, 1, "FLOAT", 28]] }], town.water.index),
    balls: grove(b.points, b.index), discs: grove(disc),
    shades: vertices(gl, [{ data: disc, at: [[0, 3, "FLOAT"]] }, { data: town.trees, stride: 32, each: true, at: treeAt }]),
    lamps: vertices(gl, [{ data: town.lamps, stride: 20, each: true, at: [[0, 4, "FLOAT"]] }]),
    sprites: vertices(gl, [{ data: new Float32Array(10 * 256), stride: 40, each: true, at: [[0, 4, "FLOAT", 0], [1, 4, "FLOAT", 16], [2, 2, "FLOAT", 32]], usage: gl.DYNAMIC_DRAW }]),
    none: { vao: gl.createVertexArray() },
  };

  const { n } = town.houses, info = new Uint8Array(256 * Math.ceil(n / 256) * 4);
  for (const l of town.landmarks) if (FLOODLIT.includes(l.id)) for (const h of l.houses) info[h * 4] |= FROM_NORTH.includes(l.id) ? 5 : 1;
  for (const h of FLAMED) info[h * 4] |= 2;
  for (const h in PLASTER) info[h * 4 + 3] = R[PLASTER[h]] + 1;
  for (const [h, [first, many]] of fronts.of) info.set([first, many], h * 4 + 1);
  const colours = palette(), { near, mid, far } = town.cover, cover = (c) => texture(gl, "R8UI", c.size, c.size, c.data);
  const tex = {
    houses: texture(gl, "RGBA8UI", 256, info.length / 1024, info),
    atlas: texture(gl, "RGBA8UI", fronts.atlas.width, fronts.atlas.height, fronts.atlas.data),
    fronts: texture(gl, "RGBA32F", fronts.fronts.width, fronts.fronts.height, fronts.fronts.data),
    boxes: texture(gl, "RGBA32F", fronts.boxes.width, fronts.boxes.height, fronts.boxes.data),
    lampLight: texture(gl, "RG8", 1024, 1024, town.lampLight, { smooth: true }),
    lanes: texture(gl, "RG8", 1024, 1024, town.lanes, { smooth: true }),
    cover0: cover(near), cover1: cover(mid), cover2: cover(far),
    folds: texture(gl, "RGBA8", 512, 512, town.folds, { smooth: true }),
    colours: texture(gl, "RGBA8", colours.width, colours.height, colours.data),
    sprites: texture(gl, "RG8UI", sheet.width, sheet.height, sheet.data),
  };
  return { program, mesh, tex, squares, crowd };
}

export async function createPicture({ canvas, town: coming, onQuality = () => {} }) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("no WebGL2");
  const fronts = packFronts(FRONTS, FRONT_KEY), { sheet, sprites } = packSprites(SPRITES, SPRITE_KEY);
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), pinned = local && +new URLSearchParams(location.search).get("q");
  let chip = await load(gl, coming, fronts, sheet);
  const town = await coming, life = createLife(town);

  let quality = pinned || 3, times = [], waiting = false, warm = 0;
  let frame = { width: 0, height: 0, dpr: 1, layout: "wide" }, size = { k: 1, px: 1, w: 0, h: 0 };
  let view = { s: 1 }, hour = "day", light = null, calm = [], visible = null, paused = false, found = new Set();
  let buffers = null, shadow = null, drawn = "", shaded = "", cam = null;
  let t = 0, before = 0, turned = 0, turning = HOUR, old = false, sweep = null, lost = 0, dead = false, away = false;

  // ---------------------------------------------------------------- targets

  function resize(next) {
    frame = { ...next, room: frame.room };
    const { width, height, dpr, layout, beyond = 0, short = 0 } = frame;
    let k = layout === "tall" ? Math.max(1, Math.round(height / 420 * dpr)) : Math.max(1, Math.round(Math.min(width / 480, height / 290) * dpr));
    while (cells(width, k / dpr) > 700) k++;
    const px = k / dpr, cols = cells(width, px), w = cells(width + beyond, px), h = cells(height, px);
    if (canvas.width !== w * k || canvas.height !== h * k) {
      canvas.width = w * k; canvas.height = h * k;
      canvas.style.width = `${w * k / dpr}px`; canvas.style.height = `${h * k / dpr}px`;
    }
    if (w !== size.w || h !== size.h) old = false;
    size = { k, px, w, h };
    Object.assign(frame, { cols, rows: h, low: short / px });
    drawn = "";
    return size;
  }

  function prepare(w, h) {
    const { samples, mirror } = QUALITY[quality], key = `${w} ${h} ${quality}`;
    if (buffers?.key === key) return;
    if (buffers) for (const b of Object.values(buffers)) b.free?.();
    buffers = {
      key, town: target(gl, w * samples, h * samples, { color: "RGBA8UI", depth: true }), mirror: target(gl, w * mirror, h * mirror, { color: "RGBA8UI", depth: true }),
      made: target(gl, w, h, { color: "RGBA8UI" }), now: target(gl, w, h, { color: "RGBA8" }), last: target(gl, w, h, { color: "RGBA8" }),
    };
    old = false;
    drawn = "";
  }

  // ---------------------------------------------------------------- the town

  function bind(names) {
    const units = {};
    Object.entries(names).forEach(([name, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); units[name] = i; });
    return units;
  }

  /* Front to back, neighbours in one go */
  function chunks(m, sides, eye, reach = 1e9) {
    let list = m.chunks.filter((c) => sees(sides, c.box));
    if (eye) {
      for (const c of list) c.far = Math.hypot(...[0, 1, 2].map((i) => Math.max(c.box[i] - eye[i], 0, eye[i] - c.box[i + 3])));
      list = list.filter((c) => c.far < reach).sort((a, b) => a.far - b.far);
    }
    gl.bindVertexArray(m.vao);
    let first = -1, end = -1;
    const flush = () => { if (end > first) { gl.drawElements(gl.TRIANGLES, end - first, gl.UNSIGNED_INT, first * 4); count.calls++; count.triangles += (end - first) / 3; } };
    for (const c of list) {
      if (c.first === end) end += c.count;
      else { flush(); first = c.first; end = first + c.count; }
    }
    flush();
  }
  const count = { calls: 0, triangles: 0 };

  function shadows(sun) {
    const reach = SHADE.reach, axes = axesOf({ bearing: sun[0] + 180, pitch: -sun[1] }), d = directionOf(...sun), map = frame.layout === "tall" ? 2048 : QUALITY[quality].shadow;
    const from = [SHADE.x + d[0] * 1000, SHADE.y + d[1] * 1000, 10 + d[2] * 1000];
    const matrix = mul(new Float32Array([1 / reach, 0, 0, 0, 0, 1 / reach, 0, 0, 0, 0, -1 / 1000, 0, 0, 0, -1, 1]), sceneMatrix(from, axes)), key = `${sun} ${map}`;
    if (key !== shaded) {
      if (shadow?.width !== map) { shadow?.free(); shadow = target(gl, map, map, { depth: true, compare: true }); }
      shaded = key;
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.f);
      gl.viewport(0, 0, map, map);
      gl.disable(gl.SCISSOR_TEST);
      gl.enable(gl.DEPTH_TEST); // without it nothing is written into the map
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.CULL_FACE);
      const { shadow: solid, treeShadow } = chip.program, sides = planes(matrix);
      gl.useProgram(solid.program); solid.set({ view: matrix });
      chunks(chip.mesh.solid, sides); chunks(chip.mesh.ground, sides);
      gl.useProgram(treeShadow.program); treeShadow.set({ view: matrix, right: axes.right, up: axes.up, toward: d, disc: 1 });
      gl.bindVertexArray(chip.mesh.shades.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, town.trees.length / 8);
      gl.disable(gl.DEPTH_TEST);
    }
    return matrix;
  }

  /* The trees in sight, those with a body and those without */
  function trees(sides, eye, reach) {
    const near = [], far = [];
    for (const s of chip.squares) {
      const d = Math.hypot(s.x - eye[0], s.y - eye[1], s.z - eye[2]);
      if (d < reach && sees(sides, s.box)) (d < BALLS ? near : far).push(s);
    }
    return [[chip.mesh.balls, near], [chip.mesh.discs, far]].map(([m, squares]) => {
      let n = 0;
      for (const { data } of squares) { chip.crowd.set(data, n); n += data.length; }
      if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, m.buffers[1]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, chip.crowd, 0, n); }
      return n / 8;
    });
  }

  function scene(to, matrix, common, { eye, axes, window: win, flip, box }) {
    const { mesh, program } = chip, sides = planes(matrix, win);
    const face = flip ? { right: axes.right, up: [-axes.up[0], -axes.up[1], axes.up[2]], toward: [-axes.forward[0], -axes.forward[1], axes.forward[2]] }
      : { right: axes.right, up: axes.up, toward: axes.forward.map((v) => -v) };
    const reach = flip ? MIRRORED : 1e9;
    const [balls, discs] = trees(sides, eye, flip ? MIRRORED : QUALITY[quality].trees);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.f);
    gl.viewport(0, 0, to.width, to.height);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(...box);
    gl.clearBufferuiv(gl.COLOR, 0, new Uint32Array([255, 0, 0, 0]));
    gl.clearBufferfv(gl.DEPTH, 0, new Float32Array([1]));
    gl.enable(gl.DEPTH_TEST);
    gl.frontFace(flip ? gl.CW : gl.CCW);
    const use = (name, more) => { gl.useProgram(program[name].program); program[name].set({ ...common, view: matrix, flip: +flip, ...more }); };
    const lamps = (more) => { use("lamp", { size: [to.width / common.S, to.height / common.S], ...more }); gl.bindVertexArray(mesh.lamps.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, town.lamps.length / 5); count.calls++; };
    gl.enable(gl.CULL_FACE);
    use("solid"); chunks(mesh.solid, sides, eye, reach);
    gl.disable(gl.CULL_FACE);
    if (!flip) { use("see"); chunks(mesh.see, sides, eye); } // in the river a railing would only be crumbs
    gl.enable(gl.CULL_FACE);
    use("tree", { ...face, disc: 0 });
    if (balls) { gl.bindVertexArray(mesh.balls.vao); gl.drawElementsInstanced(gl.TRIANGLES, mesh.balls.count, gl.UNSIGNED_SHORT, 0, balls); count.calls++; count.triangles += balls * mesh.balls.count / 3; }
    gl.disable(gl.CULL_FACE);
    if (discs) { program.tree.set({ disc: 1 }); gl.bindVertexArray(mesh.discs.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, discs); count.calls++; count.triangles += discs * 2; }
    gl.enable(gl.CULL_FACE);
    use("ground"); chunks(mesh.ground, sides, eye, reach);
    gl.disable(gl.CULL_FACE);
    if (!flip) { use("water"); gl.bindVertexArray(mesh.water.vao); gl.drawElements(gl.TRIANGLES, mesh.water.count, gl.UNSIGNED_INT, 0); count.calls++; }
    if (!flip) lamps({ post: 1 });
    if (common.hours[0] > 1 || common.hours[1] > 1) lamps({ post: 0 });
    gl.frontFace(gl.CCW);
    gl.disable(gl.DEPTH_TEST);
  }

  /* The part of the picture that has river in it: [x0, y0, x1, y1], -1 to 1, or null */
  function river(m, [x0, y0, x1, y1]) {
    const d = town.water.data, b = [1, 1, -1, -1];
    for (let row = 0; row + 80 <= d.length; row += 40) { // one stretch of the river, two rows of five points
      let inside = [false, false, false, false], front = 0;
      const p = [];
      for (let i = row; i < row + 80; i += 8) {
        const x = d[i], y = d[i + 1], z = d[i + 2], w = m[3] * x + m[7] * y + m[11] * z + m[15];
        if (w < 1.5) continue;
        front++;
        const q = [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w];
        p.push(q);
        inside = [inside[0] || q[0] > x0, inside[1] || q[1] > y0, inside[2] || q[0] < x1, inside[3] || q[1] < y1];
      }
      if (!front || !inside.every(Boolean)) continue;
      if (front < 10) p.push([x0, y0], [x1, y0]); // it runs through under the eye
      for (const q of p) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }
    }
    return b[2] <= b[0] ? null : [Math.max(x0, b[0]), Math.max(y0, b[1]), Math.min(x1, b[2]), Math.min(y1, b[3])];
  }

  /* From -1..1 to pixels of a target, grown by some pixels of the picture */
  const pixels = ([x0, y0, x1, y1], { width, height }, w, grow) => {
    const g = grow * width / w, a = Math.max(0, Math.floor((x0 + 1) / 2 * width - g)), b = Math.max(0, Math.floor((y0 + 1) / 2 * height - g));
    return [a, b, Math.min(width, Math.ceil((x1 + 1) / 2 * width + g)) - a, Math.min(height, Math.ceil((y1 + 1) / 2 * height + g)) - b];
  };

  /* Draws the picture v, w x h pixels, into buffers.now. at: { t, bob, calm (picture pixels from below), shown (-1..1), evening, grain, things, dim, flies } */
  function draw(v, w, h, { t, bob = [0, 0], calm = [], shown = [-1, -1, 1, 1], evening = LIT, awake = 1, grain = [0, 0], things = [], dim = 0, flies = false }) {
    prepare(w, h);
    const { samples: S, mirror: M } = QUALITY[quality], hours = [HOURS.indexOf(v.hour), HOURS.indexOf(v.next)], { dissolve } = v;
    const axes = axesOf(v), matrix = mul(lensMatrix(v, w / h), sceneMatrix(v.eye, axes)), px = 2 * v.T / h, sunView = shadows(v.sun);
    const key = [v.eye, v.bearing, v.pitch, v.T, v.shift, v.sun, hours, dissolve, w, h, shown, evening, awake, flies].join();
    cam = { ...v, matrix, axes, px, w, h, bob };
    if (key !== drawn) {
      drawn = key;
      Object.assign(count, { calls: 0, triangles: 0 });
      const c = town.cover, spot = ({ x0, y1, size, step }) => [x0, y1, size * step];
      const common = {
        ...bind({ ...chip.tex, shadows: shadow.depth }), hours, dissolve, S, px, sunView, evening, awake, eye: v.eye, ahead: axes.forward, flies: +flies, sun: directionOf(...v.sun), ramps: RAMP_OF,
        at0: spot(c.near), at1: spot(c.mid), at2: spot(c.far),
      };
      scene(buffers.town, matrix, common, { eye: v.eye, axes, window: shown, flip: false, box: pixels(shown, buffers.town, w, 2) });
      const wet = river(matrix, shown);
      cam.wet = wet;
      if (wet) {
        const upsideDown = mul(matrix, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0.1, 1])), wide = [wet[0] - 16 / w, wet[1] - 16 / h, wet[2] + 16 / w, wet[3] + 60 / h];
        scene(buffers.mirror, upsideDown, { ...common, S: M }, { eye: v.eye, axes, window: wide, flip: true, box: pixels(wet, buffers.mirror, w, 8) });
      }
      cam.count = { ...count };
      last = { wet, count: cam.count };
    } else Object.assign(cam, last);

    const area = pixels(shown, buffers.made, w, 0), pass = (name, to, textures, values) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to?.f ?? null);
      gl.viewport(0, 0, to?.width ?? canvas.width, to?.height ?? canvas.height);
      gl.useProgram(chip.program[name].program);
      chip.program[name].set({ ...bind(textures), ...values });
    };
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(...area);
    const still = calm.map(([l, b, r, a]) => [l < 12 ? -99 : l, b < 12 ? -99 : b, r > w - 12 ? w + 99 : r, a]); // up to the edge, if it is nearly there
    const spot = ([bearing, height], radius) => { // a round thing in the sky, on whole pixels
      const [x, y, , ahead] = through(matrix, v.eye.map((e, i) => e + directionOf(bearing, height)[i] * 1e5));
      return ahead > 0 ? [Math.round((x + 1) / 2 * w), Math.round((y + 1) / 2 * h), radius] : [0, 0, -1];
    };
    pass("resolve", buffers.made, { town: buffers.town.color, mirror: buffers.mirror.color, townDepth: buffers.town.depth, mirrorDepth: buffers.mirror.depth, lanes: chip.tex.lanes, lampLight: chip.tex.lampLight }, {
      hours, dissolve, bob, grain, t, px, S, M, evening, size: [w, h], back: invert(matrix), eye: v.eye, ahead: axes.forward, disc: directionOf(...v.disc), still: cam.wet ? 0 : 1,
      calm: [0, 1, 2, 3].flatMap((i) => still[i] ?? [-1e4, -1e4, -1e4, -1e4]), discAt: spot(v.disc, 2.6 * rad / px), moonAt: spot(MOON, 5.4), spire: ((d, [x, , , ahead]) => ahead > 0 ? [(x + 1) / 2 * w, d * px, d] : [0, 1, 0])(Math.hypot(SPIRE[0] - v.eye[0], SPIRE[1] - v.eye[1]), through(matrix, SPIRE)),
    });
    gl.bindVertexArray(chip.mesh.none.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    pass("clean", buffers.now, { made: buffers.made.color, colours: chip.tex.colours }, { dim });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (things.length) {
      const boxes = lay(things), m = chip.mesh.sprites;
      pass("sprite", buffers.now, { sprites: chip.tex.sprites, colours: chip.tex.colours, townDepth: buffers.town.depth }, { hours, dissolve, bob, S, size: [w, h], wet: WET });
      gl.bindVertexArray(m.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buffers[0]);
      for (let i = 0; i < boxes.length; i += 2560) {
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(boxes.slice(i, i + 2560)));
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.min(256, (boxes.length - i) / 10));
      }
    }
  }
  let last = null;

  const through = (m, [x, y, z]) => {
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w, w];
  };

  /* Things of life.js as boxes on whole pixels: ten numbers each, the furthest first */
  function lay(things) {
    const { matrix, px, w, h, eye, bob } = cam, late = HOURS.indexOf(cam.hour) > 1, out = [];
    for (const { sprite, frame: f = 0, at, to, wet = 0, lit } of things) {
      const drawing = sprites[sprite], d = Math.hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]);
      const [x, y, , ahead] = through(matrix, at), nearer = through(matrix, at.map((v, i) => v + (eye[i] - v) * Math.min(0.5, 2 / d)));
      if (ahead < 1.5 || Math.abs(x) > 1.2 || Math.abs(y) > 1.2 || sprite in figures && d * px > NEAR) continue;
      const high = drawing.tall / (d * px), frames = drawing.sizes.reduce((a, b) => Math.abs(b[0].h - high) < Math.abs(a[0].h - high) ? b : a), b = frames[f % frames.length];
      const flip = +(!!to && through(matrix, to)[0] < x) + (lit ? 2 : 0), left = Math.round((x + 1) / 2 * w - b.w / 2) - bob[0], foot = Math.round((y + 1) / 2 * h) - bob[1];
      const haze = late ? 1 - Math.exp(-Math.max(d - 500, 0) * 0.00025) : 1 - Math.exp(-Math.max(d - 420, 0) * 0.0004), more = [nearer[2] / 2 + 0.5, Math.min(4, Math.floor(haze * 4.4 + 0.5))];
      if (wet) { const rows = Math.min(wet === true ? 3 : wet, b.h); out.push([d + 0.01, left, foot - rows, b.w, rows, b.x, b.y, flip, rows, ...more]); }
      out.push([d, left, foot, b.w, b.h, b.x, b.y, flip, 0, ...more]);
    }
    return out.sort((a, b) => b[0] - a[0]).flatMap((v) => v.slice(1));
  }

  // ---------------------------------------------------------------- one step

  /* How fast it is, without ever waiting for it */
  function measure(from) {
    if (waiting || pinned || warm++ < 4) return;
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    waiting = true;
    gl.flush();
    const look = () => {
      if (dead || gl.isContextLost()) { waiting = false; return; }
      if (gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED) { setTimeout(look, 2); return; }
      gl.deleteSync(fence);
      waiting = false;
      times.push(performance.now() - from);
      if (times.length < 8) return;
      const middle = times.sort((a, b) => a - b)[4];
      times = [];
      if (quality > 1 && middle > SLOW) { quality--; drawn = shaded = ""; onQuality(quality); }
      else if (quality === 1 && middle > TOO_SLOW) { dead = true; onQuality(0); }
    };
    setTimeout(look, 2);
  }

  const inPicture = ([l, top, r, b]) => { const { px, h } = size; return [l / px, h - b / px, r / px, h - top / px]; };

  function step(now) {
    if (dead || !chip || !size.w || gl.isContextLost()) return;
    const from = performance.now(), dt = before ? Math.min(0.2, (now - before) / 1000) : STEP;
    before = now;
    if (!paused) t += dt;
    const free = !("s" in view), s = free ? 0 : view.s;
    if (!free) light = viewAt(s, frame, hour);
    const v = { ...(free ? freeView(view, frame, light ??= viewAt(1, frame, hour)) : light) }, page = frame.cols / size.w;
    v.shift = [v.shift[0] * page + 1 - page, v.shift[1]]; // the middle of the page is the middle of the picture, with or without a scrollbar

    // at dusk the lamps come on when the drone has arrived, from west to east
    if (hour === "night" || s && s < 10.2) sweep = null;
    let evening = LIT, awake = 1;
    if (hour === "day" && s >= 10.2) {
      if (s > 10.97) sweep ??= t;
      const since = sweep === null ? -1 : t - sweep;
      evening = since < 0 ? -LIT : since > 8 ? LIT : -680 + Math.floor(since / 0.09) * 14;
      awake = Math.max(0, Math.min(1, Math.floor((since - 3) * 4) / 24));
    }

    const near = free ? 0 : Math.max(0, 1 - Math.abs(s - Math.round(s)) * 12);
    const bob = [Math.round(Math.sin((t - 3) * 0.7) * 1.3 * near), Math.round(Math.sin((t - 3) * 1.1) * 1.2 * near)];
    const shown = visible ? inPicture(visible).map((c, i) => Math.max(-1, Math.min(1, c / (i % 2 ? size.h : size.w) * 2 - 1))) : [-1, -1, 1, 1];
    if (shown[2] <= shown[0] || shown[3] <= shown[1]) return;
    const was = drawn;
    draw(v, size.w, size.h, { t, bob, calm: calm.map(inPicture), shown, evening, awake, grain: corner(frame), things: life.things({ t, s, hour: v.hour, fountains: found, eye: v.eye, bearing: v.bearing }), dim: life.dim(t), flies: !!free });

    turned = Math.min(1, turned + dt / STEP / turning);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.scissor(...pixels(shown, canvas, size.w, 0));
    const up = chip.program.up;
    gl.useProgram(up.program);
    up.set({ ...bind({ picture: buffers.now.color, last: buffers.last.color }), k: size.k, turned, from: +old });
    gl.bindVertexArray(chip.mesh.none.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (was !== drawn) measure(from);
  }

  /* The picture on the screen stays and gives way to what comes next, in so many steps. An hour that is changed back while it still turns
     goes back the same way; into anything else that turns there is a cut. */
  function dissolve(steps) {
    const back = turned < 1 && steps === HOUR && turning === HOUR;
    if (!buffers || !drawn || turned < 1 && !back) return;
    [buffers.now, buffers.last] = [buffers.last, buffers.now];
    old = true; turned = back ? 1 - turned : 0; turning = steps;
  }

  // ---------------------------------------------------------------- questions

  const { heights } = town;
  const top = (x, y) => { const i = Math.floor(x + 660), j = Math.floor(512 - y); return i < 0 || j < 0 || i > 1023 || j > 1023 ? null : heights[j * 1024 + i] / 2; };

  function project(p) {
    if (!cam) return { x: 0, y: 0, seen: false };
    const { matrix, w, h, bob, eye } = cam, [x, y, , ahead] = through(matrix, p), { px } = size;
    const at = { x: (Math.round((x + 1) / 2 * w) - bob[0]) * px, y: (h - Math.round((y + 1) / 2 * h) + bob[1]) * px };
    let seen = ahead > 1.5 && Math.abs(x) <= 1 && Math.abs(y) <= 1;
    const d = Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
    for (let q = 4; seen && q < Math.min(d - 5, 1500); q += 1.5) {
      const [a, b, c] = eye.map((e, i) => e + (p[i] - e) * q / d);
      if (top(a, b) > c + 0.8) seen = false;
    }
    return { ...at, seen };
  }

  function pick(cx, cy) {
    if (!cam) return null;
    const { w, h, bob, eye, axes: { right, up, forward }, T, shift } = cam, { px } = size;
    const x = ((Math.floor(cx / px) + 0.5 + bob[0]) / w * 2 - 1 + shift[0]) * T * w / h, y = (1 - (Math.floor(cy / px) + 0.5 - bob[1]) / h * 2 + shift[1]) * T;
    const way = forward.map((f, i) => f + right[i] * x + up[i] * y), l = Math.hypot(...way), at = (d) => eye.map((e, i) => e + way[i] / l * d);
    for (let d = 3; d < 1800; d += 0.7) {
      const [a, b, c] = at(d), floor = top(a, b) ?? town.groundAt(a, b);
      if (c <= floor) return [a, b, floor];
    }
    return null;
  }

  /* One picture for the tools, w x h pixels, whatever is on the screen. It holds the live picture of the usual window (MASTER in camera.js),
     `below` rows over its foot and in its middle; the first and the last stop where standing() has them. */
  function still({ stop = 1, hour: theme = "day", w = 480, h = 300, below = 0, layout = "wide", calm = [], sprites: alive = true, t: when = 3 } = {}) {
    const usual = layout === "tall" ? { width: 390, height: 844, layout } : { width: 1440, height: 900, layout }, before = { frame, drawn };
    const left = stop === 1 || stop === 11 ? standing({ layout, cols: w, rows: h }).left : Math.floor((w - MASTER[layout].cols) / 2);
    let v;
    if (typeof stop === "object") {
      const h0 = stop.hour ?? theme;
      v = { ...lookAt(stop.eye, stop.at), eye: stop.eye, T: lens(stop.fov, { width: w, height: h, layout: "tall" }), shift: stop.shift ?? [0, 0], sun: stop.sun ?? STOPS[0].sun, disc: DISC, hour: h0, next: h0, dissolve: 0 };
    } else {
      const { cols, rows } = MASTER[layout];
      v = viewAt(stop, usual, theme);
      v = { ...v, T: v.T * h / rows, shift: [(v.shift[0] * cols - cols + w - 2 * left) / w, (v.shift[1] * rows - rows - 2 * below) / h + 1] };
    }
    frame = { ...frame, layout };
    drawn = "";
    const things = alive ? createLife(town).things({ t: when, s: typeof stop === "number" ? stop : 0, hour: v.hour, fountains: new Set(), eye: v.eye, bearing: v.bearing }) : [];
    draw(v, w, h, { t: when, calm: calm.map(([l, a, r, b]) => [l, h - b, r, h - a]), grain: [left, below], things, flies: typeof stop !== "number" });
    const data = new Uint8ClampedArray(w * h * 4), row = w * 4, out = new Uint8ClampedArray(data.length);
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffers.now.f);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
    for (let y = 0; y < h; y++) out.set(data.subarray((h - 1 - y) * row, (h - y) * row), y * row);
    ({ frame } = before);
    drawn = "";
    return new ImageData(out, w, h);
  }

  // ---------------------------------------------------------------- losing the chip, and giving it back

  const loser = gl.getExtension("WEBGL_lose_context");
  const forget = () => { buffers = shadow = null; drawn = shaded = ""; old = false; turned = 0; };
  const onLost = (e) => {
    e.preventDefault();
    forget();
    if (away || dead) return;
    if (++lost > 1) dead = true;
    onQuality(0);
  };
  const onRestored = async () => {
    if (dead) return;
    const hidden = away;
    away = false;
    chip = null;
    try { chip = await load(gl, town, fronts, sheet); } catch { return onQuality(0); }
    if (hidden) turned = 1; // on the way back to a page everything is as it was
    onQuality(quality);
  };
  const onHide = () => { away = true; loser?.loseContext(); };
  const onShow = (e) => { if (e.persisted && away) loser?.restoreContext(); };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  addEventListener("pagehide", onHide);
  addEventListener("pageshow", onShow);

  return {
    resize, step, project, pick, still,
    cut: () => dissolve(JUMP),
    once: (name) => life.once(name),
    free() {
      dead = true;
      removeEventListener("pagehide", onHide);
      removeEventListener("pageshow", onShow);
      if (!gl.isContextLost()) loser?.loseContext();
    },
    get view() { return view; }, set view(v) { view = v; },
    get hour() { return hour; }, set hour(v) { if (v !== hour) { hour = v; light = null; dissolve(HOUR); } },
    get calm() { return calm; }, set calm(v) { calm = v.slice(0, 4); },
    get room() { return frame.room ?? 1; }, set room(v) { frame.room = v; },
    get frame() { return { ...frame }; },
    get visible() { return visible; }, set visible(v) { visible = v; },
    get time() { return t; }, set time(v) { t = v; },
    get paused() { return paused; }, set paused(v) { paused = v; },
    get fountains() { return found; }, set fountains(v) { found = v; },
    get quality() { return dead ? 0 : quality; },
    /* what the last drawing of the town took, for checks */
    get cost() { return cam && { ...cam.count }; },
  };
}

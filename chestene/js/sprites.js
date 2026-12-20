// The small pictures of the sections below the hero, drawn in code at whole device pixels like the hero:
//
//   the door    the Tenn, the threshing floor, with its gate open, and the five of us standing in it as 16 × 24
//               sprites; on wide screens each stands over their own name in the list below
//   the orchard the six systems of the orchard section as Hochstamm trees on a strip of meadow, each as big as it is
//               old, with its number on a tin tag, in the season the hero shows
//
// By night (the dark theme) the outside is graded by the same moonlight as the hero (roughly: scene/night.js does it
// exactly, per pixel and with the lamps), and the Tenn's lamps are lit.

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const css = ([r, g, b]) => `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** A colour under the clear night's moon (scene/night.js's grade, without the lamps); `k` how much of it. */
export function night(h, k = 1) {
  const [r0, g0, b0] = hex(h);
  const l = 0.3 * r0 + 0.59 * g0 + 0.11 * b0;
  const m = (l / 255) ** 3 * 40;
  const n = [0.1 * r0 + 0.05 * l + 6 + m * 0.76, 0.12 * g0 + 0.08 * l + 10 + m * 0.88, 0.18 * b0 + 0.14 * l + 26 + m * 1.1];
  return css([r0 + (n[0] - r0) * k, g0 + (n[1] - g0) * k, b0 + (n[2] - b0) * k]);
}

function hash(x, y, s = 1) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A canvas sized for its box at `scale` device pixels per picture pixel: returns the picture's size. */
function fit(canvas, cols, rows, scale, dpr) {
  canvas.width = cols * scale;
  canvas.height = rows * scale;
  canvas.style.width = `${(cols * scale) / dpr}px`;
  canvas.style.height = `${(rows * scale) / dpr}px`;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  return ctx;
}

/** A picture of cols × rows held as colour strings, then put on the canvas a rectangle per pixel. */
class Pic {
  constructor(cols, rows) {
    this.w = cols;
    this.h = rows;
    this.px = new Array(cols * rows).fill(null);
  }
  set(x, y, c) {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h && c) this.px[y * this.w + x] = c;
  }
  get(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.px[y * this.w + x] : null;
  }
  rect(x, y, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  put(ctx, s) {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const c = this.px[y * this.w + x];
        if (!c) continue;
        let n = 1; // a run of one colour is one rectangle
        while (x + n < this.w && this.px[y * this.w + x + n] === c) n++;
        ctx.fillStyle = c;
        ctx.fillRect(x * s, y * s, n * s, s);
        x += n - 1;
      }
    }
  }
}

// ── the five of us: drawn from parts, 16 × 24, an ink outline round each

export const PEOPLE = [
  { name: "Ruth", skin: "#e8c4a0", hair: "#bdb7ac", hairDark: "#8f897f", style: "bun", top: "#a0582a", topDark: "#7a3b1e", inner: "#f2e6c4", legs: "#3a3f52", shoes: "#2e1e16", glasses: true, holds: "folder" },
  { name: "Beat", skin: "#d9a982", hair: "#5a3a22", hairDark: "#3e2616", style: "short", beard: true, top: "#5e7f3a", topDark: "#45602a", legs: "#2f3d5c", shoes: "#3a2418", holds: "disk" },
  { name: "Nadja", skin: "#f0d0b0", hair: "#2a1c16", hairDark: "#1a100c", style: "long", top: "#c9a23e", topDark: "#a5822a", legs: "#2a2a30", shoes: "#2e1e16", holds: "laptop" },
  { name: "Matteo", skin: "#c08a64", hair: "#1c1612", hairDark: "#0e0a08", style: "curly", top: "#3f6aa8", topDark: "#2f5288", legs: "#b09a74", shoes: "#3a2418", glasses: true, holds: "mug" },
  { name: "Sina", skin: "#e2b48e", hair: "#b5471f", hairDark: "#8a3416", style: "tail", top: "#2f8a8a", topDark: "#226a6a", legs: "#2f3d5c", shoes: "#e8e2d4", headset: true, holds: null },
];
const OUTLINE = "#2e1e16";

function person(p) {
  const s = new Pic(16, 24);
  // legs and shoes
  s.rect(5, 17, 3, 6, p.legs);
  s.rect(8, 17, 3, 6, p.legs);
  s.rect(7, 18, 1, 5, shade(p.legs, 0.8));
  s.rect(4, 23, 4, 1, p.shoes);
  s.rect(8, 23, 4, 1, p.shoes);
  // body and arms
  s.rect(4, 10, 8, 8, p.top);
  s.rect(3, 11, 1, 6, p.topDark);
  s.rect(12, 11, 1, 6, p.topDark);
  s.rect(3, 17, 1, 1, p.skin);
  s.rect(12, 17, 1, 1, p.skin);
  s.rect(4, 16, 8, 1, p.topDark);
  if (p.inner) s.rect(7, 10, 2, 6, p.inner);
  // neck and head
  s.rect(7, 9, 2, 1, shade(p.skin, 0.85));
  s.rect(5, 3, 6, 6, p.skin);
  s.rect(6, 2, 4, 1, p.skin);
  s.set(6, 5, OUTLINE);
  s.set(9, 5, OUTLINE);
  s.set(7, 7, shade(p.skin, 0.8));
  s.set(8, 7, shade(p.skin, 0.8));
  hair(s, p);
  if (p.glasses) {
    s.set(5, 5, "#4a4038");
    s.set(7, 5, "#4a4038");
    s.set(8, 5, "#4a4038");
    s.set(10, 5, "#4a4038");
  }
  if (p.beard) {
    s.rect(5, 7, 6, 2, p.hair);
    s.set(7, 7, shade(p.skin, 0.8));
    s.set(8, 7, shade(p.skin, 0.8));
  }
  if (p.headset) {
    s.rect(5, 1, 6, 1, "#2a2a30");
    s.set(4, 4, "#2a2a30");
    s.set(4, 5, "#2a2a30");
    s.set(5, 7, "#2a2a30");
    s.set(6, 7, "#2a2a30");
  }
  holds(s, p);
  return outline(s);
}

function hair(s, p) {
  const h = p.hair;
  const d = p.hairDark;
  if (p.style === "bun") {
    s.rect(7, 0, 2, 2, d);
    s.rect(5, 2, 6, 1, h);
    s.rect(6, 1, 4, 1, h);
    s.rect(5, 3, 6, 1, h);
    s.set(5, 4, h);
    s.set(10, 4, h);
    s.set(9, 3, d);
  } else if (p.style === "short") {
    s.rect(6, 1, 4, 1, h);
    s.rect(5, 2, 6, 1, h);
    s.rect(5, 3, 6, 1, d);
    s.set(5, 4, d);
    s.set(10, 4, d);
  } else if (p.style === "long") {
    s.rect(6, 1, 4, 1, h);
    s.rect(5, 2, 6, 2, h);
    s.rect(4, 3, 1, 8, h);
    s.rect(11, 3, 1, 8, h);
    s.rect(5, 4, 1, 4, d);
    s.rect(10, 4, 1, 4, d);
    s.set(8, 3, d);
  } else if (p.style === "curly") {
    s.rect(5, 1, 6, 1, h);
    s.rect(4, 2, 8, 2, h);
    s.set(4, 4, h);
    s.set(11, 4, h);
    s.set(6, 0, h);
    s.set(9, 0, h);
    s.set(5, 3, d);
    s.set(8, 2, d);
    s.set(10, 3, d);
  } else if (p.style === "tail") {
    s.rect(6, 1, 4, 1, h);
    s.rect(5, 2, 6, 2, h);
    s.set(5, 4, h);
    s.set(10, 4, d);
    s.rect(11, 3, 2, 1, h);
    s.rect(12, 4, 1, 4, h);
    s.set(13, 5, d);
  }
}

function holds(s, p) {
  if (p.holds === "folder") {
    s.rect(5, 12, 5, 4, "#5a7a9a");
    s.rect(5, 12, 5, 1, "#7a9aba");
    s.rect(9, 13, 1, 3, "#f2e6c4");
    s.set(4, 14, p.skin);
  } else if (p.holds === "disk") {
    s.rect(12, 15, 3, 4, "#9aa0a6");
    s.rect(12, 15, 3, 1, "#c8ccd0");
    s.set(13, 17, "#3fa05a");
    s.set(12, 17, p.skin);
  } else if (p.holds === "laptop") {
    s.rect(1, 12, 3, 6, "#c8ccd0");
    s.rect(1, 12, 1, 6, "#9aa0a6");
    s.set(3, 13, p.skin);
  } else if (p.holds === "mug") {
    s.rect(12, 14, 3, 3, "#f2e6c4");
    s.set(15, 15, "#f2e6c4");
    s.set(13, 13, "#e0d8c8");
    s.set(12, 16, p.skin);
  }
}

function outline(s) {
  const out = new Pic(s.w, s.h);
  out.px = s.px.slice();
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      if (s.get(x, y)) continue;
      if (s.get(x - 1, y) || s.get(x + 1, y) || s.get(x, y - 1) || (y < 23 && s.get(x, y + 1))) out.set(x, y, OUTLINE);
    }
  }
  return out;
}

function shade(h, k) {
  return css(hex(h).map((c) => c * k));
}

/**
 * The door: draw the Tenn with its gate open and the five standing in it into `canvas`. `places`: the five centres in
 * CSS pixels from the canvas's left (to stand over their names), or null to stand evenly.
 */
export function drawDoor(canvas, { dark = false, dpr = 1, places = null, season = "autumn" } = {}) {
  const box = canvas.parentElement.getBoundingClientRect();
  if (!box.width) return;
  const dw = Math.round(box.width * dpr);
  const want = box.width >= 1000 ? 4 : 3; // CSS pixels per picture pixel
  const scale = Math.max(1, Math.min(Math.round(want * dpr), Math.floor(dw / 112)));
  const cols = Math.floor(dw / scale);
  const rows = 40;
  const ctx = fit(canvas, cols, rows, scale, dpr);
  const pic = new Pic(cols, rows);
  const out = (c, k = 1) => (dark ? night(c, k) : c);
  // the barn's front: boards, darker joints, the beam over the gate
  const plank = ["#8a5a32", "#7f522c", "#946238"];
  for (let x = 0; x < cols; x++) {
    const c = x % 6 === 0 ? "#5a3a20" : plank[Math.floor(x / 6) % 3];
    for (let y = 0; y < rows; y++) pic.set(x, y, out(c));
  }
  // the gate's opening: as wide as the five need, or the whole width on a wide screen
  const inner = places ? cols - 16 : Math.min(cols - 8, 112);
  const g0 = Math.round((cols - inner) / 2);
  const g1 = g0 + inner;
  const top = 6;
  for (let x = g0 - 2; x < g1 + 2; x++) {
    pic.set(x, top - 2, out("#4a2a16"));
    pic.set(x, top - 1, out("#3a2010"));
  }
  // inside: the glazed Tenn by lamplight, the truss over it, the boards of the threshing floor
  const warm = dark ? ["#6a4426", "#5a3820", "#7a5030"] : ["#4a3020", "#40281a", "#55382a"];
  for (let x = g0; x < g1; x++) {
    for (let y = top; y < rows - 4; y++) pic.set(x, y, warm[(Math.floor(x / 4) + (y > 20 ? 1 : 0)) % 3]);
  }
  // the truss: a tie beam and two braces, in shadow
  for (let x = g0; x < g1; x++) pic.set(x, top + 3, dark ? "#3a2412" : "#2e1c10");
  const span = g1 - g0;
  for (let k = 0; k < 6; k++) {
    pic.set(g0 + 2 + k, top + 3 - Math.floor(k / 2), dark ? "#3a2412" : "#2e1c10");
    pic.set(g1 - 3 - k, top + 3 - Math.floor(k / 2), dark ? "#3a2412" : "#2e1c10");
  }
  // the lamps: three over the desks, lit by night, small warm points by day
  for (let k = 1; k <= 3; k++) {
    const lx = g0 + Math.round((span * k) / 4);
    pic.set(lx, top + 4, "#2e1c10");
    pic.set(lx, top + 5, "#2e1c10");
    pic.rect(lx - 1, top + 6, 3, 1, dark ? "#ffd27a" : "#d9a04a");
    if (dark) {
      pic.set(lx - 2, top + 7, "#a0703a");
      pic.set(lx + 2, top + 7, "#a0703a");
      pic.rect(lx - 1, top + 7, 3, 1, "#c88a48");
    }
  }
  // the glazing at the back, where the second gate was: the window bars, and the field beyond (or the night)
  for (let x = g0 + 3; x < g1 - 3; x++) {
    for (let y = top + 9; y < top + 17; y++) {
      const bar = (x - g0) % 10 === 3 || y === top + 9 || y === top + 16;
      pic.set(x, y, bar ? (dark ? "#3a2412" : "#2e1c10") : dark ? (hash(x, y, 7) > 0.985 ? "#e8e4d0" : y < top + 13 || season !== "winter" ? "#1a2244" : "#3a4670") : y < top + 13 ? (season === "winter" ? "#b4c4da" : "#9fc0dc") : FIELD[season] || FIELD.summer);
    }
  }
  // the threshing floor's boards and the stone sill
  for (let x = g0 - 2; x < g1 + 2; x++) {
    for (let y = rows - 4; y < rows; y++) pic.set(x, y, out(y === rows - 4 ? "#b8ac98" : (x + y) % 7 === 0 ? "#8a7a64" : "#a09482"));
  }
  // the gate's two leaves, swung open against the wall: boards with a Z of braces
  for (const [x0, dir] of [[g0 - 8, 1], [g1, -1]]) {
    for (let x = 0; x < 8; x++) {
      for (let y = top; y < rows - 4; y++) {
        const X = x0 + x;
        const c = x === (dir > 0 ? 0 : 7) ? "#5a3a20" : (y === top + 3 || y === rows - 8) ? "#6a4426" : Math.abs(y - (top + 3) - Math.round(((dir > 0 ? x : 7 - x) * (rows - 15)) / 7)) < 1 ? "#6a4426" : x % 3 === 0 ? "#9a6a40" : "#a87648";
        pic.set(X, y, out(c));
      }
    }
  }
  // the five
  const n = PEOPLE.length;
  PEOPLE.forEach((p, i) => {
    let cx = places ? Math.round((places[i] * dpr) / scale) : Math.round(g0 + ((i + 0.5) * span) / n);
    cx = clamp(cx, g0 + 8, g1 - 8);
    const sp = person(p);
    const x0 = cx - 8;
    const y0 = rows - 4 - 23;
    for (let y = 0; y < 24; y++) for (let x = 0; x < 16; x++) {
      const c = sp.get(x, y);
      if (c) pic.set(x0 + x, y0 + y, c);
    }
  });
  pic.put(ctx, scale);
  return { scale, cols };
}

// ── the orchard: six Hochstamm trees, as big as they are old

export const TREES = [
  { n: 1, planted: 2003, species: "apple" },
  { n: 2, planted: 1998, species: "pear" },
  { n: 3, planted: 2009, species: "cherry" },
  { n: 4, planted: 2011, species: "walnut" },
  { n: 5, planted: 2006, species: "plum" },
  { n: 6, planted: 2015, species: "apple" },
];

// the field beyond the Tenn's back windows, by season
const FIELD = { spring: "#86b84a", summer: "#7d9a5a", autumn: "#9a9448", winter: "#e6ecf2" };

// the crown's colours by season and kind: light, mid, dark, and the fruit or the blossom
const CROWN = {
  spring: {
    apple: ["#fbe4ec", "#f2c4d2", "#8ab85a", "#e898b0"],
    pear: ["#fbf8f1", "#e8e8dc", "#9ac060", "#fbf8f1"],
    cherry: ["#fbf8f1", "#f0ece0", "#a8c870", "#fbf8f1"],
    plum: ["#fbf8f1", "#e8e4d8", "#9ab868", "#fbf8f1"],
    walnut: ["#b8c87a", "#9aa860", "#7a7a48", "#c8a878"],
  },
  summer: {
    apple: ["#7fb04a", "#5e8f36", "#3e6a28", "#c8402a"],
    pear: ["#86b450", "#62903a", "#40682a", "#d0c050"],
    cherry: ["#7aaa48", "#588a34", "#386226", "#8a1a24"],
    plum: ["#80a848", "#5e8634", "#3c6026", "#5a2a6a"],
    walnut: ["#8ab450", "#6a9a3c", "#48702c", "#9ab858"],
  },
  autumn: {
    apple: ["#d8b048", "#b8862e", "#7a6a2a", "#c8302a"],
    pear: ["#e0a038", "#c0702a", "#8a4a22", "#d8c058"],
    cherry: ["#e07838", "#c04a28", "#8a2e20", "#e07838"],
    plum: ["#d8b850", "#b8902e", "#7a6a2a", "#5a2a6a"],
    walnut: ["#d8c060", "#b89a3e", "#7a6a2a", "#7a5a32"],
  },
};
const BARK = ["#6a5040", "#4a3628", "#3a2a20"];

/** Draw the six trees into `canvas` for the season, by day or by night. */
export function drawOrchard(canvas, { season = "autumn", dark = false, dpr = 1 } = {}) {
  const box = canvas.parentElement.getBoundingClientRect();
  if (!box.width) return;
  const dw = Math.round(box.width * dpr);
  const want = box.width >= 900 ? 3 : 2;
  const scale = Math.max(1, Math.min(Math.round(want * dpr), Math.floor(dw / 240)));
  const cols = Math.floor(dw / scale);
  const rows = 84;
  const ctx = fit(canvas, cols, rows, scale, dpr);
  const pic = new Pic(cols, rows);
  // by night a little less of the moon's grade than the hero's, so the trees still read on the night's ploughland
  // band; their crowns catch the moon on their upper right, and the tin tags stay legible
  const out = (c) => (dark ? night(c, 0.62) : c);
  const tin = (c) => (dark ? night(c, 0.3) : c);
  const ground = rows - 7;
  // the meadow strip, with a soft edge of grass blades
  const grass = season === "winter" ? ["#f4f6f8", "#e2e8f0", "#cdd6e2"] : season === "spring" ? ["#8cc04e", "#76a840", "#5e9034"] : season === "summer" ? ["#86ac48", "#6e963a", "#567c2e"] : ["#a8a850", "#90903e", "#767a34"];
  for (let x = 0; x < cols; x++) {
    const blade = hash(x, 1, 3) > 0.55 ? 1 : 0;
    for (let y = ground - blade; y < rows; y++) {
      const h = hash(x, y, 11);
      let c = grass[h > 0.7 ? 0 : h > 0.25 ? 1 : 2];
      if (season === "spring" && h > 0.985) c = "#f2d040"; // dandelions
      if (season === "summer" && h > 0.99) c = "#fbf8f1";
      pic.set(x, y, out(c));
    }
  }
  const step = cols / TREES.length;
  TREES.forEach((t, i) => {
    const age = 2026 - t.planted;
    const r = Math.round(Math.min(step * 0.46, 9 + age * 0.45)); // the crown's half-width
    const cx = Math.round(step * (i + 0.5));
    const trunkTop = ground - 22; // a Hochstamm: the crown starts above a cart's height
    const tall = t.species === "pear" ? 1.25 : t.species === "cherry" ? 1.08 : t.species === "walnut" ? 0.82 : 0.9;
    const rx = t.species === "walnut" ? r + 2 : r;
    const ry = Math.round(r * tall * 0.86);
    const cy = trunkTop - ry + 3;
    // the shadow on the meadow
    if (season !== "winter" || true) {
      for (let x = -rx + 2; x <= rx - 2; x++) {
        const y = ground + 1 + (Math.abs(x) > rx - 5 ? 1 : 0);
        const c = pic.get(cx + x + 3, y);
        if (c) pic.set(cx + x + 3, y, out(season === "winter" ? "#b8c2d2" : "#4e6a2c"));
      }
    }
    // the trunk, straight and tall (a Hochstamm: the crown starts above a cart's height)
    for (let y = trunkTop - 4; y < ground + 1; y++) {
      pic.set(cx - 1, y, out(BARK[0]));
      pic.set(cx, y, out(BARK[1]));
      pic.set(cx + 1, y, out(BARK[2]));
    }
    if (season === "winter") branches(pic, cx, trunkTop - 3, rx, ry, out, i);
    else crown(pic, cx, cy, rx, ry, CROWN[season][t.species], out, i, season, t.species);
    if (dark) moonRim(pic, cx, cy, rx, ry, season === "winter" ? "#c8d2e6" : "#9aa6c0");
    // the tin tag with the number, nailed to the trunk, below the crown
    tag(pic, cx - 2, trunkTop + 6, t.n, tin);
  });
  pic.put(ctx, scale);
}

/** By night: the moon on the crown's upper right, one pixel on each edge that faces it. */
function moonRim(pic, cx, cy, rx, ry, c) {
  const rim = [];
  for (let y = -ry - 2; y <= ry + 2; y++) {
    for (let x = -rx - 2; x <= rx + 2; x++) {
      if (!pic.get(cx + x, cy + y) || x < -rx * 0.1 || y > ry * 0.2) continue;
      if (!pic.get(cx + x + 1, cy + y - 1) || !pic.get(cx + x, cy + y - 1)) rim.push([cx + x, cy + y]);
    }
  }
  for (const [x, y] of rim) pic.set(x, y, c);
}

function crown(pic, cx, cy, rx, ry, [light, mid, dark, fruit], out, seed, season, species) {
  for (let y = -ry; y <= ry; y++) {
    for (let x = -rx; x <= rx; x++) {
      const d = (x / rx) ** 2 + (y / ry) ** 2;
      const h = hash(x + seed * 97, y, 5);
      if (d > 1 - h * 0.18) continue; // a ragged edge
      // the sun from the upper left, on clumps of leaves (3 × 3 pixels), with a little noise in each
      const clump = hash(Math.floor((x + rx + seed * 97) / 3), Math.floor((y + ry) / 3), 21);
      const lit = (-x / rx) * 0.55 + (-y / ry) * 0.75 + (clump - 0.5) * 0.6 + (h - 0.5) * 0.25;
      let c = lit > 0.45 ? light : lit > -0.35 ? mid : dark;
      // clumps of leaves: a darker pixel under each clump
      if (hash(x + seed * 31, y + 1, 9) > 0.86 && lit < 0.6) c = dark;
      if (fruit && hash(x + seed * 13, y, 17) > (season === "spring" ? 0.8 : species === "cherry" ? 0.9 : 0.94) && d < 0.85) c = fruit;
      pic.set(cx + x, cy + y, out(c));
    }
  }
  // a branch or two showing through
  for (let k = 0; k < 3; k++) pic.set(cx - 1 + k, cy + Math.round(ry * 0.55) + (k === 1 ? 1 : 0), out(BARK[1]));
}

function branches(pic, cx, y0, rx, ry, out, seed) {
  // three or four scaffold limbs, then twigs: the winter tree, pruned
  const limbs = [-0.9, -0.4, 0.15, 0.7, 1.05];
  const snow = "#f4f6f8";
  for (const [k, a0] of limbs.entries()) {
    const a = a0 + (hash(k, seed, 3) - 0.5) * 0.3;
    const len = ry * 1.6 * (0.8 + hash(k, seed, 4) * 0.3);
    let x = cx;
    let y = y0;
    for (let s = 0; s < len; s++) {
      x += Math.sin(a) * (rx / ry) * 0.75;
      y -= Math.cos(a) * 0.9;
      pic.set(x, y, out(s < len * 0.5 ? BARK[1] : BARK[0]));
      if (s > len * 0.4 && hash(s, k + seed * 7, 6) > 0.55) {
        const side = hash(s, k, 8) > 0.5 ? 1 : -1;
        pic.set(x + side, y - 1, out(BARK[0]));
        if (hash(s, k, 9) > 0.5) pic.set(x + side * 2, y - 2, out(BARK[0]));
      }
      if (hash(s, k + 3, 10) > 0.8) pic.set(x, y - 1, out(snow));
    }
  }
}

// a 3 × 5 font for the numbers on the tags
const DIGITS = {
  1: [".x.", "xx.", ".x.", ".x.", "xxx"],
  2: ["xx.", "..x", ".x.", "x..", "xxx"],
  3: ["xx.", "..x", ".x.", "..x", "xx."],
  4: ["x.x", "x.x", "xxx", "..x", "..x"],
  5: ["xxx", "x..", "xx.", "..x", "xx."],
  6: [".xx", "x..", "xx.", "x.x", ".x."],
};

function tag(pic, x0, y0, n, out) {
  pic.rect(x0, y0, 5, 7, out("#d8d4c8"));
  for (let x = 0; x < 5; x++) {
    pic.set(x0 + x, y0, out("#9a968c"));
    pic.set(x0 + x, y0 + 6, out("#9a968c"));
  }
  pic.set(x0, y0, out("#7a766c"));
  DIGITS[n].forEach((row, j) => {
    for (let i = 0; i < 3; i++) if (row[i] === "x") pic.set(x0 + 1 + i, y0 + 1 + j, out("#2e1e16"));
  });
}

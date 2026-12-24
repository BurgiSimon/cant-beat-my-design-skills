// The signs in the picture: plates over the canvas with a stem that ends at the place they name. Gold ones are ours, dark ones the
// town's. They say nothing that is not on the page as well, so they are silent for screen readers.
//
// The caller asks for them after every picture step: place({ s, project, layout, width, height, px, cover }). `project` is the
// picture's own, [x, y, z] to { x, y, seen }; `cover` holds the boxes of text the signs must keep clear of, [left, top, right, bottom].

import { found } from "./keep.js";
import { DISC, STOPS, directionOf } from "./picture/camera.js";

// at: metres in the model. A place on the horizon has a bearing instead and stands where its ridge meets the sky. What is worth looking at
// itself has its plate beside it: left and right are the places on its two sides, in the order they are tried. wide: not on a tall screen.
// deep: rows of the place itself, a plate under it starts below them. lean: over its place the plate hangs to that side and not in the
// middle. A gold sign whose place lies just outside the picture stays at the edge with an arrow.
const SIGNS = [
  { stop: 1, word: "ursen", left: [1.1, 134.7, 53], stem: 10 },
  { stop: 1, word: "roof", at: [-124.2, 77.8, 30], stem: 18, ours: true, wide: true },
  { stop: 2, word: "steps", left: [-7.4, 140.9, 15.1], at: [-6.7, 143.4, 15.1], lean: "left", stem: 6 },
  { stop: 3, word: "landhaus", at: [-98, -50, 24], stem: 12 },
  { stop: 4, word: "clock", right: [-157.1, 70, 29.6], stem: 6 },
  { stop: 5, word: "biel", bearing: 251, stem: 12 },
  { stop: 6, word: "weissenstein", bearing: 334, stem: 12 },
  { stop: 7, word: "roeti", at: [230, -18, 8], stem: 16 },
  { stop: 8, word: "eiger", bearing: 153, stem: 12 },
  { stop: 10, word: "roof", at: [-124.2, 77.8, 30], stem: 12, ours: true },
  { stop: 11, word: "reto", at: [-124.2, 77.8, 30], stem: 18, ours: true, deep: 9 },
];
const EDGE = 12, NEAR = 0.04;
const AIR = 3, SWAY = 3; // pixels of the picture: between two plates, and how far the hovering drone moves a sign
const GLOW = 4.3; // degrees: the sun of the last stop with the light round it, from its middle

/** The highest point of the land in that direction as the drone sees it from its stop: where the edges of the ground cross the way there. */
function skyline({ data, stride, vertices, index }, { stop, bearing }) {
  const [ex, ey, ez] = STOPS[stop - 1].eye, a = (bearing * Math.PI) / 180, sin = Math.sin(a), cos = Math.cos(a);
  const view = new DataView(data.buffer ?? data, data.byteOffset ?? 0), side = new Float32Array(vertices), ahead = new Float32Array(vertices);
  for (let v = 0; v < vertices; v++) {
    const x = view.getFloat32(v * stride, true) - ex, y = view.getFloat32(v * stride + 4, true) - ey;
    side[v] = x * cos - y * sin;
    ahead[v] = x * sin + y * cos;
  }
  let steepest = -1, at = null;
  for (let i = 0; i < index.length; i++) {
    const v = index[i], w = index[i % 3 === 2 ? i - 2 : i + 1];
    if (side[v] < 0 === side[w] < 0) continue;
    const t = side[v] / (side[v] - side[w]), far = ahead[v] + (ahead[w] - ahead[v]) * t;
    if (far < 1000) continue;
    const zv = view.getFloat32(v * stride + 8, true), z = zv + (view.getFloat32(w * stride + 8, true) - zv) * t;
    if ((z - ez) / far > steepest) {
      steepest = (z - ez) / far;
      at = [ex + sin * far, ey + cos * far, z];
    }
  }
  return at;
}

const meets = ([l, t, r, b], boxes) => boxes.some((c) => l < c[2] && r > c[0] && t < c[3] && b > c[1]);

/* The best way to hang a plate of w x h on its place that keeps it and its stem clear of all boxes and of the plates and stems that hang
   already, with air round it: { way, side, left, top, stem, foot, off }, null if there is none. easy: only a way with SWAY to spare.
   kept: the way it hangs now, which may use up the air. */
function hang(sign, { project, width, height, px, w, h, boxes, plates, stems }, { easy = false, kept = "" } = {}) {
  const more = ([l, t, r, b], by) => [l - by, t - by, r + by, b + by], most = width - EDGE - w, stem = sign.stem * px;
  const gap = (easy ? SWAY : kept ? 0 : SWAY - 1) * px, spare = (easy ? SWAY : kept ? -SWAY : 0) * px, wide = plates.map((plate) => more(plate, AIR * px));
  const free = (left, top, line) => left >= EDGE && left <= most && top >= EDGE && !meets(more([left, top, left + w, top + h], gap), boxes)
    && !meets(more([left, top, left + w, top + h], spare), [...wide, ...stems]) && !(line && meets(more(line, spare), [...boxes, ...plates, ...stems]));
  // beside it: with a shorter stem or a little higher or lower if something is in the way
  for (const side of ["left", "right"]) {
    const p = sign[side] && project(sign[side]);
    if (p) for (const long of [stem, stem / 2, 2 * px]) for (const share of [0.5, 0.8, 0.2]) {
      const from = side === "left" ? p.x - long : p.x + px, left = side === "left" ? from - w : from + long, top = p.y - h * share, way = `${side} ${long} ${share}`;
      if ((!kept || kept === way) && free(left, top, [from, p.y, from + long, p.y + px])) return { way, side, left, top, stem: long, foot: h * share };
    }
  }
  const p = sign.at && project(sign.at);
  if (!p || p.y > height - EDGE) return null;
  if (sign.ours && p.x < EDGE && p.x > -width / 6) {
    const top = p.y - h - stem;
    return free(EDGE, top) ? { way: "beyond", side: "beyond", left: EDGE, top, stem: 0, foot: 0 } : null;
  }
  // In the middle over its place, or where it leans, if that is free, else a little to the side: the stem has to meet the plate, or
  // nearly. If there is no room at all, with a shorter stem, under the place (the horizon, what is deep, and who says so), or with a longer
  // stem over the signs there.
  const wish = Math.min(most, Math.max(EDGE, p.x - (kept ? sign.off : sign.lean === "left" ? w - 2 * px : sign.lean ? 2 * px : w / 2))), over = p.y - h - stem, below = p.y + (sign.deep ?? 0) * px;
  const tops = [["over", over], ["short", over + stem / 3]];
  if (sign.bearing || sign.deep || sign.under) tops.push(["under", below + stem]);
  for (const top of wide.map(([, t]) => t - h - Math.max(0, spare)).filter((t) => t < over).sort((a, b) => b - a)) tops.push(["high", top]);
  for (const [way, top] of tops) {
    if (kept && kept !== way) continue;
    const under = way === "under", line = under ? [p.x, below, p.x + px, top] : [p.x, top + h, p.x + px, p.y];
    const lefts = [wish, ...boxes.flatMap(([l, , r]) => [l - w - 1 - gap, r + 1 + gap]), ...[...wide, ...stems].flatMap(([l, , r]) => [l - w - 1 - spare, r + 1 + spare])];
    const left = lefts.filter((x) => p.x >= x - SWAY * px && p.x < x + w + SWAY * px && free(x, top, line)).sort((a, b) => Math.abs(a - wish) - Math.abs(b - wish))[0];
    if (left !== undefined) return { way, side: under ? "under" : "over", left, top, stem: line[3] - line[1], off: p.x - left, foot: Math.min(w - 2 * px, Math.max(px, p.x - left)) };
  }
  return null;
}

/** Hangs these signs one after the other, { el, at, stem, under ... } as above, so that none lies on another or on a box of `cover`, nor on the
    place of another if that can be helped. The first ones have the first choice, and what finds no room is hidden. `box` of a sign is where
    its plate hangs then. The drone is never quite still, so a sign keeps the way it hangs while it can; if one of them finds no room like
    that, all are hung afresh. */
export function hangAll(signs, view) {
  if (!hangThem(signs, view, true)) hangThem(signs, view, false);
}
function hangThem(signs, { project, width, height, px, cover = [] }, keep) {
  const snap = (v) => Math.round(v / px) * px, plates = [], stems = [];
  const spots = signs.map(({ at }) => at && project(at)).map((p) => p && [p.x - px, p.y - 2 * px, p.x + 2 * px, p.y + px]);
  for (const [i, sign] of signs.entries()) {
    const { el } = sign, was = keep && !el.hidden ? sign.way : "";
    el.hidden = false;
    const w = el.offsetWidth, h = el.firstChild.offsetHeight, others = spots.filter((spot, k) => spot && k !== i);
    const room = { project, width, height, px, w, h, plates, stems, boxes: cover }, best = { ...room, boxes: [...cover, ...others] };
    // it changes for a way with room to spare, or when the old one is well and truly gone
    const way = hang(sign, best, { easy: true }) ?? (was ? hang(sign, best, { kept: was }) ?? hang(sign, room, { kept: was }) : null) ?? hang(sign, best) ?? hang(sign, room);
    el.hidden = !way;
    sign.box = null;
    if (!way) continue;
    const { side, left, top, stem, foot } = way;
    sign.way = way.way;
    sign.off = way.off ?? w / 2;
    sign.box = [left, top, left + w, top + h];
    plates.push(sign.box);
    if (side === "over") stems.push([left + foot, top + h, left + foot + px, top + h + stem]);
    if (side === "under") stems.push([left + foot, top - stem, left + foot + px, top]);
    el.dataset.side = side;
    el.style.cssText = `translate:${snap(left)}px ${snap(top)}px;--stem:${snap(stem)}px;--foot:${snap(foot)}px`;
  }
  return signs.every(({ box }) => box);
}

/** Where a sign points that stands for these fountains: over the middle between them, so many metres high. */
export const overFountains = (list, high = 4) => ["x", "y", "z"].map((k) => list.reduce((sum, one) => sum + one[k], 0) / list.length + (k === "z" ? high : 0));

export function startSigns(words, { fountains, ground }) {
  const root = document.querySelector(".signs");
  const signs = SIGNS.map((sign) => ({
    ...sign, at: sign.bearing ? skyline(ground, sign) : sign.at, el: plate(words.signs[sign.word], sign.ours, sign.word),
  }));
  // Eight and nine stand side by side at the stairs and share one plate. The one of the first leaves the clock tower beside it in sight.
  const numbers = (fountains.length ? [1, 2, 3, 4, 5, 6, 7, 8, 10, 11] : []).map((id) => {
    const sign = { stop: 9, stem: 5, under: true, lean: id === 1 ? "right" : "", ids: id === 8 ? [8, 9] : [id], el: plate(id === 8 ? "8 · 9" : String(id)) };
    sign.at = overFountains(sign.ids.map((no) => fountains[no - 1]));
    sign.el.dataset.fountain = id;
    return sign;
  });
  const all = [...signs, ...numbers];
  function plate(text, ours, word) {
    const el = document.createElement("span");
    if (word) el.dataset.sign = word; // at the foot of Reto's the style sheet lights his window
    el.className = ours ? "sign sign--ours" : "sign";
    el.hidden = true;
    el.append(Object.assign(document.createElement("b"), { textContent: text }), document.createElement("i"));
    root.append(el);
    return el;
  }

  function lit(id) {
    for (const n of numbers) n.el.classList.toggle("sign--ours", n.ids.includes(id));
  }
  const rule = ({ detail }) => lit(detail.id);
  document.addEventListener("elfwerk:rule", rule);

  /** The sun over the ridge as a box, with a little air under it: no sign hangs in front of it. */
  const ridge = skyline(ground, { stop: 11, bearing: DISC[0] });
  function sun({ project, px }) {
    const far = (high) => project(directionOf(DISC[0], high).map((v, i) => STOPS[10].eye[i] + v * 1e5));
    const { x, y } = far(DISC[1]), r = y - far(DISC[1] + GLOW).y;
    return [x - r, y - r, x + r, (ridge ? Math.min(y + r, project(ridge).y) : y + r) + 5 * px];
  }

  return {
    place({ s, layout, cover = [], ...view }) {
      const here = (sign) => Math.abs(s - sign.stop) <= NEAR && !(sign.wide && layout !== "wide"), have = found();
      for (const sign of all) if (!here(sign)) sign.el.hidden = true;
      hangAll(all.filter(here), { ...view, cover: Math.abs(s - 11) <= NEAR ? [...cover, sun(view)] : cover });
      for (const { el, ids } of numbers) el.classList.toggle("sign--found", ids.some((id) => have.has(id)));
    },
    /** Between two stops there are none. */
    clear() { for (const { el } of all) el.hidden = true; },
    /** Takes them down, when others are to hang there. */
    free() {
      document.removeEventListener("elfwerk:rule", rule);
      for (const { el } of all) el.remove();
    },
  };
}

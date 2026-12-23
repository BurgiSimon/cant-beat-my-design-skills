// The signs in the picture: plates over the canvas with a stem that ends at the place they name. Gold ones are ours, dark ones the
// town's. They say nothing that is not on the page as well, so they are silent for screen readers.
//
// The caller asks for them after every picture step: place({ s, project, layout, width, height, px, cover }). `project` is the
// picture's own, [x, y, z] to { x, y, seen }; `cover` holds the boxes of text the signs must keep clear of, [left, top, right, bottom].

import { found } from "./keep.js";
import { STOPS } from "./picture/camera.js";

// at: metres in the model. A place on the horizon has a bearing instead and stands where its ridge meets the sky.
const SIGNS = [
  { stop: 1, word: "ursen", at: [-1, 141, 42], stem: 14 },
  { stop: 1, word: "roof", at: [-124.2, 77.8, 30], stem: 18, ours: true, wide: true },
  { stop: 2, word: "steps", at: [-17, 128, 9], stem: 14 },
  { stop: 3, word: "landhaus", at: [-98, -50, 24], stem: 12 },
  { stop: 4, word: "clock", at: [-153, 69, 60], stem: 9 },
  { stop: 5, word: "biel", bearing: 251, stem: 12 },
  { stop: 6, word: "weissenstein", bearing: 334, stem: 12 },
  { stop: 7, word: "roeti", at: [230, -18, 8], stem: 16 },
  { stop: 8, word: "eiger", bearing: 153, stem: 12 },
  { stop: 10, word: "roof", at: [-124.2, 77.8, 30], stem: 12, ours: true },
  { stop: 11, word: "reto", at: [-124.2, 77.8, 30], stem: 18, ours: true, wide: true },
];
const EDGE = 12, NEAR = 0.04;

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

export function startSigns(words, { fountains, ground }) {
  const root = document.querySelector(".signs");
  const signs = SIGNS.map((sign) => ({
    ...sign, at: sign.at ?? skyline(ground, sign), el: plate(words.signs[sign.word], sign.ours),
  })).filter(({ at }) => at);
  // Eight and nine stand side by side at the stairs and share one plate.
  const numbers = (fountains.length ? [1, 2, 3, 4, 5, 6, 7, 8, 10, 11] : []).map((id) => {
    const sign = { stop: 9, stem: 5, ids: id === 8 ? [8, 9] : [id], el: plate(id === 8 ? "8 · 9" : String(id)) };
    const { x, y, z } = fountains[id - 1];
    sign.at = [x, y, z + 4];
    sign.el.dataset.fountain = id;
    return sign;
  });
  const all = [...signs, ...numbers];
  function plate(text, ours) {
    const el = document.createElement("span");
    el.className = ours ? "sign sign--ours" : "sign";
    el.hidden = true;
    el.append(Object.assign(document.createElement("b"), { textContent: text }), document.createElement("i"));
    root.append(el);
    return el;
  }

  function lit(id) {
    for (const n of numbers) n.el.classList.toggle("sign--ours", n.ids.includes(id));
  }
  document.addEventListener("elfwerk:rule", ({ detail }) => lit(detail.id));

  return {
    place({ s, project, layout, width, height, px, cover = [] }) {
      const taken = []; // signs that stand already: the next one keeps clear of them with a longer stem
      for (const sign of all) {
        const { el } = sign, away = Math.abs(s - sign.stop) > NEAR || (sign.wide && layout !== "wide");
        const p = away ? null : project(sign.at);
        if (!p) {
          el.hidden = true;
          continue;
        }
        el.hidden = false;
        const w = el.offsetWidth, plate = el.firstChild.offsetHeight, left = Math.min(width - EDGE - w, Math.max(EDGE, p.x - w / 2));
        let stem = sign.stem * px, top = p.y - plate - stem;
        for (let under; (under = taken.find(([l, t, r, b]) => left < r + px && left + w > l - px && top < b + px && top + plate > t - px)); ) {
          top = under[1] - plate - 2 * px;
          stem = p.y - plate - top;
        }
        const off = p.x < left || p.x > left + w || top < EDGE || p.y > height - EDGE;
        const under = cover.some(([l, t, r, b]) => left < r && left + w > l && top < b && p.y > t);
        el.hidden = off || under;
        if (!el.hidden) taken.push([left, top, left + w, top + plate]);
        const snap = (v) => Math.round(v / px) * px;
        el.style.cssText = `translate:${snap(left)}px ${snap(top)}px;--stem:${stem}px;--foot:${snap(p.x - left)}px`;
        for (const id of sign.ids ?? []) if (found().has(id)) el.classList.add("sign--found");
      }
    },
    /** Between two stops there are none. */
    clear() { for (const { el } of all) el.hidden = true; },
  };
}

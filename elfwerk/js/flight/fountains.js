/* The eleven fountains: which of them are found, how one is found, the plate that tells its story, and what happens at the last one.
   They are numbered like the rules, 1 to 11, and that is also what is remembered (keep.js). `elfwerk:found` {id, n} goes out for each.

   A fountain is found when the drone has had it in front of it for half a second, not too far and with nothing in between, or when it
   was sent there. One that is still missing has a plate with a question mark as soon as the drone comes near. */

import { fountain } from "../faces.js";
import { found, write } from "../keep.js";
import { axesOf, lens } from "../picture/camera.js";
import { free, sight } from "./drone.js";

const CLOSE = 35, WHILE = 0.5, MIDDLE = 0.8;    // metres, seconds, the part of the picture that counts
const ASK = 120, LEAVE = 70;                    // metres: a question mark from here; from here on the plate closes by itself
const STEM = 9;                                 // pixels of the picture

/** The view from `eye` that has all places in the window [left, bottom, right, top] of the picture, -1 to 1. */
export function overview(places, eye, frame, [l, b, r, t]) {
  const mid = [0, 1, 2].map((i) => places.reduce((sum, p) => sum + p[i], 0) / places.length), aspect = frame.width / frame.height;
  let view = { eye, ...sight(eye, mid) };
  for (let fov = 34; fov < 100; fov += 2) {
    const T = lens(fov, frame);
    let box;
    for (let k = 0; k < 5; k++) {
      const { right, up, forward } = axesOf(view), dot = (a, p) => a.reduce((sum, v, i) => sum + v * (p[i] - eye[i]), 0);
      const seen = places.map((p) => [dot(right, p) / dot(forward, p) / T / aspect, dot(up, p) / dot(forward, p) / T]), x = seen.map((p) => p[0]), y = seen.map((p) => p[1]);
      box = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
      const turn = (off, scale) => Math.atan(off * scale) * 180 / Math.PI;
      view = { ...view, bearing: view.bearing + turn((box[0] + box[2] - l - r) / 2, T * aspect), pitch: view.pitch + turn((box[1] + box[3] - b - t) / 2, T) };
    }
    view.fov = fov;
    if (box[2] - box[0] <= r - l && box[3] - box[1] <= t - b) break;
  }
  return view;
}

export function startFountains({ show, words, layer, heightAt, last }) {
  const at = show.town.fountains.map(({ x, y, z }) => [x, y, z]);
  const plate = layer.querySelector("[data-find]"), part = (name) => plate.querySelector(`[data-find-${name}]`), voice = layer.querySelector("[data-say]"), count = layer.querySelector("[data-fountains-found]");
  const signs = at.map(() => {
    const el = document.createElement("span");
    el.className = "sign";
    el.hidden = true;
    el.append(Object.assign(document.createElement("b"), { textContent: "?" }), document.createElement("i"));
    document.querySelector(".signs").append(el);
    return { el, box: null };
  });
  let told = 0, seen = 0;                       // the fountain on the plate, and the last one there
  let ahead = 0, since = 0;                     // the one in front of the drone, and for how long

  const far = (no, eye) => Math.hypot(...at[no - 1].map((v, i) => v - eye[i]));
  const missing = () => { const have = found(); return at.map((_, i) => i + 1).filter((no) => !have.has(no)); };
  const tally = () => { count.textContent = found().size; };

  function tell(no) {
    const row = document.querySelector(`[data-rule="${no}"]`), text = (q) => row.querySelector(q).textContent;
    part("label").textContent = words.flight.fountain.replace("{no}", no);
    part("name").textContent = text(".rule__name");
    part("picture").innerHTML = fountain(no);
    part("story").textContent = text(".rule__story p");
    part("rule").textContent = text("strong");
    part("why").textContent = text(".rule__why");
    plate.hidden = false;
    plate.firstElementChild.scrollTop = 0;
    told = seen = no;
  }

  const hunt = {
    get waiting() { return ahead > 0; },
    place: (no) => at[no - 1],
    places: at,
    /** The nearest one that is still missing. Whoever has them all is led round by their numbers. */
    next: (eye) => missing().sort((a, b) => far(a, eye) - far(b, eye))[0] ?? (seen % at.length) + 1,

    /** The drone stands before it: it is found, or was already. */
    find(no) {
      const have = found(), fresh = !have.has(no);
      if (fresh) {
        have.add(no);
        write("fountains", JSON.stringify([...have].sort((a, b) => a - b)));
        document.dispatchEvent(new CustomEvent("elfwerk:found", { detail: { id: no, n: have.size } }));
        tally();
        const name = document.querySelector(`[data-rule="${no}"] .rule__name`).textContent;
        voice.textContent = words.flight.found.replace("{name}", name).replace("{n}", have.size);
      }
      ahead = 0;
      if (fresh && have.size === at.length) last();
      else tell(no);
    },

    /** After every picture: what is in front of the drone, and where the question marks stand. */
    look(dt, view, looking) {
      const { picture, grid } = show, { eye } = view, { forward } = axesOf(view);
      const facing = (p) => forward.reduce((sum, v, i) => sum + v * (p[i] - eye[i]), 0) > 2; // project() answers for places behind it as well
      const near = missing().filter((no) => far(no, eye) < ASK);
      for (const [i, sign] of signs.entries()) {
        const spot = near.includes(i + 1) ? picture.project([at[i][0], at[i][1], at[i][2] + 4]) : null, { el } = sign;
        const inside = spot && spot.y > 0 && spot.x > 12 && spot.x < grid.width - 12 && spot.y < grid.height - 12 && facing(at[i]);
        sign.box = null;
        el.hidden = !inside;
        if (!inside) continue;
        const { px } = grid, w = el.offsetWidth, h = el.firstChild.offsetHeight + STEM * px, snap = (v) => Math.round(v / px) * px, x = snap(spot.x - w / 2), y = snap(spot.y - h);
        el.style.cssText = `translate:${x}px ${y}px;--stem:${STEM * px}px;--foot:${snap(spot.x - x)}px`;
        sign.box = [x, y, x + w, y + h];
      }
      if (told && far(told, eye) > LEAVE) hunt.close();
      const edge = (1 - MIDDLE) / 2, here = looking && near.find((no) => {
        if (far(no, eye) > CLOSE || !facing(at[no - 1])) return false;
        const { x, y } = picture.project(at[no - 1]);
        return x > grid.width * edge && x < grid.width * (1 - edge) && y > grid.height * edge && y < grid.height * (1 - edge) && free(eye, [at[no - 1][0], at[no - 1][1], at[no - 1][2] + 1.5], heightAt);
      });
      if (here !== ahead) since = 0;
      ahead = here || 0;
      since += dt;
      if (ahead && since >= WHILE) hunt.find(ahead);
    },

    /** The question mark under the pointer, as a number, or 0. */
    under: (x, y) => signs.findIndex(({ box }) => box && x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]) + 1,

    close() {
      if (plate.contains(document.activeElement)) layer.focus();
      plate.hidden = true;
      told = 0;
    },
    end() {
      hunt.close();
      ahead = 0;
      voice.textContent = "";
      for (const { el } of signs) el.hidden = true;
    },
    tally,
  };

  return hunt;
}

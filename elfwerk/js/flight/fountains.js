/* The eleven fountains: which of them are found, how one is found, the plate that tells its story, and what happens at the last one.
   They are numbered like the rules, 1 to 11, and that is also what is remembered (keep.js). `elfwerk:found` {id, n} goes out for each.

   A fountain is found when the drone has had it in front of it for half a second, not too far and with nothing in between, or when it
   was sent there. As soon as the drone comes near, one that is still missing has a sign with a question mark, one that is found its number
   in gold. From high above all numbers can be seen. */

import { fountain } from "../faces.js";
import { found, write } from "../keep.js";
import { axesOf, lens } from "../picture/camera.js";
import { hangAll, overFountains } from "../signs.js";
import { free, sight } from "./drone.js";

const CLOSE = 35, WHILE = 0.5, MIDDLE = 0.8;    // metres, seconds, the part of the picture that counts
const ASK = 120, LEAVE = 70;                    // metres: the sign shows from here; from here on the plate closes by itself
const HIGH = 120;                               // metres over the river: up here it is a map, and eight and nine have one sign
const STEM = 9;                                 // pixels of the picture
const HEAD = 6.5;                               // metres: a number hangs over the head of the figure, not in front of it
const JET = { high: 20, long: 10 };             // metres, from where a sign with its stem is over the top of a high jet; seconds they are up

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
  const { fountains } = show.town, at = fountains.map(({ x, y, z }) => [x, y, z]);
  const plate = layer.querySelector("[data-find]"), part = (name) => plate.querySelector(`[data-find-${name}]`), voice = layer.querySelector("[data-say]"), count = layer.querySelector("[data-fountains-found]");
  const signs = fountains.map((_, i) => {
    const el = document.createElement("span");
    el.className = "sign";
    el.hidden = true;
    el.append(document.createElement("b"), document.createElement("i"));
    document.querySelector(".signs").append(el);
    return { no: i + 1, at: null, stem: STEM, under: true, el, box: null };
  });
  const things = document.querySelectorAll("#flight .plate, #flight .btn, #flight [data-pad], .hud [data-dial]"); // what the signs keep clear of
  let told = 0, seen = 0;                       // the fountain on the plate, and the last one there
  let jumped = -99;                             // when the jets rose, in the picture's own seconds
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
      }
      const name = document.querySelector(`[data-rule="${no}"] .rule__name`).textContent;
      voice.textContent = fresh ? words.flight.found.replace("{name}", name).replace("{n}", have.size) : name;
      ahead = 0;
      if (fresh && have.size === at.length) last();
      else tell(no);
    },

    /** After every picture: what is in front of the drone, and where the signs hang. */
    look(dt, view, looking) {
      const { picture, grid } = show, { eye } = view, { forward } = axesOf(view);
      const facing = (p) => forward.reduce((sum, v, i) => sum + v * (p[i] - eye[i]), 0) > 2; // project() answers for places behind it as well
      const open = missing(), near = open.filter((no) => far(no, eye) < ASK), map = eye[2] > HIGH, pair = map && !open.includes(8) && !open.includes(9);
      const up = picture.time - jumped, jump = up > 0 && up < JET.long; // while the picture stands still, no jet rises
      for (const sign of signs) {
        const { no, el } = sign, mine = !open.includes(no), text = !mine ? "?" : no === 8 && pair ? "8 · 9" : String(no);
        sign.at = overFountains(fountains.slice(no - 1, no === 8 && pair ? 9 : no), jump ? JET.high : HEAD);
        el.classList.toggle("sign--ours", mine);
        if (el.firstChild.textContent !== text) el.firstChild.textContent = text;
      }
      // the one on the plate has its name there, and nothing in front of it
      const shown = signs.filter(({ no }) => no !== told && !(no === 9 && pair) && facing(at[no - 1]) && (far(no, eye) < ASK || (map && !open.includes(no))));
      for (const sign of signs) if (!shown.includes(sign)) { sign.el.hidden = true; sign.box = null; }
      const cover = [...things].map((el) => el.getBoundingClientRect()).filter((r) => r.width).map((r) => [r.left, r.top, r.right, r.bottom]);
      hangAll(shown.sort((a, b) => far(a.no, eye) - far(b.no, eye)), { ...grid, project: picture.project, cover });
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

    /** The sign under the pointer, as a number, or 0. */
    under: (x, y) => signs.findIndex(({ box }) => box && x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]) + 1,

    close() {
      if (plate.contains(document.activeElement)) layer.focus();
      plate.hidden = true;
      voice.textContent = "";
      told = 0;
    },
    /** All eleven jets rise over the roofs: until they are down again, the numbers hang over their tops. */
    jump() { jumped = show.picture.time; },
    end() {
      hunt.close();
      ahead = 0;
      jumped = -99;
      for (const { el } of signs) el.hidden = true;
    },
    tally,
  };

  return hunt;
}

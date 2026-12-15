// #snow-coast: the section module. The print is js/legs/fuji.js and the skein that brings it in js/seams/skein.js;
// this file only handles the paperwork.
//
// Live: each slip is laid down (`.is-shown`) when its beat begins and lifted as soon as the page carries it away, so
// the skein (p 0–0.18) and the coast (p 0.9–1, where the ship turns for home) play with no paper over them. The
// windows are a pure function of the section's progress, with a little hysteresis so a spring settling on a boundary
// can't flicker a slip. The slips stay in the accessibility tree throughout (only their opacity changes).
// On phones, tablets and short screens the crew slip shows one of the six at a time, turning the page as the print
// goes by (`.is-now`, and the counter); elsewhere the class is set the same way and changes nothing.
import { clamp } from "./core.js";
import { journey } from "./journey.js";

// [from, to) in p for each slip: on just before its beat holds, off once it starts to leave
const WINDOWS = { line: [0.176, 0.462], crew: [0.556, 0.872] };
const HYST = 0.004;
// the crew's pages: six over the crew beat
const CREW = [0.56, 0.86];

export default function init(root, env) {
  if (env.mode !== "live") return;
  const slips = Object.entries(WINDOWS)
    .map(([k, [a, b]]) => ({ el: root.querySelector(`.snowcoast__beat--${k}`), a, b, on: false }))
    .filter((s) => s.el);
  const who = [...root.querySelectorAll(".snowcoast__who")];
  const now = root.querySelector(".snowcoast__now");
  let page = -1;

  const sync = () => {
    const p = journey.p("snow-coast");
    for (const s of slips) {
      const h = s.on ? HYST : 0;
      const on = p >= s.a - h && p < s.b + h;
      if (on !== s.on) { s.on = on; s.el.classList.toggle("is-shown", on); }
    }
    if (!who.length) return;
    const n = who.length;
    const i = clamp(Math.floor(((p - CREW[0]) / (CREW[1] - CREW[0])) * n), 0, n - 1);
    if (i !== page) {
      who[page]?.classList.remove("is-now");
      who[i].classList.add("is-now");
      if (now) now.textContent = String(i + 1).padStart(2, "0");
      page = i;
    }
  };
  sync();
  journey.onFrame(sync);
}

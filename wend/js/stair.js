// #stair: the section module. The painting is js/legs/arch.js and the way down js/seams/groundrush.js; this file
// only handles the copy.
//
// Live: each beat's copy is laid down (.is-shown) inside its own window of p and lifted when the page carries it
// away, so the groundrush and the end of the plateau play with nothing over them. The visitors' book shows one entry
// at a time (root[data-entry]), cross-fading in place; on a phone the rhyme takes the line's place (.is-rhyme). The
// windows are a pure function of the section's progress, with a little hysteresis so a spring settling on a boundary
// can't flicker. Everything stays in the accessibility tree (only opacity changes), and the keyboard reaching Hold a
// berth from anywhere brings the numbers to where they rest (and shows them while it is there). The copy's top edge
// (--st-top) sits under the painted name, measured from the same layout the Sky draws THE STAIR with (and the same
// lift under the header: js/stair-name.js), on load and resize only.
// Poster: the h2 is condensed to fit its column, like every display word.
import { fitWidth, on } from "./core.js";
import { journey } from "./journey.js";
import { nameLift } from "./stair-name.js";

const WINDOWS = { line: [0.255, 0.44], book: [0.445, 0.79], numbers: [0.79, 0.985] };
const ENTRIES = [0.53, 0.615, 0.7];      // where the 2nd, 3rd and 4th entries of the book take over
const RHYME = 0.355;                     // on a phone the rhyme takes the line's place here
const HYST = 0.004;

// the ink width of the widest line and the cap height, in em, in the face the Sky paints names in
function inkEm(lines, weight) {
  const g = document.createElement("canvas").getContext("2d");
  g.font = `${weight || 700} 100px "Archivo X"`;
  const w = Math.max(...lines.map((t) => { const m = g.measureText(t); return (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) / 100; }));
  return { w: w || 3.7, cap: g.measureText("H").actualBoundingBoxAscent / 100 || 0.7 };
}

export default function init(root, env) {
  if (env.mode !== "live") {
    const h2 = root.querySelector(".leg__name");
    if (h2) fitWidth(h2, { min: 75, max: 125 });
    return;
  }
  const beats = Object.entries(WINDOWS).map(([k, [a, b]]) => ({ el: root.querySelector(`.stair__beat--${k}`), a, b, on: false })).filter((x) => x.el);

  // the painted name's last baseline, plus a third of its size
  const measure = () => {
    const L = env.sky?.layout?.("arch"), T = L?.type;
    if (!T) return;
    const lines = T.lines?.length ? T.lines : [T.text || ""], v = T.view, src = v || T;
    const X = (u) => (v ? u * L.w : L.origin[0] + u * L.fw), Y = (t) => (v ? t * L.h : L.origin[1] + t * L.fh);
    const em = inkEm(lines, T.weight), size = (X(src.x1) - X(src.x0)) / em.w, base = Y(src.baseline);
    const bottom = base + nameLift(base - em.cap * size) + (T.leading ?? 1) * size * (lines.length - 1);
    root.style.setProperty("--st-top", `${Math.round(bottom + 0.36 * size)}px`);
  };

  let entry = 0, rhyme = false;
  const sync = () => {
    const p = journey.p("stair");
    for (const b of beats) {
      const h = b.on ? HYST : 0;
      const on = p >= b.a - h && p < b.b + h;
      if (on !== b.on) { b.on = on; b.el.classList.toggle("is-shown", on); }
    }
    // the entry for p, kept while p is within HYST of the boundary it would cross
    let e = 1;
    for (const x of ENTRIES) if (p >= x) e++;
    if (entry && e !== entry && ENTRIES.some((x) => Math.abs(p - x) < HYST)) e = entry;
    if (e !== entry) { entry = e; root.dataset.entry = e; }
    const r = p >= RHYME + (rhyme ? -HYST : HYST);
    if (r !== rhyme) { rhyme = r; root.classList.toggle("is-rhyme", r); }
  };

  // the keyboard reaches Hold a berth wherever the page is: bring the numbers to where they rest
  const nums = root.querySelector(".stair__beat--numbers");
  nums?.addEventListener("focusin", () => {
    const p = journey.p("stair");
    if (p < WINDOWS.numbers[0] || p >= WINDOWS.numbers[1]) journey.go("stair", 0.9, { smooth: true });
  });

  measure();
  document.fonts?.load('700 100px "Archivo X"', "THE STAIR").then(measure, () => {});
  on("resize", () => { requestAnimationFrame(measure); sync(); });
  sync();
  journey.onFrame(sync);
}

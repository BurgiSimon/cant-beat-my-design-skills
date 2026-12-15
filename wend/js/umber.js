// #umber: the section module. The painting and the lamp are js/legs/figure.js and the dusk js/seams/nightfall.js;
// this file only handles the paperwork.
//
// Each block of copy is laid down (`.is-shown`) only inside its own window of p, so the nightfall plays with nothing
// over it, and lifted as soon as its window closes or before any of the next sections' text (the fares, then the
// questions) would come within 12 px of it, so text never lies on text. The windows are a pure function of p, with a
// little hysteresis.
// - Landscape: the copy stands in the dark right third, just under the painted name (--um-top follows the type
//   plane's baseline, lifted as the leg lifts it), and a soft scrim sits under whichever block is down.
// - Phones and portrait screens: each block is a night slip resting at the screen's foot, under the figure's crop
//   (80-umber.css); the line, then the night on board, in the same place. A slip is its own ground: no scrim.
// The line opens at the section's arrival (p 0.30, where "#umber" lands), so the lockup is up as the lamp comes in.
// The blocks stay in the accessibility tree throughout (only their opacity changes).
// Poster: the h2 is condensed to fit its column, like every display word.
import { fitWidth, on } from "./core.js";
import { journey } from "./journey.js";
import { placed, onPlaced } from "./umber-name.js";

// [from, to) in p: the line from the end of the dark (its pane is already held there), the night on board after it
const WINDOWS = { line: [0.295, 0.6], night: [0.6, 0.95] };
const HYST = 0.004;
const GAP = 12;            // px between the copy and anything rising toward it
// what counts as the next sections' text (read, never touched)
const THEIRS = "h1, h2, h3, h4, p, li, dt, dd, table, details, figure, img, svg, .slip, .btn";

export default function init(root, env) {
  if (env.mode !== "live") {
    const h2 = root.querySelector(".leg__name");
    if (h2) fitWidth(h2, { min: 75, max: 125 });
    return;
  }
  const sky = env.sky;
  const blocks = Object.entries(WINDOWS)
    .map(([k, [a, b]]) => ({ k, a, b, el: root.querySelector(`.umber__beat--${k}`), copy: root.querySelector(`.umber__copy--${k}`), on: false, clear: Infinity, rect: null }))
    .filter((s) => s.el && s.copy);
  const portQ = matchMedia("(max-width: 699px), (max-aspect-ratio: 4/5)");
  let port = portQ.matches;

  // layout reads: only here (init, resize, the painted name placed)
  const measure = () => {
    port = portQ.matches;
    const me = journey.sec("umber");
    // landscape: the copy's top, a little under the painted name's baseline where the leg draws it (down out of the
    // header's way on short screens)
    if (!port && placed.v) root.style.setProperty("--um-top", `${Math.round(placed.y + 0.045 * innerHeight)}px`);
    // where each block stands while its pane holds (sticky under the header): its offset in the pane plus the
    // header (on portrait screens that puts it at the screen's foot)
    for (const s of blocks) {
      s.rect = null;
      const inner = s.el.querySelector(".beat__in");
      if (!inner) continue;
      let y = 0;
      for (let n = s.copy; n && n !== inner; n = n.offsetParent) y += n.offsetTop;
      const top = parseFloat(getComputedStyle(inner).top) || 0, r = s.copy.getBoundingClientRect();
      s.rect = { x: r.left, y: top + y, w: r.width, h: s.copy.offsetHeight };
    }
    // the first of the next sections' lines that would reach a block, horizontally inside its column: from below, it
    // reaches the block's foot
    for (const s of blocks) s.clear = Infinity;
    if (!me) return;
    const reach = me.top + me.len + innerHeight;
    for (let sec = root.nextElementSibling; sec; sec = sec.nextElementSibling) {
      const secTop = sec.getBoundingClientRect().top + scrollY;
      if (secTop > reach) break;
      for (const el of sec.querySelectorAll(THEIRS)) {
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        // in a beat its pane is sticky: its rest place is its offset in the beat
        const beat = el.closest(".beat"), inner = el.closest(".beat__in");
        const y = beat && inner ? secTop + beat.offsetTop + r.top - inner.getBoundingClientRect().top : r.top + scrollY;
        for (const s of blocks) {
          if (!s.rect || r.right < s.rect.x - GAP || r.left > s.rect.x + s.rect.w + GAP) continue;
          s.clear = Math.min(s.clear, (y - (s.rect.y + s.rect.h + GAP) - me.top) / me.len);
        }
      }
    }
  };

  // DOM writes and stage calls only: every frame the journey moves
  let scrimKey = "";
  const sync = () => {
    const p = journey.p("umber");
    let shown = null;
    for (const s of blocks) {
      const h = s.on ? HYST : 0;
      const on = p >= s.a - h && p < Math.min(s.b, s.clear) + h;
      if (on !== s.on) { s.on = on; s.el.classList.toggle("is-shown", on); }
      if (on && !port && s.rect) shown = s;
    }
    // a soft scrim under the block that is down (landscape only: on portrait screens the slips are their own ground)
    const key = shown ? `${shown.k}|${shown.rect.x}|${shown.rect.y}|${shown.rect.w}|${shown.rect.h}` : "";
    if (key !== scrimKey && sky) {
      scrimKey = key;
      const r = shown?.rect;
      sky.scrim("umber-copy", r ? { x: r.x - 24, y: r.y - 24, w: r.w + 48, h: r.h + 48 } : null, 0.5);
    }
  };

  measure();
  on("resize", () => { measure(); scrimKey = "-"; sync(); });
  // the leg has placed (or re-placed) the painted name: the copy follows it (after the frame that placed it)
  onPlaced(() => setTimeout(() => { measure(); scrimKey = "-"; sync(); }));
  sync();
  journey.onFrame(sync);
}

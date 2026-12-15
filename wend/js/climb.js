// Wend — #climb: the whiteout page. The Sky does the climbing (js/seams/white.js); this module keeps the paper in
// step with it, as pure functions of the section's damped p (so scrolling back plays it all backwards):
//   p 0.13  → 0.19   the page condenses out of the cloud (its opacity), and the name unfolds (.is-white)
//   p 0.168 → 0.284  the ink elevation draws itself: each [data-draw] line is one dash (pathLength 1) slid along it,
//                    each [data-show] mark (windows, arrowheads, labels, callouts, the facts) appears at its p
//   p 0.285 → 0.69   the finished page holds (0.4 of the section: longer than a PageDown); on short panes, where it
//                    runs on below the screen, it holds from 0.44, after rising by the overrun over 0.22–0.44
//   p 0.69  → 0.715  the page goes back into the cloud, and is gone when its beat lets go (0.715), so it never moves
//                    while it fades; then the cloud takes on ink
// Layout reads happen only here at init and on "resize": the height the drawing is left (--climb-rest), its scale
// (--px), where its tail ends (--plan-r) and so how wide the heading may be (--head-w), and how far the page
// must rise where it is taller than its pane. In the poster book (and without JS) the markup already rests complete;
// only the name is fitted.
import { on, span, ease, altWeight } from "./core.js";
import { journey } from "./journey.js";

const VB_W = 138;                        // the elevation's viewBox width, in metres
const TAIL = 131 / VB_W;                 // where the tail (x 131 m) falls across the sheet
const CONDENSE = [0.13, 0.19];           // the page comes out of the white (whole as the cream closes over it)…
const DISSOLVE = [0.69, 0.715];          // …and goes back into it (the beat's data-to is 0.715)
const WHITE = { on: [0.15, 0.8], off: [0.09, 0.86] };   // the name unfolds inside [on], folds again outside [off]
const SHOW = 0.008;                      // how long (in p) a mark takes to appear
const RISE = [0.22, 0.44];               // short panes: the page rises by its overrun (the heading held till then)

// "a b" → [a, b]
const range = (s) => s.split(/\s+/).map(Number);

// The name fills its measure (core.fitWidth's job, done here because the beat's 1 s font-stretch transition would be
// caught mid-way by a measurement): solved at the heaviest weight it shows (as it condenses, low in the climb), with
// transitions off for the measuring. Writes --fit-stretch, which the unfolding animates to.
function fitName(el, weight) {
  const measure = el.clientWidth;
  if (!measure) return;
  const r = document.createRange();
  r.selectNodeContents(el);
  const { transition, fontStretch, fontWeight } = el.style;
  el.style.transition = "none";
  el.style.fontWeight = String(weight);
  const at = (s) => { el.style.fontStretch = `${s}%`; return r.getBoundingClientRect().width; };
  let lo = 62, hi = 125, s = 125;
  if (at(125) > measure) {
    if (at(62) > measure) s = 62;
    else { for (let i = 0; i < 9; i++) { s = (lo + hi) / 2; if (at(s) > measure) hi = s; else lo = s; } s = lo; }
  }
  Object.assign(el.style, { fontStretch, fontWeight });
  el.style.setProperty("--fit-stretch", `${Math.floor(s * 10) / 10}%`);
  void el.offsetWidth;   // settle the restored styles before the transition comes back
  el.style.transition = transition;
}

// Live: the pane is one screen (on short panes the page runs on below it). The drawing gets the height its rows leave
// (--climb-rest is everything else); then its scale in viewBox units per CSS pixel, so live strokes stay 1.5 px
// (1 px) wide at any size; then where its tail ends, so the facts and the heading end there too. A new width can
// move the drawing across its container query (callouts on it or listed under it) or rewrap the facts, which changes
// the rest: so up to 3 passes. Returns how far the page runs on below the pane (0 where it fits).
function measurer(root) {
  const page = root.querySelector(".climb__page");
  const svg = root.querySelector(".climb__svg");
  const sheet = root.querySelector(".climb__sheet");
  const plan = root.querySelector(".climb__plan");
  const head = root.querySelector(".climb__head");
  const rows = [head, plan, root.querySelector(".climb__facts")];
  if (!page || !svg || !sheet || !rows.every(Boolean)) return null;
  const px = (v) => `${Math.round(v)}px`;
  return () => {
    // always from where a fresh load starts (the defaults): a narrow drawing left over from a smaller pane would keep
    // the facts narrow and tall, and so the drawing narrow (another fixed point), after the pane grows back
    root.style.removeProperty("--climb-rest");
    root.style.removeProperty("--plan-r");
    let last = "";
    for (let i = 0; i < 3; i++) {
      const cs = getComputedStyle(page);
      const rest = rows.reduce((h, el) => h + el.offsetHeight, 0) - sheet.offsetHeight
        + 2 * (parseFloat(cs.rowGap) || 0) + (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      const v = px(Math.ceil(rest));
      if (v !== last) root.style.setProperty("--climb-rest", v);
      const w = svg.getBoundingClientRect().width;
      if (w > 0) {
        root.style.setProperty("--px", (VB_W / w).toFixed(4));
        const left = plan.getBoundingClientRect().left, tail = w * TAIL;
        root.style.setProperty("--plan-r", px(tail));
        // the heading's right edge on the tail (where the media queries give it its own place, from 1000 px)
        if (innerWidth >= 1000) root.style.setProperty("--head-w", px(left + tail - head.getBoundingClientRect().left));
        else root.style.removeProperty("--head-w");
      }
      if (v === last) break;
      last = v;
    }
    return Math.max(0, page.offsetHeight - (page.parentElement?.clientHeight || 1e9));
  };
}

export default function init(root, env) {
  const name = root.querySelector(".climb__name");
  const live = env.mode === "live";
  // live, the name is first seen as the page condenses: at that altitude's weight (no thinner than 450 under 64 px);
  // in the poster book at its own
  const weight = () => live
    ? Math.max(innerWidth < 1067 ? 450 : 100, altWeight(journey.altAt("climb", CONDENSE[0])))
    : parseFloat(getComputedStyle(name).fontWeight) || 550;
  const measure = live ? measurer(root) : null;
  let rise = 0, last = NaN, resync = null;
  const layout = () => {
    rise = measure?.() || 0;
    last = NaN;
    if (name) fitName(name, weight());
    resync?.();
  };
  layout();
  document.fonts?.ready.then(layout);
  on("resize", layout);
  if (!live || !measure) return;

  const page = root.querySelector(".climb__page");
  const svg = root.querySelector(".climb__svg");
  // each line's dash moves in steps of about 2 CSS px of its length (n steps), each mark's opacity in 1/50s: so a
  // slow settle writes only when something visibly moves. Plain numbers (-1: not written yet), indexed loops.
  const draws = [...svg.querySelectorAll("[data-draw]")].map((el) => ({ el, r: range(el.dataset.draw), n: 1, v: -1 }));
  const shows = [...root.querySelectorAll("[data-show]")].map((el) => ({ el, a: +el.dataset.show, v: -1 }));
  // outside [lo, hi] every line and mark is at rest: the loops run once on the way out, then wait
  const lo = Math.min(...draws.map((d) => d.r[0]), ...shows.map((s) => s.a));
  const hi = Math.max(...draws.map((d) => d.r[1]), ...shows.map((s) => s.a + SHOW));
  const steps = () => {
    const u = parseFloat(root.style.getPropertyValue("--px")) || 0.2;
    for (const d of draws) d.n = Math.min(1000, Math.max(20, Math.round((d.el.getTotalLength?.() || 0) / u / 2)));
  };
  steps();
  on("resize", steps);
  let white = false, k = -1, zone = -1, y = 0;

  const sync = () => {
    const p = journey.p("climb");
    if (p === last) return;
    last = p;

    // the page's presence: condensed out of the cloud, dissolved back into it
    const c = ease.buoy(span(p, ...CONDENSE)) * (1 - ease.trim(span(p, ...DISSOLVE)));
    const kk = Math.round(c * 200) / 200;
    if (kk !== k) { k = kk; page.style.opacity = kk === 1 ? "" : String(kk); }

    // a page taller than its pane rises by the overrun in a second beat, between holds (eased: no jolt at either end)
    const yy = rise && Math.round(rise * ease.trim(span(p, ...RISE)));
    if (yy !== y) { y = yy; page.style.translate = yy ? `0 ${-yy}px` : ""; }

    // the name unfolds as the page condenses (a one-shot, 1 s, in CSS), with hysteresis so it never flickers
    const w = white ? p > WHITE.off[0] && p < WHITE.off[1] : p >= WHITE.on[0] && p <= WHITE.on[1];
    if (w !== white) { white = w; page.classList.toggle("is-white", w); }

    // the lines draw themselves (buoyant: each settles onto its end), the marks appear
    const z = p < lo ? 0 : p > hi ? 2 : 1;
    if (z !== 1 && z === zone) return;
    zone = z;
    for (let i = 0; i < draws.length; i++) {
      const d = draws[i], v = Math.round((1 - ease.buoy(span(p, d.r[0], d.r[1]))) * d.n) / d.n;
      if (v !== d.v) { d.v = v; d.el.style.strokeDashoffset = v; }
    }
    for (let i = 0; i < shows.length; i++) {
      const s = shows[i], v = Math.round(span(p, s.a, s.a + SHOW) * 50) / 50;
      if (v !== s.v) { s.v = v; s.el.style.opacity = v === 1 ? "" : v; }
    }
  };
  resync = sync;
  sync();
  journey.onFrame(sync);
}

// #fares: Fares, please. The section module. The figure is js/legs/figure.js in its `fares` state (UMBER's): the rest
// dimmed 50%, and on landscape screens stepped 12% of the frame to the left and grown 1.08 about his feet, so his open
// hand points into the column the paperwork runs down. He turns that way as the Umber ends; from this section's p 0
// he holds still (he goes back to his place over its last 0.6 screens, for the gangway).
//
// The opening (live, landscape) is one held screen (.fares__open is 150vh; its pane is sticky):
//   d < 0            the block arrives with the h2 folded away
//   d ≥ 0            on (state `gag`): the h2 unfolds just beyond his hand, then the guide line draws out of the palm
//                    to the F and the aside rises (a short timed sequence in the CSS, once per arrival)
//   → leave          held; over leave − 0.16 → − 0.02 screens the line is taken back, by scroll, before the pane is
//                    carried away (state `leave`), and drawn again on the way back up
// The placement is measured (on resize only): the first column of the day grid clear of his fingertips, with room for
// a leader, takes the h2's left edge, and the paperwork below shares it (--fc) unless that would make it too narrow;
// the h2 is fitted to the room it has; and it is set at the height that makes the line from his palm to the F a
// shallow leader (16°), not a slash.
// d is the section's offset under the top of the screen: the spring's for what is drawn (the line follows the painted
// palm), Lenis's for what the DOM is doing (on/off, and taking the line back before the pane moves). Every write is
// a pure function of those, made only when it changes.
//
// The booking (every mode with JS) is js/fares-book.js; the pass is js/fares-pass.js.
import { on, span, ease, clamp } from "./core.js";
import * as core from "./core.js";
import { journey } from "./journey.js";
import { frame as loop } from "./frame.js";
import { booking } from "./fares-book.js";
// the figure leg's `fares` pose (UMBER's, the one js/legs/figure.js draws), so the h2 can be set beside where the palm
// comes to rest before he has got there. When the leg has drawn him at rest, his real palm wins (see `correct`).
import { FARES_POSE as POSE } from "./umber-pose.js";

const RUN = 90;           // px: the leader's least run, palm to F
const ASIDE = [16, 20];   // px: the aside's least and usual size (it shrinks so neither sentence breaks, down to 16)
const TILT = 16;          // degrees: the leader's rise toward the F
const SHEET = 380;        // px: the paperwork's least width (narrower, and it steps left, over his fingertips)
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 400 }) : setTimeout(fn, 60));
const headerPx = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header")) || 64;

export default function init(root, env) {
  booking(root, env);
  // the poster book has no opening (the HTML already rests in its final state), but its states are measured too, so
  // ?at=fares:book lands on the office in that layout as well
  if (env.mode === "live" && env.sky) opening(root, env.sky);
  states(root, env);
}

function opening(root, sky) {
  const open = root.querySelector(".fares__open");
  const gag = root.querySelector(".fares__gag");
  const title = root.querySelector(".fares__title");
  const words = [...root.querySelectorAll(".fares__word")];
  const guide = root.querySelector(".fares__guide");
  const aside = root.querySelector(".fares__aside");
  const form = root.querySelector(".fares__grid");
  const sheet = root.querySelector(".fares__fares");
  const wide = matchMedia("(min-width: 700px) and (min-aspect-ratio: 4/5)");
  const data = sky.data("figure"), A = data?.anchors;
  if (!open || !gag || !form || !aside || !A) return;
  const box1 = data.planes.find((q) => q.z === 1).box;

  let G = null;             // the layout: everything onFrame needs, measured here and on resize only
  let fix = null;           // the palm as the leg really drew it at rest (when it differs from where the pose puts it)
  let checked = false;      // whether the drawn palm has been compared with the posed one since the last measure
  const last = { on: null, near: false, line: "", len: "" };

  // where the palm comes to rest in the `fares` state, in viewport px (the figure plane's rest, then the pose); with
  // `bare`, where it is before he steps (what sky.project reports until the leg has drawn him)
  function restingPalm(bare = false) {
    const L = sky.layout("figure");
    const r = L.rest(1), fx = r.w / box1[2], fy = r.h / box1[3];
    const at = (u, v) => [r.x + (u - box1[0]) * fx, r.y + (v - box1[1]) * fy];
    const stepped = !bare && !L.portrait && innerWidth >= 700;
    const [px, py] = at(...A.palm), [rx] = at(...A.reach);
    if (!stepped) return { x: px, y: py, reach: rx };
    const [ox, oy] = at(...POSE.pivot), T = POSE.dx * fx, s = POSE.s;
    return { x: ox + T + s * (px - ox), y: oy + s * (py - oy), reach: ox + T + s * (rx - ox) };
  }

  // the day grid's column starts and its right edge, in viewport px (the edge no further than the screen's margin,
  // measured on the document's own width: a phone's emulated layout viewport can be wider than the screen)
  function columns() {
    const cs = getComputedStyle(form), r = form.getBoundingClientRect(), gap = parseFloat(cs.columnGap) || 0;
    const starts = [];
    let x = r.left + (parseFloat(cs.paddingLeft) || 0);
    for (const w of cs.gridTemplateColumns.split(" ").map(parseFloat)) { starts.push(x); x += w + gap; }
    const edge = document.documentElement.clientWidth - (parseFloat(cs.paddingRight) || 0);
    return { starts, gap, right: Math.min(x - gap, edge) };
  }

  // the aside's size: its usual 20 px, or as much smaller (to 16) as keeps its longer sentence whole in `room` px;
  // narrower still, a sentence wraps inside itself (each is an inline-block: the break falls between them first)
  function fitAside(room) {
    aside.style.removeProperty("--aside-fs");
    const range = document.createRange();
    const widest = Math.max(...[...aside.children].map((s) => { range.selectNodeContents(s); return range.getBoundingClientRect().width; }));
    const avail = room - (parseFloat(getComputedStyle(aside).paddingLeft) || 0) - 1;
    const fs = widest > avail ? Math.max(ASIDE[0], Math.floor((ASIDE[1] * avail) / widest)) : ASIDE[1];
    if (fs < ASIDE[1]) aside.style.setProperty("--aside-fs", `${fs}px`);
  }

  // the widest the words may be set (font-stretch, 62–125%) and still fit `room` px; left applied for measuring
  function fit(room) {
    const range = document.createRange();
    const width = (s) => {
      title.style.fontStretch = `${s}%`;
      return Math.max(...words.map((w) => { range.selectNodeContents(w); return range.getBoundingClientRect().width; }));
    };
    if (width(125) <= room) return 125;
    let lo = 62, hi = 125;
    for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (width(m) > room) hi = m; else lo = m; }
    width(Math.floor(lo));
    return Math.floor(lo);
  }

  function measure() {
    G = null; checked = false;
    if (!wide.matches) {
      gag.style.translate = gag.style.maxWidth = ""; form.style.removeProperty("--fc"); title.style.removeProperty("--fit-stretch");
      aside.style.removeProperty("--aside-fs");
      return;
    }
    const vh = journey.vh || innerHeight, hdr = headerPx(), Hh = vh - hdr;
    const palm = fix || restingPalm();
    // the h2's column: the first clear of his fingertips whose text edge leaves room for a leader; the paperwork
    // shares it, unless that leaves the slips narrower than SHEET
    const { starts, gap, right } = columns();
    const inset = parseFloat(getComputedStyle(sheet).paddingLeft) || 24;
    title.style.transition = "none";     // measure the words at a stretch now, not at a transition's first frame
    let ct = starts.findIndex((c) => c >= palm.reach + gap && c + inset - palm.x >= RUN);
    if (ct < 0) ct = starts.length - 1;
    let cp = ct;
    while (cp > 0 && right - starts[cp] < SHEET) cp--;
    form.style.setProperty("--fc", String(cp + 1));
    // the h2, fitted between its edge and the grid's, and measured at that width: the F's ink and its baseline. The
    // block is held to that room too (the aside wraps, between its sentences first), so nothing passes the margin.
    const x = starts[ct] + inset, room = Math.max(0, right - x);
    gag.style.maxWidth = "none";
    fitAside(room);
    gag.style.maxWidth = `${room.toFixed(1)}px`;
    const s = fit(room);
    title.style.setProperty("--fit-stretch", `${s}%`);
    const size = parseFloat(getComputedStyle(title).fontSize) || 80;
    const first = words[0], g = gag.getBoundingClientRect();
    const range = document.createRange();
    range.setStart(first.firstChild, 0); range.setEnd(first.firstChild, 1);
    const f = range.getBoundingClientRect();
    const mark = document.createElement("span");
    mark.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
    first.prepend(mark);
    const base = mark.getBoundingClientRect().top;
    mark.remove();
    title.style.fontStretch = "";
    getComputedStyle(title).fontStretch;  // settle the style before transitions are back, so nothing animates
    title.style.transition = "";
    const fx = f.left - g.left + 0.05 * size;        // the F's stem, from the block's left
    const fy = base - g.top - 0.34 * size;           // halfway up its cap height, from the block's top
    // the leader: from the palm to just short of the F, rising TILT degrees; the block is set where that puts the F,
    // as far as the screen allows (then the line is a little steeper rather than the words cut)
    const end = x + fx - 0.12 * size;
    const want = palm.y - Math.tan((TILT * Math.PI) / 180) * Math.max(0, end - palm.x) - fy;
    const y = clamp(want - hdr, 0.05 * Hh, Hh - g.height - 0.05 * Hh);
    gag.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    // where the pane comes to rest (the block's top under the header) and where it is let go (its foot at the
    // bottom of the screen), as offsets of the section's top under the top of the screen
    const o = open.getBoundingClientRect().top - root.getBoundingClientRect().top;
    G = { vh, hdr, arrive: o - hdr, leave: o + open.offsetHeight - vh, F: { x: end, y: hdr + y + fy } };
    last.line = last.len = "";
  }

  // once the leg has drawn him at rest, take his real palm if the pose put it out by more than a pixel or two
  // (sky.project reports the bare rest until the leg has drawn him: that is not news). Runs when idle, never in a frame,
  // and only while the ship is still at rest in this section (else it asks again next time it is)
  function correct() {
    if (fix || !G) return;
    const st = journey.state, sec = journey.sec("fares");
    if (!st.settled || !sec || st.y < sec.top) { checked = false; return; }
    const q = sky.project("figure", 1, A.palm[0], A.palm[1]);
    if (!q) return;
    const near = (a) => Math.abs(q.x - a.x) <= 2 && Math.abs(q.y - a.y) <= 2;
    if (near(restingPalm()) || near(restingPalm(true))) return;
    const r = sky.project("figure", 1, A.reach[0], A.reach[1]);
    fix = { x: q.x, y: q.y, reach: r ? r.x : q.x };
    measure();
    frame(journey.state);
  }

  function frame(st) {
    const sec = journey.sec("fares");
    if (!sec) return;
    const vh = G?.vh || journey.vh || innerHeight;
    const d = st.y - sec.top;                                 // the spring: what the Sky is drawing
    const dr = (core.lenis ? core.lenis.scroll : st.y) - sec.top;   // the page: where the DOM is
    const arrive = G ? G.arrive : -0.07 * vh;
    const on = last.on ? dr > arrive - 0.1 * vh : dr > arrive - 0.02 * vh;
    if (on !== last.on) { last.on = on; open.classList.toggle("is-on", on); }
    last.near = !!G && dr > arrive - vh && dr < G.leave + vh;
    if (!G) return;
    // (only once the spring is in this section: before it, at the Umber's end, he is still stepping into the pose,
    // and a palm read there would set the words a column off for good)
    if (!checked && st.settled && d >= 0 && d < G.leave) { checked = true; idle(correct); }
    // the line (its drawing out of the palm on arrival is the CSS's): taken back before the pane is carried off,
    // hidden while the block is still coming up (it is only on that close to rest on the way back up)
    const k = on ? ease.trim(span(dr, arrive - 0.06 * vh, arrive)) * (1 - ease.trim(span(dr, G.leave - 0.16 * vh, G.leave - 0.02 * vh))) : 0;
    // how far the pane is from its rest (below it while the block arrives, above it once carried off): the F moves
    // with it, and the line, drawn inside the pane, is placed in the pane's own terms
    const off = Math.max(0, arrive - dr) - Math.max(0, dr - G.leave);
    let line = "scaleX(0)", len = last.len;
    if (k > 0.002) {
      const q = sky.project("figure", 1, A.palm[0], A.palm[1]);
      if (q) {
        const dx = G.F.x - q.x, dy = G.F.y + off - q.y;
        len = `${Math.hypot(dx, dy).toFixed(1)}px`;
        line = `translate(${q.x.toFixed(1)}px, ${(q.y - G.hdr - off).toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(4)}rad) scaleX(${k.toFixed(3)})`;
      }
    }
    if (len !== last.len) { last.len = len; guide.style.setProperty("--glen", len); }
    if (line !== last.line) { last.line = line; guide.style.transform = line; }
  }

  measure();
  // (the journey's layouts, fonts.ready's included, all come here)
  on("resize", () => { fix = null; measure(); frame(journey.state); });
  wide.addEventListener?.("change", () => { measure(); frame(journey.state); });
  frame(journey.state);
  journey.onFrame(frame);
  // the stage can draw him later than the journey last moved (his planes arriving): follow its frames too, but only
  // while the opening is near the screen
  loop.add(() => { if (last.near) frame(journey.state); return false; }, 30);
}

// The section is auto-length, so its states (fractions of its height) move with the viewport and the content. Name
// them by what is on screen, measured from the DOM: `gag` (p 0: the opening, which holds), `leave` (the pane is
// carried off), `table`, `book` (the date and the berth), `plan` (B deck) and `pass` (the counter, with the tray below
// its slot). Live, the journey runs this after every layout and re-measure, and holds main.js's ?at landing on them.
function states(root, env) {
  const sec = journey.sec("fares");
  if (!sec) return;
  const open = root.querySelector(".fares__open");
  const top = (sel) => root.querySelector(sel)?.offsetTop || 0;
  const wide = matchMedia("(min-width: 700px) and (min-aspect-ratio: 4/5)");
  const poster = env.mode !== "live";
  const measure = (s) => {
    const vh = journey.vh || innerHeight, hdr = headerPx();
    // the scroll p spans: the section's length, live; in the poster book, what journey.yFor spreads p over
    const len = poster ? Math.max(1, s.el.offsetHeight - 0.42 * innerHeight) : s.len || 1;
    const p = (d) => clamp(d / len, 0, 0.999);
    return {
      gag: 0,
      leave: p(!poster && wide.matches ? open.offsetTop + open.offsetHeight - vh : open.offsetHeight - 0.5 * vh),
      table: p(top(".fares__fares") - hdr - 0.06 * vh),
      book: p(top(".fares__office") - hdr - 0.04 * vh),
      plan: p(top(".fares__deck") - hdr - 0.1 * vh),
      pass: p(top(".fares__counter") - hdr - 0.04 * vh),
    };
  };
  journey.measure("fares", measure);
  if (!poster) return;
  // the poster book: the journey neither re-measures there nor holds a landing, so measure on its layouts, and land
  // a ?at=fares:… again once measured (main.js landed it on the starting values) and once the fonts are in (unless
  // the reader has moved by then)
  on("resize", () => Object.assign(sec.states, measure(sec)));
  const q = new URLSearchParams(location.search).get("at")?.replace(/^#/, "");
  if (!q || !/^fares:([a-z]+|\d*\.?\d+)$/.test(q)) return;
  journey.land(q);
  const y0 = scrollY;
  document.fonts?.ready.then(() => { if (Math.abs(scrollY - y0) < 2) { Object.assign(sec.states, measure(sec)); journey.land(q); } });
}

// Wend — #rome: the paperwork laid over the obscura and the afternoon ashore.
//
// The Sky draws the dark room, the table and the painting (js/legs/rome.js, js/seams/obscura.js). This module keeps
// the DOM in step with it. On load and resize it measures and lays out:
//   - the room: side by side (the caption under the table, the notes in the columns after it; on a short screen the
//     table narrows until the notes fit) or stacked on portrait screens (the caption above, the notes below); the
//     slab's rectangle goes to CSS as the same numbers the Sky draws it at;
//   - the programme: the full list pinned at the right where it fits (tightened, then widened), else compact (a row of
//     the four times and the current line in full) pinned at the right, or docked at the bottom on portrait screens.
// Every frame the journey moves it writes only what changed:
//   - the phases: .is-table (the caption and notes rise once the table holds), .is-afternoon (the programme slip
//     rises as we step out). Outside its phase the programme stays in the document and the Tab order (focusing it
//     glides the ship to its stop) but takes no clicks;
//   - --room-a, the paperwork fading before the picture grows under it, and --out, the slip withdrawn at the end;
//   - the programme's current line: a real punched hole through the slip, aria-current on its button.
// Each programme line becomes a button that glides the ship to its stop. In the poster book none of this runs: the
// HTML already rests in its final state, a plain list.
import { on, holes } from "./core.js";
import { journey } from "./journey.js";
import { table, grid, header, portrait, STOPS, stopAt, room, paperwork, slipOut } from "./rome-room.js";

// the afternoon's phase: the programme slip in place (it rises at 0.43 and is withdrawn by 0.975)
const afternoon = (p) => p >= 0.43 && p < 0.975;

export default function init(root, env) {
  if (env.mode !== "live" || !env.sky) return;
  const sky = env.sky;
  const notes = root.querySelector(".rome__notes");
  const pane = root.querySelector(".rome__afternoon .beat__in");
  const prog = root.querySelector(".rome__prog"), dockEl = root.querySelector(".rome__dock");
  const items = [...root.querySelectorAll(".rome__stop")];
  const lines = items.map((li) => li.querySelector(".rome__line"));

  // the lines become buttons (the poster book keeps a plain list)
  const buttons = items.map((li, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "rome__go";
    b.append(...li.childNodes);
    li.append(b);
    b.addEventListener("click", () => journey.go("rome", STOPS[i].p, { smooth: true, duration: 1.4 }));
    return b;
  });
  const punch = holes(prog, { open: false });
  // the slip changes height as its current line changes (compact, docked): keep the hole on its printed place
  new ResizeObserver(() => punch.layout()).observe(prog);

  // ── layout reads: load, fonts and resize only ──
  const px = (k, v) => root.style.setProperty(k, `${v.toFixed(1)}px`);
  const name = root.querySelector(".rome__name");
  const place = (w, h) => {
    const T = table(w, h), S = T.slab, g = grid(w);
    px("--tb-x", S.x); px("--tb-y", S.y); px("--tb-w", S.w); px("--tb-h", S.h);
    let nx = g.after(S.x + S.w + (g.cols === 4 ? 24 : g.gutter));
    if (root.dataset.room === "side") {
      // under the table, beside the caption (at its full width, as it stands once the table holds)
      name.style.cssText = "transition: none; font-stretch: 125%";
      nx = g.after(S.x + name.offsetWidth + g.gutter);
      name.style.cssText = "";
    }
    px("--notes-x", nx); px("--notes-w", g.right - nx);
    root.dataset.cols = g.right - nx >= 520 ? 2 : 1;
    return T;
  };
  const measure = () => {
    const w = document.documentElement.clientWidth, h = innerHeight;
    const stack = portrait(w, h);
    root.dataset.room = stack ? "stack" : h < 520 ? "short" : "side";
    room.fit = null;
    let T = place(w, h);
    if (!stack) {
      // the notes must fit on the screen (under the table, or beside it on a short screen): narrow the table until
      // they do (the pane is stuck under the header: the notes' bottom on the screen is the header plus their place)
      const g = grid(w), step = 0.04 * (g.right - g.left), least = (h < 360 ? 0.24 : h < 520 ? 0.3 : 0.4) * (g.right - g.left);
      const over = () => header(w) + notes.offsetTop + notes.offsetHeight > h - 12;
      for (let n = 0; n < 12 && over() && T.slab.w - step >= least; n++) {
        room.fit = { w, h, sw: T.slab.w - step };
        T = place(w, h);
      }
    }
    // the programme: the full list where it fits beside the painting (0; tightened 1; widened 2), else compact
    // compact and docked, the slip keeps one height whichever line is showing: the tallest line's
    const tallest = () => root.style.setProperty("--rome-lines", `${Math.ceil(Math.max(...lines.map((l) => l.offsetHeight)))}px`);
    let mode = stack ? "dock" : "list";
    root.dataset.prog = mode;
    root.dataset.fit = 0;
    if (stack) tallest();
    else {
      const space = h - header(w) - 12;
      const fits = () => parseFloat(getComputedStyle(dockEl).paddingTop) + prog.offsetHeight <= space;
      let k = 0;
      while (!fits() && k < 2) root.dataset.fit = ++k;
      if (!fits()) {
        // compact: then the fare note cut to its link (1), then wider (2 … 4)
        mode = "compact"; root.dataset.prog = mode; root.dataset.fit = k = 0; tallest();
        while (!fits() && k < 4) { root.dataset.fit = ++k; tallest(); }
      }
    }
    // where the slip sits, for the painting to make room for it, and how far it goes to leave the screen
    const left = dockEl.offsetLeft + prog.offsetLeft, top = h - prog.offsetHeight;
    room.dock.top = mode === "dock" ? top : 0;
    room.dock.left = mode === "compact" ? left : 0;
    px("--slide-x", mode === "dock" ? 0 : w - left + 8);
    px("--slide-y", mode === "dock" ? prog.offsetHeight + 8 : 0);
    punch.layout();
    sky.wake(200);
    want.room = want.out = -1;   // write again on the next frame
  };

  // ── DOM writes, every frame the journey moves (only what changed) ──
  const want = { table: null, afternoon: null, room: -1, out: -1, stop: -2 };
  const flag = (k, on) => { if (want[k] !== on) { want[k] = on; root.classList.toggle(`is-${k}`, on); } };
  const level = (k, v, n) => { v = Math.round(v * n) / n; if (want[k] !== v) { want[k] = v; root.style.setProperty(`--${k}${k === "room" ? "-a" : ""}`, v); } };
  const sync = () => {
    const p = journey.p("rome");
    flag("table", p >= 0.205 && p < 0.36);
    flag("afternoon", afternoon(p));
    level("room", paperwork(p), 100);
    level("out", slipOut(p), 400);
    const i = stopAt(p);
    if (i !== want.stop) {
      if (want.stop >= 0) { punch.open(want.stop, false, false); items[want.stop].classList.remove("is-now"); buttons[want.stop].removeAttribute("aria-current"); }
      if (i >= 0) { punch.open(i, true); items[i].classList.add("is-now"); buttons[i].setAttribute("aria-current", "step"); }
      want.stop = i;
    }
  };

  // The programme is real content wherever the page is (a screen reader reads it, Tab reaches it); outside the
  // afternoon its slip is only hidden and takes no clicks (40-rome.css). When the keyboard reaches it from elsewhere,
  // the ship glides to the stop the focused line names (the fare link: the nearer end of the afternoon).
  pane.addEventListener("focusin", (e) => {
    const p = journey.p("rome");
    if (afternoon(p)) return;
    const i = buttons.findIndex((b) => b.contains(e.target));
    journey.go("rome", STOPS[i >= 0 ? i : p < 0.43 ? 0 : STOPS.length - 1].p, { smooth: true, duration: 1.4 });
  });

  measure();
  on("resize", measure);
  document.fonts?.ready.then(measure);
  journey.onFrame(sync);
  sync();
}

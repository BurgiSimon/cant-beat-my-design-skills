// The cursor: a 6 px square exactly at the pointer, and a crop-corner reticle that eases after it the way a framing
// finder does. Over a painting the reticle opens to frame the plane under it and a small tag names it ("Plane 3 ·
// Hillside", from d.pick and SCENES); over anything that can be pressed it closes round a 32 px square;
// [data-cursor="Word"] says what a press does; [data-cursor="door"] turns it into the arch's opening.
// Fine pointers only and never under calm (ui.js decides), nor in forced colours, where the system's own pointer, in
// the visitor's own colours, is the one to keep. The loop sleeps when the reticle has caught up and there is nothing
// more to say (off the paintings, or resting on one long enough for its hint to be given). What it reads of the page
// (the canvases' rects, and what is under the pointer, asked again only when the page may have changed under it) it
// reads at the pick rate (15/s), just after a frame has been drawn: never in the frame, behind its own writes.
import { $, html, loop, damp, pointer, stages, on } from "./core.js";
import { SCENES } from "./scenes.js";

const INTERACTIVE =
  'a[href], button:not([disabled]), [role="button"], [role="tab"], [role="switch"], [role="slider"], [role="radio"], [role="checkbox"], [role="option"], [role="menuitem"], label, select, summary, input[type="range"], input[type="checkbox"], input[type="radio"], input[type="button"], input[type="submit"]';
// where you type, the system's text cursor is the honest one: ours steps aside
const TYPING =
  'input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]), textarea, [contenteditable=""], [contenteditable="true"]';
const PICK = 1 / 15; // s between picks
const HINT_AFTER = 1.4; // s of stillness over a stage that parts before "Hold to part" is offered
const EDGE = 260; // px from the right edge at which the tag moves to the left of the reticle

export function cursor() {
  const el = $(".cursor");
  if (!el) return;
  const dot = $(".cursor__dot", el);
  const ret = $(".cursor__reticle", el);
  const tag = $(".cursor__tag", el);
  const text = $(".cursor__text", el);
  // (forced colours can be turned on and off while the page is open: the system's pointer comes back at once)
  const forced = matchMedia("(forced-colors: active)");
  const own = () => html.classList.toggle("has-cursor", !forced.matches);
  own();
  forced.addEventListener?.("change", own);

  const st = {
    x: pointer.x,
    y: pointer.y,
    rx: pointer.x,
    ry: pointer.y,
    target: null,
    mode: "idle", // idle | plane | link | word | door
    word: "",
    stage: null, // the registered stage under the pointer (plane mode)
    plane: "",
    next: 0, // when the next pick may run (s)
    stale: false, // the page may have changed under the pointer since it was last asked what is there
    still: 0, // s the pointer has rested
    left: false,
    seen: false,
  };
  let parted = false;
  try {
    parted = !!localStorage.getItem("loggia:parted");
  } catch {}

  const show = (v) => el.classList.toggle("is-hidden", !v);
  show(false);

  // what is under the pointer decides the reticle: the nearest of a word, a control, or a painting
  const resolve = (target) => {
    st.target = target;
    if (!target?.closest) return setMode("idle");
    if (target.closest(TYPING)) {
      el.classList.add("is-typing");
      return setMode("idle");
    }
    el.classList.remove("is-typing");
    const c = target.closest("[data-cursor]");
    const i = target.closest(INTERACTIVE);
    if (c && (!i || i.contains(c))) {
      const w = c.dataset.cursor.trim();
      if (w === "door") return setMode("door");
      st.word = w;
      return setMode("word");
    }
    if (i) return setMode("link");
    // a painting: the tick finds which stage (if any) and names the plane
    setMode(st.mode === "plane" ? "plane" : "idle");
    st.next = 0;
    wake();
  };

  const setMode = (m) => {
    st.mode = m;
    el.dataset.mode = m;
    if (m === "word") write(st.word);
    else if (m === "plane") write(st.plane, hint());
    else write("");
    wake();
  };

  let shown = "";
  const write = (main, sub = "") => {
    const key = `${main}|${sub}`;
    if (key === shown) return;
    shown = key;
    el.classList.toggle("has-text", !!main);
    if (!main) return;
    text.textContent = main;
    if (sub) {
      const s = document.createElement("span");
      s.className = "cursor__sub";
      s.textContent = sub;
      text.append(s);
    }
  };
  const hint = () => (st.stage?.hold && !parted && st.still > HINT_AFTER ? "Hold to part" : "");

  // what is under the pointer, to be looked at again at the next pick: the page can move under a resting pointer (a
  // scroll, a glide to a room), a dialog can open over it, a painting can be hung or taken down under it
  const relook = () => {
    if (!st.seen) return;
    st.stale = true;
    wake();
  };
  // a dialog coming down over the page or lifting off it (the Plan's blind) changes what is under the pointer all the
  // while it moves: until it has (or for 2 s at most, should its end never be heard), every pick looks again
  let moving = 0; // until when (ms)
  const dialogAnim = (e) => e.target instanceof HTMLDialogElement;

  // the painting under the pointer: one of the registered stages, and the pointer on the painting itself (the canvas,
  // or something of its stage's own that lets a press through to it). A title or a lede hung over a painting takes the
  // press, so it is not the painting: nothing is named there, and nothing offers to part. Nor is a painting the
  // entrance has walked you through: past its door the screen is the lit room beyond (html.is-through).
  const stageAt = () => {
    const t = st.target;
    if (!t) return null;
    for (const s of stages) {
      if (!s.label || !s.canvas.isConnected) continue;
      const box = s.canvas.closest(".stage") ?? s.canvas.parentElement;
      if (t !== s.canvas && !box?.contains(t)) continue;
      if (html.classList.contains("is-through") && s.canvas.closest("#entrance")) continue;
      const r = s.canvas.getBoundingClientRect();
      if (st.x >= r.left && st.x <= r.right && st.y >= r.top && st.y <= r.bottom) return s;
    }
    return null;
  };

  // a pick: run as a task queued from the frame, so it comes just after the frame has been drawn, when the page's
  // styles and layout are fresh and asking where things are costs a lookup, not a recalculation
  let queued = false;
  const pick = () => {
    queued = false;
    // a name is only as good as the last look: what was under the pointer when it last moved may since have been
    // covered (the Plan opened over the painting) or carried off (a room scrolled up under a resting pointer). Where
    // the page may have changed, ask it again; a control or a word that has come under the pointer takes the reticle.
    if (st.seen && (st.stale || moving > performance.now() || !st.target?.isConnected)) {
      st.stale = false;
      const under = document.elementFromPoint(st.x, st.y);
      if (under !== st.target) resolve(under);
    }
    if (st.mode === "idle" || st.mode === "plane") name();
  };

  const name = () => {
    const s = stageAt();
    st.stage = s;
    let label = "";
    if (s) {
      let hit = null;
      try {
        hit = s.d.pick(st.x, st.y);
      } catch {}
      const L = hit && SCENES[hit.scene]?.layers[hit.z];
      if (hit?.label) label = hit.label;
      else if (L) label = `Plane ${hit.z} · ${L.label}`;
    }
    st.plane = label;
    if (st.mode === "idle" || st.mode === "plane") {
      st.mode = label ? "plane" : "idle";
      el.dataset.mode = st.mode;
      write(label, label ? hint() : "");
    }
  };

  let stop = null;
  const tick = (t, dt) => {
    // the reticle trails a little, like a finder catching up; the square is the pointer itself
    st.rx = damp(st.rx, st.x, 16, dt);
    st.ry = damp(st.ry, st.y, 16, dt);
    dot.style.translate = `${st.x}px ${st.y}px`;
    ret.style.translate = tag.style.translate = `${st.rx.toFixed(2)}px ${st.ry.toFixed(2)}px`;
    st.still = (performance.now() - pointer.t) / 1000; // the clock, not the frames: a slow frame is still time
    const onPaint = st.mode === "idle" || st.mode === "plane";
    const looking = st.stale || moving > performance.now();
    // (with no painting hung at all a pick still runs: it is what takes the last plane's name away)
    if ((onPaint || looking) && t >= st.next && !queued) {
      st.next = t + PICK;
      queued = true;
      setTimeout(pick, 0);
    }
    // keep the tag on the screen: past the right edge it hangs to the left of the reticle
    if (st.rx > innerWidth - EDGE !== st.left) {
      st.left = !st.left;
      el.classList.toggle("is-left", st.left);
    }
    // asleep once the reticle has caught up, unless it is on a painting and may still have something to say: a pointer
    // resting there past the hint has heard all of it (a move, a scroll or a new stage wakes it). Not with a look still
    // owed to the page, nor a pick on its way.
    const settled = Math.abs(st.rx - st.x) < 0.05 && Math.abs(st.ry - st.y) < 0.05;
    const said = !(onPaint && st.stage) || st.still > HINT_AFTER + 0.4;
    if (settled && said && !looking && !queued && !el.classList.contains("is-holding")) {
      stop();
      stop = null;
    }
  };
  const wake = () => {
    if (!stop) stop = loop(tick);
  };

  addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType === "touch") return show(false);
      st.x = e.clientX;
      st.y = e.clientY;
      if (!st.seen) {
        // the first move: start where the pointer is, not from the middle of the screen
        st.seen = true;
        st.rx = st.x;
        st.ry = st.y;
      }
      st.stale = false; // a move is a fresh look: its target is what is under the pointer now
      if (e.target !== st.target) resolve(e.target);
      show(true);
      wake();
    },
    { passive: true },
  );
  addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") return show(false);
    el.classList.add("is-down");
  });
  addEventListener("pointerup", () => el.classList.remove("is-down"));
  // leaving the window: the cursor goes with the pointer
  document.addEventListener("mouseout", (e) => !e.relatedTarget && show(false));
  addEventListener("blur", () => show(false));

  // the page can move under a resting pointer (a scroll, a glide to a room): look again at what is under it (at the
  // pick rate however fast the scroll comes)
  addEventListener("scroll", relook, { passive: true });
  // a [data-cursor] word that changes under a resting pointer ("Rub" → "Rubbed") is read again at once; a dialog that
  // opens or closes over it (the Plan, by its key) changes what is under it altogether
  new MutationObserver((records) => {
    if (!st.seen) return;
    if (records.some((r) => r.attributeName === "open") || !st.target?.isConnected) relook();
    else resolve(st.target);
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-cursor", "disabled", "open"] });
  // ...and while a dialog's sheet comes down (the Plan unrolls like a blind) or lifts, every pick looks again, and once
  // more when it has: what is under the pointer is then its own
  document.addEventListener(
    "animationstart",
    (e) => {
      if (!dialogAnim(e) || !st.seen) return;
      moving = performance.now() + 2000;
      wake();
    },
    true,
  );
  const landed = (e) => {
    if (!dialogAnim(e)) return;
    moving = 0;
    relook();
  };
  document.addEventListener("animationend", landed, true);
  document.addEventListener("animationcancel", landed, true);

  // a painting hung (or taken down) under a resting pointer: look again, at once
  on("stages", () => {
    if (!st.seen) return;
    st.next = 0;
    relook();
  });

  // hold to part (ui-stages.js): the corners close in while the press counts, and spring open when the planes part
  on("hold", ({ state }) => {
    el.dataset.hold = state || "";
    el.classList.toggle("is-holding", !!state);
    if (state === "part" && !parted) {
      parted = true;
      write(st.plane);
    }
    wake();
  });
}

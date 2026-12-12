// Room I — Noon (the valley), guide 102, cue Air. Far things are paler and bluer because there is more air in the
// way; this room hands you the air.
//   the painting   live and big. The pointer is the wind: its speed over the painting raises gusts in the pines and
//                  the branch, which part round it (the engine's light follows the pointer); the camera slides with
//                  it (parallax), and drifts a little as you walk past (the scroll).
//   the Air gauge  0 to 80 km of air, 24 as painted (a detent there, and a mark). A hook in the plane shader takes the
//                  painted haze off or lays more on, plane by plane, by its distance (noon-air.js). Callouts pinned to
//                  the planes (d.project) say how far each thing is.
//   fly the branch the front plane goes up out of the frame on its lines (a weighted haul, a swing as it lands back)
//                  and leaves a chalk outline where it hung (noon-chalk.js), hung at its own depth: repoussoir.
//   phones         the painting edge to edge at 4:3, from its left edge: the branch's side of the picture, so flying
//                  it out still changes the picture. The engine frames a canvas wider than the stage (the painting's
//                  own shape), and the stage shows its left part.
//   calm           no loop: one frame now, and one again on every change (the gauge and the branch both work).
//   no WebGL2      the planes as paper sheets (paper.js), the air as a CSS veil and filter.
//   no scripts     the still, the callouts where they belong on it, the gauge at 24 km, every word.
import { $, $$, calm, touch, clamp, damp, smooth, pointer, tilt, onScreen, loopWhileVisible, addStage, glLife, lenis, ScrollTrigger } from "./core.js";
import { Diorama, supported } from "./diorama.js";
import { Paper } from "./paper.js";
import { SCENES } from "./scenes.js";
import { HOOK, PAINTED, MOST, airOf, reading, note as noteFor, paperAir } from "./noon-air.js";
import { chalkLater } from "./noon-chalk.js";

const ID = "valley";
const SCENE = SCENES[ID];
const BRANCH = SCENE.layers.length - 1;
const OVER = 1.04; // the painting is drawn this much larger than its stage, so the parallax never shows an edge
const FLOWN = -1.3; // the branch flown out: frame heights up (its foot clears the top of the frame)
const HAUL = 1.9; // s, the whole way out (or back)
const DETENT = 1; // km either side of "as painted" where a dragged dial settles onto it
const CHALK_IN = 0.3; // s: a chalk line that arrives late is drawn in, not dropped in
const FLY_NOTES = {
  out: "The branch is up in the flies; a chalk line marks where it hung. With nothing dark in front, the valley comes nearer.",
  back: "The branch is back on its mark, and the valley drops away behind it again.",
};

export default function init(root) {
  const stage = $("[data-noon-stage]", root);
  if (!stage) return;
  const still = $(".stage__still", stage);
  const marks = $("[data-noon-callouts]", stage);
  const callouts = $$("[data-noon-callout]", stage).map((el) => ({
    el,
    z: +el.dataset.z,
    at: el.dataset.at.split("|").map((p) => p.trim().split(/\s+/).map(Number)), // anchors in frame uv, first choice first
    uv: null,
    shown: "",
  }));
  const input = $("[data-noon-air]", root);
  const km = $("[data-noon-km]", root);
  const says = $("[data-noon-says]", root);
  const note = $("[data-noon-note]", root);
  const painted = $("[data-noon-painted]", root);
  const fly = $("[data-noon-fly]", root);
  const flyWord = $("[data-noon-fly-word]", root);

  const state = {
    km: PAINTED,
    air: 1, // the dial as the painting shows it (eases after the gauge)
    flown: false,
    haul: null, // { from, to, t0, dur } the branch on its lines
    y: 0, // the branch's height (frame heights, up is negative)
    landed: -1, // when it last came to rest on its mark (s, the loop's clock), for the swing
    left: -1, // when it last left its mark
    written: { y: 0, roll: 0 }, // what this room last added to the branch's pose (the shell may add its own)
    chalk: 0, // the outline's presence
    wind: 0,
    over: false, // a pointer (or a finger) is over the painting
    look: [0, 0], // the pointer's place over the painting, -1..1
  };
  const U = { uAir: 1, uRise: 0 }; // the hook's uniforms, read by the engine every frame

  let d = null; // the Diorama, while the room is near
  let paper = null; // no WebGL2: the planes as sheets of paper
  const live = { building: null, stop: null, off: null, insert: null };
  // the chalk outline: drawn once for the page (from whichever tier of the branch is at hand), kept across rebuilds
  const chalk = { canvas: null, asked: false, born: 0 };

  // ── the gauge ──
  input.disabled = false;
  fly.hidden = false;
  let dragging = false;
  input.addEventListener("pointerdown", () => (dragging = true));
  addEventListener("pointerup", () => (dragging = false));
  addEventListener("pointercancel", () => (dragging = false));
  input.addEventListener("input", () => {
    let v = Math.round(+input.value);
    // a detent at "as painted": the dial drops into it as the hand passes, as a good instrument's does
    if (dragging && v !== PAINTED && Math.abs(v - PAINTED) <= DETENT) v = PAINTED;
    setAir(v);
  });
  painted.addEventListener("click", () => setAir(PAINTED));

  // the line under the gauge changes with it; every line it can say is laid in the same place, unseen, so the box is
  // always as tall as the longest of them and nothing under it moves when it changes
  const ghosts = document.createDocumentFragment();
  for (const text of new Set([0, 12, PAINTED, 48, MOST].map(noteFor).concat(FLY_NOTES.out, FLY_NOTES.back))) {
    const g = document.createElement("p");
    g.className = "noon__note noon__note--ghost";
    g.setAttribute("aria-hidden", "true");
    g.textContent = text;
    ghosts.append(g);
  }
  note.parentElement.append(ghosts);

  let noteTimer = 0;
  function setAir(v) {
    v = clamp(Math.round(v), 0, MOST);
    const was = state.km;
    state.km = v;
    if (+input.value !== v) input.value = String(v);
    input.style.setProperty("--fill", `${((v / MOST) * 100).toFixed(2)}%`);
    input.setAttribute("aria-valuetext", `${v} km of air, ${reading(v)}`);
    km.textContent = `${v} km`;
    says.textContent = reading(v);
    root.classList.toggle("is-painted", v === PAINTED);
    // the mark answers only when there is somewhere to go back from (it is no tab stop while the dial is on it)
    if (v === PAINTED && document.activeElement === painted) input.focus({ preventScroll: true });
    painted.disabled = v === PAINTED;
    if (v === PAINTED && was !== PAINTED && dragging) navigator.vibrate?.(4); // the detent, felt
    // the wall's line follows where the dial stands, once the hand has paused (a screen reader hears it once)
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => say(noteFor(state.km)), dragging ? 420 : 120);
    if (calm || !d) settle();
  }
  function say(text) {
    if (note.textContent !== text) note.textContent = text;
  }

  // ── fly the branch ──
  fly.addEventListener("click", () => setFlown(!state.flown));
  // the chalk is drawn only once somebody looks like flying it (it takes a moment's work, done in quiet slices)
  for (const type of ["pointerenter", "pointerdown", "focus"]) fly.addEventListener(type, wantChalk, { passive: true });
  function setFlown(out) {
    state.flown = out;
    flyWord.textContent = out ? "Hang it back" : "Fly out the branch";
    fly.classList.toggle("is-flown", out);
    root.classList.toggle("is-flown", out);
    clearTimeout(noteTimer);
    say(out ? FLY_NOTES.out : FLY_NOTES.back);
    if (out) wantChalk();
    const to = out ? FLOWN : 0;
    if (calm || !d || paper) {
      state.haul = null;
      state.y = to;
      state.chalk = out ? 1 : 0;
      return settle();
    }
    const now = performance.now() / 1000;
    // from wherever it is on its lines: a haul turned back halfway takes half as long
    const dist = Math.abs(to - state.y) / Math.abs(FLOWN);
    state.haul = { from: state.y, to, t0: now, dur: Math.max(0.5, HAUL * Math.sqrt(dist)) };
    if (out) state.left = now;
  }
  // where the branch is on its lines at time t (s): the haul is slow to start (the weight), quick in the middle,
  // and eases onto its trim; back on its mark it swings once or twice on its lines and settles
  function hang(t, dt) {
    const H = state.haul;
    if (H) {
      const p = clamp((t - H.t0) / H.dur);
      const e = H.to < H.from ? inOutCubic(p) : inOutQuart(p);
      state.y = H.from + (H.to - H.from) * e;
      if (p >= 1) {
        state.haul = null;
        state.y = H.to;
        if (H.to === 0) state.landed = t;
      }
    }
    let roll = 0;
    let bump = 0;
    if (state.landed >= 0) {
      const tau = t - state.landed;
      roll = 0.011 * Math.exp(-tau * 4.2) * Math.sin(tau * 9.5);
      bump = -0.0045 * Math.exp(-tau * 6) * Math.sin(tau * 15);
      if (tau > 2) state.landed = -1;
    } else if (state.left >= 0) {
      // taking the weight: the flat sways a little as it leaves the deck
      const tau = t - state.left;
      roll = -0.005 * Math.exp(-tau * 3) * Math.sin(tau * 7);
      if (tau > 2) state.left = -1;
    }
    // the outline is drawn as the branch leaves (behind it, so only its gaps show it), and rubbed out over ~0.4 s
    // once it is back on its mark
    const out = Math.abs(state.y);
    state.chalk = state.flown || out > 0.02 ? Math.max(state.chalk, smooth(clamp(out / 0.03))) : Math.max(0, state.chalk - dt * 2.5);
    return { y: state.y + bump, roll };
  }
  // the pose, written as a difference from what this room wrote last, so the shell's own nudges to the plane (its
  // registration flicker after a hold) add to it rather than being written over
  function pose({ y, roll }, t) {
    if (!d) return;
    const P = d.pose(BRANCH);
    if (!P) return;
    P.y += y - state.written.y;
    P.roll += roll - state.written.roll;
    P.pivot = [0.5, 0]; // hung from its batten, at the top
    state.written.y = y;
    state.written.roll = roll;
    U.uRise = Math.max(0, -state.y); // how far its foot has been cut out (noon-air.js)
    // the chalk plane is hung only while there is chalk to see: at rest the branch covers it, and it costs a draw
    const a = live.insert ? state.chalk * (calm ? 1 : clamp((t - chalk.born) / CHALK_IN)) : 0;
    d.insert = a > 0.001 ? live.insert : null;
    if (d.insert) d.insert.alpha = a;
  }

  function wantChalk() {
    if (chalk.asked) return;
    const tier = paper ? "s" : d?.tier;
    if (!tier) return; // asked again once the room is built
    chalk.asked = true;
    const img = new Image();
    img.decoding = "async";
    img.src = `assets/scenes/${ID}-z${BRANCH}-${tier}.webp`; // already in the cache: the engine (or paper) loaded it
    img
      .decode()
      .then(() => chalkLater(img, { width: tier === "l" ? 1024 : 800, open: { left: true, bottom: true } }).promise)
      .then((canvas) => {
        chalk.canvas = canvas;
        chalk.born = performance.now() / 1000;
        hangChalk();
      })
      .catch((err) => {
        chalk.asked = false;
        console.warn("[loggia] noon: no chalk line", err);
      });
  }
  function hangChalk() {
    if (!chalk.canvas) return;
    if (paper) return paperChalk();
    if (!d) return; // hung when the room is next built
    // in the gap just in front of the pines, at the branch's own depth (at: 1 of the gap after plane 2), so it hangs
    // exactly where the branch hung and the branch, when it comes back, covers it
    live.insert = { canvas: chalk.canvas, box: [...SCENE.layers[BRANCH].box], after: BRANCH - 1, at: 1, shadow: 0, offset: [0, 0], air: 0, alpha: 0, dirty: true };
    if (calm && state.flown) settle(); // no loop to show it: the branch may already be up
  }

  // ── the hand: the pointer over the painting is the wind (and parts the foliage round it); a finger too ──
  let release = 0;
  stage.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && (state.over = true));
  stage.addEventListener("pointerleave", (e) => e.pointerType !== "touch" && (state.over = false));
  stage.addEventListener("pointermove", (e) => {
    const r = stage.getBoundingClientRect();
    state.look[0] = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
    state.look[1] = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
    if (e.pointerType === "touch") {
      state.over = true;
      clearTimeout(release);
    }
  });
  stage.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch") return;
    state.over = true;
    clearTimeout(release);
  });
  const letGo = (e) => {
    if (e.pointerType !== "touch") return;
    clearTimeout(release);
    release = setTimeout(() => (state.over = false), 1400); // the gust passes; the trees settle
  };
  stage.addEventListener("pointerup", letGo);
  stage.addEventListener("pointercancel", letGo);

  // ── where the stage hangs in the page (document px) and the screen's height: measured whenever the page is laid out
  // anew (the stage resized, the pins above it refreshed, the page's length changed), never in a frame, where the
  // other loops have already written their styles and a read would make the browser lay the page out again on the
  // spot; and the scroll, as of its last event (Lenis tells it in the frame it moves the page) ──
  const at = { top: 0, h: 1, vh: innerHeight, y: scrollY };
  function measure() {
    const r = stage.getBoundingClientRect();
    at.y = scrollY;
    at.top = r.top + at.y;
    at.h = r.height || 1;
    at.vh = innerHeight;
  }
  addEventListener("scroll", () => (at.y = scrollY), { passive: true });
  lenis?.on("scroll", (l) => (at.y = l.scroll));
  ScrollTrigger?.addEventListener("refresh", measure);
  addEventListener("resize", measure);
  if (window.ResizeObserver) new ResizeObserver(measure).observe(document.body);
  measure();

  // ── a frame ──
  function frame(t, dt) {
    if (!d) return;
    // the dial, eased: the air thickens and clears over a beat, never in steps
    state.air = damp(state.air, airOf(state.km), 9, dt);
    if (Math.abs(state.air - airOf(state.km)) < 0.0005) state.air = airOf(state.km);
    U.uAir = state.air;

    // the camera: the pointer over the painting, else the phone's tilt, else (on touch) a slow idle drift; and as
    // the room passes by, it drifts a little the other way, as a view through a window does when you walk past
    const pass = clamp((at.top - at.y + at.h / 2 - at.vh / 2) / at.vh, -1, 1);
    let lx = 0;
    let ly = 0;
    if (state.over) {
      lx = state.look[0] * 0.8;
      ly = state.look[1] * 0.55;
    } else if (tilt.on) {
      lx = tilt.x * 0.7;
      ly = tilt.y * 0.45;
    } else if (touch) {
      lx = 0.22 * Math.sin(t * 0.13) + 0.06 * Math.sin(t * 0.37 + 1.1);
      ly = 0.12 * Math.sin(t * 0.09 + 0.6);
    }
    d.set({ look: [lx, clamp(ly - pass * 0.4, -1, 1)] });

    // the wind: the pointer's speed over the painting raises a gust that dies away over a few seconds
    const fresh = performance.now() - pointer.t < 90;
    const speed = state.over && fresh ? Math.hypot(pointer.vx, pointer.vy) : 0; // px per ms
    state.wind = Math.max(state.wind - dt * 0.32, clamp((speed - 0.12) / 1.6));
    d.set({ wind: state.wind });
    // and the foliage parts round it (the engine's light is the pointer, for this scene)
    if (state.over) {
      const [u, v] = d.toFrame(pointer.x, pointer.y);
      d.set({ light: [u, v, 1] });
    } else d.set({ light: [d.view.light[0], d.view.light[1], 0] });

    pose(hang(t, dt), t);
    d.render(t, dt);
    showLive();
    pin();
  }
  // the canvas fades in over the still only once it has drawn the painting on a context that is really there
  function showLive() {
    if (!d || stage.classList.contains("is-live")) return;
    if (!d.lost && !d.gl.isContextLost() && d.loaded(ID)) stage.classList.add("is-live");
  }

  // calm (and every change while there is no loop): jump to the state and draw once
  let pending = 0;
  function settle() {
    if (paper) return paperFrame();
    if (!d || pending) return;
    pending = requestAnimationFrame(() => {
      pending = 0;
      if (!d) return;
      state.air = airOf(state.km);
      U.uAir = state.air;
      state.y = state.flown ? FLOWN : 0;
      state.chalk = state.flown ? 1 : 0;
      const t = performance.now() / 1000;
      pose({ y: state.y, roll: 0 }, t);
      d.set({ look: [0, 0], wind: 0, light: [0.5, 0.5, 0] }, true);
      d.render(t, 0);
      showLive();
      pin();
    });
  }

  // ── the callouts, pinned to their planes as they move: every place is found first (the engine measures its canvas
  // once, the stage's box is then had for nothing), and only then is any word moved, so the words' moves never make
  // the browser lay the page out again between two of them ──
  function pin() {
    if (!d) return;
    const ps = callouts.map((c) => c.uv && d.project(c.z, c.uv[0], c.uv[1]));
    const r = ps.some(Boolean) ? stage.getBoundingClientRect() : null;
    callouts.forEach((c, i) => {
      if (!c.uv) return;
      const p = ps[i];
      const css = p && !p.behind ? `${(p.x - r.left).toFixed(1)}px ${(p.y - r.top).toFixed(1)}px` : "-999px -999px";
      if (css !== c.shown) {
        c.el.style.translate = css;
        c.shown = css;
      }
    });
  }
  // which anchor each callout uses: the one the stylesheet places it at for this layout (its --u, --v: the same
  // place it has without scripts) if the stage shows it, else the first of its own the stage shows (a phone held
  // upright shows only the left of the painting). Each rests there (the engine moves it from there with the planes),
  // and then the words are kept clear of one another.
  function anchor() {
    const r = stage.getBoundingClientRect();
    const w = stageWindow();
    if (!w) return;
    const shows = ([u, v]) => u > w.u0 + 0.012 && u < w.u0 + w.wu - 0.012 && v > w.v0 + 0.012 && v < w.v0 + w.hv - 0.012;
    const at = ([u, v]) => [((u - w.u0) / w.wu) * r.width, ((v - w.v0) / w.hv) * r.height];
    marks.classList.add("is-projected");
    for (const c of callouts) {
      unlay(c);
      const cs = getComputedStyle(c.el);
      const own = [parseFloat(cs.getPropertyValue("--u")), parseFloat(cs.getPropertyValue("--v"))];
      const all = [own, ...c.at].filter((uv) => uv.every(Number.isFinite) && shows(uv));
      c.choices = all.filter((uv, i) => all.findIndex((o) => o[0] === uv[0] && o[1] === uv[1]) === i);
      if (!c.choices.length) c.choices = [c.at[0]];
      c.uv = c.choices[0];
      rest(c, at(c.uv));
    }
    lay(r, at);
  }
  function rest(c, [x, y]) {
    c.shown = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    c.el.style.translate = c.shown;
  }

  // ── the words kept clear: each is measured where it rests, as the stylesheet sets it. A word may turn to the other
  // side of its pin, go to its other anchor, stand higher on its upright (the far ridge's), or say only its figure
  // (the branch's); of every way of hanging the four, the one where no word crosses another or its leader, covers a
  // pin or runs off the painting is taken, and of those the one that moves least from the stylesheet's own (so where
  // that is clear, nothing moves). Four words, a few ways each: a few hundred arrangements, tried once per resize. ──
  const CLEAR = 6; // px between two words
  const RISES = [0, 8, 16, 24, 32, 44, 56, 72]; // px, the far ridge's upright drawn taller
  function unlay(c) {
    c.el.classList.remove("is-to-left", "is-to-right", "is-terse");
    c.el.style.removeProperty("--rise");
  }
  function lay(r, at) {
    const W = r.width;
    const H = r.height;
    for (const c of callouts) {
      const tag = $(".noon__tag", c.el);
      const box = () => {
        const t = tag.getBoundingClientRect();
        const [x, y] = at(c.uv);
        return [t.left - r.left - x, t.top - r.top - y, t.right - r.left - x, t.bottom - r.top - y];
      };
      c.box = box(); // its word, from its pin
      const dir = getComputedStyle(c.el).flexDirection;
      c.side = dir === "row" ? "right" : dir === "row-reverse" ? "left" : "up";
      c.terse = 0; // the width of its word cut to its figure, if it says more than its figure
      const say = $(".noon__tag-say", c.el);
      if (say?.getClientRects().length) {
        c.el.classList.add("is-terse");
        const b = box();
        c.terse = b[2] - b[0];
        c.el.classList.remove("is-terse");
      }
      // every way it may hang, with what each costs in moving from the stylesheet's (a little to stand higher, more
      // to turn, more to change anchor, most to lose words)
      c.options = [];
      c.choices.forEach((uv, n) => {
        for (const turn of c.side === "up" ? [false] : [false, true])
          for (const cut of c.terse ? [false, true] : [false])
            for (const rise of c.side === "up" ? RISES : [0])
              c.options.push({ ...parts(c, { uv, turn, cut, rise }), uv, turn, cut, rise, moves: rise / 8 + (turn ? 3 : 0) + n * 5 + (cut ? 12 : 0) });
      });
    }
    const meet = (a, b, pad = 0) =>
      Math.max(0, Math.min(a[2], b[2]) + pad - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) + pad - Math.max(a[1], b[1]));
    const area = (a) => (a[2] - a[0]) * (a[3] - a[1]);
    const inside = [2, 2, W - 2, H - 2];
    const alone = (o) => (area(o.word) - meet(o.word, inside)) * 100; // off the painting
    const between = (o, q) => meet(o.word, q.word, CLEAR) + meet(o.word, q.lead) + meet(o.word, q.pin) + meet(q.word, o.lead) + meet(q.word, o.pin);
    let best = null;
    let least = Infinity;
    const pick = [];
    (function hang(i, crossed, moved) {
      if (crossed * 1000 + moved >= least) return;
      if (i === callouts.length) return void ([least, best] = [crossed * 1000 + moved, [...pick]]);
      for (const o of callouts[i].options) {
        let k = alone(o);
        for (let j = 0; j < i; j++) k += between(o, pick[j]);
        pick[i] = o;
        hang(i + 1, crossed + k, moved + o.moves);
      }
    })(0, 0, 0);
    callouts.forEach((c, i) => {
      const o = best[i];
      c.uv = o.uv;
      if (o.turn) c.el.classList.add(c.side === "left" ? "is-to-right" : "is-to-left");
      if (o.cut) c.el.classList.add("is-terse");
      if (o.rise) c.el.style.setProperty("--rise", `${o.rise}px`);
      rest(c, at(c.uv));
    });

    // where a callout's word, its leader and its pin would be, hung so (stage px)
    function parts(c, o) {
      let [l, t, rr, b] = c.box;
      if (o.cut) c.side === "left" ? (l = rr - c.terse) : (rr = l + c.terse);
      if (o.turn) [l, rr] = [-rr, -l];
      const [x, y] = at(o.uv);
      const word = [x + l, y + t - o.rise, x + rr, y + b - o.rise];
      const lead = c.side === "up" ? [x - 1, word[3], x + 1, y] : rr <= 0 ? [word[2], y - 1, x, y + 1] : [x, y - 1, word[0], y + 1];
      return { word, lead, pin: [x - 4, y - 4, x + 4, y + 4] };
    }
  }

  // the part of the painting the stage shows (frame uv): the engine (or the paper) frames its own box — the canvas,
  // which on phones is wider than the stage — and the stage shows the part of that box it holds
  function stageWindow() {
    const s = stage.getBoundingClientRect();
    const view = (paper ? paperHost : $(".stage__canvas", stage))?.getBoundingClientRect();
    if (!s.width || !s.height || !view?.width || !view.height) return null;
    const w = windowOf(view.width, view.height);
    return {
      u0: w.u0 + ((s.left - view.left) / view.width) * w.wu,
      v0: w.v0 + ((s.top - view.top) / view.height) * w.hv,
      wu: w.wu * (s.width / view.width),
      hv: w.hv * (s.height / view.height),
    };
  }
  // the still, framed exactly as the engine frames the painting, so the live canvas fades in over it without a shift
  function frameStill() {
    const w = stageWindow();
    if (!w) return;
    Object.assign(still.style, {
      inset: "auto",
      objectFit: "fill",
      maxWidth: "none",
      width: `${(100 / w.wu).toFixed(4)}%`,
      height: `${(100 / w.hv).toFixed(4)}%`,
      left: `${((-w.u0 / w.wu) * 100).toFixed(4)}%`,
      top: `${((-w.v0 / w.hv) * 100).toFixed(4)}%`,
    });
  }

  // ── the Diorama: made within ~1.5 screens, let go beyond ~2.5 (at most three contexts on the page) ──
  // A canvas whose context has been let go can never have another, so every build takes a canvas nobody has used,
  // and a walk away while the planes are still loading lets go of that canvas too (the late build then destroys a
  // canvas that is no longer on the page, not the one the next visit will draw on).
  function freshCanvas() {
    let canvas = $(".stage__canvas", stage);
    if (canvas.dataset.used) {
      const next = document.createElement("canvas");
      next.className = canvas.className;
      next.setAttribute("aria-hidden", "true");
      canvas.replaceWith(next);
      canvas = next;
    }
    return canvas;
  }
  async function build() {
    if (d || live.building || paper) return;
    if (!supported()) return toPaper();
    const token = (live.building = {});
    const canvas = freshCanvas();
    canvas.dataset.used = "1";
    let dd = null;
    try {
      dd = new Diorama(canvas, { base: "assets/scenes/", dpr: 1.5, overscan: OVER, fit: "cover", hook: HOOK, uniforms: U });
      if (dd.gl.isContextLost()) throw new Error("the context was lost before it was used");
      await dd.show(ID);
      if (live.building !== token) return void dd.destroy(); // walked away while it loaded
      d = dd;
      canvas.addEventListener("webglcontextlost", () => stage.classList.remove("is-live"));
      canvas.addEventListener("webglcontextrestored", () => (calm ? settle() : null));
      state.written = { y: 0, roll: 0 };
      state.y = state.flown ? FLOWN : 0;
      state.chalk = state.flown ? 1 : 0;
      state.haul = null;
      state.air = airOf(state.km);
      U.uAir = state.air;
      live.insert = null;
      hangChalk();
      if (state.flown) wantChalk();
      pose({ y: state.y, roll: 0 }, performance.now() / 1000);
      d.set({ look: [0, 0], light: [0.5, 0.5, 0] }, true);
      live.off = addStage(d, { hold: true });
      anchor();
      if (calm) settle();
      else {
        // one frame now, so it is already alive when it comes into view; then only while it is on screen
        frame(performance.now() / 1000, 0.016);
        live.stop = loopWhileVisible(stage, frame);
      }
    } catch (err) {
      if (live.building === token) {
        dd?.destroy();
        console.warn("[loggia] noon: the painting stays as a still", err);
        toPaper();
      }
    } finally {
      if (live.building === token) live.building = null;
    }
  }
  function teardown() {
    if (!d && !live.building) return;
    live.building = null; // a build still loading finds this and lets its Diorama go
    live.stop?.();
    live.off?.();
    live.stop = live.off = null;
    d?.destroy();
    d = null;
    live.insert = null;
    stage.classList.remove("is-live");
    freshCanvas(); // hang a canvas nobody has used now, so nothing dead stays on the wall
    anchor();
  }

  // ── no WebGL2: the planes as paper sheets; the air a veil and a filter; the branch slides up on CSS ──
  let paperHost = null;
  const sheets = { veil: null, chalk: null };
  function toPaper() {
    if (paper) return;
    paperHost = document.createElement("div");
    paperHost.className = "noon__paper noon__view";
    stage.querySelector(".stage__canvas").after(paperHost);
    try {
      paper = new Paper(paperHost, { tier: "s", overscan: OVER });
      paper.show(ID);
    } catch {
      paper = null;
      paperHost.remove();
      paperHost = null;
      return;
    }
    root.classList.add("noon--paper");
    sheets.veil = document.createElement("div");
    sheets.veil.className = "noon__veil";
    paper.sheets[BRANCH - 1].after(sheets.veil);
    stage.classList.add("is-live");
    if (state.flown) wantChalk();
    anchor();
    paperFrame();
    if (!calm) loopWhileVisible(stage, () => paper.set(state.over ? [state.look[0] * 0.8, state.look[1] * 0.55] : [0, 0]));
  }
  function paperChalk() {
    if (!paper || sheets.chalk || !chalk.canvas) return;
    const c = chalk.canvas;
    c.className = "noon__chalk";
    const [x, y, w, h] = SCENE.layers[BRANCH].box;
    Object.assign(c.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` });
    paper.sheets[BRANCH].before(c);
    sheets.chalk = c;
    c.getBoundingClientRect(); // laid out at nought, so it is drawn in rather than appearing
    paperFrame();
  }
  function paperFrame() {
    if (!paper) return;
    const a = paperAir(airOf(state.km));
    sheets.veil.style.opacity = a.veil.toFixed(3);
    for (let z = 0; z < BRANCH - 1; z++) paper.sheets[z].style.filter = a.filter;
    paper.sheets[BRANCH].style.translate = state.flown ? "0 -140%" : "0 0";
    if (sheets.chalk) sheets.chalk.style.opacity = state.flown ? "1" : "0";
  }

  glLife(root, build, teardown); // core: three live paintings at most
  // the callouts arrive once the painting is properly in view (they rest visible under calm and without scripts)
  if (!calm) {
    root.classList.add("is-waiting");
    const off = onScreen(stage, (seen) => {
      if (!seen) return;
      root.classList.remove("is-waiting");
      off();
    }, "0px 0px -35% 0px");
  }
  const refit = () => {
    measure();
    frameStill();
    anchor();
    d?.resize();
    if (calm) settle();
  };
  if (window.ResizeObserver) new ResizeObserver(refit).observe(stage);
  else refit();
  // the words are measured to keep them clear of one another: again once the type they are set in has arrived
  document.fonts?.ready.then(() => anchor());

  setAir(+input.value || PAINTED);
  say(noteFor(state.km));
}

// the part of the painting the engine shows in a box of this size (frame uv): fit cover, overscan, and slid toward
// the scene's focus where the box is narrower than the painting (the same arithmetic as Diorama's camera)
function windowOf(w, h) {
  const A = SCENE.frame[0] / SCENE.frame[1];
  const aspect = w / Math.max(1, h);
  const visH = (aspect > A ? A / aspect : 1) / OVER;
  const visW = visH * aspect;
  const mx = Math.max(0, (A - visW) / 2);
  const my = Math.max(0, (1 - visH) / 2);
  const cx = clamp((SCENE.focus[0] - 0.5) * A, -mx, mx);
  const cy = clamp(0.5 - SCENE.focus[1], -my, my);
  const wu = visW / A;
  return { u0: 0.5 + cx / A - wu / 2, v0: 0.5 - cy - visH / 2, wu, hv: visH };
}

const inOutCubic = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const inOutQuart = (p) => (p < 0.5 ? 8 * p * p * p * p : 1 - Math.pow(-2 * p + 2, 4) / 2);

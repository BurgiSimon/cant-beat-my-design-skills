// Room IV — The Reach (the figure), guide 105, cue Light. One painting in two planes, a wall and a figure, hung very
// large in the dark; the visitor holds the light.
//   hold the light   Window (the painted shaft, as it came: the engine's light off), Candle (the pointer; on touch a
//                    sideways drag or a tap; the arrow keys on the focused painting), From below (a fixed light under
//                    the chin). The engine relights his relief; reach-light.js throws his shadow onto the wall across
//                    the real gap between the planes. A candle nobody holds (no pointer over the painting, no key, no
//                    finger) for 6 s drifts on its own, as if someone else had taken it; the flame flickers, and his
//                    shadow, magnified, trembles more than he does.
//   the readout      where the light is (in coarse words, so it reads rather than jitters), how far the wall is, how
//                    large his shadow has become; a key or a tap that moves the candle is also said aloud (throttled).
//   dark adaptation  walking in, the page dims (emit "lights", to 0.8 over 4 s) and the painting's darks open as the
//                    pupils do; walking out, they close again in under a second (eyes adapt to light much faster).
//   breath           10 s with nothing moving and he breathes once, over 4 s, by less than a pixel; never again until
//                    you move. Whoever has the candle holds still while he does.
//   calm             Window, one frame; the radios and the candle still work, a frame per change.
//   no WebGL2        the still, with a CSS lamp for the candle.
import { $, $$, calm, fine, gsap, html, clamp, lerp, damp, smooth, rnd, emit, on, onScreen, loopWhileVisible, pointer, addStage, glLife } from "./core.js";
import { Diorama, supported } from "./diorama.js";
import { HOOK, GAP, HIM, cast } from "./reach-light.js";

const ID = "figure";
const ASPECT = 1344 / 756; // the painting's own
const PAINT_H = 756; // its height in pixels: the canvas never needs many more than the paint has
const DARK = 0.8; // how far the page dims in this room ("lights")
const HOME = [0.31, 0.41]; // where the candle is first held: left of him, on the painter's own side of the light
const IDLE = 6000; // ms unheld before the candle drifts
const STILL = 10000; // ms of nothing moving before he breathes
const SAY = 600; // ms between two things said aloud about the candle's place

// the three lights. depth: the flame's distance in front of his plane, in painting-heights
const LIGHTS = {
  window: {
    on: 0,
    depth: 1.6,
    note: "As painted: one light, high on the left, and it never moves.",
  },
  candle: {
    on: 1,
    depth: 1.6,
    note: fine
      ? "Carry the candle with the pointer. The shadow on the wall is his own, thrown back across the gap between the planes."
      : "Drag sideways across the painting to carry the candle, or tap to set it down. The shadow on the wall is his own, thrown back across the gap between the planes.",
  },
  below: {
    on: 1,
    depth: 0.9,
    at: [0.47, 0.45], // just under his jaw, a little in front of his chest
    note: "A light under the chin, as in every ghost story told with a torch. Same paint, a different man.",
  },
};

// where the candle is, in words: frame-uv bands measured off his silhouette (head 0.20–0.40 down, shoulders to 0.62;
// his body 0.36–0.60 across at the shoulder)
const ACROSS = { edges: [0.36, 0.6], short: ["left", "centre", "right"], said: ["on the left", "in front of him", "on the right"] };
const DOWN = { edges: [0.34, 0.66], short: ["High", "", "Low"] };
const SAID_DOWN = { edges: [0.2, 0.4, 0.62], said: ["above his head", "level with his head", "level with his shoulders", "low, below his shoulders"] };
const CHEST = [0.47, 0.5]; // what his shadow is reckoned from: the middle of him at the shoulders

export default function init(root) {
  const stage = $("[data-reach-stage]", root);
  if (!stage) return;
  const radios = $$('input[name="reach-light"]', root);
  const note = $("[data-reach-note]", root);
  const say = $("[data-reach-say]", root);
  const read = Object.fromEntries($$("[data-reach-read]", root).map((el) => [el.dataset.reachRead, el]));

  const state = {
    mode: calm ? "window" : "candle",
    held: [...HOME], // where a hand last held the candle (frame uv)
    at: [...HOME], // where the light is now (held, drifted or fixed)
    heldAt: performance.now(), // when a hand last held it
    over: false, // a mouse or pen over the painting: the candle is in someone's hand, so it never drifts
    drift: 0, // the unheld candle's own clock (s), and how fast it runs
    pace: 1,
    seed: 0,
    stir: 0, // the last key or tap (ms): moving the candle by hand counts as moving
    depth: LIGHTS.candle.depth, // the flame's depth, eased between lights
    eye: calm ? 1 : 0, // dark adaptation, 0..1
    shown: 0, // when the room last came into view (ms)
    breath: { t0: -1, armed: true, moved: 0 },
    bands: [null, null], // the readout's place, kept across a border (hysteresis)
  };
  // the hook's uniforms: arrays the engine reads every frame, so they are mutated in place
  const U = { uCast: [1, 0, 0.02, 1], uPool: [1, 1.52, 4.2, 9], uFlame: [0, 0, 1.6, 0], uEye: state.eye, uShut: 1, uHim: HIM };

  let d = null; // the Diorama, while the room is near
  let paper = false; // no WebGL2: the still and the CSS lamp
  const live = { building: null, stop: null, off: null };

  // ── the radios ──
  for (const r of radios) r.addEventListener("change", () => r.checked && setMode(r.value));
  function setMode(mode, { quiet = false } = {}) {
    if (!LIGHTS[mode]) return;
    const was = state.mode;
    state.mode = mode;
    for (const r of radios) r.checked = r.value === mode;
    if (mode === "candle" && was !== "candle") state.heldAt = performance.now();
    note.textContent = LIGHTS[mode].note;
    if (!quiet) speak(LIGHTS[mode].note);
    // the cursor says what a press does: where the candle isn't already in the hand, a press takes it up
    if (mode === "candle") delete stage.dataset.cursor;
    else stage.dataset.cursor = "Candle";
    if (!d) readout(cast(LIGHTS[mode].depth)); // the live painting keeps it up to date from here
    root.classList.toggle("is-lit", LIGHTS[mode].on > 0);
    if (calm || paper) settle();
  }

  // ── the hand: the pointer over the painting, a drag or tap on touch, the arrow keys ──
  function hold(x, y) {
    const [u, v] = toFrame(x, y);
    put([u, v]);
    if (state.mode !== "candle") setMode("candle");
    else if (calm || paper) settle();
  }
  function put([u, v]) {
    state.held = [clamp(u, 0.02, 0.98), clamp(v, 0.03, 0.97)];
    state.at = [...state.held];
    state.heldAt = performance.now();
  }
  // a screen point on the painting, in frame uv: the engine knows its own lens; the still is cropped the same way
  function toFrame(x, y) {
    if (d) return d.toFrame(x, y);
    const f = stillFrame();
    return [(x - f.x) / f.w, (y - f.y) / f.h];
  }
  // where the whole painting lies, in client px, behind the still's crop (object-fit: cover, at its object-position)
  function stillFrame() {
    const r = stage.getBoundingClientRect();
    const h = Math.max(r.height, r.width / ASPECT);
    const w = h * ASPECT;
    const px = parseFloat(getComputedStyle($(".stage__still", stage)).objectPosition) / 100;
    return { r, w, h, x: r.left + (r.width - w) * (Number.isFinite(px) ? px : 0.5), y: r.top + (r.height - h) / 2 };
  }

  let touchId = null;
  let touchMoved = false;
  stage.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && (state.over = true));
  stage.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "touch") return;
    state.over = false;
    state.heldAt = performance.now(); // the hand has just let go: the 6 s start now
  });
  stage.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") {
      if (e.pointerId !== touchId) return;
      touchMoved = true;
      state.stir = performance.now();
      hold(e.clientX, e.clientY);
    } else {
      state.over = true; // a pointer already resting there when the page loaded never "entered"
      if (state.mode === "candle") hold(e.clientX, e.clientY);
    }
  });
  stage.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") {
      touchId = e.pointerId;
      touchMoved = false;
    } else if (e.button === 0) hold(e.clientX, e.clientY); // a click picks up the candle from any light
  });
  stage.addEventListener("pointerup", (e) => {
    if (e.pointerId !== touchId) return;
    if (!touchMoved) {
      // a tap sets it down there, and says where
      state.stir = performance.now();
      hold(e.clientX, e.clientY);
      speak(sentence(state.held), { wait: true });
    }
    touchId = null;
  });
  stage.addEventListener("pointercancel", (e) => e.pointerId === touchId && (touchId = null)); // the page scrolled

  stage.tabIndex = 0;
  stage.setAttribute("role", "application");
  stage.setAttribute("aria-label", "The Reach. The arrow keys carry the candle; Shift takes longer steps; Home brings it back.");
  stage.setAttribute("aria-describedby", "reach-desc");
  stage.addEventListener("keydown", (e) => {
    const step = e.shiftKey ? 0.08 : 0.025;
    const k = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!k && e.key !== "Home") return;
    e.preventDefault();
    // from where the light is now (a drifting candle is picked up where it has wandered to, not where it was left)
    const from = state.mode === "candle" ? state.at : (LIGHTS[state.mode].at ?? HOME);
    put(k ? [from[0] + k[0] / ASPECT, from[1] + k[1]] : HOME); // a step is the same distance either way
    state.stir = performance.now();
    if (state.mode !== "candle") setMode("candle", { quiet: true });
    else if (calm || paper) settle();
    speak(sentence(state.held), { wait: true });
  });

  // ── saying it: one polite line, never more often than every 600 ms (the last word always arrives), and only when it
  // has something new to say (key after key within one band, the same words would only repeat) ──
  let said = 0;
  let saying = 0;
  function speak(text, { wait = false } = {}) {
    clearTimeout(saying);
    const due = said + SAY - performance.now();
    const out = () => {
      if (say.textContent === text) return;
      said = performance.now();
      say.textContent = text;
    };
    if (wait && due > 0) saying = setTimeout(out, due);
    else out();
  }
  // "The candle is on the left, level with his head. His shadow falls to the right, 1.73 times his size."
  function sentence([u, v]) {
    const across = ACROSS.said[band(u, ACROSS.edges)];
    const down = SAID_DOWN.said[band(v, SAID_DOWN.edges)];
    return `The candle is ${across}, ${down}. His shadow ${falls([u, v])}, ${cast(LIGHTS.candle.depth).M.toFixed(2)} times his size.`;
  }
  // which way his shadow goes: away from the flame, reckoned from the middle of him
  function falls([u, v]) {
    const dx = (CHEST[0] - u) * ASPECT;
    const dy = CHEST[1] - v; // down the frame
    if (Math.hypot(dx, dy) < 0.08) return "falls straight back behind him";
    const ways = ["falls to the right", "falls low to the right", "falls low behind him", "falls low to the left", "falls to the left", "climbs up to the left", "climbs the wall above him", "climbs up to the right"];
    return ways[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
  }

  // ── where the light is now ──
  // the unheld candle's own clock: it runs only while no hand has it, and nearly stops while he breathes (whoever has
  // it holds still too)
  function tick(dt, now) {
    const free = !calm && state.mode === "candle" && !state.over && now - state.heldAt > IDLE;
    if (!free) {
      state.drift = 0;
      state.pace = 1;
      return;
    }
    if (state.drift === 0) state.seed = Math.random() * 40; // each time it wanders off a different way
    state.pace = damp(state.pace, state.breath.t0 >= 0 ? 0.08 : 1, 1.6, dt);
    state.drift += dt * state.pace;
  }
  // a candle nobody holds drifts, slowly, back toward HOME: someone else has taken it and is looking too
  function drifting() {
    const s = state.drift;
    if (s <= 0) return state.held;
    const k = smooth(clamp(s / 5)); // the wander grows in from nothing, so it leaves the hand without a jump
    const home = smooth(clamp(s / 14));
    const t = s + state.seed;
    const wx = 0.1 * Math.sin(t * 0.21) + 0.035 * Math.sin(t * 0.57 + 1.3);
    const wy = 0.07 * Math.sin(t * 0.16 + 0.7) + 0.025 * Math.sin(t * 0.43);
    return [lerp(state.held[0], HOME[0], home) + wx * k, lerp(state.held[1], HOME[1], home) + wy * k];
  }
  // a flame is never still: its brightness breathes (a few per cent) and it wanders a hair; magnified on the wall
  function flame(t) {
    if (calm) return [1, 0, 0];
    const n = (s, k) => wobble(t * s, k) - 0.5;
    return [1 + 0.07 * n(2.3, 1) + 0.04 * n(7.1, 2), n(1.7, 3) * 0.005, n(1.3, 4) * 0.0035 - 0.0008];
  }
  function lightAt() {
    const L = LIGHTS[state.mode];
    return L.at ?? (state.mode === "candle" ? drifting() : state.held);
  }

  // ── the hook's uniforms from the light: the cast's geometry, the pool, the flame, the eye ──
  function uniforms(t) {
    const c = cast(state.depth);
    const [flick, jx, jy] = flame(t);
    U.uCast[0] = c.A;
    U.uCast[1] = c.k;
    U.uCast[2] = c.blur;
    U.uCast[3] = flick;
    U.uPool[0] = c.foot;
    U.uPool[1] = c.sW;
    U.uPool[2] = c.h;
    U.uFlame[0] = jx;
    U.uFlame[1] = jy;
    U.uFlame[2] = state.depth;
    U.uEye = calm ? 1 : state.eye;
    return c;
  }

  // ── the readout: where the light is, how far the wall is, how large his shadow has become. Only the figures are
  // set in ink; the place is in coarse words, kept across a border so a flickering flame doesn't flicker the words ──
  const shown = {};
  function readout(c) {
    const dz = `<b>${state.depth.toFixed(2)}</b> in front`;
    write("light", state.mode === "window" ? "High left, out of frame" : state.mode === "below" ? `Under the chin, ${dz}` : `${place(state.at)}, ${dz}`);
    write("wall", `<b>${GAP.toFixed(2)}</b> behind him`);
    write("shadow", LIGHTS[state.mode].on ? `<b>${c.M.toFixed(2)}×</b> his size` : "As painted");
  }
  function place([u, v]) {
    const B = state.bands;
    B[0] = band(u, ACROSS.edges, B[0]);
    B[1] = band(v, DOWN.edges, B[1]);
    const across = ACROSS.short[B[0]];
    const down = DOWN.short[B[1]];
    return down ? `${down} ${across}` : across[0].toUpperCase() + across.slice(1);
  }
  function write(key, markup) {
    if (shown[key] === markup || !read[key]) return;
    shown[key] = markup;
    read[key].innerHTML = markup; // our own words and figures only
  }

  // ── breath: once, after 10 s of nothing moving, by less than a pixel; armed again by the next move ──
  function breathe(now) {
    const B = state.breath;
    const moved = Math.max(pointer.t, state.stir);
    if (moved !== B.moved) {
      B.moved = moved;
      B.armed = true;
    }
    const P = d.pose(1);
    if (B.t0 < 0) {
      if (B.armed && now - Math.max(moved, state.shown) > STILL) {
        B.t0 = now;
        B.armed = false;
      }
      return;
    }
    const p = (now - B.t0) / 4000;
    // in for 1.6 s, out for 2.4: his plane comes 0.003 toward you (0.0006 larger) and rises 0.0004 of the frame
    const b = p < 0.4 ? smooth(p / 0.4) : 1 - smooth((p - 0.4) / 0.6);
    P.z = 0.003 * b;
    P.y = -0.0004 * b;
    if (p >= 1) {
      P.z = P.y = 0;
      B.t0 = -1;
    }
  }

  // ── a frame ──
  // whether the canvas really shows the painting: drawn, loaded, and its context alive (a context let go on a canvas
  // hands the same dead context back to the next Diorama, and no "lost" event comes to say so)
  const drawn = () => d && !d.lost && !d.gl.isContextLost() && d.loaded(ID);
  function frame(t, dt) {
    if (!d) return;
    const now = performance.now();
    const L = LIGHTS[state.mode];
    state.depth = damp(state.depth, L.depth, 3.2, dt);
    tick(dt, now);
    state.at = lightAt();
    d.set({ light: [state.at[0], state.at[1], L.on] });
    readout(uniforms(t));
    breathe(now);
    d.render(t, dt);
    if (!stage.classList.contains("is-live") && drawn()) stage.classList.add("is-live");
  }
  // calm (and the paper lamp): jump to the light and draw once
  let pending = 0;
  function settle() {
    const L = LIGHTS[state.mode];
    state.depth = L.depth;
    state.at = [...lightAt()];
    if (paper) {
      // the lamp is laid over the still in the stage's own box: frame uv back to the stage (the phone crop)
      const f = stillFrame();
      stage.style.setProperty("--lx", `${(((f.x - f.r.left + state.at[0] * f.w) / f.r.width) * 100).toFixed(2)}%`);
      stage.style.setProperty("--ly", `${(((f.y - f.r.top + state.at[1] * f.h) / f.r.height) * 100).toFixed(2)}%`);
      readout(cast(state.depth));
      return;
    }
    if (!d || pending) return;
    pending = requestAnimationFrame(() => {
      pending = 0;
      drawOnce();
    });
  }
  function drawOnce() {
    if (!d) return;
    d.set({ light: [state.at[0], state.at[1], LIGHTS[state.mode].on] }, true);
    readout(uniforms(0));
    d.render(performance.now() / 1000, 0);
    if (drawn()) stage.classList.add("is-live");
  }

  // ── the Diorama: made within ~1.5 screens, destroyed beyond ~2.5 (at most three contexts on the page) ──
  let canvas = $(".stage__canvas", stage);
  let used = false; // whether this canvas has ever had a context
  // a canvas whose context was let go can never have another: hang a fresh one in its place
  function freshCanvas() {
    const fresh = document.createElement("canvas");
    fresh.className = canvas.className;
    fresh.setAttribute("aria-hidden", "true");
    canvas.replaceWith(fresh);
    canvas = fresh;
    used = false;
  }
  // the canvas's pixel ratio: a quarter more pixels than the paint itself has, never more than 1.5. Hung 745 px tall
  // at 1440, the 756 px painting gains nothing from 1.5 but 2.25× the pixels to shade, every frame, in a quiet room
  function density() {
    const r = stage.getBoundingClientRect();
    const frameH = Math.max(r.height, r.width / ASPECT); // fit: cover
    return clamp((1.25 * PAINT_H) / Math.max(1, frameH), 1, 1.5);
  }
  async function build() {
    if (d || live.building || paper) return;
    if (!supported()) return toPaper();
    const token = (live.building = {});
    // always a canvas that has never had a context: an earlier build may have let go of this one, or still hold it
    if (used) freshCanvas();
    used = true;
    const cv = canvas;
    try {
      const dd = new Diorama(cv, { base: "assets/scenes/", dpr: density(), overscan: 1, fit: "cover", hook: HOOK, uniforms: U });
      await dd.show(ID);
      if (live.building !== token) return void dd.destroy(); // walked away while it loaded (its canvas is gone)
      d = dd;
      cv.addEventListener("webglcontextlost", () => cv === canvas && stage.classList.remove("is-live"));
      // under calm nothing redraws by itself: once the planes are back in the new context, draw the one frame again
      cv.addEventListener("webglcontextrestored", () => cv === canvas && d?.load(ID).then(() => calm && settle()));
      const L = LIGHTS[state.mode];
      state.at = [...lightAt()];
      d.set({ light: [state.at[0], state.at[1], L.on] }, true);
      state.depth = L.depth;
      // no plane names under the cursor here: one figure, one wall, and the light is held exactly where they'd sit
      live.off = addStage(d, { hold: false, label: false });
      if (calm) settle();
      else {
        // one frame now, so it is already lit when it comes into view; then only while it is on screen
        frame(performance.now() / 1000, 0.016);
        live.stop = loopWhileVisible(stage, frame);
      }
    } catch {
      if (live.building === token) toPaper();
    } finally {
      if (live.building === token) live.building = null;
    }
  }
  function teardown() {
    const building = live.building;
    live.building = null;
    // a build still loading finishes on its own canvas, then lets it go: this one comes down at once with it
    if (building) freshCanvas();
    if (!d) return;
    live.stop?.();
    live.off?.();
    live.stop = live.off = null;
    d.destroy();
    d = null;
    stage.classList.remove("is-live");
    freshCanvas();
  }
  function toPaper() {
    paper = true;
    root.classList.add("reach--paper");
    settle();
  }
  glLife(root, build, teardown); // core: three live paintings at most
  onScreen(stage, (seen) => seen && (state.shown = performance.now()), "0px");
  if (window.ResizeObserver) {
    new ResizeObserver(() => {
      if (paper) return settle();
      if (!d) return;
      const was = canvas.width * 1e5 + canvas.height;
      d.resize();
      // a canvas resized is a canvas cleared: draw it again before this frame is painted, not on the next one
      if (canvas.width * 1e5 + canvas.height === was) return;
      if (calm) drawOnce();
      else d.render(performance.now() / 1000, 0);
    }).observe(stage);
  }

  // ── dark adaptation: the page dims as you walk in (the shell dims the header and cursor), the painting's darks open ──
  let told = -1;
  function adapt(inside) {
    const to = inside ? 1 : 0;
    // the shader follows every step; the page only hears of it in steps of 0.04 (each one restyles the whole document,
    // and the header eases its own way between them)
    const put = (end) => {
      U.uEye = calm ? 1 : state.eye;
      const level = state.eye * DARK;
      if (end || Math.abs(level - told) >= 0.04) {
        told = level;
        emit("lights", { level });
      }
    };
    if (calm || !gsap) {
      state.eye = to;
      return put(true);
    }
    // pupils take about four seconds to open, and well under one to close again
    gsap.to(state, { eye: to, duration: inside ? 4 : 0.7, ease: inside ? "sine.out" : "power2.out", overwrite: true, onUpdate: () => put(false), onComplete: () => put(true) });
  }
  let inside = html.dataset.room === "reach";
  on("room", (id) => {
    if ((id === "reach") === inside) return;
    inside = id === "reach";
    adapt(inside);
  });
  if (inside) adapt(true);

  setMode(state.mode, { quiet: true });
}

// which band of edges x falls in; within a hair of the border of the band it was in, it stays there
function band(x, edges, was = null) {
  const H = 0.015;
  let i = edges.findIndex((e) => x < e);
  if (i < 0) i = edges.length;
  if (was !== null && was !== i && x > (edges[was - 1] ?? -Infinity) - H && x < (edges[was] ?? Infinity) + H) return was;
  return i;
}

// a smooth 1D noise, 0..1 (value noise on the cover's own hash): a flame's unsteadiness
function wobble(t, seed) {
  const i = Math.floor(t);
  return lerp(rnd(i * 31 + seed), rnd((i + 1) * 31 + seed), smooth(t - i));
}

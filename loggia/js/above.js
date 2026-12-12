// Room II — Above (the astronaut), guide 103, cue Scale. A dolly zoom, done by hand.
//   the lens      a zoom ring (above-ring.js) from 18 to 300 mm. The camera backs away as the lens lengthens
//                 (d.set({ dolly, depth })), so the lookout keeps his size and place to the pixel while the planet
//                 behind him grows until it fills the sky and the near clouds flatten; at 50 mm the planes compose
//                 exactly as painted. The planet and the sky are hung a long way off (above-lens.js: farPose), as they
//                 are; the limits are the planes' edges, and no plane ever shows one.
//   the scroll    on wide screens the room's viewfinder is pinned for 200vh and the scroll turns the ring, resting a
//                 beat at each of the four stops (18, 50, 135, 300). A drag or a key on the ring moves the page with
//                 it, so the scroll stays the one truth. Elsewhere the ring is turned by hand.
//   the readout   "Lens 135 mm · Planet 1.73× · Lookout 1.00×, always": the planet's figure is its true size on the
//                 screen against the painted one; his is 1.00 because his plane is the one the camera keeps.
//   captions      lettered in at the stops, as a comic's narration boxes are (the four are in the HTML).
//   his mark      drag him (or push him with the arrow keys) and he swings on his wire as he goes; let go and he
//                 goes back onto his mark: the T of tape on his rock lands on its ghost (above-marks.js).
//   the pebble    about every 20 s, from the rock's lip into the clouds (above-marks.js).
//   calm          no pin, no loop: the ring and the lookout still work, one frame per change; he jumps back.
//   no WebGL2     the still, no pin, and the lens stays at 50 mm, and says why.
import { $, $$, calm, fine, gsap, ScrollTrigger, lenis, clamp, damp, onScreen, loopWhileVisible, addStage, glLife } from "./core.js";
import { Diorama, supported } from "./diorama.js";
import { SCENES } from "./scenes.js";
import { OVERSCAN, DEPTH, F_AS_PAINTED, STOPS, A, ringOf, lensAt, stopAt, ringAtScroll, scrollAtRing, inOut, farFrame, worldOf, screenOf } from "./above-lens.js";
import { Ring } from "./above-ring.js";
import { Marks, EDGE_V } from "./above-marks.js";

const ID = "astronaut";
const PIN = "(min-width: 1000px) and (min-height: 600px)";
const T_PAINTED = ringOf(F_AS_PAINTED);
const LOOKOUT = [0.1318, 0.5398, 0.2905, 0.9213]; // his plane's opaque extent in frame uv: left, top, right, bottom
const NUDGE = 0.028; // frame widths a key pushes him
const SPOKEN_EVERY = 250; // ms between the slider's values while the lens moves (a screen reader is not a ticker)
const INTRO_MS = 1100; // the camera's move from the still's 50 mm to where the lens is, once the canvas is in
const SLICE = 1 / 120; // s: his springs are stepped no coarser than this
const HINTS = {
  scroll: "Scroll to turn the lens, or drag the ring. Move him if you like: he knows his mark.",
  hand: fine
    ? "Drag the ring, or use the arrow keys, to turn the lens. Move him if you like: he knows his mark."
    : "Drag the ring to turn the lens. Move him if you like: he knows his mark.",
  paper: "This browser can’t hang the planes apart, so the lens stays at 50 mm, as painted.",
};
const easeOut = (x) => 1 - Math.pow(1 - x, 3);

export default function init(root) {
  const stage = $("[data-above-stage]", root);
  const plate = $("[data-above-plate]", root);
  const ringEl = $("[data-above-ring]", root);
  if (!stage || !plate || !ringEl) return;
  const pinEl = $("[data-above-pin]", root);
  const frameEl = $(".above__frame", root) || stage; // the painting and its ring: the loop runs while either is seen
  const canvasMarks = $(".above__marks", plate);
  const handle = $("[data-above-lookout]", plate);
  const caption = $("[data-above-caption]", root);
  const say = $("[data-above-say]", root);
  const hint = $("[data-above-hint]", root);
  const read = Object.fromEntries($$("[data-above-read]", root).map((el) => [el.dataset.aboveRead, el]));
  const stopEls = $$(".above__stop", root);
  const stops = stopEls.map((li) => li.innerHTML.trim());
  // what each caption says after its focal length ("Something is coming."), for the slider's spoken value
  const lines = stopEls.map((li) => li.textContent.replace(li.querySelector(".mono")?.textContent ?? "", "").trim());
  root.classList.add("above--js");

  // ── the lens: t is the ring's position (0 = 18 mm … 1 = 300 mm) and the camera's; goal is where it is heading ──
  const lens = {
    t: T_PAINTED,
    goal: T_PAINTED,
    glide: null, // a key, a click or a let-go ring: { from, to, t0, dur, ease } (ms)
    drag: false,
    pinned: false,
    st: null, // the pin's ScrollTrigger
    p: 0, // progress through the pin
    manual: false, // a hand turned it outside the pin: the scroll takes over again when it moves
    hold: 0, // until then (ms) the camera stays at 50 mm, as the still it is fading in over
    intro: false, // then it moves to where the lens is
    at: 0,
  };
  const ring = new Ring(ringEl, { onInput: turn });

  // ── the lookout on his wire: a spring home, and a swing about the top of his plane ──
  const look = { x: 0, y: 0, vx: 0, vy: 0, pvx: 0, roll: 0, vr: 0, held: null, keyed: -1e9, moved: false, calmTimer: 0 };

  let d = null; // the Diorama, while the room is near
  let paper = false;
  let seen = false; // the viewfinder is on screen (the still, before the canvas is in)
  let drawnK = 1; // the camera's dolly in the last frame drawn (for picking the far planes)
  const live = { building: null, stop: null, off: null, on: false };
  const marks = new Marks(canvasMarks);
  const size = { w: 1, h: 1, top: 0, hw: 0, hh: 0 }; // the plate, the panel's top on it, his handle
  let clock = 0; // the room's own seconds: they only pass while it is in view

  // ── input on the ring: a wish for where the lens should be ──
  function turn(t, { drag = false, glide = false, done = false, fling = 0 } = {}) {
    if (paper) return;
    t = clamp(t);
    if (glide || fling) speakTarget(t);
    const st = lens.pinned && lens.st;
    const inPin = st && scrollY > st.start + 1 && scrollY < st.end - 1;
    if (drag || done) lens.drag = drag;
    if (st && inPin) {
      // the scroll is the truth inside the pin: take the page with the ring
      lens.manual = false;
      if (drag) {
        lens.goal = lens.t = t;
        scrollToRing(t, true);
      } else if (glide || fling) scrollToRing(t, false);
      return frameSoon();
    }
    lens.manual = lens.pinned; // outside the pin, a hand wins until the scroll moves on
    lens.glide = null;
    lens.goal = t;
    // a key or a click glides there with the camera's ease, a let-go ring slows to a stop (unless nothing is drawing:
    // then it is simply there)
    if ((glide || fling) && !calm && d) {
      const dur = fling || 260 + 520 * Math.min(1, Math.abs(t - lens.t) * 2.2);
      lens.glide = { from: lens.t, to: t, t0: performance.now(), dur, ease: fling ? easeOut : inOut };
    } else lens.t = t;
    frameSoon();
  }
  function scrollToRing(t, now) {
    const st = lens.st;
    const y = st.start + (st.end - st.start) * scrollAtRing(t);
    if (lenis) lenis.scrollTo(y, now ? { immediate: true, force: true } : { duration: 0.9, force: true });
    else window.scrollTo({ top: y, behavior: now || calm ? "auto" : "smooth" });
  }

  // ── where the lens goes this frame ──
  function stepLens(dt) {
    const now = performance.now();
    if (lens.pinned && !lens.manual && !lens.drag) lens.goal = ringAtScroll(lens.p);
    // until the canvas is in, what is seen is the still, and the still is the 50 mm picture: the lens says so (the
    // camera moves on to where the lens is wanted once the canvas has faded in over it). Under calm it is simply
    // there, except while the context is lost: then the still is all there is, under calm too.
    if (!live.on && (!calm || d?.lost)) {
      lens.t = T_PAINTED;
      lens.glide = null;
      return;
    }
    if (now < lens.hold) return; // the canvas is still fading in over the still: stay as painted
    if (lens.intro) {
      lens.intro = false;
      if (Math.abs(lens.goal - lens.t) > 1e-4) lens.glide = { from: lens.t, to: lens.goal, t0: now, dur: INTRO_MS, ease: inOut };
    }
    const g = lens.glide;
    if (g) {
      const k = clamp((now - g.t0) / g.dur);
      lens.t = g.from + (g.to - g.from) * g.ease(k);
      if (k >= 1) lens.glide = null;
      lens.at = now;
      return;
    }
    // the scrub: the camera follows the scroll with a little weight (as GSAP's scrub: 0.8 would), on the wall
    // clock rather than the shared loop's (capped) step, so a slow device lags no further behind the scroll
    const real = Math.min(0.25, (now - (lens.at || now)) / 1000);
    lens.at = now;
    if (lens.drag || calm || dt <= 0) lens.t = lens.goal;
    else lens.t = Math.abs(lens.goal - lens.t) < 1e-5 ? lens.goal : damp(lens.t, lens.goal, 5, Math.max(dt, real));
  }
  const moving = () => !!lens.glide || lens.drag || lens.intro || Math.abs(lens.goal - lens.t) > 2e-4;
  // the camera is on a way of its own: gliding, or held at 50 mm while the canvas comes in over the still and then
  // moving to where the lens is wanted. A stop it is at meanwhile is not yet where it will rest
  const settling = () =>
    !!lens.glide || lens.intro || performance.now() < lens.hold || (!live.on && !calm && !!(d || live.building) && Math.abs(lens.goal - lens.t) > 2e-4);

  // ── the lookout: held, pushed by keys, or going home ──
  function stepLookout(dt) {
    const now = performance.now();
    if (look.held) {
      // the hand has him: the velocity is the hand's (for the swing and the let-go)
    } else if (now - look.keyed < 480) {
      look.vx = look.vy = 0; // a key holds him where it put him, for a moment
    } else if (calm || dt <= 0) {
      if (!calm || !look.calmTimer) look.x = look.y = look.vx = look.vy = look.roll = look.vr = 0;
    } else {
      // home: a stiff, well-damped spring (he walks back onto his mark, he does not bounce). Stepped in slices of at
      // most 1/120 s, so a slow frame (the loop's step can be 50 ms) can't make the damping overshoot
      const w = 13;
      const z = 0.86;
      const n = Math.ceil(dt / SLICE);
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        look.vx += (-w * w * look.x - 2 * z * w * look.vx) * h;
        look.vy += (-w * w * look.y - 2 * z * w * look.vy) * h;
        look.x += look.vx * h;
        look.y += look.vy * h;
      }
      if (Math.abs(look.x) + Math.abs(look.y) < 2e-5 && Math.abs(look.vx) + Math.abs(look.vy) < 1e-3) look.x = look.y = look.vx = look.vy = 0;
    }
    if (!calm && dt > 0) {
      // the swing: his plane hangs from its top edge, so a sideways acceleration swings his feet the other way
      const ax = (look.vx - look.pvx) / dt;
      look.pvx = look.vx;
      const wr = 6.5;
      const n = Math.ceil(dt / SLICE);
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        look.vr += (-wr * wr * look.roll - 2 * 0.22 * wr * look.vr - clamp(ax, -60, 60) * 0.045) * h;
        look.roll = clamp(look.roll + look.vr * h, -0.07, 0.07);
      }
      if (Math.abs(look.roll) < 1e-5 && Math.abs(look.vr) < 1e-4) look.roll = look.vr = 0;
    }
  }
  const home = () => Math.abs(look.x) + Math.abs(look.y) < 0.002 && !look.held;

  // the planes' poses for this frame: him (moved by hand), and the far planes where the lens puts them
  function pose(L) {
    const P = d.pose(3);
    P.x = look.x;
    P.y = look.y;
    P.roll = look.roll;
    for (const [z, F] of [
      [0, L.sky],
      [1, L.planet],
    ]) {
      const Q = d.pose(z);
      Q.x = F.x;
      Q.y = F.y;
      Q.z = F.z;
    }
  }

  // ── a frame: the lens, the lookout, the painting, then what hangs on it ──
  function frame(t, dt) {
    if (!d) return;
    if (!calm) clock += Math.min(dt, 0.1);
    stepLens(dt);
    stepLookout(dt);
    const L = lensAt(lens.t);
    pose(L);
    d.set({ dolly: L.k, depth: DEPTH });
    d.render(t, dt);
    drawnK = L.k;
    if (!live.on && !d.lost && d.cam && d.loaded(ID)) goLive();
    if (live.on && d.cam) hang();
    show(L);
  }
  function goLive() {
    live.on = true;
    stage.classList.add("is-live");
    handle.hidden = false;
    // the canvas fades in over the still at 50 mm, as the still is; then the camera moves to where the lens is
    // (unless nobody is looking: then it is simply there)
    if (seen && !calm) {
      lens.hold = performance.now() + 650;
      lens.intro = true;
    } else {
      lens.t = lens.goal;
      if (calm) frameSoon(); // this frame was drawn at 50 mm: draw the lens where it is
    }
  }
  // the context is gone (a GPU reset, a phone putting the tab away): the still is up again, and the still is the 50 mm
  // picture, so until the planes are back the lens says 50 mm and he can't be moved. When the context is restored the
  // canvas comes in as it did the first time, at 50 mm, and the camera moves on to where the lens is wanted.
  function unlive() {
    live.on = false;
    stage.classList.remove("is-live");
    lens.glide = null;
    lens.intro = false;
    lens.hold = 0;
    if (document.activeElement === handle) ringEl.focus({ preventScroll: true });
    handle.hidden = true;
    frameSoon();
  }
  // calm (and changes while the loop sleeps): one frame
  let pending = 0;
  function frameSoon() {
    if (pending) return;
    pending = requestAnimationFrame(() => {
      pending = 0;
      if (d && calm) frame(performance.now() / 1000, 0);
      else if (!d) {
        stepLens(0);
        show(lensAt(lens.t));
      }
    });
  }

  // ── what hangs on the painting: the mark, the pebble, his handle. Placed from the camera just drawn, in the plate's
  // px, with no layout read (above-lens.js: worldOf, screenOf) ──
  function hang() {
    const cam = d.cam;
    const { w, h } = size;
    const swing = d.view.swing;
    const time = d.time;
    const P = d.pose(3);
    const rest = (u, v) => screenOf(cam, w, h, worldOf(3, u, v, { swing, time }));
    const now = (u, v) => screenOf(cam, w, h, worldOf(3, u, v, { pose: P, swing, time }));
    const edge = (u) => screenOf(cam, w, h, worldOf(2, u, EDGE_V, { swing })).y;
    const away = clamp(Math.hypot(look.x * A, look.y) / 0.05);
    marks.draw(clock, { live: !calm && home(), away, rest, now, edge });
    moveHandle(now(LOOKOUT[0], LOOKOUT[1]));
  }
  // his handle keeps its size (his plane never changes size) and moves by translate alone, kept inside the panel so
  // that focusing it never asks the page to scroll anything into view
  let handleAt = "";
  function moveHandle(p) {
    const x = clamp(p.x, 0, size.w - size.hw);
    const y = clamp(p.y, size.top, size.h - size.hh);
    const key = `${x.toFixed(1)} ${y.toFixed(1)}`;
    if (key === handleAt) return;
    handleAt = key;
    handle.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
  }

  // ── what the lens says: the ring, the readout, the slider's value, the caption at a stop ──
  const shown = { lens: "", planet: "", stop: -2 };
  const spoken = { text: "", at: 0, target: null };
  function show(L) {
    ring.set(L.t);
    const f = Math.round(L.f);
    const planet = L.scale.toFixed(2);
    if (shown.lens !== String(f)) read.lens.textContent = shown.lens = String(f);
    if (shown.planet !== planet) read.planet.textContent = shown.planet = planet;
    const s = stopAt(L.t);
    if (s !== shown.stop) letter(s);
    speak(L);
  }
  // the slider's value, as a screen reader hears it: "135 mm. Something is coming. Planet 1.73 times, …"
  function valueText(L) {
    const f = Math.round(L.f);
    const at = STOPS.indexOf(f);
    const as = f === F_AS_PAINTED ? ", as painted" : "";
    const line = at >= 0 ? ` ${lines[at]}` : "";
    return [f, `${f} mm${as}.${line} Planet ${L.scale.toFixed(2)} times, lookout 1.00 times.`];
  }
  function writeValue([f, text]) {
    if (text === spoken.text) return;
    spoken.text = text;
    ringEl.setAttribute("aria-valuenow", String(f));
    ringEl.setAttribute("aria-valuetext", text);
  }
  // a key or a click says at once where the lens is going, and nothing more until it gets there; a scroll or a drag
  // says where it is now and then, and where it comes to rest
  function speakTarget(t) {
    spoken.target = t;
    spoken.at = performance.now();
    writeValue(valueText(lensAt(t)));
  }
  function speak(L) {
    const now = performance.now();
    const still = !moving();
    if (spoken.target != null) {
      if (!still) return;
      spoken.target = null;
    }
    if (!still && now - spoken.at < SPOKEN_EVERY) return;
    spoken.at = now;
    writeValue(valueText(L));
  }
  let sayTimer = 0;
  let booted = false; // the caption the page opens at is not news: it is said when the viewfinder comes into view
  function letter(s) {
    shown.stop = s;
    stopEls.forEach((li, i) => li.classList.toggle("is-now", i === s));
    caption.classList.remove("is-in");
    if (s < 0) {
      caption.classList.add("is-out");
    } else {
      caption.innerHTML = stops[s];
      caption.classList.remove("is-out");
      void caption.offsetWidth; // restart the lettering
      caption.classList.add("is-in");
    }
    if (booted) sayLater();
  }
  // tell a screen reader the caption once the lens has rested at a stop (not every stop it sweeps past), and only
  // while the viewfinder is in view: never the one the page boots at, nor one turned to while the room is out of
  // sight (that one is said when the viewfinder comes into view). Not while the ring has focus: its own value says it.
  function sayLater() {
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => {
      if (!seen || shown.stop < 0 || document.activeElement === ringEl || d?.lost) return;
      if (settling()) return sayLater(); // the camera is on a way of its own (coming in, gliding): ask again
      const text = caption.textContent;
      if (say.textContent !== text) say.textContent = text;
    }, 700);
  }

  // ── the lookout by hand ──
  // px per frame width and height on his plane (the camera never changes them: his plane is the one it keeps)
  const framePx = () => [size.w * OVERSCAN, size.h * OVERSCAN];
  // he can be moved anywhere in the window, but not out of it, and only a little down into the clouds
  function bound(x, y) {
    const lim = (v, lo, hi) => (v < lo ? lo - (lo - v) * 0.25 : v > hi ? hi + (v - hi) * 0.25 : v);
    return [lim(x, 0.13 - LOOKOUT[0], 0.87 - LOOKOUT[2]), lim(y, 0.17 - LOOKOUT[1], 0.035)];
  }
  handle.addEventListener("pointerdown", (e) => {
    if (!d || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    handle.setPointerCapture?.(e.pointerId);
    const [pw, ph] = framePx();
    look.held = { id: e.pointerId, x: e.clientX, y: e.clientY, ox: look.x, oy: look.y, pw, ph, lt: performance.now(), lx: look.x, ly: look.y };
    look.moved = false;
    look.vx = look.vy = 0;
    root.classList.add("is-moving-him");
    frameSoon();
  });
  handle.addEventListener("pointermove", (e) => {
    const h = look.held;
    if (!h || e.pointerId !== h.id) return;
    const dx = e.clientX - h.x;
    const dy = e.clientY - h.y;
    if (Math.hypot(dx, dy) > 3) look.moved = true;
    const [x, y] = bound(h.ox + dx / h.pw, h.oy + dy / h.ph);
    const now = performance.now();
    const dtm = Math.max(8, now - h.lt) / 1000;
    look.vx = damp(look.vx, (x - h.lx) / dtm, 18, dtm);
    look.vy = damp(look.vy, (y - h.ly) / dtm, 18, dtm);
    h.lt = now;
    h.lx = look.x = x;
    h.ly = look.y = y;
    frameSoon();
  });
  const letGo = (e) => {
    const h = look.held;
    if (!h || e.pointerId !== h.id) return;
    look.held = null;
    root.classList.remove("is-moving-him");
    // a flick is not thrown: he goes home at his own pace (keep a little of the hand's speed for the swing)
    look.vx *= 0.3;
    look.vy *= 0.3;
    frameSoon();
  };
  handle.addEventListener("pointerup", letGo);
  handle.addEventListener("pointercancel", letGo);
  handle.addEventListener("lostpointercapture", letGo);
  handle.addEventListener("click", (e) => {
    if (look.moved) {
      look.moved = false;
      return e.preventDefault();
    }
    // a press without a drag (a click, Enter, Space): a small shove to the right, and back
    if (calm) return;
    look.vx += 0.55;
    look.keyed = -1e9;
    frameSoon();
  });
  handle.addEventListener("keydown", (e) => {
    const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!k || !d) return;
    e.preventDefault();
    const [x, y] = bound(look.x + k[0] * NUDGE, look.y + k[1] * NUDGE * 1.6);
    look.vx = (x - look.x) * 6; // the swing feels the push
    look.x = x;
    look.y = y;
    look.keyed = performance.now();
    if (calm) {
      // calm: he stays a moment where he was pushed, then is simply back
      frameSoon();
      clearTimeout(look.calmTimer);
      look.calmTimer = setTimeout(() => {
        look.calmTimer = 0;
        look.x = look.y = 0;
        frameSoon();
      }, 900);
    }
  });
  // the panel can't scroll (overflow: clip), but nothing that takes focus in it may ever shift the painting
  handle.addEventListener("focus", () => (stage.scrollTop = stage.scrollLeft = 0));

  // ── the pin: the scroll turns the ring, on wide screens, not under calm, and only where the planes can be hung ──
  let mm = null;
  if (!supported()) toPaper();
  else if (!calm && gsap && ScrollTrigger && pinEl) {
    mm = gsap.matchMedia();
    mm.add(PIN, () => {
      lens.pinned = true;
      lens.manual = false;
      root.classList.add("above--pinned");
      writeHint();
      const st = ScrollTrigger.create({
        trigger: pinEl,
        start: "top top",
        end: "+=200%",
        pin: true,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          // the scroll has moved on: it has the lens again
          if (Math.abs(self.progress - lens.p) > 1e-4 && !lens.drag) lens.manual = false;
          lens.p = self.progress;
          if (!d) frameSoon();
        },
        onRefresh: (self) => (lens.p = self.progress),
      });
      lens.st = st;
      lens.p = st.progress;
      lens.t = lens.goal = ringAtScroll(lens.p);
      return () => {
        lens.pinned = false;
        lens.st = null;
        lens.manual = false;
        root.classList.remove("above--pinned");
        writeHint();
      };
    });
  }
  function writeHint() {
    const text = paper ? HINTS.paper : lens.pinned ? HINTS.scroll : HINTS.hand;
    if (hint && hint.textContent !== text) hint.textContent = text;
  }
  writeHint();

  // ── picking: the shell names the plane under the cursor with d.pick, which takes every plane to hang where the
  // scene rests. The far planes don't (pose.z), so past the two near ones they are found where they appear ──
  function pickFor(dd) {
    const pick = dd.pick.bind(dd);
    const planet = SCENES[ID].layers[1];
    let alpha = null; // the planet's alpha, small, read once
    const opaque = (cu, cv) => {
      if (!alpha) {
        const img = dd.textures.get(dd.url(ID, 1))?.img;
        if (!img) return false;
        const c = document.createElement("canvas");
        c.width = 128;
        c.height = 64;
        const x = c.getContext("2d", { willReadFrequently: true });
        x.drawImage(img, 0, 0, c.width, c.height);
        alpha = { w: c.width, h: c.height, a: x.getImageData(0, 0, c.width, c.height).data };
      }
      const i = (Math.min(alpha.h - 1, Math.floor(cv * alpha.h)) * alpha.w + Math.min(alpha.w - 1, Math.floor(cu * alpha.w))) * 4 + 3;
      return alpha.a[i] > 110;
    };
    return (x, y) => {
      const hit = pick(x, y);
      if (hit && hit.z >= 2) return hit;
      const [u, v] = dd.toFrame(x, y);
      const [pu, pv] = farFrame(1, drawnK, u, v);
      const cu = (pu - planet.box[0]) / planet.box[2];
      const cv = (pv - planet.box[1]) / planet.box[3];
      try {
        if (cu >= 0 && cu <= 1 && cv >= 0 && cv <= 1 && opaque(cu, cv)) return { scene: ID, z: 1, name: planet.name, u: pu, v: pv };
      } catch {}
      const [su, sv] = farFrame(0, drawnK, u, v);
      return { scene: ID, z: 0, name: SCENES[ID].layers[0].name, u: su, v: sv };
    };
  }

  // ── the Diorama: made within ~1.5 screens, destroyed beyond ~2.5 (at most three contexts on the page) ──
  async function build() {
    if (d || live.building || paper) return;
    const token = (live.building = {});
    const canvas = $(".stage__canvas", plate);
    try {
      // `contain` keeps the window centred on the painting (see above-lens.js); the plate is the painting's shape.
      // The room magnifies the planet more than twice: on a large panel the planes come at their full size.
      const q = new URLSearchParams(location.search).has("q");
      const big = size.w * Math.min(devicePixelRatio || 1, 1.5) * OVERSCAN > 1600 && (navigator.hardwareConcurrency || 8) > 4;
      const dd = new Diorama(canvas, { base: "assets/scenes/", dpr: 1.5, overscan: OVERSCAN, fit: "contain", ...(big && !q ? { tier: "l" } : {}) });
      await dd.show(ID);
      if (live.building !== token) return void dd.destroy(); // walked away while it loaded
      d = dd;
      d.pose(3).pivot = [0.5, 0]; // he hangs from the top of his plane
      d.pick = pickFor(d);
      canvas.addEventListener("webglcontextlost", () => d?.canvas === canvas && unlive());
      // the engine loads the planes again once the context is back; frame() hangs the canvas as soon as they are in.
      // Under calm nothing is drawing meanwhile, so one frame is asked for when they are
      canvas.addEventListener("webglcontextrestored", () => {
        if (calm && d?.canvas === canvas) d.load(ID).then(() => d?.canvas === canvas && frameSoon(), () => {});
      });
      if (!calm) lens.t = T_PAINTED; // the first frame is the still's own (the camera moves on once it is in)
      d.set({ dolly: lensAt(lens.t).k, depth: DEPTH }, true);
      live.off = addStage(d, { hold: false });
      resize();
      if (calm) frameSoon();
      else {
        // one frame now, so it is drawn before it is seen; then only while it is on screen
        frame(performance.now() / 1000, 0);
        live.stop = loopWhileVisible(frameEl, frame, "40px 0px");
      }
    } catch (err) {
      console.error("[loggia] above:", err);
      if (live.building === token) toPaper();
    } finally {
      if (live.building === token) live.building = null;
    }
  }
  function teardown() {
    live.building = null;
    if (!d) return;
    live.stop?.();
    live.off?.();
    live.stop = live.off = null;
    live.on = false;
    d.destroy();
    d = null;
    stage.classList.remove("is-live");
    handle.hidden = true;
    marks.reset(clock);
    lens.glide = null;
    lens.intro = false;
    lens.hold = 0;
    lens.t = lens.goal;
    // a canvas whose context was let go can't have another: hang a fresh one for next time
    const old = $(".stage__canvas", plate);
    const fresh = document.createElement("canvas");
    fresh.className = old.className;
    fresh.setAttribute("aria-hidden", "true");
    old.replaceWith(fresh);
  }
  function toPaper() {
    paper = true;
    root.classList.add("above--paper");
    lens.t = lens.goal = T_PAINTED;
    lens.glide = null;
    ringEl.setAttribute("aria-disabled", "true");
    ringEl.tabIndex = -1;
    // nothing to turn: no pin, the viewfinder flows with the page
    if (mm) {
      mm.revert();
      mm = null;
      ScrollTrigger?.refresh();
    }
    root.classList.remove("above--pinned");
    writeHint();
    show(lensAt(lens.t));
  }

  // sizes, read here and nowhere in the frame loop: the plate (the canvas's box), where the panel's top falls on it
  // (on short wide screens the panel is the plate less a strip at the top), and his handle at rest
  function resize() {
    ring.resize();
    const r = plate.getBoundingClientRect();
    size.w = Math.max(1, r.width);
    size.h = Math.max(1, r.height);
    size.top = Math.max(0, size.h - stage.getBoundingClientRect().height);
    const px = (u) => size.w * (0.5 + (u - 0.5) * OVERSCAN);
    const py = (v) => size.h * (0.5 + (v - 0.5) * OVERSCAN);
    size.hw = Math.max(1, px(LOOKOUT[2]) - px(LOOKOUT[0]));
    size.hh = Math.max(1, Math.min(py(LOOKOUT[3]), size.h) - Math.max(py(LOOKOUT[1]), size.top));
    handle.style.width = `${size.hw.toFixed(1)}px`;
    handle.style.height = `${size.hh.toFixed(1)}px`;
    marks.resize(size.w, size.h);
    stage.scrollTop = stage.scrollLeft = 0;
    d?.resize();
    handleAt = "";
    if (calm || !d) frameSoon();
  }

  glLife(root, build, teardown); // core: three live paintings at most
  let looked = false; // the observer's first word is where the page opened, not an arrival
  onScreen(
    frameEl,
    (vis) => {
      const arrived = vis && !seen && looked;
      seen = vis;
      looked = true;
      if (arrived && booted) sayLater(); // the stop the lens rests at, now that it can be seen
    },
    "0px",
  );
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => resize());
    ro.observe(stage);
    ro.observe(plate);
    ro.observe(ringEl);
  } else addEventListener("resize", resize);
  document.fonts?.ready.then(() => ring.resize());

  resize();
  show(lensAt(lens.t));
  requestAnimationFrame(() => (booted = true)); // after the first frame's own look at the lens
}

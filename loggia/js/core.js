// Loggia — shared helpers. Every module imports what it needs from here; nothing here touches a section.

export const html = document.documentElement;
export const calm = html.classList.contains("is-calm"); // reduced motion (or ?reduced): no animation, all content shown
export const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
export const touch = !fine;
export const gsap = window.gsap || null;
export const ScrollTrigger = window.ScrollTrigger || null;
export const SplitText = window.SplitText || null;
if (gsap && ScrollTrigger) gsap.registerPlugin(ScrollTrigger);
if (gsap && SplitText) gsap.registerPlugin(SplitText);

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const map = (v, a, b, c = 0, d = 1) => c + ((v - a) / (b - a)) * (d - c);
export const smooth = (t) => t * t * (3 - 2 * t);
/** Frame-rate independent easing toward a target: damp(current, target, 8, dt) */
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
/** Hash of an index, 0..1: the same "random" on every load (the cover's own). */
export const rnd = (i) => {
  let t = Math.imul(i + 1, 0x9e3779b9);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// ── one clock for every loop: callbacks get (time in s, dt in s); nothing runs while the tab is hidden ──
const loops = new Set();
let last = performance.now();
let running = false;
function frame(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); // never backwards after a long task
  last = now;
  const t = now / 1000;
  for (const fn of loops) fn(t, dt);
  if (loops.size && !document.hidden) requestAnimationFrame(frame);
  else running = false;
}
function wake() {
  if (running || !loops.size || document.hidden) return;
  running = true;
  last = performance.now();
  requestAnimationFrame(frame);
}
document.addEventListener("visibilitychange", wake);
/** Run fn every frame until the returned function is called. */
export function loop(fn) {
  loops.add(fn);
  wake();
  return () => loops.delete(fn);
}

/** Call onChange(true/false) as el comes on and off screen (with a margin). Returns a disconnect function. */
export function onScreen(el, onChange, rootMargin = "120px 0px") {
  const io = new IntersectionObserver((entries) => entries.forEach((e) => onChange(e.isIntersecting, e)), { rootMargin });
  io.observe(el);
  return () => io.disconnect();
}
// ── live paintings: at most three WebGL contexts at once ──
// A room hangs its live painting (one WebGL context) when it comes within a screen of view and takes it down once it
// is more than 1.6 screens away; its still stays up meanwhile. The tall pinned rooms bring four rooms within that reach
// at some sizes, so the slots are counted: a room that wants one when all three are taken gets the farthest painting's
// slot if it is nearer than that painting, and otherwise waits; a painting taken down early is hung again as soon as
// it is among the nearest. Distances are coarse rings (on screen, half a screen, one, 1.6), read by four observers.
const GL_MAX = 3;
const RINGS = ["0px", "50%", "100%", "160%"];
const WANT = 2; // hung within this ring
const KEEP = 3; // kept within this one
const lives = [];
let queued = false;
function rebalance() {
  queued = false;
  const up = (L) => {
    L.live = true;
    try {
      L.build();
    } catch (err) {
      console.error("[loggia] a painting would not hang:", err);
    }
  };
  const down = (L) => {
    L.live = false;
    try {
      L.teardown();
    } catch (err) {
      console.error("[loggia] a painting would not come down:", err);
    }
  };
  for (const L of lives) if (L.live && L.ring > KEEP) down(L);
  // nearest first; between equals, the one already hung, then page order
  const want = lives.filter((L) => L.ring <= WANT).sort((a, b) => a.ring - b.ring || b.live - a.live || a.i - b.i);
  for (const L of want) {
    if (L.live) continue;
    const hung = lives.filter((x) => x.live);
    if (hung.length >= GL_MAX) {
      const far = hung.sort((a, b) => b.ring - a.ring || b.i - a.i)[0];
      if (far.ring <= L.ring) continue; // all three are at least as near: wait for one to go
      down(far);
    }
    up(L);
  }
}
function schedule() {
  if (queued) return;
  queued = true;
  if (document.hidden) setTimeout(rebalance, 0);
  else requestAnimationFrame(rebalance);
}
/** Give el's live painting a slot: build() hangs it (makes its WebGL context), teardown() takes it down (frees the
 *  context; the still stays). Both may be called more than once and must be safe to repeat. Returns a function that
 *  gives the slot up for good. */
export function glLife(el, build, teardown) {
  const L = { el, build, teardown, ring: RINGS.length, live: false, i: lives.length };
  const hits = RINGS.map(() => false);
  const ios = RINGS.map((margin, k) => {
    const io = new IntersectionObserver(
      (entries) => {
        hits[k] = entries[entries.length - 1].isIntersecting;
        const r = hits.indexOf(true);
        L.ring = r < 0 ? RINGS.length : r;
        schedule();
      },
      { rootMargin: `${margin} 0px` },
    );
    io.observe(el);
    return io;
  });
  lives.push(L);
  return () => {
    ios.forEach((io) => io.disconnect());
    const at = lives.indexOf(L);
    if (at >= 0) lives.splice(at, 1);
    if (L.live) {
      L.live = false;
      L.teardown();
    }
    schedule();
  };
}

/** A loop that only runs while el is on screen. */
export function loopWhileVisible(el, fn, rootMargin) {
  let stop = null;
  const off = onScreen(
    el,
    (vis) => {
      if (vis && !stop) stop = loop(fn);
      else if (!vis && stop) {
        stop();
        stop = null;
      }
    },
    rootMargin,
  );
  return () => {
    off();
    stop && stop();
  };
}
/** Call fn once, the first time el comes on screen. */
export function once(el, fn, rootMargin = "0px 0px -12% 0px") {
  const io = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        fn();
      }
    },
    { rootMargin },
  );
  io.observe(el);
}

// ── the pointer, shared: viewport coords, normalised (-1..1 from the centre), and its speed in px/ms ──
export const pointer = { x: innerWidth / 2, y: innerHeight / 2, nx: 0, ny: 0, vx: 0, vy: 0, t: 0, active: false }; // t: when it last moved (ms)
let px = pointer.x;
let py = pointer.y;
let pt = performance.now();
addEventListener(
  "pointermove",
  (e) => {
    const now = performance.now();
    const dt = Math.max(1, now - pt);
    pointer.vx = (e.clientX - px) / dt;
    pointer.vy = (e.clientY - py) / dt;
    px = pointer.x = e.clientX;
    py = pointer.y = e.clientY;
    pt = pointer.t = now;
    pointer.nx = (e.clientX / innerWidth) * 2 - 1;
    pointer.ny = (e.clientY / innerHeight) * 2 - 1;
    pointer.active = true;
  },
  { passive: true },
);
document.addEventListener("pointerleave", () => (pointer.active = false));

// ── smooth scroll (Lenis) where there is a wheel; native everywhere else ──
export let lenis = null;
export function startScroll() {
  if (calm || !window.Lenis || !fine) {
    if (ScrollTrigger) ScrollTrigger.refresh();
    return null;
  }
  lenis = new window.Lenis({ duration: 1.2, easing: (t) => 1 - Math.pow(1 - t, 4), smoothWheel: true });
  window.__lenis = lenis; // for tools/shoot.mjs
  if (gsap && ScrollTrigger) {
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  } else {
    loop((t) => lenis.raf(t * 1000));
  }
  return lenis;
}
/** Where an element's top lies in the page's flow (document px). A pinned element is measured by its pin-spacer: its
 *  own rect tells the truth only from above, since during its pin it is fixed to the screen and after it the pin has
 *  carried it down to the spacer's foot (walking back to the entrance would land at the end of its walk). */
export function topOf(el) {
  const at = el.parentElement?.classList.contains("pin-spacer") ? el.parentElement : el;
  return at.getBoundingClientRect().top + scrollY;
}
const pinned = (el) => el instanceof Element && !!el.parentElement?.classList.contains("pin-spacer");
/** Scroll to an element, a selector or a y position (glides with Lenis, jumps under reduced motion). A pinned element
 *  is gone to where its pin begins. */
export function scrollTo(target, opts = {}) {
  let el = typeof target === "string" ? document.querySelector(target) : target;
  if (pinned(el)) {
    target = topOf(el) + (opts.offset ?? 0);
    el = null;
    opts = { ...opts, offset: 0 };
  }
  if (lenis) return void lenis.scrollTo(el ?? target, { offset: opts.offset ?? 0, duration: opts.duration ?? 1.6 });
  // without Lenis (touch) scroll to the same y Lenis would: scrollIntoView would add the page's scroll-padding on top
  // of the offset, and a room would stop short of the header with the last room's wall showing under it
  const y = typeof target === "number" ? target : el ? topOf(el) : null;
  if (y !== null) window.scrollTo({ top: y + (opts.offset ?? 0), behavior: calm ? "auto" : "smooth" });
}
/** Walk to a room (or anything with an id): glide there, say so in the address bar, and take the focus along, so that
 *  keyboard and screen-reader users arrive where they went. A room's top meets the top of the screen (its doorway is
 *  open there); anything smaller stops below the header. Returns false if there is no such place. */
export function walkTo(id, opts = {}) {
  const target = id && document.getElementById(id);
  if (!target) return false;
  const room = target.matches("[data-room], main");
  const pad = room ? 0 : parseFloat(getComputedStyle(html).scrollPaddingTop) || 0;
  scrollTo(target, { offset: -pad, ...opts });
  history.replaceState(null, "", `#${id}`);
  if (!target.hasAttribute("tabindex") && !target.matches("a[href], button, input, select, textarea")) target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
  return true;
}
export const stopScroll = () => lenis?.stop();
export const resumeScroll = () => lenis?.start();

/** Split an element's text into lines (each wrapped in .split-line) and, optionally, words/chars.
 *  Returns the SplitText instance, or null without GSAP or under reduced motion. */
export function split(el, type = "lines", opts = {}) {
  if (!SplitText || calm) return null;
  const s = new SplitText(el, { type, linesClass: "split-line", wordsClass: "word", charsClass: "char", ...opts });
  el.classList.add("is-split");
  return s;
}

/** Count a number up in an element's text (keeps any prefix/suffix). Final value at once under reduced motion. */
export function countUp(el, to, { duration = 1.6, decimals = 0, prefix = "", suffix = "", format = true } = {}) {
  const fmt = (v) =>
    prefix + (format ? v.toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : v.toFixed(decimals)) + suffix;
  if (calm || !gsap) {
    el.textContent = fmt(to);
    return;
  }
  const o = { v: 0 };
  gsap.to(o, { v: to, duration, ease: "power3.out", onUpdate: () => (el.textContent = fmt(o.v)) });
}

/** Scramble a short label into place, the way a split-flap or a teleprinter would (keeps spaces). */
export function scramble(el, text = el.textContent, { duration = 0.9, chars = "·.:;-~=+*/\\|" } = {}) {
  if (calm) {
    el.textContent = text;
    return;
  }
  const start = performance.now();
  const total = duration * 1000;
  const stop = loop(() => {
    const p = Math.min(1, (performance.now() - start) / total);
    const fixed = Math.floor(p * text.length);
    let out = "";
    for (let i = 0; i < text.length; i++) out += i < fixed || text[i] === " " ? text[i] : chars[(Math.random() * chars.length) | 0];
    el.textContent = out;
    if (p >= 1) stop();
  });
}

/** Run a section module safely: one broken module never takes the page down. */
export async function run(name, root) {
  try {
    const mod = await import(`./${name}.js`);
    await mod.default?.(root);
  } catch (err) {
    console.error(`[loggia] ${name}:`, err);
  }
}

/** Event bus between modules (see the brief for the events). */
const bus = new EventTarget();
export const emit = (type, detail) => bus.dispatchEvent(new CustomEvent(type, { detail }));
export const on = (type, fn) => bus.addEventListener(type, (e) => fn(e.detail));

// ── sound: off until the visitor switches it on (header); the choice is kept for the tab's next visit ──
// Sections may make their own sounds with WebAudio, but only while sound.on, and they listen to on("sound", fn).
export const sound = {
  on: false,
  set(v) {
    this.on = !!v;
    try {
      localStorage.setItem("loggia:sound", this.on ? "on" : "off");
    } catch {}
    emit("sound", this.on);
  },
};
try {
  sound.on = localStorage.getItem("loggia:sound") === "on";
} catch {}

// ── the tilt of a phone, shared: gamma/beta mapped to -1..1 (left/right, forward/back), eased by whoever reads it ──
// iOS asks permission, and only from a tap: call requestTilt() from a click handler. tilt.on says whether it is live.
export const tilt = { x: 0, y: 0, on: false, needsPermission: typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function" };
let tiltBase = null;
function onOrient(e) {
  if (e.gamma == null || e.beta == null) return;
  if (!tiltBase) tiltBase = { g: e.gamma, b: e.beta };
  // the rest angle follows how the phone is held, slowly (a few seconds), so any holding angle works
  tiltBase.g += (e.gamma - tiltBase.g) * 0.005;
  tiltBase.b += (e.beta - tiltBase.b) * 0.005;
  tilt.x = clamp((e.gamma - tiltBase.g) / 14, -1, 1);
  tilt.y = clamp((e.beta - tiltBase.b) / 14, -1, 1);
  tilt.on = true;
}
export async function requestTilt() {
  try {
    if (tilt.needsPermission) {
      const r = await DeviceOrientationEvent.requestPermission();
      if (r !== "granted") return false;
    }
    addEventListener("deviceorientation", onOrient, { passive: true });
    emit("tilt", true);
    return true;
  } catch {
    return false;
  }
}
// where no permission is needed (Android), the tilt is simply there on touch screens
if (touch && !tilt.needsPermission && typeof DeviceOrientationEvent !== "undefined") addEventListener("deviceorientation", onOrient, { passive: true });
/** Recentre the tilt on how the phone is held now. */
export const recentreTilt = () => (tiltBase = null);

/** Swap the tab's icon (an SVG string). */
export function setFavicon(svg) {
  let link = document.querySelector('link[rel="icon"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    document.head.append(link);
  }
  link.type = "image/svg+xml";
  link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

// ── the stages on the page (one per scene canvas), for page-wide behaviours: the cursor names the plane under the
// pointer (d.pick), planes swing a little on their wires with the scroll (d.set({ swing })), a long press parts the
// planes where a section allows it (hold: true). A section registers its Diorama when it makes it and unregisters
// when it destroys it. ──
export const stages = new Set();
export function addStage(d, { hold = false, label = true } = {}) {
  const s = { d, canvas: d.canvas, hold, label };
  stages.add(s);
  emit("stages", s);
  return () => {
    stages.delete(s);
    emit("stages", s);
  };
}

// ── the rooms, in the order of the walk: what the shell calls each [data-room] (tab titles, the plan, the citation on
// copy, the guide). guide/key/scene only for the five works. ──
export const ROOMS = {
  entrance: { name: "Entrance", title: "The Threshold", guide: 101, key: "1", scene: "arch", cue: "Perspective" },
  hang: { name: "Introduction", title: "The scenery dock" },
  noon: { name: "Room I", title: "Noon", guide: 102, key: "2", scene: "valley", cue: "Air" },
  above: { name: "Room II", title: "Above", guide: 103, key: "3", scene: "astronaut", cue: "Scale" },
  print: { name: "Room III", title: "Winter Print", guide: 104, key: "4", scene: "fuji", cue: "Order" },
  reach: { name: "Room IV", title: "The Reach", guide: 105, key: "5", scene: "figure", cue: "Light" },
  behind: { name: "Conservation", title: "Behind the planes" },
  take: { name: "The Print Room", title: "Take one home" },
  edition: { name: "The edition", title: "Acrylic and oak" },
  visit: { name: "Visit", title: "Out the same door" },
};
/** The room a guide number (101–105) belongs to, or null. */
export const roomOfGuide = (n) => Object.keys(ROOMS).find((id) => ROOMS[id].guide === Number(n)) ?? null;

/** Late opening: from 22:00 until the small hours, local time (?late pretends it is). */
export const isLate = (d = new Date()) => /[?&]late\b/.test(location.search) || d.getHours() >= 22 || d.getHours() < 5;

/** A quiet note at the foot of the screen (polite to screen readers), gone after a few seconds. (Typographic
 *  apostrophes and quotes, please: it is set as wall text.) A note about a painting names it (avoid: its canvas), and
 *  then never hangs over it (ui.js). */
export const toast = (text, { duration = 4, avoid = null } = {}) => emit("toast", { text, duration, avoid });

// ── works taken home (downloaded): the gallery's red dot appears beside them everywhere, and stays for the next visit ──
export const taken = new Set();
try {
  for (const id of JSON.parse(localStorage.getItem("loggia:taken") || "[]")) taken.add(id);
} catch {}
export function take(id) {
  if (taken.has(id)) return;
  taken.add(id);
  try {
    localStorage.setItem("loggia:taken", JSON.stringify([...taken]));
  } catch {}
  emit("taken", id);
}

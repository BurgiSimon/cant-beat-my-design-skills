// Fieldnote — shared helpers. Every module imports what it needs from here; nothing here touches a section.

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
/** The page's wind: the cover's (right and a little away, about 25° off the frame). Unit vector, screen space. */
export const WIND = { x: 0.905, y: -0.12, angle: Math.atan2(-0.12, 0.905) };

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
/** Scroll to an element, a selector or a y position (glides with Lenis, jumps under reduced motion). */
export function scrollTo(target, opts = {}) {
  const el = typeof target === "string" ? document.querySelector(target) : target;
  if (lenis) lenis.scrollTo(el ?? target, { offset: opts.offset ?? 0, duration: opts.duration ?? 1.6 });
  else if (typeof target === "number") window.scrollTo({ top: target, behavior: calm ? "auto" : "smooth" });
  else el?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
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
    console.error(`[fieldnote] ${name}:`, err);
  }
}

/** Event bus between modules ("intro:done", "hero:gust", "hero:sow", "sound", "scroll:jump"). */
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
      localStorage.setItem("fieldnote:sound", this.on ? "on" : "off");
    } catch {}
    emit("sound", this.on);
  },
};
try {
  sound.on = localStorage.getItem("fieldnote:sound") === "on";
} catch {}

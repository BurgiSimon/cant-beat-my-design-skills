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
// out of the window (pointerout with nowhere to go): the pointer is not on the page any more
addEventListener("pointerout", (e) => !e.relatedTarget && (pointer.active = false), { passive: true });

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
/** Where a section lands: its top at the top of the screen (its own opening margin clears the masthead). The same
 *  rule for a click, a deep link and Back (CSS gives the sections a scroll-margin that undoes the scroll-padding
 *  kept for focus); anything else lands below the masthead, as the browser would put it. Document y, px. */
export function landing(el) {
  const cs = getComputedStyle(html);
  const pad = (parseFloat(cs.scrollPaddingTop) || 0) + (parseFloat(getComputedStyle(el).scrollMarginTop) || 0);
  return Math.max(0, Math.round(el.getBoundingClientRect().top + scrollY - pad));
}
/** A section that pins its content shows what is inside it at scroll positions of its own: a card in the clouds' climb
 *  is in front of you at a point in the pin, not where its box happens to lie. Such a section says where, for its own
 *  targets: places.set(root, (target) => y), root its [data-module] element, y the document y at which that target is
 *  shown, or null for the page's one rule (landing()). A deep link, the place kept for it, and an in-page link all
 *  ask here (arrival()). */
export const places = new Map();
/** Where a link to el arrives: its section's own place for it, or landing(). Document y, px. */
export function arrival(el) {
  const place = places.get(el.closest("[data-module]"));
  let y = null;
  try {
    y = place?.(el);
  } catch (err) {
    console.error("[fieldnote] place:", err);
  }
  return Number.isFinite(y) ? Math.max(0, Math.round(y)) : landing(el);
}
/** Scroll to an element, a selector or a y position (glides with Lenis, jumps under reduced motion); an element
 *  arrives where its section shows it (arrival()). This is the way to glide: a section that moves the page itself
 *  goes through here, or says "scroll:jump" before it does (below). An element is looked for again when the glide
 *  ends: a page that changed length on the way (a late image, a pin measured again) is put right with a short second
 *  glide. The page saying "scroll:jump" first keeps the masthead from taking the glide for reading down. */
export function scrollTo(target, opts = {}) {
  const el = typeof target === "string" ? document.querySelector(target) : typeof target === "number" ? null : target;
  const offset = opts.offset ?? 0;
  const y = () => (el ? arrival(el) - offset : target);
  emit("scroll:jump");
  if (lenis) {
    lenis.resize(); // its limit is measured on a debounced observer, and may be short of a page that just grew
    let checked = false;
    const check = () => {
      if (checked || !el) return;
      checked = true;
      lenis.resize();
      if (Math.abs(y() - lenis.scroll) > 2) lenis.scrollTo(y(), { duration: 0.6 });
    };
    lenis.scrollTo(y(), { duration: opts.duration ?? 1.6, onComplete: check });
  } else window.scrollTo({ top: y(), behavior: calm ? "auto" : "smooth" });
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

/** Turn a short label over into place, the way a split-flap or a teleprinter settles: the figures and letters that
 *  change turn (a figure as figures, a letter as letters of its case) and come to rest from left to right; the rest
 *  (spaces, points, commas, °, £) stands still. The label is its final length from the first frame and keeps its
 *  spans, so nothing reflows: in a monospaced face letters and figures turn, elsewhere only tabular figures (.tnum)
 *  do and everything else is simply set. A newer call, or anything else that writes the label, wins; the text asked
 *  for is always the one left. Under reduced motion it is set at once. */
const scrambling = new WeakMap(); // el → the run turning it over: { text, end }
const TURN = { d: "0123456789", u: "ABCDEFGHIJKLMNOPQRSTUVWXYZ", l: "abcdefghijklmnopqrstuvwxyz" };
export function scramble(el, text = el.textContent, { duration = 0.9 } = {}) {
  if (!el) return;
  text = String(text);
  const prev = scrambling.get(el);
  prev?.end();
  // the label as text nodes, so its spans and their classes stay; a label of another length becomes one text node
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let nodes = [];
  for (let n; (n = walker.nextNode()); ) nodes.push(n);
  const from = prev ? prev.text : nodes.map((n) => n.data).join("");
  if (nodes.map((n) => n.data).join("").length !== text.length) {
    if (nodes.length === 1) nodes[0].data = text;
    else el.textContent = text;
    nodes = el.firstChild ? [el.firstChild] : [];
  }
  const sizes = nodes.map((n) => n.data.length);
  const write = (s) => {
    let i = 0;
    nodes.forEach((n, k) => {
      const part = s.slice(i, (i += sizes[k]));
      if (n.data !== part) n.data = part;
    });
    return s;
  };
  // what may turn where: letters only in a monospaced face, figures where they are all one width
  const kinds = [];
  nodes.forEach((n, k) => {
    const cs = getComputedStyle(n.parentElement || el);
    const mono = /mono/i.test(cs.fontFamily);
    const tab = mono || /tabular-nums/.test(cs.fontVariantNumeric);
    for (let j = 0; j < sizes[k]; j++) kinds.push({ mono, tab });
  });
  const same = text === from;
  const turns = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const kind = c >= "0" && c <= "9" ? kinds[i].tab && "d" : c >= "A" && c <= "Z" ? kinds[i].mono && "u" : c >= "a" && c <= "z" ? kinds[i].mono && "l" : null;
    if (kind && (same || c !== from[i])) turns.push([i, TURN[kind]]);
  }
  if (calm || !turns.length || duration <= 0) {
    write(text);
    return;
  }
  const chars = [...text];
  const total = duration * 1000;
  const start = performance.now();
  let shown = "";
  let roll = -1;
  let stop = null;
  const run = {
    text,
    end() {
      stop?.();
      clearTimeout(late);
      if (scrambling.get(el) === run) scrambling.delete(el);
    },
  };
  const frame = () => {
    // written over by someone else, or gone: theirs stands
    if (!el.isConnected || (shown && el.textContent !== shown)) return run.end();
    const t = performance.now() - start;
    const p = Math.min(1, t / total);
    const settled = p >= 1 ? turns.length : Math.floor(p * turns.length);
    // the unsettled characters turn about twenty times a second: a flutter, not a flicker
    const r = Math.floor(t / 48);
    turns.forEach(([i, set], k) => {
      if (k < settled) chars[i] = text[i];
      else if (r !== roll) {
        let c = set[(Math.random() * set.length) | 0];
        if (c === text[i]) c = set[(set.indexOf(c) + 1 + ((Math.random() * (set.length - 1)) | 0)) % set.length];
        chars[i] = c;
      }
    });
    roll = r;
    shown = write(chars.join(""));
    if (p >= 1) run.end();
  };
  // the loop sleeps with a hidden tab; the final text is set on time all the same
  const late = setTimeout(() => {
    if (scrambling.get(el) !== run) return;
    if (el.isConnected && (!shown || el.textContent === shown)) write(text);
    run.end();
  }, total + 120);
  scrambling.set(el, run);
  frame();
  if (scrambling.get(el) === run) stop = loop(frame);
}

/** The moment Issue 14 is out: 09:00 in London (GMT) on Monday 21 December 2026, the winter solstice. Until then the
 *  page pre-sells it (and says so without scripts); from then on it sells it. */
export const RELEASE = Date.UTC(2026, 11, 21, 9);
export const isOut = () => Date.now() >= RELEASE;
/** Call fn once, when the issue is out: now if it already is, or at that minute if the page is still open then. */
export function whenOut(fn) {
  if (isOut()) return void fn();
  let done = false;
  let timer = 0;
  const check = () => {
    clearTimeout(timer);
    if (done) return;
    if (isOut()) {
      done = true;
      document.removeEventListener("visibilitychange", check);
      fn();
      return;
    }
    // a timer is held to about 24 days; a laptop asleep over the moment is caught when the tab is seen again
    timer = setTimeout(check, Math.min(RELEASE - Date.now() + 250, 2 ** 31 - 1));
  };
  document.addEventListener("visibilitychange", check);
  check();
}

/** A module of the page, fetched and evaluated once. The boot asks for every one at the start; asking again gets the
 *  same promise, already settled (a second import() would walk the module's graph again, a task at every step). */
const modules = new Map();
export function load(name) {
  if (!modules.has(name)) modules.set(name, import(`./${name}.js`));
  return modules.get(name);
}
/** Run a section module safely: one broken module never takes the page down. */
export async function run(name, root) {
  try {
    const mod = await load(name);
    await mod.default?.(root);
  } catch (err) {
    console.error(`[fieldnote] ${name}:`, err);
  }
}

/** Event bus between modules ("intro:done", "hero:gust", "hero:sow", "sound", "wind:gust", and "scroll:jump": the page
 *  is moving itself, said just before it does (scrollTo says it; a section that glides or drags the page on its own
 *  says it too): the masthead does not tuck on the way. { arrive: true } when the move is on its way to something the
 *  reader asked for (an in-page link, an index): the masthead comes back as well). */
const bus = new EventTarget();
export const emit = (type, detail) => bus.dispatchEvent(new CustomEvent(type, { detail }));
export const on = (type, fn) => bus.addEventListener(type, (e) => fn(e.detail));

// ── sound: off until the visitor switches it on (header); the choice is kept for this tab (sessionStorage): a visit
// weeks later starts quiet, and even in this tab nothing sounds before a click or a key (see meadow/audio.js) ──
// Sections may make their own sounds with WebAudio, but only while sound.on, and they listen to on("sound", fn).
export const sound = {
  on: false,
  set(v) {
    this.on = !!v;
    try {
      sessionStorage.setItem("fieldnote:sound", this.on ? "on" : "off");
    } catch {}
    emit("sound", this.on);
  },
};
try {
  sound.on = sessionStorage.getItem("fieldnote:sound") === "on";
} catch {}

// ── one quiet wind for the whole page: the cover's "force 4, gusting 5" ──
// Every 25 to 70 seconds (the same rhythm on every visit) a gust goes down the page, and with every gust the cover
// sends: on("wind:gust", ({ strength }) => …), strength 0.4 to 1. Whatever is on screen may answer it, briefly (under a
// second, easing out, through loopWhileVisible), and no more than one thing a screen. Never under reduced motion, never
// while the tab is hidden.
if (!calm) {
  let n = 0;
  let timer = 0;
  const next = () => {
    clearTimeout(timer);
    timer = setTimeout(blow, (25 + 45 * rnd(n * 3 + 11)) * 1000);
  };
  const blow = () => {
    if (!document.hidden) emit("wind:gust", { strength: 0.4 + 0.45 * rnd(n * 3 + 12), n });
    n++;
    next();
  };
  on("hero:gust", () => {
    emit("wind:gust", { strength: 1, n: n++, from: "cover" });
    next();
  });
  next();
}

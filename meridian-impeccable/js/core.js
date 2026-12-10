// Meridian — shared helpers. Every module imports what it needs from here; nothing here touches a section.

export const html = document.documentElement;
export const calm = html.classList.contains("is-calm"); // reduced motion (or ?reduced): no animation, all content shown
export const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
// the room a classic scrollbar takes (0 for an overlay one), measured on a probe so an open modal cannot hide it: an
// open modal keeps that room as padding (95-dialogs.css). Zooming changes it, and zooming fires resize.
const measureBars = () => {
  const p = document.createElement("div");
  p.style.cssText = "position:absolute;top:0;left:0;width:60px;height:60px;overflow:scroll;visibility:hidden";
  document.body.append(p);
  html.style.setProperty("--sbw", `${p.offsetWidth - p.clientWidth}px`);
  p.remove();
};
measureBars();
html.classList.add("is-measured");
addEventListener("resize", measureBars);
// who holds the page still (see stopScroll): the menu, and each open slip or note
const holds = new Set();
const modal = () => document.querySelector("dialog:modal");
// a slip opened before the scripts ran (through its command) holds the page already, until it closes
const early = modal();
if (early) {
  holds.add(early);
  html.classList.add("is-held");
  early.addEventListener("close", () => resumeScroll(early), { once: true });
}
export const gsap = window.gsap || null;
// under calm nothing pins or scrubs: ScrollTrigger (which switches itself on as it loads) is switched off, so its rAF
// and 250ms timer stop, and it is not handed out, so every section takes its resting path
if (calm) window.ScrollTrigger?.disable?.();
export const ScrollTrigger = (!calm && window.ScrollTrigger) || null;
if (gsap && ScrollTrigger) gsap.registerPlugin(ScrollTrigger);
// ScrollTrigger keeps a requestAnimationFrame of its own going for as long as it is enabled (its _rafBugFix, which
// keeps scroll events on time for what it pins and scrubs). Parked on a paragraph, that loop only makes the browser
// build and commit a frame nobody needs, every frame. Its frames are held unless the page has moved in the last moment
// AND a pinned or scrubbed trigger is within a screen of the window; the first scroll, wheel, touch or key near one
// lets it run again before that frame. Everything else about ScrollTrigger is untouched.
if (ScrollTrigger) {
  const native = window.requestAnimationFrame.bind(window);
  let held = null;
  let ranges = []; // each pinned or scrubbed trigger's run, widened by a screen either side
  let movedAt = performance.now();
  let y = 0; // the scroll as the last scroll event left it (no read of the layout from inside a frame)
  const wanted = () => performance.now() - movedAt < 1200 && ranges.some(([a, b]) => y >= a && y <= b);
  window.requestAnimationFrame = function requestAnimationFrame(cb) {
    if (cb?.name === "_rafBugFix" && !wanted()) {
      held = cb;
      return 0;
    }
    return native(cb);
  };
  const resume = () => {
    if (!held || !wanted()) return;
    const cb = held;
    held = null;
    native(cb);
  };
  const moved = (e) => {
    movedAt = performance.now();
    if (e.type === "scroll" && (e.target === document || e.target === window)) y = scrollY;
    resume();
  };
  for (const type of ["scroll", "wheel", "touchstart", "touchmove", "keydown", "pointerdown"])
    addEventListener(type, moved, { passive: true, capture: true });
  ScrollTrigger.addEventListener("refresh", () => {
    const h = innerHeight;
    ranges = ScrollTrigger.getAll()
      .filter((t) => t.vars.pin || t.vars.scrub)
      .map((t) => [t.start - h, t.end + h]);
    y = scrollY;
    movedAt = performance.now(); // a refresh can move pins: let the loop see it through
    resume();
  });
}

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
/** Frame-rate independent easing toward a target: damp(current, target, 8, dt) */
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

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

// ── the pointer, shared: page coords, normalised (-1..1 from the centre), and its speed ──
export const pointer = { x: innerWidth / 2, y: innerHeight / 2, nx: 0, ny: 0, vx: 0, vy: 0, active: false };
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
    pt = now;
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
  lenis = new window.Lenis({ duration: 1.15, easing: (t) => 1 - Math.pow(1 - t, 4), smoothWheel: true });
  window.__lenis = lenis; // for tools/shoot.mjs
  if (html.classList.contains("is-held")) lenis.stop();
  if (gsap && ScrollTrigger) {
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  } else {
    loop((t) => lenis.raf(t * 1000));
  }
  return lenis;
}
/** The scroll position that brings el's top where the browser itself would: under the page's scroll-padding-top and
 *  el's own scroll-margin-top, clamped to the page. Clicks, deep links and native jumps all land here. */
export function landingY(el) {
  const pad = parseFloat(getComputedStyle(html).scrollPaddingTop) || 0;
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  const max = Math.max(0, html.scrollHeight - innerHeight);
  return clamp(Math.round(el.getBoundingClientRect().top + scrollY - pad - margin), 0, max);
}
// Below the first screen, each section's module starts as the section comes near, or when the page is idle (main.js).
// A jump to a place below a section that has not started waits for every section above it to start: a pin has made
// its room, a set of tabs has closed up, and the landing is where it should be. upTo(el) is that wait (a promise), or
// null when there is nothing to wait for.
let ahead = null;
export const startsUpTo = (fn) => (ahead = fn);
export const upTo = (el) => (ahead && el instanceof Element ? ahead(el) : null);
/** A moment when the page has nothing else to do (or after timeout ms at the latest). */
export const idle = (timeout = 400) =>
  new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout }) : setTimeout(r, 16)));
/** Scroll to an element, a selector or a y position (glides with Lenis, jumps under reduced motion). An element lands
 *  where the browser would put it (landingY); offset moves that. */
export function scrollTo(target, opts = {}) {
  const el = typeof target === "string" ? document.querySelector(target) : target;
  const wait = upTo(el);
  if (wait) return void wait.then(() => scrollTo(el, opts));
  const y = typeof target === "number" ? target : el instanceof Element ? landingY(el) : null;
  if (y == null) return;
  const top = Math.max(0, y + (opts.offset ?? 0));
  if (lenis) lenis.scrollTo(top, { duration: opts.duration ?? 1.4 });
  else window.scrollTo({ top, behavior: calm ? "auto" : "smooth" });
}
// while a modal or the menu is open the page holds still (html.is-held, 95-dialogs.css): no scroll, and where a
// scrollbar takes room the page keeps that room, so nothing behind moves or reflows. Each holder lets go for itself
// (by: the menu, the dialog), and the page moves again once none is left: a note's drawer that lets go only after it
// has slid out does not let go of the menu opened meanwhile.
export const stopScroll = (by = "page") => {
  holds.add(by);
  html.classList.add("is-held");
  lenis?.stop();
};
// (nor while a modal is still open that took no hold: one opened through its command before its module ran).
// Lenis starts first, while the hold still keeps the width: its start reads the scroll, and a read between the two
// would lay the page out once at the full width, where scroll anchoring moves the page by hundreds of pixels
export const resumeScroll = (by = "page") => {
  holds.delete(by);
  if (holds.size || modal()) return;
  lenis?.start();
  html.classList.remove("is-held");
};

/** Run a section module safely: one broken module never takes the page down. */
export async function run(name, root) {
  try {
    const mod = await import(`./${name}.js`);
    await mod.default?.(root);
  } catch (err) {
    console.error(`[meridian] ${name}:`, err);
  }
}

/** Event bus between modules (e.g. the intro telling the hero to play). */
const bus = new EventTarget();
export const emit = (type, detail) => bus.dispatchEvent(new CustomEvent(type, { detail }));
export const on = (type, fn) => bus.addEventListener(type, (e) => fn(e.detail));

// ── the reader keeps their place when the width changes ──
// A new width reflows every section above the view by hundreds of pixels, and the page settles in steps (pins,
// fonts, scripts), so the browser's own scroll anchoring loses the place. Remember where the view is (the block that
// crosses a third of its height, and how far through it), and put that back while the page settles at the new width.
const LINE = 1 / 3;
let mark = null;
// a block the place can be kept by: one in the flow (not fixed, sticky or absolute, not inline), and not a pin's
// wrapper, which the pins build again whenever they come or go, so it would not be there to come back to
const flows = (el) => {
  if (!(el instanceof HTMLElement) || el.classList.contains("pin-spacer")) return false;
  const cs = getComputedStyle(el);
  return /^(static|relative)$/.test(cs.position) && !/^(inline|contents|none)/.test(cs.display);
};
// the block across the line y (in the window), or, where the line falls in a gap between blocks, the nearest one
const across = (els, y) => {
  let near = null;
  let gap = 80; // (no further than a gap in a list or a grid)
  for (const el of els) {
    if (!(el instanceof HTMLElement)) continue;
    const r = el.getBoundingClientRect();
    if (r.height < 24) continue;
    const d = r.top > y ? r.top - y : r.bottom <= y ? y - r.bottom : 0;
    if (d === 0 && flows(el)) return { el, inside: true };
    if (d > 0 && d < gap && flows(el)) (near = el), (gap = d);
  }
  return near && { el: near, inside: false };
};
// where a block sits in the page's layout, before any transform (a card mid-reveal is still sliding in). A pinned
// frame is fixed to the window and its offsets end there: it is measured from its spacer, which keeps its place.
const laid = (el) => {
  let top = 0;
  for (let n = el; n; n = n.offsetParent) {
    const spacer = !n.offsetParent && n.parentElement?.classList.contains("pin-spacer") && n.parentElement;
    if (spacer) return { top: top + laid(spacer).top, height: el.offsetHeight };
    top += n.offsetTop;
  }
  return { top, height: el.offsetHeight };
};
// Where the reader is going: mid-glide (a wheel's ease, a link's journey) where the glide ends. Lenis (1.3) keeps that
// in its animator, as targetScroll follows a link's glide frame by frame.
const heading = () => {
  const glide = lenis?.animate;
  return glide?.isRunning && typeof glide.to === "number" ? glide.to : scrollY;
};
function remember() {
  const at = heading();
  const line = innerHeight * LINE;
  const y = line + at - scrollY; // the line where the glide ends, in the window as it is now
  const max = html.scrollHeight - innerHeight;
  if (at < 1) return (mark = { top: true });
  if (at > max - 1) return (mark = { end: true });
  const hit = across(document.querySelectorAll("main > *, body > .footer"), y);
  if (!hit?.inside) return (mark = null);
  // and inside it, the smallest block across the line: how far through it the line is. Between two blocks (the gap
  // in a list), the nearer one, and how far the line is from its top.
  // Not into a title: its words are the smallest block worth keeping. The way down is kept too, each block with how
  // far through it the line is, for when the smallest is gone or hidden at another width.
  const up = [];
  let el = hit.el;
  let inside = true;
  for (let i = 0, kid; i < 6 && inside && !el.hasAttribute("data-split") && (kid = across(el.children, y)); i++) {
    const b = laid(el);
    up.push([el, (at + line - b.top) / b.height]);
    ({ el, inside } = kid);
  }
  const b = laid(el);
  mark = inside ? { el, up, f: (at + line - b.top) / b.height } : { el, up, px: at + line - b.top };
}
// the scroll that puts the mark back on the line
function placeOf(m) {
  const max = Math.max(0, html.scrollHeight - innerHeight);
  if (!m.el) return m.top ? 0 : max;
  // (gone, or hidden at this width: the nearest block above it still shown stands in, from as far through it)
  const shown = (el) => el.isConnected && el.getClientRects().length;
  let [el, f] = [m.el, m.f];
  for (let i = m.up.length; !shown(el) && i--; ) [el, f] = m.up[i];
  const b = laid(el);
  const into = el === m.el ? (m.px ?? f * b.height) : f * b.height;
  return clamp(Math.round(b.top + into - innerHeight * LINE), 0, max);
}
function restore() {
  if (!mark) return;
  const y = placeOf(mark);
  if (Math.abs(y - scrollY) < 1) return;
  if (lenis) {
    lenis.resize(); // its limit is measured on a debounce: the page has just changed length
    lenis.scrollTo(y, { immediate: true, force: true });
  } else window.scrollTo({ top: y, behavior: "instant" });
  emit("scroll:jump");
  ScrollTrigger?.update();
}
/** Set while something else keeps the place: main.js holding a deep link's landing. */
export const keeper = { off: false };
let width = innerWidth;
let settling = 0; // when the width last changed, while its place is being kept (0: not)
let measured = true; // the pins have measured the new width (they do on their own clock, and then grow or shrink the page)
let quiet = 0;
let runs = 0;
const settle = () => {
  restore();
  clearTimeout(quiet);
  const run = ++runs;
  // (ended after the scroll that restore made has been seen, so the mark stays the reader's own: a way back returns)
  const end = () => requestAnimationFrame(() => requestAnimationFrame(() => run === runs && (settling = 0)));
  // done once the pins have measured and the page has not changed for a moment (or two seconds after the width last
  // changed, whatever moves)
  if (performance.now() - settling > 2000) return end();
  quiet = setTimeout(function wait() {
    restore();
    if (!measured && performance.now() - settling < 2000) return (quiet = setTimeout(wait, 250));
    end();
  }, 250);
};
// the visitor moving the page ends it: their place is wherever they take it
for (const type of ["wheel", "touchmove", "keydown", "pointerdown"])
  addEventListener(type, () => settling && ((settling = 0), clearTimeout(quiet)), { passive: true });
// A new mark at every scroll the reader makes. A scroll that leaves the page where the mark puts it is the browser
// keeping the place through a late change of layout: the mark stays, and with it a block hidden at this width, so a
// way back to the width that shows it returns exactly. (A frame's resize comes before its scroll events, so no mark is
// taken at a new width before the settle has begun.)
addEventListener(
  "scroll",
  () => {
    if (settling || (mark && Math.abs(placeOf(mark) - heading()) < 2)) return;
    remember();
  },
  { passive: true },
);
addEventListener("resize", () => {
  // (a phone's toolbar coming and going changes the height alone: the layout keeps its width and its place)
  if (innerWidth === width) return;
  width = innerWidth;
  if (keeper.off) return;
  // (timed from the latest step: a window dragged wider for longer than the cap is still settling)
  settling = performance.now();
  measured = !ScrollTrigger;
  settle();
});
if (window.ResizeObserver) new ResizeObserver(() => settling && settle()).observe(document.body);
// (the pins measure again on their own clock after a resize, and keep the scroll's pixels, not the place)
ScrollTrigger?.addEventListener("refresh", () => {
  if (!settling) return;
  measured = true;
  settle();
});
addEventListener("load", () => setTimeout(remember, 0), { once: true });
remember();

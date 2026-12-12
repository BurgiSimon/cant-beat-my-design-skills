// Fieldnote — entry. The page-wide modules run first; then each [data-module="name"] gets js/<name>.js (default export
// init(root)), in page order, one task each. The intro starts right after the hero (it plays what the hero has set up)
// while the sections set themselves up behind it.
import { $$, load, run, startScroll, ScrollTrigger, calm, html, lenis, emit, arrival } from "./core.js";

const GLOBAL = ["ui", "header", "reveals"];

// ── where the reader is, kept ──
// One rule for landing anywhere on the page (a link, a deep link, Back): the section's top at the top of the screen,
// its own opening margin clearing the masthead (core.js landing()); a section that pins its content says where its
// own targets are shown (core.js places, arrival()). The pins change the page's length whenever it is measured again
// (fonts, late images, a resize, a phone turned on its side, a pin that comes or goes with a breakpoint), and the same
// scrollY then points somewhere else. So the reader's place is kept as a place in the page: the progress through the
// pin they are in, or the share of the section they are reading; after every measure the page is put back there.
const INPUT = ["wheel", "touchstart", "keydown", "pointerdown"];
let touched = false;
for (const type of INPUT) addEventListener(type, () => (touched = true), { once: true, passive: true });
let sections = [];
let anchor = null;
let frozen = false; // while the layout is changing under the reader (a resize, a refresh), the last place stands
const box = (el) => (el.parentElement?.classList.contains("pin-spacer") ? el.parentElement : el);
const now = () => (lenis ? lenis.scroll : scrollY);

function mark() {
  if (frozen) return;
  const pin = ScrollTrigger?.getAll().filter((st) => st.pin && st.isActive && st.end > st.start).pop();
  if (pin) {
    anchor = { pin: pin.pin, p: pin.progress };
    return;
  }
  for (const s of sections) {
    const r = box(s).getBoundingClientRect();
    if (r.height && r.top <= 0.5 && r.bottom > 0.5) {
      anchor = { el: s, f: -r.top / r.height };
      return;
    }
  }
}
function placeOf(a) {
  if (a.at) return arrival(a.at); // a deep link's target, until the reader moves: wherever it is shown now
  if (a.pin) {
    const st = ScrollTrigger?.getAll().find((t) => t.pin === a.pin && t.end > t.start);
    if (st) return st.start + a.p * (st.end - st.start);
    // the pin is gone at this width (laid flat): the same share of its section
    const s = a.pin.closest("[data-module]") || a.pin;
    const r = box(s).getBoundingClientRect();
    return r.top + scrollY + a.p * Math.max(0, r.height - innerHeight);
  }
  const r = box(a.el).getBoundingClientRect();
  return r.top + scrollY + a.f * r.height;
}
function goTo(y) {
  y = Math.max(0, Math.round(y));
  lenis?.resize(); // its limit is measured on a debounced observer: after a refresh it is often a page short
  if (Math.abs(y - now()) < 2) return;
  if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
  else window.scrollTo(0, y);
  emit("scroll:jump");
  ScrollTrigger?.update();
}
function keep() {
  if (!anchor || html.classList.contains("is-intro")) return;
  if (lenis?.isScrolling === "smooth") return; // a glide to a link is on its way; it checks its own landing
  goTo(placeOf(anchor));
}

// A deep link (#clouds): the browser follows it before the pins above have made their room, and the sections above
// still settle for a moment. Land on the target again, and keep it there, until the visitor starts moving.
function deepTarget() {
  if (touched || !html.classList.contains("is-deep")) return null;
  try {
    return document.getElementById(decodeURIComponent(location.hash.slice(1)));
  } catch {
    return null;
  }
}
function land() {
  const target = deepTarget();
  if (!target) return;
  anchor = { at: target };
  goTo(arrival(target));
}
// It is taken there unseen (page.html sets is-landing; CSS hides the page under the masthead), and shown on the frame
// after the first landing, once every pin has made its room; or at once, if the reader moves first. Sections that
// would start work for a place they are only passing through wait for "page:landed".
let shown = false;
function show() {
  if (shown) return;
  shown = true;
  requestAnimationFrame(() => {
    html.classList.remove("is-landing");
    emit("page:landed");
  });
}
if (html.classList.contains("is-landing")) for (const type of INPUT) addEventListener(type, show, { once: true, passive: true });

function holdLanding() {
  if (!deepTarget() || !window.ResizeObserver) return;
  const ro = new ResizeObserver(() => land());
  ro.observe(document.querySelector("main") || document.body);
  const stop = () => ro.disconnect();
  setTimeout(stop, 4000);
  for (const type of INPUT) addEventListener(type, stop, { once: true, passive: true });
}

function watchPlace() {
  sections = $$("[data-module]").filter((el) => el.closest("main, footer") && !el.parentElement.closest("[data-module]"));
  let queued = 0;
  addEventListener(
    "scroll",
    () => {
      if (!queued) queued = requestAnimationFrame(() => ((queued = 0), mark()));
    },
    { passive: true },
  );
  let thaw = 0;
  const freeze = () => {
    frozen = true;
    clearTimeout(thaw);
    // a resize that the triggers ignore (a phone's toolbar) is followed by no refresh: let go after a moment
    thaw = setTimeout(() => ((frozen = false), mark()), 900);
  };
  addEventListener("resize", freeze);
  if (!ScrollTrigger) return;
  ScrollTrigger.addEventListener("refreshInit", freeze);
  ScrollTrigger.addEventListener("refresh", () => {
    clearTimeout(thaw);
    frozen = false;
    if (deepTarget()) land();
    else keep();
    mark();
  });
  mark();
}

// A breath between two pieces of the boot, so that no one task holds the page through all of them. While the intro
// plays, the next piece is an ordinary task (a message to ourselves), and the intro's frames take their turns between
// the sections at its own pace. Otherwise scheduler.yield() lets input and a frame that is due in and comes back ahead
// of other waiting work, so that the page is whole sooner (a deep link, a repeat visit).
const breathe = () =>
  globalThis.scheduler?.yield && !html.classList.contains("is-intro")
    ? scheduler.yield()
    : new Promise((resolve) => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = () => (port1.close(), resolve());
        port2.postMessage(0);
      });

async function boot() {
  const all = $$("[data-module]");
  // every module the page uses starts loading now, side by side; run() below then finds each one already there
  const names = new Set([...GLOBAL, ...all.flatMap((el) => el.dataset.module.split(/\s+/)), "intro"]);
  for (const name of names) load(name).catch(() => {});

  startScroll();
  for (const name of GLOBAL) {
    await run(name, document);
    await breathe();
  }

  // the hero first (the intro plays what it has set up), then the intro, which runs on its own from there; then the
  // sections behind it, one at a time and in page order, each in a task of its own, so that no one task holds the
  // page (or the intro's frames) through all of them, and every pin is made before the triggers below it
  const hero = all.find((el) => el.dataset.module === "hero");
  if (hero) await run("hero", hero);
  run("intro", document);
  // its module is the deepest (the field's whole graph): let it arrive, or the sections, coming back first from every
  // breath, would go ahead of it
  await load("intro").catch(() => {});
  for (const el of all) {
    if (el === hero) continue;
    for (const name of el.dataset.module.split(/\s+/)) {
      await breathe();
      await run(name, el);
    }
  }
  await breathe();

  watchPlace();
  if (ScrollTrigger) {
    // fonts and late images change heights: measure again once they are in. Sorted into page order first, in case a
    // section made a trigger out of turn (a pin measured late, a trigger made on a later event).
    const refresh = () => {
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
    };
    refresh();
    document.fonts?.ready.then(refresh);
    addEventListener("load", refresh, { once: true });
  } else land();
  holdLanding();
  show();
  if (calm) html.classList.add("is-ready");
}

boot();

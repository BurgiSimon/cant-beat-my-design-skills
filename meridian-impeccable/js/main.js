// Meridian — entry. The hero (the first screen) and the page-wide modules start together; every other
// [data-module="name"] gets js/<name>.js (default export init(root)) as it comes within a screen of the window, or,
// one section to an idle moment, in the page's order once the first screen is quiet. A deep link, or a jump from a
// link, first starts every section up to its target (core.upTo); so does a reader's own jump past sections that have
// not started yet (End, find in page, the scrollbar). What a section's start would change in the page's layout is
// there before it: its CSS lays a [data-waiting] section out as it will run, and a module whose layout is its own
// (the Workflows pin) exports prepare(root), called at boot, before the page is first measured.
import { $$, run, startScroll, ScrollTrigger, html, lenis, emit, landingY, keeper, startsUpTo, upTo, idle } from "./core.js";

const GLOBAL = ["ui", "header", "dialogs", "reveals"];

// A deep link (#fares) is followed by the browser before the pins above it have made their room. Land on the target
// again where the browser would have, and keep it there while the page settles, until the visitor moves.
const INPUT = ["wheel", "touchstart", "keydown", "pointerdown"];
let touched = false;
for (const type of INPUT) addEventListener(type, () => (touched = true), { once: true, passive: true });
function land() {
  if (touched || !html.classList.contains("is-deep")) return;
  let target = null;
  try {
    target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  } catch {}
  if (!target) return;
  // a journey's tab lives inside its section: land on the section, open the tab
  if (target.closest("[data-tab-target]")) {
    emit("journey", target.id);
    target = target.closest("section") || target;
  }
  // its reveals land now, without their slide: measured mid-slide, it would settle short of where it should
  for (let el = target.closest("[data-reveal]"); el; el = el.parentElement?.closest("[data-reveal]")) {
    el.style.transition = "none";
    el.classList.add("is-in");
    void el.offsetHeight;
    el.style.transition = "";
  }
  // where a click on a link to it lands (scroll-padding and scroll-margin, clamped to the page as it is now)
  const y = landingY(target);
  if (Math.abs(y - scrollY) < 2) return;
  if (lenis) {
    lenis.resize(); // its limit is measured on a debounce: a page that has just grown would clamp the jump short
    lenis.scrollTo(y, { immediate: true, force: true });
  } else window.scrollTo(0, y);
  emit("scroll:jump");
  ScrollTrigger?.update();
}
function holdLanding() {
  if (!html.classList.contains("is-deep") || touched || !window.ResizeObserver) return;
  // the whole body: growth anywhere above the target (or below it, for a target near the foot) moves the landing
  const ro = new ResizeObserver(() => land());
  ro.observe(document.body);
  // (a change of width meanwhile is this hold's to answer too: core.js's place keeper stands aside until it ends)
  keeper.off = true;
  const stop = () => {
    ro.disconnect();
    keeper.off = false;
  };
  setTimeout(stop, 4000);
  for (const type of INPUT) addEventListener(type, stop, { once: true, passive: true });
}

async function boot() {
  const sections = $$("[data-module]");
  // every module's code is fetched now, side by side; a section's init waits for the section
  const names = new Set([...GLOBAL, ...sections.flatMap((el) => el.dataset.module.split(/\s+/))]);
  const code = new Map([...names].map((name) => [name, import(`./${name}.js`).catch(() => null)]));

  startScroll();
  // the hero is the first screen: it starts now, beside the page-wide modules, not queued behind them
  const hero = sections.find((el) => el.dataset.module === "hero");
  const heroRun = hero ? run("hero", hero) : null;

  // ── the rest start on approach ──
  const later = sections.filter((el) => el !== hero);
  for (const el of later) el.setAttribute("data-waiting", ""); // (laid out as it will run: 60-journeys.css; 90-cta.css keeps its authored time unseen)
  // each prepare as soon as its code is here (awaited before the first measure)
  const prepared = Promise.all(
    later.flatMap((el) =>
      el.dataset.module.split(/\s+/).map(async (name) => {
        try {
          (await code.get(name))?.prepare?.(el);
        } catch (err) {
          console.error(`[meridian] ${name}:`, err);
        }
      }),
    ),
  );
  const started = new Map();
  const done = new Set();
  let ready = false;
  let refreshing = 0;
  // a section started after the first measure may have made room (a pin) or given some back (tabs): measure again
  const remeasure = () => {
    if (!ready || !ScrollTrigger) return;
    clearTimeout(refreshing);
    refreshing = setTimeout(() => {
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
    }, 80);
  };
  const start = (el) => {
    if (!started.has(el))
      started.set(
        el,
        Promise.all(el.dataset.module.split(/\s+/).map((name) => run(name, el))).then(() => {
          done.add(el);
          el.removeAttribute("data-waiting");
          remeasure();
        }),
      );
    return started.get(el);
  };
  // every section up to el (and el's own) started: null when they all have, else a promise, measured once they are
  startsUpTo((el) => {
    const need = later.filter((s) => s.contains(el) || s.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (need.every((s) => done.has(s))) return null;
    return Promise.all(need.map(start)).then(() => {
      if (!ScrollTrigger) return;
      clearTimeout(refreshing);
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
    });
  });
  const near = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        near.unobserve(e.target);
        start(e.target);
      }
    },
    { rootMargin: "100% 0px" },
  );

  for (const name of GLOBAL) await run(name, document);
  await heroRun;
  await prepared;
  for (const el of later) near.observe(el);

  // A reader who jumps past sections that have not started (End, PageDown, the scrollbar, find in page) starts every
  // one of them up to the window at once, through the path a link's jump takes, rather than one to an idle moment while
  // they read on: the page settles in one step and is measured once. (Their starts move nothing: the layout each
  // would change is there already, see above.) Read once a frame, and only until every section has started.
  let looking = 0;
  const jumped = () => {
    if (looking) return;
    looking = requestAnimationFrame(() => {
      looking = 0;
      const left = later.filter((s) => !started.has(s));
      if (!left.length) return removeEventListener("scroll", jumped);
      const passed = left.filter((s) => s.getBoundingClientRect().top < innerHeight);
      if (passed.length) upTo(passed[passed.length - 1]);
    });
  };
  addEventListener("scroll", jumped, { passive: true });

  // a deep link: the sections up to its target start before the first measure, so it lands once
  let deep = null;
  if (html.classList.contains("is-deep")) {
    try {
      deep = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    } catch {}
  }
  if (deep) await Promise.all(later.filter((s) => s.contains(deep) || s.compareDocumentPosition(deep) & Node.DOCUMENT_POSITION_FOLLOWING).map(start));

  if (ScrollTrigger) {
    const refresh = () => {
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
      land();
    };
    refresh();
    document.fonts?.ready.then(refresh);
    addEventListener("load", refresh, { once: true });
  } else land();
  holdLanding();
  ready = true;
  clearTimeout(window.__meridianFallback);
  html.classList.add("is-ready");
  try {
    sessionStorage.setItem("meridian:seen", "1");
  } catch {}

  // then, one section to an idle moment, in the page's order: by the time a reader scrolls on, it is all there
  await idle(2000);
  for (const el of later) {
    if (started.has(el)) continue;
    await idle(1000);
    await start(el);
  }
}

boot();

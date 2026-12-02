// Lansen — entry. The page-wide modules run first; then each [data-module="name"] gets js/<name>.js (default export
// init(root)), in page order. The intro starts right after the hero (it plays what the hero has set up) while the
// sections set themselves up behind it.
import { $$, run, startScroll, ScrollTrigger, calm, html, lenis, emit } from "./core.js";

const GLOBAL = ["ui", "header", "dialogs", "reveals"];

// A deep link (#pricing) is followed by the browser before the pins above it have made their room, and sections
// above it still settle for a moment (answers closing, a table folding away). Land on the target again where the
// browser would have (scroll-padding), and keep it there while the page settles, until the visitor starts moving.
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
  const pad = parseFloat(getComputedStyle(html).scrollPaddingTop) || 0;
  const y = Math.max(0, Math.round(target.getBoundingClientRect().top + scrollY - pad));
  if (Math.abs(y - scrollY) < 2) return; // already there (the browser keeps it there itself while it can)
  if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
  else window.scrollTo(0, y);
  emit("scroll:jump");
  ScrollTrigger?.update();
}
function holdLanding() {
  if (!html.classList.contains("is-deep") || touched || !window.ResizeObserver) return;
  const ro = new ResizeObserver(() => land());
  ro.observe(document.querySelector("main") || document.body);
  const stop = () => ro.disconnect();
  setTimeout(stop, 4000);
  for (const type of INPUT) addEventListener(type, stop, { once: true, passive: true });
}

async function boot() {
  const sections = $$("[data-module]");
  // every module the page uses starts loading now, side by side; run() below then finds each one already there
  // (a module that fails to load is reported by run())
  const names = new Set([...GLOBAL, ...sections.flatMap((el) => el.dataset.module.split(/\s+/)), "intro"]);
  for (const name of names) import(`./${name}.js`).catch(() => {});

  startScroll();
  for (const name of GLOBAL) await run(name, document);

  // the hero first (the intro waits on it), then the intro alongside the rest, which don't hold each other up
  const hero = sections.find((el) => el.dataset.module === "hero");
  if (hero) await run("hero", hero);
  run("intro", document);
  await Promise.all(
    sections
      .filter((el) => el !== hero)
      .flatMap((el) => el.dataset.module.split(/\s+/).map((name) => run(name, el))),
  );

  if (ScrollTrigger) {
    // fonts and late images change heights: measure again once they are in. The sections start in parallel, so a
    // pin is not guaranteed to be made before the triggers below it: sort them into page order first.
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
  if (calm) html.classList.add("is-ready");
}

boot();

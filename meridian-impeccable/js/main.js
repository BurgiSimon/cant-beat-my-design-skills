// Meridian — entry. The hero (the first screen) and the page-wide modules start together; then every other
// [data-module="name"] gets js/<name>.js (default export init(root)), side by side.
import { $$, run, startScroll, ScrollTrigger, html, lenis, emit, landingY, keeper } from "./core.js";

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
  const names = new Set([...GLOBAL, ...sections.flatMap((el) => el.dataset.module.split(/\s+/))]);
  for (const name of names) import(`./${name}.js`).catch(() => {});

  startScroll();
  // the hero is the first screen: it starts now, beside the page-wide modules, not queued behind them
  const hero = sections.find((el) => el.dataset.module === "hero");
  const heroRun = hero ? run("hero", hero) : null;
  for (const name of GLOBAL) await run(name, document);
  await heroRun;

  await Promise.all(
    sections.filter((el) => el !== hero).flatMap((el) => el.dataset.module.split(/\s+/).map((name) => run(name, el))),
  );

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
  clearTimeout(window.__meridianFallback);
  html.classList.add("is-ready");
  try {
    sessionStorage.setItem("meridian:seen", "1");
  } catch {}
}

boot();

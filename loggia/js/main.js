// Loggia — entry. The page-wide modules run first; then each [data-module="name"] gets js/<name>.js (default export
// init(root)), in page order: the entrance first (its preloader is the first thing anyone sees), then every other room
// side by side, none holding another up.
import { $$, run, startScroll, ScrollTrigger, calm, html, lenis, emit } from "./core.js";

const GLOBAL = ["ui", "header", "reveals"];

// A deep link (#print) is followed by the browser before the pins above it have made their room, and rooms above it
// still settle for a moment. Land on the target again where the browser would have (scroll-padding), and keep it there
// while the page settles, until the visitor starts moving.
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
  if (Math.abs(y - scrollY) < 2) return;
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

// which room the visitor is standing in: the [data-room] section across the middle of the screen. Sets
// html[data-room] (the header and the cursor take the room's colours from it) and emits "room" with the id.
function trackRooms() {
  const rooms = $$("main [data-room], body > footer[data-room]");
  let current = html.dataset.room || "entrance";
  const seen = new Map();
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) seen.set(e.target, e.isIntersecting);
      const here = rooms.find((r) => seen.get(r));
      const id = here?.dataset.room;
      if (id && id !== current) {
        current = id;
        html.dataset.room = id;
        emit("room", id);
      }
    },
    { rootMargin: "-50% 0px -50% 0px" },
  );
  rooms.forEach((r) => io.observe(r));
}

async function boot() {
  const sections = $$("[data-module]");
  // every module the page uses starts loading now, side by side; run() below then finds each one already there
  const names = new Set([...GLOBAL, ...sections.flatMap((el) => el.dataset.module.split(/\s+/))]);
  for (const name of names) import(`./${name}.js`).catch(() => {});

  startScroll();
  for (const name of GLOBAL) await run(name, document);
  trackRooms();

  const first = sections.find((el) => el.dataset.module === "entrance");
  if (first) await run("entrance", first);
  await Promise.all(
    sections
      .filter((el) => el !== first)
      .flatMap((el) => el.dataset.module.split(/\s+/).map((name) => run(name, el))),
  );
  emit("ready");

  if (ScrollTrigger) {
    // fonts and late images change heights: measure again once they are in. Rooms start in parallel, so a pin is not
    // guaranteed to be made before the triggers below it: sort them into page order first.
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
  // the entrance sets is-ready when its preloader hands over; without one (calm, a repeat visit) the page is ready now
  if (calm || !first) html.classList.add("is-ready");
  try {
    sessionStorage.setItem("loggia:seen", "1");
  } catch {}
}

boot();

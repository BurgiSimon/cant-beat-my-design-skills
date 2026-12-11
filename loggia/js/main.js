// Loggia — entry. The page-wide modules run first; then each [data-module="name"] gets js/<name>.js (default export
// init(root)), in page order: the entrance first (its preloader is the first thing anyone sees), then every other room
// side by side, none holding another up.
import { $$, run, startScroll, ScrollTrigger, calm, html, lenis, emit, topOf } from "./core.js";

const GLOBAL = ["ui", "header", "reveals"];

// A deep link (#print) is followed by the browser before the pins above it have made their room, and rooms above it
// still settle for a moment. Land on the target again (a room's top at the top of the screen, anything else below the
// header), and keep it there while the page settles, until the visitor starts moving. Lenis measures the page on its
// own clock: told to go further than the page was when it last looked, it stops short (the footer, 2,870 px short),
// so it measures again first, and every landing is checked a frame later and tried again while the page still grows.
const INPUT = ["wheel", "touchstart", "keydown", "pointerdown"];
let touched = false;
for (const type of INPUT) addEventListener(type, () => (touched = true), { once: true, passive: true });
let tries = 0;
let checking = 0;
function land() {
  if (touched || !html.classList.contains("is-deep")) return;
  let target = null;
  try {
    target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  } catch {}
  if (!target) return;
  const pad = target.matches("[data-room], main") ? 0 : parseFloat(getComputedStyle(html).scrollPaddingTop) || 0;
  const most = Math.max(0, html.scrollHeight - innerHeight);
  const y = Math.min(most, Math.max(0, Math.round(topOf(target) - pad)));
  if (Math.abs(y - scrollY) < 2) return;
  if (lenis) {
    lenis.resize();
    lenis.scrollTo(y, { immediate: true, force: true });
  } else window.scrollTo(0, y);
  emit("scroll:jump");
  ScrollTrigger?.update();
  // the page may not have been long enough yet: look again next frame (a bounded number of times)
  if (!checking && tries < 60) {
    tries++;
    checking = requestAnimationFrame(() => {
      checking = 0;
      land();
    });
  }
}
function holdLanding() {
  if (!html.classList.contains("is-deep") || touched || !window.ResizeObserver) return;
  const ro = new ResizeObserver(() => land());
  ro.observe(document.body);
  const stop = () => {
    ro.disconnect();
    ScrollTrigger?.removeEventListener("refresh", land);
  };
  // every refresh moves the pins, and every pin moves what is below it
  ScrollTrigger?.addEventListener("refresh", land);
  setTimeout(stop, 5000);
  for (const type of INPUT) addEventListener(type, stop, { once: true, passive: true });
}

// which room the visitor is standing in: the [data-room] section across the middle of the screen. Sets
// html[data-room] (the header and the cursor take the room's colours from it) and emits "room" with the id.
// One exception, and it is the entrance's pin: once its iris has made the whole screen the lit room beyond the door
// (html.is-through, set by the entrance), you are through the door and in the Introduction, though its section is
// still a screen away.
function trackRooms() {
  const rooms = $$("main [data-room], body > footer[data-room]");
  let current = html.dataset.room || "entrance";
  const seen = new Map();
  let across = null;
  const decide = () => {
    let id = across?.dataset.room;
    if (id === "entrance" && html.classList.contains("is-through")) id = "hang";
    if (id && id !== current) {
      current = id;
      html.dataset.room = id;
      emit("room", id);
    }
  };
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) seen.set(e.target, e.isIntersecting);
      across = rooms.find((r) => seen.get(r)) ?? across;
      decide();
    },
    { rootMargin: "-50% 0px -50% 0px" },
  );
  rooms.forEach((r) => io.observe(r));
  new MutationObserver(decide).observe(html, { attributes: true, attributeFilter: ["class"] });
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

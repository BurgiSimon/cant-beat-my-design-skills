// Puts the page together. One clock and one plant run everything: the picture, the desk below it, the timetable of the
// day and the grey screen all show the same minute and the same wind, and any of them can change it.
//
//   ?season=spring|summer|autumn|winter   else the visitor's own season
//   ?at=05:45                             the minute the picture opens at, else an hour that suits the theme
//   ?theme=light|dark                     for a link; not remembered

import { Clock, OPEN, opening } from "./clock.js";
import { Plant } from "./live/plant.js";
import { Stage } from "./stage.js";
import { mountDesk } from "./desk.js";
import { mountPicture } from "./picture.js";
import { wireForm } from "./form.js";

const html = document.documentElement, KEY = "mausplatte-theme";
const $ = (s, r = document) => r.querySelector(s);
const reduced = matchMedia("(prefers-reduced-motion: reduce)"), system = matchMedia("(prefers-color-scheme: dark)");

class App extends EventTarget {
  theme = html.dataset.theme === "dark" ? "dark" : "light";
  reduced = reduced.matches;
  paused = false;

  constructor() {
    super();
    const { season, min } = opening(this.theme);
    this.clock = new Clock({ season, min, running: !this.reduced });
    this.plant = new Plant();
    this.stage = new Stage({ canvas: $("[data-view]"), clock: this.clock, plant: this.plant, still: this.reduced });
    html.dataset.season = season;
  }

  /** One fresh picture, also when nothing moves. */
  nudge() {
    this.stage.nudge();
  }

  /** Says a line to screen readers. */
  say(text) {
    const el = $("[data-live]");
    el.textContent = "";
    clearTimeout(this.saying);
    this.saying = setTimeout(() => (el.textContent = text), 80);
  }

  /** The hour the picture runs to, over `dur` seconds; at once with reduced motion. */
  goTo(min, dur = 2.5) {
    this.clock.runTo(min, this.reduced ? 0 : dur);
    this.nudge();
  }

  setTheme(theme, { remember = false, run = true } = {}) {
    if (remember) try { localStorage.setItem(KEY, theme); } catch {}
    if (theme === this.theme) return;
    this.theme = html.dataset.theme = theme;
    this.showTheme();
    this.dispatchEvent(new Event("theme"));
    if (run) this.goTo(OPEN[this.clock.season][theme], 4);
  }

  showTheme() {
    $('meta[name="theme-color"]').content = this.theme === "dark" ? "#12161f" : "#dfe3e6";
  }

  setPaused(on) {
    this.paused = on;
    this.stage.awake = !on;
    if (!on) this.stage.still = false; // whoever asks for motion gets it, reduced or not
    this.clock.running = !on;
    html.classList.toggle("is-paused", on);
    for (const b of document.querySelectorAll("[data-pause]")) b.setAttribute("aria-pressed", String(on));
    this.dispatchEvent(new Event("pause"));
    this.nudge();
  }
}

const app = new App();
if (new URLSearchParams(location.search).has("debug")) window.app = app;

app.showTheme();
for (const b of document.querySelectorAll("[data-theme-toggle]")) b.addEventListener("click", () => app.setTheme(app.theme === "dark" ? "light" : "dark", { remember: true }));
system.addEventListener("change", () => {
  let own = null;
  try { own = localStorage.getItem(KEY); } catch {}
  if (!own) app.setTheme(system.matches ? "dark" : "light");
});
for (const b of document.querySelectorAll("[data-pause]")) b.addEventListener("click", () => app.setPaused(!app.paused));
if (app.reduced) app.setPaused(true);

mountPicture(app);
mountDesk(app);
wireForm();

// ── the bar: clear at the top of the picture, solid as soon as the headline comes under it; and which section is being read
const bar = $("[data-bar]");
new IntersectionObserver(([e]) => bar.toggleAttribute("data-solid", e.boundingClientRect.top < e.rootBounds.top), { rootMargin: `-${bar.offsetHeight}px 0px 0px`, threshold: [0, 1] }).observe($("[data-hero] h1"));
const links = new Map([...document.querySelectorAll(".nav a")].map((a) => [a.hash.slice(1), a]));
const reading = new IntersectionObserver(
  (list) => {
    for (const { target, isIntersecting } of list) links.get(target.id).toggleAttribute("data-here", isIntersecting);
    const here = [...links.values()].filter((a) => a.hasAttribute("data-here")).at(-1);
    for (const a of links.values()) a === here ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current");
  },
  { rootMargin: "-45% 0px -54%" }
);
for (const id of links.keys()) reading.observe(document.getElementById(id));

// ── the sections load what they need when they come near, or when somebody wants to get past them
const later = [];
const near = (sel, load) => {
  const el = $(sel);
  let got = null;
  const go = () => (got ??= (io.disconnect(), load().then((m) => m.mount(app, el)).catch((err) => console.error(err))));
  const io = new IntersectionObserver(([e]) => e.isIntersecting && go(), { rootMargin: "900px 0px" });
  io.observe(el);
  later.push({ el, go });
};
near("[data-barn]", () => import("./barn.js"));
near("[data-day]", () => import("./day.js"));
near("[data-mimic]", () => import("./mimic.js"));
near("[data-people]", () => import("./people.js"));
near("[data-foot]", () => import("./foot.js"));

// ── a link to a section. The ones above it have no height of their own until they are there, so they are fetched at once,
// and as soon as they stand the page goes to the target again, unless the visitor has moved by then
let trip = 0;
for (const e of ["wheel", "touchstart", "keydown", "pointerdown"]) addEventListener(e, () => trip++, { capture: true, passive: true });
const goThere = async (hash, behavior) => {
  const to = hash.length > 1 && document.getElementById(hash.slice(1)), mine = trip;
  if (!to) return;
  await Promise.all(later.filter(({ el }) => to.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING).map(({ go }) => go()));
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  if (mine === trip) to.scrollIntoView({ behavior });
};
for (const a of document.querySelectorAll('a[href^="#"]')) a.addEventListener("click", () => goThere(a.hash, "auto"));
if (location.hash && performance.getEntriesByType("navigation")[0]?.type === "navigate") goThere(location.hash, "instant");

// ── a phone that is turned lays the sections out in other heights: the page then goes back to what stood under the bar
let place = null, wide = innerWidth, turned = 0, looked = 0;
addEventListener("scroll", () => {
  if (turned || looked) return;
  looked = setTimeout(() => {
    looked = 0;
    if (turned) return;
    const y = bar.offsetHeight + 1;
    place = null;
    for (const el of document.querySelectorAll("main > section:not(.hero), .foot, .parts > li, .is-tall .day__moments > li, .is-wide .is-on, .plant, .duty__rows > li")) {
      const { top, bottom, height } = el.getBoundingClientRect();
      if (top <= y && bottom > y) place = { el, part: (y - top) / height }; // the last one is the innermost
    }
  }, 150);
}, { passive: true });
addEventListener("resize", () => {
  if (innerWidth === wide) return;
  wide = innerWidth;
  clearTimeout(turned);
  turned = setTimeout(() => {
    turned = 0;
    if (!place) return;
    const { top, height } = place.el.getBoundingClientRect();
    scrollBy({ top: top + place.part * height - bar.offsetHeight - 1, behavior: "instant" });
  }, 250);
});

const sound = $("[data-sound]");
const loadSound = () => (app.sound ??= import("./sound.js").then((m) => m.mount(app)));
for (const e of ["pointerenter", "focus"]) sound.addEventListener(e, loadSound, { once: true }); // before the click: phones only let sound start in it
sound.addEventListener("click", async () => sound.setAttribute("aria-pressed", String((await loadSound()).toggle())));

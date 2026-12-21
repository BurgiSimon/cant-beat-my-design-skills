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
    $("[data-pause]").setAttribute("aria-pressed", String(on));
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
$("[data-pause]").addEventListener("click", () => app.setPaused(!app.paused));
if (app.reduced) app.setPaused(true);

mountPicture(app);
app.desk = mountDesk(app);
wireForm();

// ── the bar: clear over the picture, solid below it; and which section is being read
const bar = $("[data-bar]"), hero = $("[data-hero]");
new IntersectionObserver(([e]) => bar.toggleAttribute("data-solid", !e.isIntersecting), { rootMargin: "-120px 0px 0px" }).observe(hero);
const links = new Map([...document.querySelectorAll(".nav a")].map((a) => [a.hash.slice(1), a]));
const reading = new IntersectionObserver(
  (list) => {
    for (const e of list) {
      const a = links.get(e.target.id);
      if (e.isIntersecting) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    }
  },
  { rootMargin: "-45% 0px -54%" }
);
for (const id of links.keys()) reading.observe(document.getElementById(id));

// ── the sections load what they need when they come near
const near = (sel, load) => {
  const el = $(sel);
  if (!el) return;
  const io = new IntersectionObserver(
    ([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      load().then((m) => m.mount(app, el)).catch((err) => console.error(err));
    },
    { rootMargin: "900px 0px" }
  );
  io.observe(el);
};
near("[data-barn]", () => import("./barn.js"));
near("[data-day]", () => import("./day.js"));
near("[data-mimic]", () => import("./mimic.js"));
near("[data-people]", () => import("./people.js"));
near("[data-foot]", () => import("./foot.js"));
const sound = $("[data-sound]");
const loadSound = () => (app.sound ??= import("./sound.js").then((m) => m.mount(app)));
for (const e of ["pointerenter", "focus"]) sound.addEventListener(e, loadSound, { once: true }); // before the click: phones only let sound start in it
sound.addEventListener("click", async () => sound.setAttribute("aria-pressed", String((await loadSound()).toggle())));

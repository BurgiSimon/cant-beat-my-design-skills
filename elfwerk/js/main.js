// Starts everything. The parts do not know each other: they speak through events on `document`.
//
//   elfwerk:stop   {from, to}   the drone is at another stop, 1 to 11
//   elfwerk:theme  {theme}      "light" or "dark", as soon as the button is pressed (theme.js)
//   elfwerk:pause  {on}         the picture is to stand still (dial.js); it is also <html data-paused>
//   elfwerk:rule   {id}         the rule that is open or under the pointer, 0 for none (rules.js)
//   elfwerk:drone  {on}         there is a drone to fly (show.js), or no longer
//   elfwerk:fly    {on}         somebody takes the controls, or lands; it is also <html data-flying> (flight/index.js)
//   elfwerk:found  {id, n}      a fountain is found; id null when they are forgotten
//
// On <html>: data-theme, data-layout ("wide", "tall"), data-stop, data-picture ("poster" until something is drawn, then "live" or
// "still"). Buttons that need the drone carry data-fly and stay hidden until somebody can fly.

import { drawPictures } from "./faces.js";
import { drawIcons } from "./icons.js";
import { startDial } from "./dial.js";
import { startFlight } from "./flight/index.js";
import { startForm } from "./form.js";
import { startList } from "./list.js";
import { startNumbers } from "./numbers.js";
import { startRiver } from "./river.js";
import { startRules } from "./rules.js";
import { startShow } from "./show.js";
import { startTheme } from "./theme.js";
import { headroom } from "./picture/camera.js";

const html = document.documentElement;
const words = JSON.parse(document.getElementById("words").textContent);

html.dataset.picture = "poster";
drawIcons();
drawPictures();
startTheme();
const dial = startDial(words);
startList(words);
startRules();
startForm(words);
startNumbers();

// What shows where we are: the links in the bar, and the language links, which lead to the same place on the other page.
// The ground floor belongs to the tenth stop, but has a link of its own: that one counts while the form holds the middle of the window.
const goto = [...document.querySelectorAll(".nav [data-stops]")], langs = [...document.querySelectorAll(".lang a, .stops__lang a")];
const talk = document.querySelector(".nav__talk"), contact = document.getElementById("contact");
let below = false;
const here = () => {
  const to = html.dataset.stop, current = (a, on) => (on ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
  for (const a of goto) current(a, !below && a.dataset.stops.split(" ").includes(to));
  current(talk, below);
  const at = below ? talk.hash : document.querySelector(`#stops [data-to="${to}"]`).hash;
  for (const a of langs) a.hash = below || to > 1 ? at : "";
};
document.addEventListener("elfwerk:stop", ({ detail: { to } }) => {
  html.dataset.stop = to;
  here();
});
new IntersectionObserver((list) => {
  below = list.at(-1).isIntersecting;
  if (html.dataset.stop) here();
}, { rootMargin: "-50% 0px" }).observe(contact);

// What the picture shows, for those who hear the page. The last stop has its own light and is the same by day and by night.
const view = document.querySelector(".view");
const describe = (theme) => {
  const at = +html.dataset.stop;
  view.setAttribute("aria-label", words.views[at - 1] + (theme === "dark" && at < 11 ? words.night : ""));
};
document.addEventListener("elfwerk:stop", () => describe(html.dataset.theme));
document.addEventListener("elfwerk:theme", ({ detail }) => describe(detail.theme));

// The first and the last picture keep still water free for their words, about the lower third, on a phone the lower two fifths. In a
// low window or with large type they need more than that and get a plate. The last one, when it is live, makes room by itself.
const calm = document.querySelectorAll("[data-calm]");
let grid = null, show = null, live = false;
const plate = (el) => {
  const screen = el.closest("[data-stop]").querySelector(".end__screen") ?? el.closest("[data-stop]"), stop = +el.closest("[data-stop]").dataset.stop;
  const high = screen.getBoundingClientRect().bottom - el.getBoundingClientRect().top + grid.short;
  el.toggleAttribute("data-plate", high > headroom(grid, stop) * grid.px + 6 && !(live && stop === 11));
};
const river = startRiver((next) => {
  grid = next;
  calm.forEach(plate);
  show?.resize(grid); // the picture keeps the same grid
});
document.addEventListener("elfwerk:drone", ({ detail }) => { live = detail.on; calm.forEach(plate); });
const watch = new ResizeObserver((list) => list.forEach((e) => plate(e.target)));
for (const el of calm) watch.observe(el);

// With large type the bar needs a second row. What hangs under it and what a link leads to stay clear of it.
const bar = document.querySelector(".bar");
new ResizeObserver(() => html.style.setProperty("--bar-now", `${bar.offsetHeight}px`)).observe(bar);

// Links and small print stand below the last picture. How far they have come up: show.js and the style sheet make room for them.
const footer = document.getElementById("end");
const lift = () => html.style.setProperty("--lift", `${Math.max(0, Math.round(-footer.getBoundingClientRect().top))}px`);
addEventListener("scroll", lift, { passive: true });
addEventListener("resize", lift);
lift();

// The picture and its flight along the page, and the controls for those who want to fly it themselves.
show = startShow(words, dial, river);
startFlight(show, words, dial);

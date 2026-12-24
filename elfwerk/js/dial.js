// The dial in the corner: eleven marks, one hand, no twelve. On the page it shows the stop and opens the list of all stops, while the
// drone is flown by hand its marks count the fountains. Beside it stands the button that holds the picture. Both keep to the side where
// the picture is: they never stand on words.

import { icon, trace } from "./icons.js";
import { found, read, write } from "./keep.js";

const html = document.documentElement;
const SIZE = 33, MID = 16;
const ROOM = 12; // CSS px
const disc = (from, to) => trace(SIZE, SIZE, (x, y) => { const d = Math.hypot(x - MID, y - MID); return d <= to && d > from; });
const spot = (hour, far) => { const a = (hour / 11) * Math.PI * 2 - Math.PI / 2; return [Math.round(MID + Math.cos(a) * far), Math.round(MID + Math.sin(a) * far)]; };

const FACE =
  `<path class="d-ink" d="${disc(-1, 16.3)}"/><path class="d-stone" d="${disc(13, 15)}"/>` +
  `<path class="d-light" d="${trace(SIZE, SIZE, (x, y) => { const d = Math.hypot(x - MID, y - MID); return d <= 15 && d > 14 && x + y < 32; })}"/><path class="d-shade" d="${disc(12, 13)}"/>`;

function mark(i) {
  const [x, y] = spot(i, 9.6);
  return i === 11 ? `M${x - 1} ${y}h3v2h-3z` : `M${x} ${y}h2v2h-2z`;
}

function hand(hour) {
  const a = (hour / 11) * Math.PI * 2 - Math.PI / 2, on = new Set(), steep = Math.abs(Math.sin(a)) > 0.7;
  for (let t = -2.5; t <= 7.6; t += 0.25) {
    const x = Math.round(MID + Math.cos(a) * t), y = Math.round(MID + Math.sin(a) * t);
    on.add(y * SIZE + x);
    if (t < 4.6) on.add(steep ? y * SIZE + x + 1 : (y + 1) * SIZE + x);
  }
  return trace(SIZE, SIZE, (x, y) => on.has(y * SIZE + x));
}

/** A dial as a string of SVG. `gold` are the marks that are lit, `hour` is where the hand points (0 to 11, with decimals). */
export function dial({ hour, gold, twelfth = false }) {
  let marks = "";
  for (let i = 1; i <= 11; i++) marks += `<path class="${gold.has(i) ? "d-gold" : "d-dim"}" d="${mark(i)}"/>`;
  if (twelfth) marks += `<path class="d-gold" d="M${MID} 10h1v1h-1z"/>`; // the one that stays eleven seconds
  return `<svg viewBox="0 0 ${SIZE} ${SIZE}" aria-hidden="true" focusable="false" shape-rendering="crispEdges">${FACE}${marks}<path class="d-hand" d="${hand(hour)}"/><path class="d-pin" d="M15 15h3v3h-3z"/></svg>`;
}

export const upTo = (n) => new Set(Array.from({ length: Math.floor(n) }, (_, i) => i + 1));

export function startDial(words) {
  const button = document.querySelector("[data-dial]"), holds = document.querySelectorAll("[data-pause]");
  let hour = 1, stop = 1, flying = false, twelfth = false, shown = "";

  const draw = () => {
    const gold = flying ? found() : upTo(hour + 0.02), key = `${Math.round(hour * 20)} ${[...gold]} ${twelfth}`;
    if (key === shown) return;
    shown = key;
    button.innerHTML = dial({ hour, gold, twelfth });
  };
  const name = () => button.setAttribute("aria-label", words.dial.replace("{n}", stop).replace("{name}", words.stops[stop - 1]));

  document.addEventListener("elfwerk:stop", ({ detail }) => {
    hour = stop = detail.to;
    name();
    draw();
  });
  document.addEventListener("elfwerk:fly", ({ detail }) => {
    flying = detail.on;
    draw();
  });
  document.addEventListener("elfwerk:found", draw);

  // ── the pause button: `elfwerk:pause` {on}. It is there while something moves that it could hold. Upright, words cover its place now and
  // then: the list of stops has another one, with its name written out. ──
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = read("paused") === "1", live = false;
  const offer = () => {
    const none = !live || still.matches, at = document.activeElement, lost = none && at.matches("[data-pause]");
    for (const b of holds) b.hidden = none;
    // whoever stands on a button that goes is led to its neighbour
    if (lost) (at.closest(".flight") ?? [...(at.closest("dialog") ?? document).querySelectorAll("[data-list], [data-close]")].find((b) => b.offsetWidth)).focus();
  };
  document.addEventListener("elfwerk:drone", ({ detail }) => { live = detail.on; offer(); });
  still.addEventListener("change", offer);
  const hold = () => {
    html.toggleAttribute("data-paused", paused);
    const say = paused ? words.play : words.pause;
    for (const b of holds) {
      b.innerHTML = icon(paused ? "play" : "pause");
      if (b.matches(".btn")) b.append(say);
      else b.setAttribute("aria-label", say);
    }
  };
  for (const b of holds) {
    b.addEventListener("click", () => {
      paused = !paused;
      write("paused", paused ? "1" : null);
      hold();
      document.dispatchEvent(new CustomEvent("elfwerk:pause", { detail: { on: paused } }));
    });
  }

  // ── data-dock says where they stand: "left", "right", or "none" while the house covers the window or words pass ──
  const hud = document.querySelector(".hud"), house = [document.querySelector(".house"), document.querySelector(".ground")];
  const texts = [...document.querySelectorAll(".hero, .stop .text, .end")], gaps = [...document.querySelectorAll(".gap")];
  const bare = [...document.querySelectorAll(".hero__text, .end__text")]; // upright they fill the width, and no panel lies between them and the button
  const dock = () => {
    const box = hud.getBoundingClientRect(), at = (box.top + box.bottom) / 2, rect = (el) => el.getBoundingClientRect();
    const passes = (from, to = from) => rect(from).top < box.bottom + ROOM && rect(to).bottom > box.top - ROOM, tall = html.dataset.layout === "tall";
    let side;
    if (passes(...house) || (tall && bare.some((el) => passes(el)))) side = "none";
    else if (tall && rect(texts.at(-1)).top < at) side = "right"; // no stream beside the last picture
    else if (tall) { // beside the stream that is nearest
      const far = (r) => Math.max(0, r.top - at, at - r.bottom);
      side = gaps.map((el) => [far(rect(el)), el]).reduce((a, b) => (b[0] < a[0] ? b : a))[1].dataset.stream === "left" ? "right" : "left";
    } else { // half way between two texts they change over
      const next = texts.findIndex((el, i) => i && (rect(texts[i - 1]).bottom + rect(el).top) / 2 > at), here = texts.at(next < 0 ? -1 : next - 1);
      side = here.closest(".stop--right") ? "left" : "right";
    }
    if (hud.dataset.dock !== side && (hud.dataset.dock || side !== "right")) hud.dataset.dock = side;
  };
  addEventListener("scroll", dock, { passive: true });
  new ResizeObserver(dock).observe(document.querySelector("main"));

  hold();
  name();
  draw();
  button.hidden = false;
  return {
    /** The hand between two stops, 1 to 11 with decimals. */
    point(s) { hour = s; draw(); },
    /** The twelfth mark, for as long as it may stay. */
    twelve(on) { twelfth = on; draw(); },
  };
}

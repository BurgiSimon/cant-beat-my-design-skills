// The dial at the bottom right: eleven marks, one hand, no twelve. On the page it shows the stop and opens the list of all stops,
// while the drone is flown by hand its marks count the fountains. Beside it stands the button that holds the picture.

import { icon, trace } from "./icons.js";
import { found, read, write } from "./keep.js";

const html = document.documentElement;
const SIZE = 33, MID = 16;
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

  // ── the pause button: `elfwerk:pause` {on}. It is there while something moves that it could hold. ──
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = read("paused") === "1", live = false;
  const offer = () => { for (const b of holds) b.hidden = !live || still.matches; };
  document.addEventListener("elfwerk:drone", ({ detail }) => { live = detail.on; offer(); });
  still.addEventListener("change", offer);
  const hold = () => {
    html.toggleAttribute("data-paused", paused);
    for (const b of holds) {
      b.innerHTML = icon(paused ? "play" : "pause");
      b.setAttribute("aria-label", paused ? words.play : words.pause);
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

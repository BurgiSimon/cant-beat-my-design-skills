/* Where the page is on its flight: one number, s, from 1 to 11. Whole numbers are the stops, 3.4 is on the way from the third to the
   fourth.

   DOCKS   Every stop has a block of words. While somebody reads it, s stands still: from the moment its first line has come up to
           ENTER of the window until its last line has gone up to LEAVE. In the gap between two blocks s runs evenly with the page.
   DRONE   It follows s, never faster than a leg allows (LEGS), so a flick of the finger is still a flight, and brakes evenly, so that
           it stands soon after the words do. If it falls more than FAR behind (a link, the End key, a scrollbar pulled down the
           page), the picture is changed instead of flown: the drone starts again shortly before the stop and glides in.

   The page is only ever read here, never scrolled. Everything above startStops() is plain arithmetic and runs in Node. */

const ENTER = { wide: 0.55, tall: 0.75 }, LEAVE = { wide: 0.45, tall: 0.4 };
const FIRST = 0.15, LAST = 0.35;                       // the hero is left after so much of the window; the last stop begins this high up

/* Seconds a leg takes at least. A quarter turn moves more picture than a flight straight on, so it gets more time. */
export const LEGS = [1.5, 2, 1.5, 1.4, 2.1, 1.6, 1.9, 2.4, 2.4, 2.6];
const TAKE_OFF = 0.45, LANDING = 1.1;                  // seconds from rest to full speed and back
export const FAR = 1.5;
const GLIDE = 0.2;                                     // of a leg, after a jump
const THERE = 0.0008;                                  // less than a pixel of the picture

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** From where to where every stop holds, as scroll positions: [[from, to], ...]. blocks: { top, bottom } of the words, in the page. */
export function docks(blocks, height, layout) {
  const last = blocks.length - 1;
  const out = blocks.map(({ top, bottom }, i) => [
    i === 0 ? -Infinity : top - height * (i === last ? LAST : ENTER[layout]),
    i === 0 ? height * FIRST : i === last ? Infinity : bottom - height * LEAVE[layout],
  ]);
  // a gap that is too short for a leg takes a little from both neighbours
  for (let i = 1; i <= last; i++) {
    const missing = height * 0.1 - (out[i][0] - out[i - 1][1]);
    if (missing > 0) { out[i][0] += missing / 2; out[i - 1][1] -= missing / 2; }
  }
  return out;
}

/** s for a scroll position. */
export function stopAt(y, list) {
  const i = list.findLastIndex(([from]) => y >= from), [, to] = list[i];
  if (i === list.length - 1 || y <= to) return i + 1;
  return i + 1 + (y - to) / (list[i + 1][0] - to);
}

/** The drone after dt seconds: { s, v }, v in legs a second. */
export function follow({ s, v }, target, dt) {
  for (let left = dt; left > 1e-6 && (s !== target || v); left -= 1 / 120) {
    const h = Math.min(left, 1 / 120), away = target - s, leg = clamp(Math.floor(away < 0 ? s - 1e-6 : s), 1, LEGS.length), top = 1 / LEGS[leg - 1];
    const wish = Math.sign(away) * Math.min(top, Math.sqrt(2 * top / LANDING * Math.abs(away)));
    v += clamp(wish - v, -top / TAKE_OFF * h, top / TAKE_OFF * h);
    s += v * h;
    if (Math.abs(target - s) < THERE || (target - s) * away < 0) { s = target; v = 0; }
  }
  return { s, v };
}

/** Where the drone appears after a jump, and how fast it is there. */
export function arrive(target) {
  if (target <= 1) return { s: 1 + GLIDE, v: -0.5 };
  const from = Math.max(Math.ceil(target) - 1, target - GLIDE);
  return { s: from, v: 0.5 };
}

// ---------------------------------------------------------------- the page

/** Watches the page. moved(s) is called whenever it may have moved; elfwerk:stop goes out when another stop is the nearest. */
export function startStops(moved) {
  // the words of a stop; the house and the ground floor under it are one, and the footer counts from its upper edge
  const blocks = [];
  for (const el of document.querySelectorAll("main [data-stop], footer[data-stop]")) {
    (blocks[el.dataset.stop - 1] ??= []).push(el.matches(".hero, .stop") ? el.querySelector(".hero__text, .text") : el);
  }
  const html = document.documentElement;
  let list = [], at = 0;

  const look = () => {
    const s = stopAt(scrollY, list), to = Math.round(s);
    if (to !== at) document.dispatchEvent(new CustomEvent("elfwerk:stop", { detail: { from: at, to } }));
    at = to;
    moved(s);
  };
  const measure = () => {
    const box = (els) => ({ top: els[0].getBoundingClientRect().top + scrollY, bottom: els.at(-1).getBoundingClientRect().bottom + scrollY });
    list = docks(blocks.map(box), innerHeight, html.dataset.layout);
    look();
  };
  addEventListener("scroll", look, { passive: true });
  const watch = new ResizeObserver(measure);
  for (const el of [html, ...blocks.flat()]) watch.observe(el);
  measure();
  return { measure };
}

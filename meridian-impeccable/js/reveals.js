// Scroll reveals, page-wide.
//   [data-reveal]            fades up as it enters (="fade" fades only); --d sets a delay
//   [data-reveal-stagger]    on a parent: its [data-reveal] children follow each other (step in s, default 0.08)
// Section titles ([data-split]) take no part: a heading is set in place, present at rest, and the motion is left to
// the railway's own objects. Under reduced motion (and without scripts) everything simply shows.
import { $$, calm, gsap, once } from "./core.js";

export default function init() {
  const reveals = $$("[data-reveal]");
  if (calm || !gsap) {
    reveals.forEach((el) => el.classList.add("is-in"));
    return;
  }
  for (const parent of $$("[data-reveal-stagger]")) {
    const step = parseFloat(parent.dataset.revealStagger) || 0.08;
    $$("[data-reveal]", parent).forEach((el, i) => el.style.setProperty("--d", `${(i * step).toFixed(2)}s`));
  }
  for (const el of reveals) once(el, () => el.classList.add("is-in"));
  // focus never waits for a reveal: a control tabbed to is scrolled only to the screen's edge, inside the margin the
  // reveal waits for, so whatever holds it shows at once (and stays)
  document.addEventListener("focusin", (e) => {
    for (let el = e.target.closest?.("[data-reveal]"); el; el = el.parentElement?.closest("[data-reveal]")) el.classList.add("is-in");
  });
}

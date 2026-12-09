// Scroll reveals, page-wide.
//   [data-reveal]            fades up as it enters (="fade" fades only); --d sets a delay
//   [data-reveal-stagger]    on a parent: its [data-reveal] children follow each other (step in s, default 0.08)
//   [data-split]             a title whose lines rise out of themselves as it enters
// Under reduced motion (and without scripts) everything simply shows.
import { $$, calm, gsap, split, once } from "./core.js";

export default function init() {
  const reveals = $$("[data-reveal]");
  const titles = $$("[data-split]");
  if (calm || !gsap) {
    reveals.forEach((el) => el.classList.add("is-in"));
    titles.forEach((el) => el.classList.add("is-split"));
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

  for (const el of titles) {
    const run = () => {
      // a resize can set fonts loading again just as a title comes in: wait, or it splits on the fallback's lines
      if (document.fonts?.status === "loading") return void document.fonts.ready.then(() => requestAnimationFrame(run));
      const s = split(el, "lines,words");
      if (!s) return el.classList.add("is-split");
      gsap.from(s.words, {
        yPercent: 110,
        rotate: 2,
        duration: 1.2,
        ease: "expo.out",
        stagger: { each: 0.035 },
        delay: parseFloat(el.dataset.split) || 0,
        onComplete: () => s.revert(),
      });
    };
    // fonts first, or the lines break where the fallback font would have broken them
    document.fonts?.ready.then(() => once(el, run)) ?? once(el, run);
  }
}

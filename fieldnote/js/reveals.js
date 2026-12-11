// Scroll reveals, page-wide.
//   [data-reveal]            fades up as it enters (="fade" fades only); --d sets a delay
//   [data-reveal-stagger]    on a parent: its [data-reveal] children follow each other (step in s, default 0.08)
//   [data-split]             a title whose words rise out of their lines as it enters (value: a delay in s)
//   [data-draw]              an SVG whose paths draw themselves as it enters (stroke; --draw-dur, --d per path)
// Under reduced motion (and without scripts) everything simply shows.
import { $$, calm, gsap, split, once } from "./core.js";

export default function init() {
  const reveals = $$("[data-reveal]");
  const titles = $$("[data-split]");
  const drawings = $$("[data-draw]");
  if (calm || !gsap) {
    reveals.forEach((el) => el.classList.add("is-in"));
    titles.forEach((el) => el.classList.add("is-split"));
    drawings.forEach((svg) => $$("path", svg).forEach((p) => p.classList.add("is-drawn")));
    return;
  }
  for (const parent of $$("[data-reveal-stagger]")) {
    const step = parseFloat(parent.dataset.revealStagger) || 0.08;
    $$("[data-reveal]", parent).forEach((el, i) => el.style.setProperty("--d", `${(i * step).toFixed(2)}s`));
  }
  for (const el of reveals) once(el, () => el.classList.add("is-in"));
  // focus never waits for a reveal
  document.addEventListener("focusin", (e) => {
    for (let el = e.target.closest?.("[data-reveal]"); el; el = el.parentElement?.closest("[data-reveal]")) el.classList.add("is-in");
  });

  for (const el of titles) {
    const run = () => {
      const s = split(el, "lines,words");
      if (!s) return el.classList.add("is-split");
      gsap.from(s.words, {
        yPercent: 115,
        rotate: 3,
        duration: 1.3,
        ease: "expo.out",
        stagger: { each: 0.04 },
        delay: parseFloat(el.dataset.split) || 0,
        onComplete: () => s.revert(),
      });
    };
    // fonts first, or the lines break where the fallback font would have broken them
    document.fonts?.ready.then(() => once(el, run)) ?? once(el, run);
  }

  for (const svg of drawings) {
    const paths = $$("path", svg);
    for (const p of paths) {
      try {
        p.style.setProperty("--len", Math.ceil(p.getTotalLength() + 2));
      } catch {}
    }
    once(svg, () => paths.forEach((p) => p.classList.add("is-drawn")));
  }
}

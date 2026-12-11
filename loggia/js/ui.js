// Loggia — page-wide small things. SHELL agent owns and extends this: the cursor (a square and a crop-corner
// reticle that names the plane under it), the focus marks, hold-to-part, wires that swing with the scroll, the
// favicon and tab title per room, keys 1–5, red dots, the citation on copy, the console arch.
import { $$, calm, scrollTo, on, taken } from "./core.js";

export default function init() {
  anchors();
  dots();
}

// in-page links glide (Lenis) and move focus to their target for keyboard and screen-reader users
function anchors() {
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented) return;
    const id = a.getAttribute("href").slice(1);
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    scrollTo(target, { offset: 0 });
    history.replaceState(null, "", `#${id}`);
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  });
}

// the red dots: [data-dot="<scene id>"] shows once that work has been taken home (core.take)
function dots() {
  const sync = () => {
    for (const el of $$("[data-dot]")) el.classList.toggle("is-taken", taken.has(el.dataset.dot));
  };
  sync();
  on("taken", sync);
  void calm;
}

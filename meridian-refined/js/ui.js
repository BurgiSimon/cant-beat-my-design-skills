// Page-wide: in-page links that move focus to where they land (and open the tab they point at).
import { scrollTo, emit } from "./core.js";

export default function init() {
  anchors();
}

// in-page links scroll (the browser's own smooth scroll) and move focus to their target for keyboard and screen-reader
// users. A link to a journey (#teams, #studios, #agencies) scrolls to its section and asks it to open that tab.
function anchors() {
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute("href").slice(1);
    if (!id) return;
    let target = document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    const tab = target.closest("[data-tab-target]") ? target : null;
    if (tab) {
      emit("journey", id);
      target = target.closest("section") || target;
    }
    scrollTo(target); // lands where the browser would, and where a deep link to it lands
    history.replaceState(null, "", `#${id}`);
    const focusTo = tab ? document.querySelector(`[aria-controls="${id}"]`) || target : target;
    if (!focusTo.hasAttribute("tabindex") && !focusTo.matches("a, button, input, select, textarea")) {
      focusTo.setAttribute("tabindex", "-1");
      focusTo.setAttribute("data-landing", ""); // a place to read from, not a control: no focus ring (01-base)
    }
    focusTo.focus({ preventScroll: true });
  });
}

// Header: frosted once the page moves, tucked away while reading down (back on the way up), the current section
// marked in the nav, a hairline that fills with the page, and dark over the after-hours section.
import { $, $$, calm, ScrollTrigger } from "./core.js";

export default function init() {
  const header = $("[data-header]");
  if (!header) return;
  const links = $$("[data-nav]", header);
  let lastY = scrollY;
  let tucked = false;

  const update = () => {
    const y = scrollY;
    header.classList.toggle("is-scrolled", y > 40);
    const max = document.documentElement.scrollHeight - innerHeight;
    header.style.setProperty("--progress", max > 0 ? (y / max).toFixed(4) : "0");
    // tuck while reading down past the hero; any move up brings it back
    const dy = y - lastY;
    if (!calm) {
      if (dy > 6 && y > innerHeight * 1.2 && !header.contains(document.activeElement)) tucked = true;
      else if (dy < -6 || y < innerHeight) tucked = false;
      header.classList.toggle("is-tucked", tucked);
    }
    lastY = y;
  };
  update();
  addEventListener("scroll", update, { passive: true });
  header.addEventListener("focusin", () => {
    tucked = false;
    header.classList.remove("is-tucked");
  });

  // the section in view marks its link; sections with [data-header-dark] darken the bar
  const targets = links.map((a) => document.getElementById(a.dataset.nav)).filter(Boolean);
  const darks = $$("[data-header-dark]");
  const check = () => {
    const probe = 90;
    let current = null;
    for (const s of targets) {
      const r = s.getBoundingClientRect();
      if (r.top <= probe + 120 && r.bottom > probe) current = s.id;
    }
    for (const a of links) {
      if (a.dataset.nav === current) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    }
    const dark = darks.some((s) => {
      const r = s.getBoundingClientRect();
      return r.top <= 40 && r.bottom > 40;
    });
    header.classList.toggle("is-dark", dark);
  };
  check();
  addEventListener("scroll", check, { passive: true });
  addEventListener("resize", check);
  ScrollTrigger?.addEventListener?.("refresh", check);
}

// Header: frosted once the page moves, tucked away while reading down (back on the way up), the current section
// marked in the nav, a hairline that fills with the page, and dark over the after-hours section.
import { $, $$, calm, ScrollTrigger, on } from "./core.js";

export default function init() {
  const header = $("[data-header]");
  if (!header) return;
  const links = $$("[data-nav]", header);
  let lastY = scrollY;
  let tucked = false;
  // travel in the current direction: smooth scrolling spreads one wheel notch over many small steps, so the header
  // listens to how far the page has gone one way, not to the size of one step
  let dir = 0;
  let travel = 0;
  // and only the visitor's own scrolling tucks it: a page that moves by itself (a deep link settling, a restored
  // position) is not someone reading down
  let engaged = false;
  for (const type of ["wheel", "touchstart", "keydown", "pointerdown"]) addEventListener(type, () => (engaged = true), { once: true, passive: true });

  const update = () => {
    const y = scrollY;
    header.classList.toggle("is-scrolled", y > 40);
    const max = document.documentElement.scrollHeight - innerHeight;
    header.style.setProperty("--progress", max > 0 ? (y / max).toFixed(4) : "0");
    const dy = y - lastY;
    lastY = y;
    if (calm) return;
    if (Math.abs(dy) > innerHeight) {
      // a jump (a deep link landing, a restored position) is not reading: it neither tucks nor counts
      dir = 0;
      travel = 0;
    } else if (dy) {
      const d = Math.sign(dy);
      if (d !== dir) {
        dir = d;
        travel = 0;
      }
      travel += Math.abs(dy);
    }
    // tuck while reading down past the hero; a short way back up brings it back
    if (y < innerHeight || (dir < 0 && travel > 10)) tucked = false;
    else if (engaged && dir > 0 && travel > 24 && y > innerHeight * 1.2 && !header.contains(document.activeElement)) tucked = true;
    header.classList.toggle("is-tucked", tucked);
  };
  update();
  addEventListener("scroll", update, { passive: true });
  header.addEventListener("focusin", () => {
    tucked = false;
    header.classList.remove("is-tucked");
  });
  // main.js lands a deep link again once the page is measured: start counting from there
  on("scroll:jump", () => {
    lastY = scrollY;
    dir = 0;
    travel = 0;
  });

  // its Start building arrives only once the hero's own has gone under the bar, so the two never share the screen
  const heroCta = $("[data-hero-cta]");
  if (!heroCta) header.classList.add("has-start");
  else
    new IntersectionObserver(
      ([e]) => header.classList.toggle("has-start", !e.isIntersecting && e.boundingClientRect.bottom <= (e.rootBounds?.top ?? 80) + 1),
      { rootMargin: "-80px 0px 0px 0px" },
    ).observe(heroCta);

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

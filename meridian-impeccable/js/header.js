// Header: paper and a hairline once the page moves, tucked away while reading down (back on the way up), the current
// section marked in the nav, an engine that runs a rail the length of the page, and the menu under 900px.
import { $, $$, calm, on, stopScroll, resumeScroll } from "./core.js";

export default function init() {
  const header = $("[data-header]");
  if (!header) return;
  const links = $$("[data-nav]", header);
  let lastY = scrollY;
  let tucked = false;
  let dir = 0;
  let travel = 0;
  let engaged = false;
  for (const type of ["wheel", "touchstart", "keydown", "pointerdown"]) addEventListener(type, () => (engaged = true), { once: true, passive: true });

  // one frame per burst of scrolling: everything is read first, then only what changed is written. The page's height
  // and the header's are kept, not read each frame; a ResizeObserver on the body (the pin's spacer, a late font, an
  // opened comparison) and a resize keep them true.
  const foot = document.querySelector(".footer");
  const html = document.documentElement;
  let max = 0;
  let headerH = 0;
  const measure = () => {
    max = html.scrollHeight - innerHeight;
    headerH = header.offsetHeight;
  };
  measure();
  const shown = { scrolled: null, tucked: null, aside: null, progress: "" };
  const write = (key, cls, on) => {
    if (shown[key] === on) return;
    shown[key] = on;
    header.classList.toggle(cls, on);
  };
  const update = () => {
    queued = false;
    // reads
    const y = scrollY;
    const menu = html.classList.contains("has-menu");
    const focusInside = header.contains(document.activeElement);
    const footTop = calm && foot ? foot.getBoundingClientRect().top : Infinity;
    // writes
    write("scrolled", "is-scrolled", y > 24);
    const progress = max > 0 ? Math.min(1, y / max).toFixed(4) : "0";
    if (progress !== shown.progress) {
      shown.progress = progress;
      header.style.setProperty("--progress", progress);
    }
    const dy = y - lastY;
    lastY = y;
    if (menu) return;
    if (calm) {
      // no tucking on the way down, but at the foot the header steps aside: where the footer is taller than the
      // screen under the header, its top row (the wordmark, the column heads) would otherwise sit under it for good
      const aside = footTop < headerH && !focusInside;
      write("tucked", "is-tucked", aside);
      write("aside", "is-aside", aside);
      return;
    }
    if (Math.abs(dy) > innerHeight) {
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
    if (y < innerHeight * 0.6 || (dir < 0 && travel > 10)) tucked = false;
    else if (engaged && dir > 0 && travel > 24 && !focusInside) tucked = true;
    write("tucked", "is-tucked", tucked);
  };
  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };
  update();
  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", () => (measure(), schedule()));
  if ("ResizeObserver" in window) new ResizeObserver(() => (measure(), schedule())).observe(document.body);
  header.addEventListener("focusin", () => {
    tucked = false;
    write("tucked", "is-tucked", false);
    write("aside", "is-aside", false);
  });
  // focus leaving the header at the foot (a click on the page, Tab out) lets it step aside again, scroll or no scroll
  header.addEventListener("focusout", schedule);
  on("scroll:jump", () => {
    lastY = scrollY;
    dir = 0;
    travel = 0;
  });

  // the section in view marks its link: the one that crosses a line 35% down the screen, watched by an
  // IntersectionObserver (no reads on scroll), and the links are touched only when that section changes
  const targets = links.map((a) => document.getElementById(a.dataset.nav)).filter(Boolean);
  const crossing = new Set();
  let current;
  const mark = () => {
    let next = null;
    for (const s of targets) if (crossing.has(s)) next = s.id; // the last in the page's order, as before
    if (next === current) return;
    current = next;
    for (const a of links) {
      if (a.dataset.nav === current) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    }
  };
  if ("IntersectionObserver" in window && targets.length) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) e.isIntersecting ? crossing.add(e.target) : crossing.delete(e.target);
        mark();
      },
      { rootMargin: "-35% 0px -64% 0px" },
    );
    for (const s of targets) io.observe(s);
  }

  // ── the menu ──
  const button = $("[data-menu]", header);
  const panel = $("[data-menu-panel]");
  if (!button || !panel) return;
  // the page under the open menu is inert, so Tab and a screen reader's cursor stay in the header and the menu
  const behind = () => [...document.body.children].filter((el) => el !== header && el !== panel && !el.matches("dialog, script"));
  const set = (open) => {
    button.setAttribute("aria-expanded", String(open));
    panel.hidden = !open;
    html.classList.toggle("has-menu", open);
    for (const el of behind()) el.inert = open;
    if (open) {
      stopScroll("menu");
      document.body.style.overflow = "hidden";
      panel.querySelector("a")?.focus();
    } else {
      resumeScroll("menu");
      document.body.style.overflow = "";
    }
  };
  button.addEventListener("click", () => set(panel.hidden));
  panel.addEventListener("click", (e) => {
    if (e.target.closest("a, button")) set(false);
  });
  // so does the rest of the header (the logo, Get a ticket): what they do happens on the page, not under the menu
  header.addEventListener("click", (e) => {
    if (!panel.hidden && e.target.closest("a, button") && !e.target.closest("[data-menu]")) set(false);
  });
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !panel.hidden) {
      set(false);
      button.focus();
    }
  });
  matchMedia("(min-width: 901px)").addEventListener("change", (m) => m.matches && !panel.hidden && set(false));
}

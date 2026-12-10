// Header: paper and a hairline once the page moves, tucked away while reading down (back on the way up), the current
// section marked in the nav, an engine that runs a rail the length of the page, and the menu under 900px.
import { $, $$, calm, ScrollTrigger, on, stopScroll, resumeScroll } from "./core.js";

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

  const foot = document.querySelector(".footer");
  const update = () => {
    const y = scrollY;
    header.classList.toggle("is-scrolled", y > 24);
    const max = document.documentElement.scrollHeight - innerHeight;
    header.style.setProperty("--progress", max > 0 ? Math.min(1, y / max).toFixed(4) : "0");
    const dy = y - lastY;
    lastY = y;
    if (document.documentElement.classList.contains("has-menu")) return;
    if (calm) {
      // no tucking on the way down, but at the foot the header steps aside: where the footer is taller than the
      // screen under the header, its top row (the wordmark, the column heads) would otherwise sit under it for good
      const atFoot = !!foot && foot.getBoundingClientRect().top < header.offsetHeight;
      const aside = atFoot && !header.contains(document.activeElement);
      header.classList.toggle("is-tucked", aside);
      header.classList.toggle("is-aside", aside);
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
    else if (engaged && dir > 0 && travel > 24 && !header.contains(document.activeElement)) tucked = true;
    header.classList.toggle("is-tucked", tucked);
  };
  update();
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", update);
  header.addEventListener("focusin", () => {
    tucked = false;
    header.classList.remove("is-tucked", "is-aside");
  });
  // focus leaving the header at the foot (a click on the page, Tab out) lets it step aside again, scroll or no scroll
  header.addEventListener("focusout", () => requestAnimationFrame(update));
  on("scroll:jump", () => {
    lastY = scrollY;
    dir = 0;
    travel = 0;
  });

  // the section in view marks its link
  const targets = links.map((a) => document.getElementById(a.dataset.nav)).filter(Boolean);
  const check = () => {
    const probe = innerHeight * 0.35;
    let current = null;
    for (const s of targets) {
      const r = s.getBoundingClientRect();
      if (r.top <= probe && r.bottom > probe) current = s.id;
    }
    for (const a of links) {
      if (a.dataset.nav === current) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    }
  };
  check();
  addEventListener("scroll", check, { passive: true });
  addEventListener("resize", check);
  ScrollTrigger?.addEventListener?.("refresh", check);

  // ── the menu ──
  const button = $("[data-menu]", header);
  const panel = $("[data-menu-panel]");
  if (!button || !panel) return;
  const html = document.documentElement;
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

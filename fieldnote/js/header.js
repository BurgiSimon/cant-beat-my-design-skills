// Header: clear over the cover, a printed bar once the page moves (paper over paper pages, field over the field,
// slate over the sky); tucked away while reading down and back on the way up; the current section marked in the
// nav; a folio that rolls to the page of the issue you are on; the Sound switch; the menu on a phone.
import { $, $$, calm, ScrollTrigger, on, emit, sound, stopScroll, resumeScroll } from "./core.js";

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

  const update = () => {
    const y = scrollY;
    header.classList.toggle("is-scrolled", y > innerHeight * 0.6);
    const max = document.documentElement.scrollHeight - innerHeight;
    header.style.setProperty("--progress", max > 0 ? (y / max).toFixed(4) : "0");
    const dy = y - lastY;
    lastY = y;
    if (calm) return;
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
    if (y < innerHeight || (dir < 0 && travel > 10)) tucked = false;
    else if (engaged && dir > 0 && travel > 24 && y > innerHeight * 1.2 && !header.contains(document.activeElement) && !header.classList.contains("is-menu")) tucked = true;
    header.classList.toggle("is-tucked", tucked);
  };
  update();
  addEventListener("scroll", update, { passive: true });
  header.addEventListener("focusin", () => {
    tucked = false;
    header.classList.remove("is-tucked");
  });
  on("scroll:jump", () => {
    lastY = scrollY;
    dir = 0;
    travel = 0;
  });

  // ── the folio: the page of the issue each section is, rolled digit by digit ──
  const folio = $("[data-folio-out]", header);
  const digits = folio ? $$("[data-digit]", folio) : [];
  const pages = $$("[data-folio]");
  let shown = "";
  const setFolio = (value) => {
    if (value === shown || !folio) return;
    shown = value;
    folio.setAttribute("aria-label", `Page ${Number(value)} of 176`);
    value.split("").forEach((d, i) => digits[i]?.style.setProperty("--n", d));
  };

  // ── the section in view marks its link; the tone of whatever is under the bar colours it ──
  const targets = links.map((a) => document.getElementById(a.dataset.nav)).filter(Boolean);
  const tones = $$("[data-tone]").filter((el) => !header.contains(el) && el.closest("main, footer"));
  const check = () => {
    const probe = 72;
    let current = null;
    for (const s of targets) {
      const r = s.getBoundingClientRect();
      if (r.top <= probe + 120 && r.bottom > probe) current = s.id;
    }
    for (const a of links) {
      if (a.dataset.nav === current) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    }
    // the innermost tone under the bar's middle line
    let tone = "field";
    for (const s of tones) {
      const r = s.getBoundingClientRect();
      if (r.top <= 36 && r.bottom > 36) tone = s.dataset.tone;
    }
    header.dataset.under = tone;
    let page = null;
    for (const s of pages) {
      const r = s.getBoundingClientRect();
      if (r.top <= innerHeight * 0.45) page = s.dataset.folio;
    }
    setFolio(page || "001");
  };
  check();
  addEventListener("scroll", check, { passive: true });
  addEventListener("resize", check);
  ScrollTrigger?.addEventListener?.("refresh", check);

  // ── sound: one switch for the page (the cover's wind, and anything else that makes a sound) ──
  for (const b of $$("[data-sound]")) {
    const show = () => {
      b.setAttribute("aria-pressed", String(sound.on));
      const t = $("[data-sound-text]", b);
      if (t) t.textContent = sound.on ? "Sound on" : "Sound off";
    };
    show();
    b.addEventListener("click", () => sound.set(!sound.on));
    on("sound", show);
  }

  // ── the menu (phones, narrow windows): the contents page of the site ──
  const menuBtn = $("[data-menu]", header);
  const menu = $("#site-menu");
  if (menuBtn && menu) {
    const open = (v) => {
      header.classList.toggle("is-menu", v);
      menuBtn.setAttribute("aria-expanded", String(v));
      menuBtn.setAttribute("aria-label", v ? "Close the menu" : "Open the menu");
      menu.inert = !v;
      document.documentElement.classList.toggle("is-menu-open", v);
      if (v) {
        stopScroll();
        tucked = false;
        header.classList.remove("is-tucked");
        $("a", menu)?.focus({ preventScroll: true });
      } else resumeScroll();
    };
    menu.inert = true;
    menuBtn.addEventListener("click", () => open(!header.classList.contains("is-menu")));
    menu.addEventListener("click", (e) => {
      if (e.target.closest("a")) open(false);
    });
    addEventListener("keydown", (e) => {
      if (e.key === "Escape" && header.classList.contains("is-menu")) {
        open(false);
        menuBtn.focus();
      }
    });
    // a window widened past the menu's breakpoint closes it
    matchMedia("(min-width: 1001px)").addEventListener("change", (e) => e.matches && open(false));
  }
  emit("header:ready");
}

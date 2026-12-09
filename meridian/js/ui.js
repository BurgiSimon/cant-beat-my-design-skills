// Page-wide small things: a cursor that says what a click will do, magnetic buttons, anchors that glide (and open
// the tab they point at), the header's wheel turning with the page, a tab title that waits, a note in the console.
import { $, $$, calm, fine, gsap, loop, damp, pointer, scrollTo, on, emit, onScreen } from "./core.js";

export default function init() {
  anchors();
  if (!calm && fine) {
    cursor();
    magnetic();
  }
  wheels();
  liveDots();
  tabTitle();
  console.log(
    "%c❂ meridian%c\nAll aboard. The 18:04 to Shipped leaves from platform 1 — and if you're reading the source, you're already on it.",
    "font: 600 15px Newsreader, Georgia, serif; color: #111",
    "font: 12px Inter, sans-serif; color: #6b6b6b",
  );
}

// in-page links glide (Lenis) and move focus to their target for keyboard and screen-reader users. A link to a
// journey (#teams, #studios, #agencies) glides to its section and asks it to open that tab.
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

function cursor() {
  const el = $(".cursor");
  if (!el) return;
  const dot = $(".cursor__dot", el);
  const ring = $(".cursor__ring", el);
  const label = $(".cursor__label", el);
  document.documentElement.classList.add("has-cursor");
  el.classList.add("is-hidden");
  addEventListener("pointermove", () => el.classList.remove("is-hidden"), { once: true });
  const pos = { rx: pointer.x, ry: pointer.y };
  // written to a tenth of a pixel, and only when that changes: once the ring has caught up there is nothing to restyle
  let last = "";
  loop((t, dt) => {
    pos.rx = damp(pos.rx, pointer.x, 16, dt);
    pos.ry = damp(pos.ry, pointer.y, 16, dt);
    const at = `${pointer.x}px ${pointer.y}px`;
    const lag = `${pos.rx.toFixed(1)}px ${pos.ry.toFixed(1)}px`;
    if (at + lag === last) return;
    last = at + lag;
    dot.style.translate = at;
    ring.style.translate = lag;
    label.style.translate = lag;
  });
  const INTERACTIVE = 'a, button, [role="tab"], [role="switch"], summary, label, input, select, textarea, [data-cursor]';
  let forced = null; // a label a module asks for (the footer's engine)
  let hovered = null;
  const show = () => {
    const text = forced || hovered;
    el.classList.toggle("has-label", !!text);
    if (text) label.textContent = text;
  };
  document.addEventListener("pointerover", (e) => {
    const t = e.target.closest?.(INTERACTIVE);
    el.classList.toggle("is-link", !!t || !!forced);
    hovered = t?.closest("[data-cursor]")?.dataset.cursor || null;
    show();
    el.classList.toggle("is-hidden", !!e.target.closest?.("input, textarea, select, [data-cursor-hide]"));
    el.classList.toggle("on-dark", !!e.target.closest?.("[data-cursor-dark]"));
  });
  on("cursor", (text) => {
    forced = text || null;
    el.classList.toggle("is-link", !!forced);
    show();
  });
  document.addEventListener("pointerdown", () => el.classList.add("is-down"));
  document.addEventListener("pointerup", () => el.classList.remove("is-down"));
  document.addEventListener("pointerleave", () => el.classList.add("is-hidden"));
  document.addEventListener("pointerenter", () => el.classList.remove("is-hidden"));
}

// [data-magnetic] leans toward the pointer within a short reach and settles back with a spring
function magnetic() {
  if (!gsap) return;
  for (const el of $$("[data-magnetic]")) {
    const strength = parseFloat(el.dataset.magnetic) || 0.26;
    const xTo = gsap.quickTo(el, "x", { duration: 0.6, ease: "elastic.out(1, 0.5)" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.6, ease: "elastic.out(1, 0.5)" });
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * strength);
      yTo((e.clientY - (r.top + r.height / 2)) * strength);
    });
    el.addEventListener("pointerleave", () => {
      xTo(0);
      yTo(0);
    });
  }
}

// the header's wheel turns as the page runs, like a wheel on a rail: one turn per ~1500px of scroll
function wheels() {
  if (calm) return;
  const marks = $$("[data-wheel-scroll]");
  if (!marks.length) return;
  let last = -1;
  const update = () => {
    const y = scrollY;
    if (y === last) return;
    last = y;
    for (const m of marks) m.style.rotate = `${(y * 0.24).toFixed(1)}deg`;
  };
  addEventListener("scroll", update, { passive: true });
  update();
}

// a live dot pulses only while it can be seen
function liveDots() {
  if (calm) return;
  for (const dot of $$(".dot--live")) onScreen(dot, (seen) => dot.classList.toggle("is-away", !seen), "0px");
}

// a quiet tab: when you leave, the title waits for you
function tabTitle() {
  const original = document.title;
  document.addEventListener("visibilitychange", () => {
    document.title = document.hidden ? "Mind the gap — Meridian is holding your seat" : original;
  });
}

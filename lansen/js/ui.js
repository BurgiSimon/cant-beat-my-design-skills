// Page-wide small things: a cursor that says what a click will do, magnetic buttons, light that follows the pointer
// over the iris buttons, anchors that glide, a tab title that waits for you, a note in the console.
import { $, $$, calm, fine, gsap, loop, damp, pointer, scrollTo } from "./core.js";

export default function init() {
  anchors();
  buttonLight();
  if (!calm && fine) {
    cursor();
    magnetic();
  }
  tabTitle();
  console.log(
    "%c▚▚ Lansen%c\nBuilt quietly. If you're reading this at 2 a.m., the meadow says hello.",
    "font: 600 14px Inter, sans-serif; color: #4b4ad9",
    "font: 12px Inter, sans-serif; color: #5f646b",
  );
}

// in-page links glide (Lenis) and move focus to their target for keyboard and screen-reader users
function anchors() {
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute("href").slice(1);
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    scrollTo(target, { offset: id === "top" || id === "main" ? 0 : -8 });
    history.replaceState(null, "", `#${id}`);
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  });
}

// the iris buttons catch a light where the pointer is
function buttonLight() {
  document.addEventListener(
    "pointermove",
    (e) => {
      const b = e.target.closest?.(".btn--iris");
      if (!b) return;
      const r = b.getBoundingClientRect();
      b.style.setProperty("--mx", `${e.clientX - r.left}px`);
      b.style.setProperty("--my", `${e.clientY - r.top}px`);
    },
    { passive: true },
  );
}

function cursor() {
  const el = $(".cursor");
  if (!el) return;
  const dot = $(".cursor__dot", el);
  const ring = $(".cursor__ring", el);
  const label = $(".cursor__label", el);
  document.documentElement.classList.add("has-cursor");
  // hidden until the pointer first moves (it would otherwise sit in the middle of the hero)
  el.classList.add("is-hidden");
  addEventListener("pointermove", () => el.classList.remove("is-hidden"), { once: true });
  const pos = { x: pointer.x, y: pointer.y, rx: pointer.x, ry: pointer.y };
  loop((t, dt) => {
    pos.x = pointer.x;
    pos.y = pointer.y;
    pos.rx = damp(pos.rx, pointer.x, 14, dt);
    pos.ry = damp(pos.ry, pointer.y, 14, dt);
    dot.style.translate = `${pos.x}px ${pos.y}px`;
    ring.style.translate = `${pos.rx}px ${pos.ry}px`;
    label.style.translate = `${pos.rx}px ${pos.ry}px`;
  });
  const INTERACTIVE = 'a, button, [role="tab"], [role="switch"], summary, label, input, select, textarea, [data-cursor]';
  document.addEventListener("pointerover", (e) => {
    const t = e.target.closest?.(INTERACTIVE);
    el.classList.toggle("is-link", !!t);
    const text = t?.closest("[data-cursor]")?.dataset.cursor;
    el.classList.toggle("has-label", !!text);
    if (text) label.textContent = text;
    el.classList.toggle("is-hidden", !!e.target.closest?.("input, textarea, select, [data-cursor-hide]"));
    el.classList.toggle("on-dark", !!e.target.closest?.("[data-cursor-dark]"));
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
    const strength = parseFloat(el.dataset.magnetic) || 0.28;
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

// a quiet tab: when you leave, the title waits for you
function tabTitle() {
  const original = document.title;
  document.addEventListener("visibilitychange", () => {
    document.title = document.hidden ? "The meadow will wait · Lansen" : original;
  });
}

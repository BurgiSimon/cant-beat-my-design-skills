// Page-wide small things: a cursor that is a weathervane (it swings round into the way the pointer moves, and back
// into the page's wind when it rests; over anything that does something it becomes a ring, with a word for what a
// click does), magnetic buttons, anchors that glide, a tab title that waits for you, a note in the console.
import { $, $$, calm, fine, gsap, loop, damp, pointer, scrollTo, WIND } from "./core.js";

export default function init() {
  anchors();
  if (!calm && fine) {
    cursor();
    magnetic();
  }
  tabTitle();
  console.log(
    "%cFieldnote%c  Issue 14 · Weather\nThe cover is live: click the field to sow a flower, drag to sow a row. Built with three.js, GSAP and patience.",
    "font: italic 600 16px 'Bodoni Moda Variable', serif; color: #c96a3b",
    "font: 12px ui-monospace, monospace; color: #8b8275",
  );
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
    scrollTo(id === "top" ? 0 : target, { offset: 0 });
    history.replaceState(null, "", id === "top" ? location.pathname + location.search : `#${id}`);
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  });
}

// the shortest way round from a to b (radians)
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

function cursor() {
  const el = $(".cursor");
  if (!el) return;
  const vane = $(".cursor__vane", el);
  const ring = $(".cursor__ring", el);
  const label = $(".cursor__label", el);
  document.documentElement.classList.add("has-cursor");
  el.classList.add("is-hidden");
  addEventListener("pointermove", () => el.classList.remove("is-hidden"), { once: true });
  const pos = { rx: pointer.x, ry: pointer.y, a: WIND.angle, spin: 0, vx: 0, vy: 0 };
  loop((t, dt) => {
    // the vane: its heading follows the pointer's travel, eased; when the pointer rests, the wind takes it back,
    // and it hunts a little about the wind as a real vane does
    const fresh = performance.now() - pointer.t < 90; // a pointer that stopped has no speed, whatever it last had
    pos.vx = damp(pos.vx, fresh ? pointer.vx : 0, 10, dt);
    pos.vy = damp(pos.vy, fresh ? pointer.vy : 0, 10, dt);
    const speed = Math.hypot(pos.vx, pos.vy);
    const want = speed > 0.05 ? Math.atan2(pos.vy, pos.vx) : WIND.angle + Math.sin(t * 0.9) * 0.12 + Math.sin(t * 2.3) * 0.05;
    // a spring, not a lerp: it overshoots and settles like a vane on its spindle
    pos.spin += turn(pos.a, want) * dt * 60 - pos.spin * dt * 9;
    pos.a += pos.spin * dt;
    pos.rx = damp(pos.rx, pointer.x, 16, dt);
    pos.ry = damp(pos.ry, pointer.y, 16, dt);
    vane.style.translate = `${pointer.x}px ${pointer.y}px`;
    vane.style.rotate = `${pos.a}rad`;
    ring.style.translate = `${pos.rx}px ${pos.ry}px`;
    label.style.translate = `${pos.rx}px ${pos.ry}px`;
  });
  const INTERACTIVE = 'a, button, [role="tab"], [role="switch"], [role="slider"], summary, label, input, select, textarea, [data-cursor]';
  const sync = (target) => {
    const t = target?.closest?.(INTERACTIVE);
    el.classList.toggle("is-link", !!t);
    const text = t?.closest("[data-cursor]")?.dataset.cursor;
    el.classList.toggle("has-label", !!text);
    if (text) label.textContent = text;
    el.classList.toggle("is-hidden", !!target?.closest?.("input, textarea, select, [data-cursor-hide]"));
  };
  document.addEventListener("pointerover", (e) => sync(e.target));
  // a label that changes under a resting pointer (a drag that starts sowing) is picked up at once
  new MutationObserver(() => sync(document.elementFromPoint(pointer.x, pointer.y))).observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ["data-cursor"],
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
    const strength = parseFloat(el.dataset.magnetic) || 0.25;
    const xTo = gsap.quickTo(el, "x", { duration: 0.7, ease: "elastic.out(1, 0.5)" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.7, ease: "elastic.out(1, 0.5)" });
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

// a quiet tab: when you leave, the title keeps an eye on the sky for you
function tabTitle() {
  const original = document.title;
  document.addEventListener("visibilitychange", () => {
    document.title = document.hidden ? "The wind's still up · Fieldnote" : original;
  });
}

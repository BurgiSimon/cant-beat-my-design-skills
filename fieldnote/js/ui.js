// Page-wide small things: a cursor that is a weathervane (it swings round into the way the pointer moves, and back
// into the page's wind when it rests; over anything that does something it becomes a ring, with a word for what a
// click does), magnetic buttons, anchors that glide, a tab title that waits for you, a note in the console.
import { $, $$, calm, fine, gsap, loop, damp, pointer, scrollTo, on, emit, WIND } from "./core.js";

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

// in-page links glide (Lenis) and move focus to their target for keyboard and screen-reader users. A target arrives
// where its section shows it (core.js scrollTo goes by arrival(): a card in the clouds' climb at its plate, as a deep
// link does), and one in a row that scrolls sideways (the clouds on a phone) is brought along the row too, as the
// browser's own jump would. Each is a step in the history (Back returns to where you were); the cover's own link
// tidies the address.
function anchors() {
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const id = a.getAttribute("href").slice(1);
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    if (document.documentElement.classList.contains("is-intro")) return;
    emit("scroll:jump", { arrive: true }); // the masthead comes along (header.js)
    scrollTo(id === "top" ? 0 : target, { offset: 0 });
    alongRow(target);
    const url = id === "top" ? location.pathname + location.search : `#${id}`;
    if (id === "top" || location.hash === `#${id}`) history.replaceState(null, "", url);
    else history.pushState(null, "", url);
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  });
}

function alongRow(target) {
  for (let el = target.parentElement; el && el !== document.body; el = el.parentElement) {
    const cs = getComputedStyle(el);
    if (!/auto|scroll/.test(cs.overflowX) || el.scrollWidth <= el.clientWidth + 1) continue;
    const pad = parseFloat(cs.scrollPaddingLeft) || 0;
    const left = el.scrollLeft + target.getBoundingClientRect().left - el.getBoundingClientRect().left - pad;
    el.scrollTo({ left: Math.max(0, Math.round(left)), behavior: calm ? "auto" : "smooth" });
    return;
  }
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
  // Nothing shows until the pointer has really moved over the page (a pointer still on the toolbar has no place here),
  // and it hides again when the pointer leaves the window or rests on a text field.
  let seen = false;
  let inside = true;
  let onText = false;
  const show = () => el.classList.toggle("is-hidden", !seen || !inside || onText);
  show();

  const pos = { rx: pointer.x, ry: pointer.y, a: WIND.angle, spin: 0, vx: 0, vy: 0, kick: 0 };
  // The vane's loop sleeps once the pointer has stopped and the vane has settled into the wind (its hunting about the
  // wind is then a CSS animation, .is-resting); any move, or the cover's gust, wakes it.
  let stop = null;
  const wake = () => {
    el.classList.remove("is-resting");
    if (!stop && seen && inside) stop = loop(step);
  };
  const sleep = () => {
    stop?.();
    stop = null;
    el.classList.toggle("is-resting", seen && inside);
  };
  function step(t, dt) {
    // the vane: its heading follows the pointer's travel, eased; when the pointer rests, the wind takes it back
    const fresh = performance.now() - pointer.t < 90; // a pointer that stopped has no speed, whatever it last had
    pos.vx = damp(pos.vx, fresh ? pointer.vx : 0, 10, dt);
    pos.vy = damp(pos.vy, fresh ? pointer.vy : 0, 10, dt);
    const speed = Math.hypot(pos.vx, pos.vy);
    const want = speed > 0.05 ? Math.atan2(pos.vy, pos.vx) : WIND.angle;
    // a spring, not a lerp: it overshoots and settles like a vane on its spindle (a gust gives it a shove)
    pos.spin += turn(pos.a, want) * dt * 60 - pos.spin * dt * 9 + pos.kick;
    pos.kick = 0;
    pos.a += pos.spin * dt;
    pos.rx = damp(pos.rx, pointer.x, 16, dt);
    pos.ry = damp(pos.ry, pointer.y, 16, dt);
    vane.style.translate = `${pointer.x}px ${pointer.y}px`;
    vane.style.rotate = `${pos.a}rad`;
    ring.style.translate = `${pos.rx}px ${pos.ry}px`;
    label.style.translate = `${pos.rx}px ${pos.ry}px`;
    const settled = !fresh && speed < 0.01 && Math.abs(pos.spin) < 0.004 && Math.abs(turn(pos.a, WIND.angle)) < 0.004 && Math.abs(pos.rx - pointer.x) + Math.abs(pos.ry - pointer.y) < 0.2;
    if (settled) {
      pos.a = WIND.angle;
      vane.style.rotate = `${pos.a}rad`;
      sleep();
    }
  }

  const INTERACTIVE = 'a, button, [role="tab"], [role="switch"], [role="slider"], summary, label, input, select, textarea, [data-cursor]';
  // text is typed with the system's caret; a slider, a box or a radio keeps the vane (and its "Drag")
  const TEXT = "input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select, [contenteditable], [data-cursor-hide]";
  const sync = (target) => {
    const t = target?.closest?.(INTERACTIVE);
    el.classList.toggle("is-link", !!t);
    const text = t?.closest("[data-cursor]")?.dataset.cursor;
    el.classList.toggle("has-label", !!text);
    if (text) label.textContent = text;
    onText = !!target?.closest?.(TEXT);
    show();
  };
  // what is under a pointer that has not moved (the page scrolled under it, a label changed): read again
  let queued = 0;
  const resync = () => {
    if (!seen || !inside || !pointer.active || queued) return;
    queued = requestAnimationFrame(() => {
      queued = 0;
      sync(document.elementFromPoint(pointer.x, pointer.y));
    });
  };
  addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      if (!seen || !inside) {
        seen = inside = true;
        sync(e.target);
      }
      wake();
    },
    { passive: true },
  );
  document.addEventListener("pointerover", (e) => seen && sync(e.target));
  addEventListener("scroll", resync, { passive: true });
  // a label that changes under a resting pointer (a drag that starts sowing) is picked up at once
  new MutationObserver(resync).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-cursor"] });
  document.addEventListener("pointerdown", () => el.classList.add("is-down"));
  document.addEventListener("pointerup", () => el.classList.remove("is-down"));
  // out of the window, and back
  addEventListener("pointerout", (e) => {
    if (e.relatedTarget) return;
    inside = false;
    show();
    sleep();
  });
  // the cover's own gust (sent from its foot, while the cover is all there is on screen) swings the vane off the wind
  // for a moment; the page's other gusts are answered by what is on screen, one thing a screen, and leave it be
  on("wind:gust", ({ strength = 0.6, from } = {}) => {
    if (from !== "cover" || !seen || !inside) return;
    pos.kick = (0.9 + 1.4 * strength) * (Math.random() < 0.5 ? -1 : 1);
    wake();
  });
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

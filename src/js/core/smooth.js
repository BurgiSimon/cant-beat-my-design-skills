/**
 * Smooth scrolling: on a mouse or trackpad, Lenis eases the wheel into a glide
 * (../vendor/lenis.min.js, the same build the other sites use). Touch keeps its
 * native momentum, and under reduced motion nothing changes.
 *
 * Only the wheel is Lenis's. In-page jumps stay the browser's own (anchor
 * links through html's scroll-behavior, deep links, the modules' scrollTo and
 * scrollIntoView) and Lenis follows them. A click or a key stops a glide that
 * is still running, so the two never pull the page against each other.
 *
 * A scroll box inside the page keeps the wheel while it can still move, and one
 * that keeps its overscroll to itself (overscroll-behavior: contain, like the
 * legal pages' table of contents) keeps it throughout, as without Lenis.
 */
import { reducedMotion } from "./utils.js";

// The build is a classic script that sets window.Lenis (it can't run as a module).
const SRC = new URL("../vendor/lenis.min.js", import.meta.url).href;
const MODIFIERS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);

let lenis = null;
let holds = 0;

export function initSmoothScroll() {
  if (reducedMotion() || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  loadScript(SRC)
    .then(start)
    .catch((err) => console.error("[mist] smooth scrolling failed to load", err));
}

/** Hold the page still while something covers it (the mobile menu); pair every call with releaseScroll(). */
export function holdScroll() {
  if (holds++ === 0) lenis?.stop();
}

export function releaseScroll() {
  if (holds > 0 && --holds === 0) lenis?.start();
}

function start() {
  if (lenis || typeof window.Lenis !== "function") return;
  lenis = new window.Lenis({
    lerp: 0.1,
    smoothWheel: true,
    syncTouch: false,
    autoRaf: true,
    allowNestedScroll: true,
    prevent: keepsItsOverscroll,
  });
  if (holds) lenis.stop();

  // A click or a key may start a scroll of its own (an anchor, a deep link,
  // focus moving off screen): end the glide and let that one have the page.
  const letGo = () => {
    if (!lenis.isSmooth || holds) return;
    lenis.stop();
    lenis.start();
  };
  window.addEventListener("click", letGo, { capture: true });
  window.addEventListener("keydown", (e) => MODIFIERS.has(e.key) || letGo(), { capture: true });
}

function keepsItsOverscroll(el) {
  if (el.scrollHeight <= el.clientHeight) return false;
  const style = getComputedStyle(el);
  return style.overscrollBehaviorY !== "auto" && /auto|scroll|overlay/.test(style.overflowY);
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`could not load ${src}`));
    document.head.append(script);
  });
}

// Postcards: a row that scrolls natively (touch, trackpad, arrow keys on the focused row). With a mouse it can also be
// dragged, and thrown: it coasts on and slows like a card sliding across a counter. Prev/next step a card at a time.
// However the row moves, the cards lean with its speed and settle back when it stops (never under reduced motion).
// Only a moving row runs a frame loop; at rest, and always under reduced motion, nothing ticks.
import { calm, fine, gsap, clamp, damp, $, $$, loop } from "./core.js";

export default function init(root) {
  const scroller = $("[data-scroller]", root);
  const items = $$(".postcards__item", root);
  const prev = $("[data-prev]", root);
  const next = $("[data-next]", root);
  const count = $("[data-count]", root);
  const progress = $("[data-progress]", root);
  if (!scroller || !items.length) return;

  const max = () => scroller.scrollWidth - scroller.clientWidth;
  const edge = () => items[0].offsetLeft;
  // the card nearest the start of the row
  const nearest = () => {
    const x = scroller.scrollLeft;
    let best = 0;
    items.forEach((it, i) => {
      if (Math.abs(it.offsetLeft - edge() - x) < Math.abs(items[best].offsetLeft - edge() - x)) best = i;
    });
    return best;
  };

  // ── travelling to a card ──
  let glide = null;
  function goTo(x) {
    x = clamp(x, 0, max());
    coast = 0;
    glide?.kill();
    if (calm || !gsap) {
      scroller.scrollLeft = x;
      return;
    }
    glide = gsap.to(scroller, { scrollLeft: x, duration: 0.9, ease: "power3.out", onComplete: () => (glide = null) });
  }
  function step(dir) {
    const here = nearest();
    let i = clamp(here + dir, 0, items.length - 1);
    // at the far end the last cards can't reach the start; step past what's already in view
    if (dir > 0 && scroller.scrollLeft >= max() - 2) return;
    goTo(items[i].offsetLeft - edge());
  }
  prev?.addEventListener("click", () => prev.getAttribute("aria-disabled") !== "true" && step(-1));
  next?.addEventListener("click", () => next.getAttribute("aria-disabled") !== "true" && step(1));

  // ── state for the controls ──
  let shownIndex = -1;
  // the card the row has come to rest on is said once, politely ("Postcard 3 of 6"): the printed count is hidden
  // from assistive tech, and a step with Previous or Next would otherwise move the row in silence
  const status = $("[data-count-status]", root);
  let said = 0;
  let sayId = 0;
  const say = (i) => {
    clearTimeout(sayId);
    sayId = setTimeout(() => {
      if (status && i !== said) status.textContent = `Postcard ${i + 1} of ${items.length}`;
      said = i;
    }, 350);
  };
  function paint() {
    const x = scroller.scrollLeft;
    const m = max();
    prev?.setAttribute("aria-disabled", String(x <= 2));
    next?.setAttribute("aria-disabled", String(x >= m - 2));
    const i = x >= m - 2 ? items.length - 1 : nearest();
    if (i !== shownIndex && count) count.textContent = String(i + 1).padStart(2, "0");
    if (i !== shownIndex && shownIndex >= 0) say(i);
    shownIndex = i;
    progress?.style.setProperty("--p", (0.18 + 0.82 * (m > 0 ? x / m : 1)).toFixed(3));
  }
  scroller.addEventListener("scroll", paint, { passive: true });
  addEventListener("resize", paint);
  paint();

  // ── a mouse can drag and throw the row (touch already scrolls it natively) ──
  let coast = 0; // px per second, while the row coasts after a throw
  let wake = () => {};
  if (fine) {
    let down = null;
    let moved = false;
    scroller.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      glide?.kill();
      coast = 0;
      down = { x: e.clientX, left: scroller.scrollLeft, t: performance.now(), v: 0, lx: e.clientX };
      moved = false;
    });
    addEventListener("pointermove", (e) => {
      if (!down) return;
      const dx = e.clientX - down.x;
      if (!moved && Math.abs(dx) > 4) {
        moved = true;
        scroller.classList.add("is-dragging");
        getSelection()?.removeAllRanges();
        scroller.setPointerCapture?.(e.pointerId);
      }
      if (!moved) return;
      scroller.scrollLeft = down.left - dx;
      const now = performance.now();
      const dt = Math.max(1, now - down.t) / 1000;
      down.v = damp(down.v, -(e.clientX - down.lx) / dt, 18, dt);
      down.t = now;
      down.lx = e.clientX;
    });
    const up = () => {
      if (!down) return;
      if (moved) {
        coast = calm ? 0 : clamp(down.v, -4200, 4200);
        wake();
        // a click that ends a drag shouldn't land on anything
        scroller.addEventListener("click", (e) => e.preventDefault(), { capture: true, once: true });
      }
      down = null;
      requestAnimationFrame(() => scroller.classList.remove("is-dragging"));
    };
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
  }

  // ── while the row moves: coasting, and the lean that follows its speed; it stops once all has settled ──
  if (calm) return; // no coast, no lean: the row simply scrolls
  let last = scroller.scrollLeft;
  let tilt = 0;
  let still = 0;
  let stop = null;
  const frame = (t, dt) => {
    if (!dt) return;
    if (coast) {
      const before = scroller.scrollLeft;
      scroller.scrollLeft = before + coast * dt;
      coast *= Math.exp(-2.6 * dt);
      if (Math.abs(coast) < 12 || scroller.scrollLeft === before) coast = 0;
    }
    const x = scroller.scrollLeft;
    const v = (x - last) / dt;
    last = x;
    tilt = damp(tilt, clamp(-v / 260, -6, 6), 7, dt);
    if (Math.abs(tilt) < 0.01) tilt = 0;
    scroller.style.setProperty("--tilt", tilt.toFixed(3));
    scroller.style.setProperty("--lift", (Math.abs(tilt) * -1.4).toFixed(2));
    // upright, not coasting, and not moved for a few frames (a held drag can pause): rest
    still = tilt || coast || v ? 0 : still + 1;
    if (still > 8) {
      stop();
      stop = null;
    }
  };
  wake = () => {
    if (stop) return;
    last = scroller.scrollLeft;
    still = 0;
    stop = loop(frame);
  };
  scroller.addEventListener("scroll", wake, { passive: true });
}

// Wend — frame (foundation; read-only). One rAF loop serves Lenis, the journey, the stage and DOM sync, and sleeps
// when nothing moves. Scroll, resize, wheel, touch, keys and pointer-downs wake it.
//
//   frame.add(fn, order = 0) → off     fn(t, dt) every frame while awake; return true to keep the loop awake
//   frame.wake(ms = 0)                 stay awake at least this long
//   frame.lenis                        set by main.js (live, fine pointer): driven from here
const subs = [];
let raf = 0, last = 0, until = 0, lenis = null;

function tick(t) {
  raf = 0;
  const dt = last ? Math.min((t - last) / 1000, 0.1) : 1 / 60;
  last = t;
  let busy = false;
  if (lenis) {
    lenis.raf(t);
    busy = !!(lenis.isScrolling || lenis.isAnimating);
  }
  for (const s of subs) {
    try { if (s.fn(t, dt)) busy = true; } catch (e) { if (!s.err) { s.err = true; console.error("[wend] frame:", e); } }
  }
  // a subscriber may have called wake() during this tick (it saw raf = 0 and asked for the next frame already):
  // one frame is asked for, never two
  if (busy || t < until) { if (!raf) raf = requestAnimationFrame(tick); }
  else if (!raf) last = 0;
}

export const frame = {
  add(fn, order = 0) {
    const s = { fn, order };
    subs.push(s);
    subs.sort((a, b) => a.order - b.order);
    frame.wake();
    return () => { const i = subs.indexOf(s); if (i >= 0) subs.splice(i, 1); };
  },
  wake(ms = 0) {
    until = Math.max(until, performance.now() + ms);
    if (!raf) raf = requestAnimationFrame(tick);
  },
  get awake() { return !!raf; },
  set lenis(l) { lenis = l; frame.wake(); },
  get lenis() { return lenis; },
};

const wake = () => frame.wake(120);
for (const type of ["scroll", "wheel", "touchstart", "touchmove", "keydown", "pointerdown", "resize"]) {
  addEventListener(type, wake, { passive: true });
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) frame.wake(200); });

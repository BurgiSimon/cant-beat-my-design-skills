// All aboard: the station clock keeps the visitor's own time, set on the minute the way a railway clock is. The hour
// and minute hands step to each new minute (a short ease-out, 90-cta.css) and the caption gives the time in figures.
// Nothing runs between minutes: a timer wakes the clock on the minute, and again when the tab is shown after being
// away. Under reduced motion the page's calm rules take the step's transition away, and the hands are simply set.
import { $, $$ } from "./core.js";

export default function init(root) {
  const svg = $("[data-clock]", root);
  if (!svg) return;
  const caption = $("[data-cta-now]", root);
  // a hand and its shadow turn together, by their CSS transform about the dial's centre (90-cta.css), and only when
  // the angle has moved: no attribute is written, and a hand at rest costs nothing
  const hand = (k) => ({ els: $$(`[data-hand="${k}"], [data-hand-shadow="${k}"]`, svg), a: NaN });
  const H = hand("hour");
  const M = hand("minute");
  // the short way round: from :59 to :00 the minute hand goes on to 360°, never back round the dial
  const near = (from, to) => (Number.isNaN(from) ? to : from + ((((to - from) % 360) + 540) % 360) - 180);
  const turn = (h, to) => {
    const a = near(h.a, to);
    if (Math.abs(a - h.a) < 0.01) return;
    h.a = a;
    const t = `rotate(${a.toFixed(3)}deg)`;
    for (const el of h.els) el.style.transform = t;
  };
  const pad = (n) => String(n).padStart(2, "0");

  let id = 0;
  const tick = () => {
    clearTimeout(id);
    const now = new Date();
    const m = now.getMinutes();
    const h = now.getHours();
    turn(M, m * 6);
    turn(H, ((h % 12) + m / 60) * 30);
    if (caption) caption.textContent = `Railway time · ${pad(h)}:${pad(m)}`;
    id = setTimeout(tick, 60000 - (Date.now() % 60000) + 20);
  };
  tick();
  // a hidden tab's timers are held back: the clock is set again as soon as it is shown
  document.addEventListener("visibilitychange", () => document.hidden || tick());
  // the hands were set from their rest pose without being seen to move; from the next frame on they step
  requestAnimationFrame(() => requestAnimationFrame(() => svg.classList.add("is-running")));
}

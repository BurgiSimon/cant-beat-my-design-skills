// The crests drift past like station names from a window. The drift itself is a CSS animation (21-proof.css) that the
// compositor runs, so the page does no work per frame for it. This module sets its pace from the line's length, lets a
// pointer over the line bring it gently to a stop (so a name can be read), lets the Pause button hold it there (by
// keyboard or touch too) until it is pressed again (it then reads Resume), and rests it while it is off screen. Under
// reduced motion and without scripts there is no drift: the names wrap, centred, and the button is not shown.
import { $, calm, onScreen } from "./core.js";

const SPEED = 32; // px a second

export default function init(root) {
  const run = $("[data-proof-run]", root);
  if (!run || calm) return;

  const anim = run.getAnimations?.().find((a) => a.animationName === "proof-drift") || null;
  // the pace: one set of names (half the line) passes at SPEED, whatever the type and the width make its length. A new
  // pace keeps the line where it is: the time into the drift is scaled with its length, so nothing jumps.
  const pace = () => {
    const half = run.scrollWidth / 2;
    if (!(half > 0)) return;
    const dur = Math.round((half / SPEED) * 10) / 10;
    const was = anim?.effect?.getComputedTiming().duration;
    if (was === dur * 1000) return;
    const t = anim?.currentTime;
    run.style.setProperty("--proof-dur", `${dur}s`);
    if (anim && t != null && was > 0) anim.currentTime = (t * dur * 1000) / was;
    // (held, its rate is 0, and Chrome then draws a line whose pace has changed at its start until it moves again: a
    // rate too slow to move it a pixel in a year keeps it drawn where it is)
    if (anim && anim.playbackRate === 0) anim.playbackRate = 1e-9;
  };
  pace();
  document.fonts?.ready.then(pace);
  let width = innerWidth;
  addEventListener("resize", () => {
    if (innerWidth === width) return;
    width = innerWidth;
    pace();
  });

  let over = false;
  let held = false;
  let rate = 1;
  let raf = 0;
  // ease the drift's rate toward a stop (or back to its pace): a few frames' work, and only when something changes
  const aim = () => {
    const to = over || held ? 0 : 1;
    cancelAnimationFrame(raf);
    if (!anim) return void run.classList.toggle("is-stopped", !to);
    const from = rate;
    const t0 = performance.now();
    const dur = to ? 600 : 800;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur);
      rate = from + (to - from) * (1 - Math.pow(1 - k, 3));
      anim.playbackRate = rate;
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };
  run.addEventListener("pointerenter", () => ((over = true), aim()));
  run.addEventListener("pointerleave", () => ((over = false), aim()));

  const hold = $("[data-proof-hold]", root);
  if (hold) {
    const label = $("[data-proof-hold-label]", hold);
    hold.hidden = false;
    // (one pattern with the board's Pause: the label says what a press will do, and the name with it)
    hold.addEventListener("click", () => {
      held = !held;
      hold.classList.toggle("is-held", held);
      if (label) label.textContent = held ? "Resume" : "Pause";
      aim();
    });
  }

  // off screen it rests where it is
  onScreen(root, (seen) => {
    if (!anim) return void run.classList.toggle("is-away", !seen);
    if (seen) anim.play();
    else anim.pause();
  });
}

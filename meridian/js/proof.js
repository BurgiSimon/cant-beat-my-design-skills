// The crests drift past like station names from a window; the scroll hurries them along (either way) and they lean
// a little with its speed; a pointer over the line brings it gently to a stop, so a name can be read.
import { $, calm, loopWhileVisible, lenis, damp } from "./core.js";

export default function init(root) {
  const run = $("[data-proof-run]", root);
  if (!run || calm) return;
  let x = 0;
  let v = 0;
  let skew = 0;
  let slow = 1;
  let half = run.scrollWidth / 2;
  addEventListener("resize", () => (half = run.scrollWidth / 2));
  document.fonts?.ready.then(() => (half = run.scrollWidth / 2));
  run.addEventListener("pointerenter", () => (slow = 0));
  run.addEventListener("pointerleave", () => (slow = 1));
  let s = 1;
  let last = "";
  loopWhileVisible(root, (t, dt) => {
    const sv = lenis?.velocity || 0;
    s = damp(s, slow, 4, dt);
    if (!slow && s < 0.002) s = 0;
    v = damp(v, (32 + Math.abs(sv) * 22) * Math.sign(sv || 1), 3, dt);
    x -= v * s * dt;
    if (half > 0) x = ((x % half) - half) % half;
    skew = damp(skew, Math.max(-6, Math.min(6, -sv * 0.4)), 5, dt);
    // once it has come to a stop there is nothing to write
    const tf = `translate3d(${x.toFixed(2)}px,0,0) skewX(${skew.toFixed(2)}deg)`;
    if (tf !== last) run.style.transform = last = tf;
  });
}

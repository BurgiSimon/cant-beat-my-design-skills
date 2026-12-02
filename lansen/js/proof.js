// Proof: "Home to 14,000+ …" counts up the first time it arrives; the products built with Lansen drift past in an
// endless row that hurries and leans with the scroll and slows under the pointer. Under reduced motion (and without
// scripts) the number is final and the row is a still, wrapped list.
import { $, $$, calm, fine, gsap, ScrollTrigger, once, loopWhileVisible, damp, clamp, countUp } from "./core.js";

const BASE = 30; // px per second, at rest

export default function init(root) {
  counter(root);
  veil(root);
  if (calm) return;
  marquee(root);
}

// the soft fog over the foot of the hero grows up from the page in the first breath of scroll (never on the hero's
// first frame). It eases out, so the painting's foot is softened almost at once; under reduced motion it is simply
// there as soon as you have scrolled (no scrub)
function veil(root) {
  if (!ScrollTrigger) return;
  const set = (st) => {
    const p = st.progress;
    root.style.setProperty("--veil", (calm ? (p > 0 ? 1 : 0) : 1 - (1 - p) ** 2).toFixed(3));
  };
  ScrollTrigger.create({ trigger: root, start: "top bottom", end: "top 92%", onUpdate: set, onRefresh: set });
}

function counter(root) {
  const el = $("[data-count]", root);
  if (!el || calm || !gsap) return;
  const to = +el.dataset.count;
  const suffix = el.dataset.suffix || "";
  el.textContent = `0${suffix}`;
  once(el, () => countUp(el, to, { duration: 2.4, suffix }), "0px 0px -18% 0px");
}

function marquee(root) {
  const box = $("[data-marquee]", root);
  const track = $("[data-track]", root);
  const list = $("[data-list]", root);
  if (!box || !track || !list) return;
  root.classList.add("is-running");

  // enough copies of the list that one full set can scroll by without a gap; the copies are hidden from assistive tech
  // (aria-hidden; they hold nothing focusable, and are not inert, so the pointer can still read a name on a copy)
  let setW = 0;
  const fill = () => {
    setW = list.getBoundingClientRect().width;
    if (!setW) return;
    const need = Math.ceil(box.clientWidth / setW);
    const clones = $$("[data-clone]", track);
    for (let i = clones.length; i < need; i++) {
      const c = list.cloneNode(true);
      c.removeAttribute("data-list");
      c.removeAttribute("aria-label");
      c.setAttribute("aria-hidden", "true");
      c.dataset.clone = "";
      track.appendChild(c);
    }
    for (let i = need; i < clones.length; i++) clones[i].remove();
  };
  fill();
  document.fonts?.ready.then(fill);
  new ResizeObserver(fill).observe(box);

  // the pointer slows it to a stroll (fine pointers only: a tap should not stop it)
  let over = false;
  if (fine) {
    box.addEventListener("pointerenter", () => (over = true));
    box.addEventListener("pointerleave", () => (over = false));
  }

  const s = { x: 0, speed: 1, lean: 0, slow: 0, y: scrollY, t: 0, vy: 0 };
  loopWhileVisible(
    box,
    (t, dt) => {
      // scroll velocity, measured here so it works with Lenis and with native scrolling alike
      if (t - s.t > 0.2) {
        // back on screen after a while: start from the present, not from where it left off
        s.y = scrollY;
        s.vy = 0;
      }
      s.t = t;
      const vy = (scrollY - s.y) / Math.max(dt, 1 / 240);
      s.y = scrollY;
      s.vy = damp(s.vy, clamp(vy, -4000, 4000), 10, dt);

      s.slow = damp(s.slow, over ? 1 : 0, 3.2, dt);
      // scrolling down hurries it along, scrolling up holds it back (briefly the other way); then it settles
      const target = (1 + clamp(s.vy / 260, -3.2, 7)) * (1 - 0.78 * s.slow);
      s.speed = damp(s.speed, target, s.slow > 0.5 ? 3 : 5, dt);
      s.lean = damp(s.lean, clamp(-s.vy / 340, -4.5, 4.5), 6, dt);

      if (!setW) return;
      s.x -= BASE * s.speed * dt;
      if (s.x <= -setW) s.x += setW;
      else if (s.x > 0) s.x -= setW;
      track.style.transform = `translate3d(${s.x.toFixed(2)}px, 0, 0) skewX(${s.lean.toFixed(3)}deg)`;
    },
    "60px 0px",
  );
}

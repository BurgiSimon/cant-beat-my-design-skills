// Hero: the painting live (meadow.js), fitted so its horizon lies just under the button as in the shot; the pointer
// leans the meadow (2.5D) and brushes the grass; scrolling pushes into the meadow while the mist closes behind;
// two butterflies wander over the irises and keep their distance from the pointer; "beautifully." ripples when touched.
import { $, calm, fine, gsap, ScrollTrigger, loopWhileVisible, pointer, damp, clamp, lerp, split } from "./core.js";
import { Meadow } from "./meadow.js";

export const hero = { meadow: null, root: null, ready: Promise.resolve(null) };

export default async function init(root) {
  hero.root = root;
  const canvas = $("[data-meadow]", root);
  const cta = $("[data-hero-cta]", root);
  const content = $(".hero__content", root);
  const title = $("[data-hero-title]", root);

  // ── the painting ──
  const meadow = new Meadow(canvas, { maxDpr: fine ? 1.5 : 1.25 });
  meadow.u.reveal = calm || document.documentElement.classList.contains("is-ready") ? 1 : 0;
  hero.ready = meadow
    .init()
    .then(() => {
      hero.meadow = meadow;
      root.classList.add("has-gl");
      return meadow;
    })
    .catch((err) => {
      console.info("[lansen] the hero stays a still picture:", err.message);
      return null;
    });

  // the button's foot at rest, from the hero's top: offsets ignore transforms, so the scroll drift (and the entrance)
  // never move the horizon, whenever this is measured (a deep link, a reload mid-page, a resize while scrolled)
  const top = (el) => {
    let y = 0;
    for (; el; el = el.offsetParent) y += el.offsetTop;
    return y;
  };
  const place = () => {
    if (!meadow.ready) return;
    const u = innerWidth / 1440;
    // in the shot the horizon is 12 shot-px under the button; on phones a little more air
    meadow.horizon = top(cta) + cta.offsetHeight - top(root) + (innerWidth >= 900 ? 12 * u : 18);
    meadow.focusX = innerWidth < 600 ? 0.5 : 0.5;
    meadow.resize();
  };
  // where the header's frosted bar ends (its ::before: 10 + 60px, on phones 8 + 52px)
  let barBottom = 70;
  let titleTop = 0; // the title's top in the content's own px (padding; offsets ignore the drift)
  const measureBar = () => {
    titleTop = title?.offsetTop ?? 0;
    const header = $("[data-header]");
    if (!header) return;
    const cs = getComputedStyle(header, "::before");
    barBottom = parseFloat(cs.top) + parseFloat(cs.height) || barBottom;
  };
  measureBar();
  hero.ready.then(() => {
    place();
    meadow.render(0);
  });
  let rt;
  addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      measureBar();
      place();
    }, 80);
  });
  document.fonts?.ready.then(place);

  // ── scroll: push in, the mist closes, the type drifts up ──
  const state = { push: 0, fog: 0 };
  if (!calm && gsap && ScrollTrigger) {
    ScrollTrigger.create({
      trigger: root,
      start: "top top",
      end: "bottom top",
      onUpdate: (st) => {
        const p = st.progress;
        const ty = -p * 90;
        state.push = p;
        state.fog = clamp((p - 0.45) / 0.55) ** 1.4 * 0.9;
        content.style.transform = `translate3d(0, ${ty.toFixed(2)}px, 0)`;
        content.style.opacity = String(1 - clamp((p - 0.25) / 0.6) * 0.85);
        // the frosted bar arrives at 40px: the type dissolves into its lower edge rather than showing through it
        // half-cut. The mask's clear edge sits on the bar's bottom (in the content's own px), eased in over 60px. It
        // starts only as far above the bar as it must for the title not to fade at once when the bar arrives (none on
        // a desktop, a little on a phone, where the title sits closer), so on a phone too the title never lingers
        // under the bar while the edge catches up.
        const s = st.scroll() - st.start;
        const e = clamp((s - 40) / 60);
        let mask = "";
        if (e > 0) {
          const lag = clamp(barBottom + 96 + (40 * 90) / (st.end - st.start || 1) - titleTop, 0, 160);
          const edge = barBottom + s - ty - (1 - e) * lag;
          mask = `linear-gradient(to bottom, transparent ${edge.toFixed(1)}px, #000 ${(edge + 56).toFixed(1)}px)`;
        }
        content.style.webkitMaskImage = mask;
        content.style.maskImage = mask;
      },
    });
  }

  // ── every frame while on screen ──
  const cur = { px: 0, py: 0, vx: 0, vy: 0, x: -1e5, y: -1e5, near: 0 };
  hero.ready.then((m) => {
    if (!m) return;
    if (calm) {
      // a still frame: the painting as it is, mist gone
      m.u.reveal = 1;
      m.u.detail = 0;
      m.render(4.0);
      return;
    }
    const t0 = performance.now() / 1000;
    loopWhileVisible(
      root,
      (t, dt) => {
        const r = canvas.getBoundingClientRect();
        // parallax eases toward the pointer (gently back to rest when it leaves)
        cur.px = damp(cur.px, pointer.active ? pointer.nx : 0, 2.2, dt);
        cur.py = damp(cur.py, pointer.active ? pointer.ny : 0, 2.2, dt);
        const inside = pointer.active && pointer.y >= r.top && pointer.y <= r.bottom;
        const tx = inside ? pointer.x - r.left : cur.x;
        const ty = inside ? pointer.y - r.top : cur.y;
        if (inside && cur.x < -1e4) {
          cur.x = tx;
          cur.y = ty;
        }
        cur.x = damp(cur.x, tx, 10, dt);
        cur.y = damp(cur.y, ty, 10, dt);
        cur.vx = damp(cur.vx, inside ? clamp(pointer.vx * 16, -40, 40) : 0, 4, dt);
        cur.vy = damp(cur.vy, inside ? clamp(pointer.vy * 16, -40, 40) : 0, 4, dt);
        cur.near = damp(cur.near, inside ? 1 : 0, 3, dt);
        m.u.parallax = [cur.px, cur.py];
        m.u.pointer = cur.near > 0.02 ? [cur.x, cur.y] : [-1e5, -1e5];
        m.u.pointerVel = [cur.vx, cur.vy];
        m.u.push = damp(m.u.push, state.push, 8, dt);
        m.u.fog = state.fog;
        m.adapt(dt); // first: a resolution step clears the canvas, so it must come before the frame, not after
        m.render(t - t0 + 3.0);
        wings?.(t, dt, r);
      },
      "0px",
    );
  });

  // ── butterflies ──
  let wings = null;
  if (!calm && fine && innerWidth >= 900) wings = butterflies($("[data-wings]", root), () => hero.meadow);

  // ── "beautifully." ripples when touched ──
  const em = $(".hero__title em", root);
  if (!calm && gsap && em) {
    // the intro splits the title into .char spans; this only plays them
    let busy = false;
    em.addEventListener("pointerenter", () => {
      const chars = em.querySelectorAll(".char");
      if (busy || !chars.length || !document.documentElement.classList.contains("is-ready")) return;
      busy = true;
      gsap
        .timeline({ onComplete: () => (busy = false) })
        .to(chars, { yPercent: -14, rotate: -4, duration: 0.32, ease: "sine.out", stagger: 0.035 })
        .to(chars, { yPercent: 0, rotate: 0, duration: 0.9, ease: "elastic.out(1, 0.45)", stagger: 0.035 }, 0.18);
    });
  }
}

// Two small butterflies over the irises. They wander on a slow noise, settle now and then (gliding), and veer off
// when the pointer comes close. Painting coordinates, so they stay over the flowers at any size.
function butterflies(layer, getMeadow) {
  if (!layer) return null;
  const SPOTS = [
    // painting px: where they like to be (over the irises)
    [380, 960],
    [260, 860],
    [1500, 820],
    [1700, 900],
    [1180, 760],
    [640, 720],
  ];
  const svg = (a, b) =>
    `<svg viewBox="-11 -9 22 18" aria-hidden="true"><g class="w w--l"><path d="M0 0C-3-6-9-8-10-4-11-1-6 1 0 0Z" fill="${a}"/><path d="M0 0C-4 2-8 5-6 7-4 8-1 4 0 0Z" fill="${b}"/></g><g class="w w--r"><path d="M0 0C3-6 9-8 10-4 11-1 6 1 0 0Z" fill="${a}"/><path d="M0 0C4 2 8 5 6 7 4 8 1 4 0 0Z" fill="${b}"/></g><path d="M0-3V4" stroke="#3b2d5c" stroke-width="1.1" stroke-linecap="round"/></svg>`;
  const flock = [
    { a: "#efeaff", b: "#c9b8ff", spot: 0, x: 0, y: 0, vx: 0, vy: 0, seed: 1.3 },
    { a: "#fff7d6", b: "#ffd98a", spot: 2, x: 0, y: 0, vx: 0, vy: 0, seed: 7.1 },
  ];
  for (const f of flock) {
    f.el = document.createElement("div");
    f.el.className = "wing";
    f.el.innerHTML = svg(f.a, f.b);
    f.el.style.opacity = "0";
    layer.appendChild(f.el);
    f.timer = 4 + f.seed;
  }
  let started = false;
  return (t, dt, rect) => {
    const m = getMeadow();
    if (!m || m.u.reveal < 0.9) return;
    for (const f of flock) {
      const [tx, ty] = m.toCanvas(...SPOTS[f.spot]);
      if (!started) {
        f.x = tx + 40;
        f.y = ty - 80;
      }
      f.timer -= dt;
      if (f.timer < 0) {
        f.spot = (f.spot + 1 + Math.floor((Math.sin(t * 3.1 + f.seed) * 0.5 + 0.5) * (SPOTS.length - 1))) % SPOTS.length;
        f.timer = 6 + (Math.sin(t + f.seed) * 0.5 + 0.5) * 6;
      }
      // wander toward the spot along a lazy, looping path
      const wob = 60 * Math.sin(t * 0.9 + f.seed * 3) + 30 * Math.sin(t * 2.3 + f.seed);
      let ax = (tx + wob - f.x) * 0.6 + Math.sin(t * 3.7 + f.seed * 5) * 40;
      let ay = (ty - 30 + 25 * Math.cos(t * 1.1 + f.seed) - f.y) * 0.6 + Math.cos(t * 4.1 + f.seed) * 50;
      // keep away from the pointer
      const dx = f.x - (pointer.x - rect.left);
      const dy = f.y - (pointer.y - rect.top);
      const d2 = dx * dx + dy * dy;
      if (pointer.active && d2 < 140 * 140) {
        const k = (1 - Math.sqrt(d2) / 140) * 900;
        const d = Math.sqrt(d2) || 1;
        ax += (dx / d) * k;
        ay += (dy / d) * k - 200;
      }
      f.vx = damp(f.vx, ax, 1.8, dt);
      f.vy = damp(f.vy, ay, 1.8, dt);
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      const speed = Math.hypot(f.vx, f.vy);
      f.el.classList.toggle("is-gliding", speed < 35);
      const tilt = clamp(f.vx / 200, -0.6, 0.6);
      const scale = lerp(0.7, 1.15, clamp((f.y - rect.height * 0.5) / (rect.height * 0.5)));
      f.el.style.transform = `translate3d(${f.x.toFixed(1)}px, ${f.y.toFixed(1)}px, 0) rotate(${(tilt * 40).toFixed(1)}deg) scale(${scale.toFixed(3)})`;
      if (!started) f.el.style.transition = "opacity 1.2s";
      f.el.style.opacity = "1";
    }
    started = true;
  };
}

// Pricing: the billing switch rolls every price digit by digit (odometer wheels, units first, the cards a beat apart),
// choosing yearly lets a few pixels fly from "Save 17%", a beam of light travels the Maker card's border and leans
// toward the pointer, and "Compare plans" opens the table. The radios and [data-when] text work without this file
// (CSS :has); under reduced motion the values simply change.
import { $, $$, calm, fine, gsap, loopWhileVisible, pointer, clamp } from "./core.js";

export default function init(root) {
  // the table folds away behind "Compare plans" at once, not with its transition (see faq.js)
  root.classList.add("is-still", "is-enhanced");
  root.offsetHeight;
  requestAnimationFrame(() => root.classList.remove("is-still"));
  const radios = $$('input[name="billing"]', root);
  const live = $("[data-billing-live]", root);
  const wheels = $$("[data-amount]", root).map(odometer);

  let mode = radios.find((r) => r.checked)?.value || "monthly";
  const show = (instant) => {
    if (instant) root.classList.add("is-still");
    wheels.forEach((w, i) => w.set(mode, i * 0.08));
    if (instant) {
      root.offsetWidth; // commit the jump before transitions come back
      root.classList.remove("is-still");
    }
  };
  show(true);
  // the wheels' widths follow each digit's own width, measured once the serif is in
  document.fonts?.ready.then(() => {
    wheels.forEach((w) => w.measure());
    show(true);
  });

  root.addEventListener("change", (e) => {
    if (e.target.name !== "billing") return;
    mode = e.target.value;
    show(calm);
    if (live) {
      live.textContent =
        mode === "yearly"
          ? "Showing yearly billing: Maker $10 a month, Studio $24 a month."
          : "Showing monthly billing: Maker $12 a month, Studio $29 a month.";
    }
    if (mode === "yearly" && !calm) burst($("[data-save]", root));
  });

  compare(root);
  borderLight(root);
}

// ── an amount becomes one wheel per digit ──
function odometer(el) {
  const m = el.dataset.monthly ?? el.textContent.trim();
  const y = el.dataset.yearly ?? m;
  const len = Math.max(m.length, y.length);
  el.textContent = "";
  el.classList.add("is-odo");
  const cols = [];
  for (let i = 0; i < len; i++) {
    const col = document.createElement("span");
    col.className = "pricing__odo";
    const strip = document.createElement("span");
    strip.className = "pricing__strip";
    for (let d = 0; d < 10; d++) {
      const c = document.createElement("span");
      c.textContent = d;
      strip.append(c);
    }
    col.append(strip);
    el.append(col);
    cols.push({ col, strip, cells: [...strip.children] });
  }
  let widths = null; // em width of each digit 0–9 in this face
  const measure = () => {
    const fs = parseFloat(getComputedStyle(el).fontSize) || 1;
    widths = cols[0].cells.map((c) => c.getBoundingClientRect().width / fs + 0.02);
  };
  measure();
  const set = (mode, delay = 0) => {
    const s = (mode === "yearly" ? y : m).padStart(len, " ");
    cols.forEach((c, i) => {
      const ch = s[i];
      const d = ch === " " ? 0 : +ch;
      // units roll first, then the tens, like a counter turning over
      const t = `${(delay + (len - 1 - i) * 0.07).toFixed(2)}s`;
      c.strip.style.transitionDelay = t;
      c.col.style.transitionDelay = t;
      c.strip.style.setProperty("--d", d);
      c.col.style.width = ch === " " ? "0em" : widths ? `${widths[d].toFixed(3)}em` : "";
    });
  };
  return { measure, set };
}

// ── a few square pixels leap from the "Save" chip ──
function burst(chip) {
  if (!chip || !gsap) return;
  const colors = ["var(--iris-mark)", "var(--lilac)", "var(--iris)", "var(--violet)"];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const p = document.createElement("i");
    p.className = "pricing__spark";
    p.setAttribute("aria-hidden", "true");
    p.style.background = colors[i % colors.length];
    chip.append(p);
    const a = -Math.PI / 2 + (i / (n - 1) - 0.5) * Math.PI * 1.25 + (Math.random() - 0.5) * 0.25;
    const dist = 20 + Math.random() * 16;
    const d = 0.9 + Math.random() * 0.3;
    gsap.fromTo(p, { x: 0, y: 0, scale: 1.3 }, { x: Math.cos(a) * dist, y: Math.sin(a) * dist * 0.8 - 4, scale: 0.7, duration: d, ease: "expo.out" });
    // they hang a moment where they land, then go out
    gsap.to(p, { opacity: 0, duration: 0.45, delay: d * 0.55, ease: "power1.in", onComplete: () => p.remove() });
  }
}

// ── "Compare plans": a disclosure that grows open ──
function compare(root) {
  const btn = $("[data-compare-toggle]", root);
  const panel = $("[data-compare]", root);
  if (!btn || !panel) return;
  btn.addEventListener("click", () => {
    const open = btn.getAttribute("aria-expanded") !== "true";
    btn.setAttribute("aria-expanded", String(open));
    panel.classList.toggle("is-open", open);
  });
}

// ── Maker's border light: a beam glides round the edge (one lap in ~30 s) and leans toward a nearby pointer. Only the
//    beam's transform changes per frame (a composited layer behind a 1px ring mask), so the card never repaints. ──
function borderLight(root) {
  const card = $("[data-featured]", root);
  const beam = $("[data-beam]", root);
  if (!card || !beam || calm) return;
  root.classList.add("is-lit");
  let w = card.offsetWidth;
  let h = card.offsetHeight;
  new ResizeObserver(() => {
    w = card.offsetWidth;
    h = card.offsetHeight;
  }).observe(card);

  // a point on the edge ↔ how far round it is (0..1, clockwise from the top-left corner)
  const at = (f) => {
    let s = (((f % 1) + 1) % 1) * 2 * (w + h);
    if (s < w) return [s, 0];
    if ((s -= w) < h) return [w, s];
    if ((s -= h) < w) return [w - s, h];
    return [0, h - (s - w)];
  };
  const along = (x, y) => {
    const p = 2 * (w + h);
    const edge = Math.min(y, w - x, h - y, x); // the nearest side to a point inside
    if (edge === y) return x / p;
    if (edge === w - x) return (w + y) / p;
    if (edge === h - y) return (w + h + (w - x)) / p;
    return (2 * w + h + (h - y)) / p;
  };

  let f = 0.06; // just past the top-left corner
  let rect = null;
  let seen = { x: NaN, y: NaN, s: NaN };
  loopWhileVisible(card, (t, dt) => {
    let pull = 0;
    let goal = f;
    if (fine && pointer.active) {
      // measure only when the pointer or the page has moved
      if (pointer.x !== seen.x || pointer.y !== seen.y || scrollY !== seen.s || !rect) {
        rect = card.getBoundingClientRect();
        seen = { x: pointer.x, y: pointer.y, s: scrollY };
      }
      const x = pointer.x - rect.left;
      const y = pointer.y - rect.top;
      const out = Math.hypot(Math.max(0, -x, x - w), Math.max(0, -y, y - h)); // 0 inside the card
      pull = clamp(1 - out / 240);
      if (pull > 0) goal = along(clamp(x, 0, w), clamp(y, 0, h));
    }
    // drift on by itself; near the pointer, glide the shortest way round to it
    let diff = goal - f;
    diff -= Math.round(diff);
    f += (1 - pull) * (dt / 30) + diff * (1 - Math.exp(-(1.2 + pull * 3) * dt)) * pull;
    f -= Math.floor(f);
    const [bx, by] = at(f);
    beam.style.transform = `translate3d(${bx.toFixed(1)}px, ${by.toFixed(1)}px, 0)`;
  });
}

// Integrations: the connections diagram. When it comes into view the main line lays itself from the left and each
// branch follows from its junction. Point at a station (or focus it) and its branch is inked while a data train runs
// from the station down to the main line; choose it and the panel below says what that station carries. Every
// station's panel is in the page: without scripts they are listed and each station links to its own; here the links
// become toggle buttons and the panels share one place, the chosen one shown.
import { $, $$, calm, fine, once, loopWhileVisible } from "./core.js";

export default function init(root) {
  const map = $(".integrations__map", root);
  const scroller = $("[data-map]", root);
  const panels = Object.fromEntries($$("[data-panel]", root).map((p) => [p.dataset.panel, p]));
  const plate = $(".integrations__plate", root);
  const train = $(".integrations__train", root);
  if (!map) return;
  // the stations' links become buttons that toggle their panel (same classes, place and content)
  const buttons = $$("a[data-st]", root).map((a) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = a.className;
    b.style.cssText = a.style.cssText;
    b.dataset.st = a.dataset.st;
    b.append(...a.childNodes);
    a.replaceWith(b);
    return b;
  });
  if (!buttons.length) return;
  const lines = Object.fromEntries($$("[data-line]", root).map((p) => [p.dataset.line, p]));
  const ties = Object.fromEntries($$("[data-tie]", root).map((p) => [p.dataset.tie, p]));

  // ── the line lays itself ──
  const lay = () => {
    if (map.classList.contains("is-laying")) return;
    map.classList.add("is-laying");
    requestAnimationFrame(() => requestAnimationFrame(() => map.classList.add("is-laid")));
  };
  if (calm) map.classList.add("is-laid");
  else {
    // each branch waits for the main line to reach its junction
    for (const [key, p] of Object.entries(lines)) {
      const jx = parseFloat(p.getAttribute("d").slice(1));
      p.style.setProperty("--d", `${(0.25 + (jx / 1000) * 1.1).toFixed(2)}s`);
      const b = buttons.find((x) => x.dataset.st === key);
      b?.style.setProperty("--d", `${(1.2 + (jx / 1000) * 1.1).toFixed(2)}s`);
    }
    once(map, lay);
    // a station reached by keyboard doesn't wait for the map to come far enough into view
    map.addEventListener("focusin", lay);
  }

  // ── the map can be dragged sideways where it is wider than its frame ──
  if (scroller) {
    let down = null;
    scroller.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.target.closest("button")) return;
      down = { x: e.clientX, left: scroller.scrollLeft };
    });
    addEventListener("pointermove", (e) => {
      if (!down) return;
      scroller.scrollLeft = down.left - (e.clientX - down.x);
    });
    addEventListener("pointerup", () => (down = null));
    scroller.addEventListener("scroll", () => map.classList.add("is-dragged"), { passive: true, once: true });
  }

  // ── stations ──
  // the panel the page opens on is marked in the markup (so it shows even if this never runs); a link to another
  // station's panel opens on that one
  let shown = $(".integrations__panel.is-on", root);
  let selected = Object.keys(panels).find((k) => `#${panels[k].id}` === location.hash) || shown?.dataset.panel || "chat";
  let lit = null;
  const light = (key) => {
    if (lit === key) return;
    if (lit) {
      lines[lit]?.classList.remove("is-on");
      ties[lit]?.classList.remove("is-on");
    }
    lit = key;
    if (key) {
      lines[key]?.classList.add("is-on");
      ties[key]?.classList.add("is-on");
      run.start(key);
    }
  };
  const show = (key, animate) => {
    const p = panels[key];
    if (!p || p === shown) return;
    shown?.classList.remove("is-on", "is-changing");
    p.classList.add("is-on");
    shown = p;
    if (animate && !calm) {
      p.classList.remove("is-changing");
      void p.offsetWidth;
      p.classList.add("is-changing");
    }
  };
  const select = (key, animate = true) => {
    selected = key;
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.st === key));
    show(key, animate);
    light(key);
  };
  for (const b of buttons) {
    const key = b.dataset.st;
    b.addEventListener("click", () => select(key));
    b.addEventListener("focus", () => light(key));
    b.addEventListener("blur", () => light(selected));
    if (fine) {
      b.addEventListener("pointerenter", () => light(key));
      b.addEventListener("pointerleave", () => light(selected));
    }
  }

  // ── the data train: from the station down its branch to the junction, again and again while it is lit ──
  // each branch is sampled once when it is lit; the loop only moves the train (a transform) and never reads layout
  const N = 120;
  const run = { t: 0, pts: null, on: false };
  run.start = (key) => {
    const path = lines[key];
    run.t = 0;
    run.pts = null;
    if (!path) return;
    const len = path.getTotalLength();
    run.pts = new Float32Array((N + 1) * 2);
    for (let i = 0; i <= N; i++) {
      const p = path.getPointAtLength((len * i) / N);
      run.pts[i * 2] = p.x;
      run.pts[i * 2 + 1] = p.y;
    }
  };
  const running = (on) => {
    if (on !== run.on) train.classList.toggle("is-running", (run.on = on));
  };
  let k = 1; // px per map unit (the map is 1000 units wide)
  if (!calm && train && plate) {
    new ResizeObserver(([e]) => (k = e.contentRect.width / 1000)).observe(plate);
    // the train only shows on the map: the loop wakes when the map itself is in view, not the section's margin
    loopWhileVisible(plate, (time, dt) => {
      if (!run.pts || !map.classList.contains("is-laid")) return running(false);
      run.t += dt / 1.5;
      const u = run.t % 1.25; // a beat's rest at the junction before the next one sets off
      if (u > 1) return running(false);
      const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      // the path is drawn junction → station: the train runs it backwards
      const f = (1 - e) * N;
      const i = Math.min(N - 1, Math.floor(f));
      const s = f - i;
      const x = run.pts[i * 2] + (run.pts[i * 2 + 2] - run.pts[i * 2]) * s;
      const y = run.pts[i * 2 + 1] + (run.pts[i * 2 + 3] - run.pts[i * 2 + 1]) * s;
      train.style.transform = `translate3d(${(x * k).toFixed(1)}px, ${(y * k).toFixed(1)}px, 0)`;
      running(true);
    }, "0px");
  }
  select(selected, false);
}

// Integrations: the connections diagram. When it comes into view the main line lays itself from the left and each
// branch follows from its junction. Point at a station (or focus it) and its branch is inked while a data train runs
// from the station down to the main line; choose it and the panel below says what that station carries. Every
// station's panel is in the page: without scripts they are listed and each station links to its own; here the links
// become toggle buttons and the panels share one place, the chosen one shown. The ten stations are one stop in the Tab
// order: the arrow keys move between them (towards the nearest station that way, on the map or in a phone's index),
// Home and End go to the first and the last, and moving there chooses it.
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
  const ends = Object.fromEntries($$("[data-end]", root).map((p) => [p.dataset.end, p]));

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
  // the drag holds the pointer (so a release outside the window still ends it) and ends on every way a pointer can
  // let go: released, cancelled by the browser, its capture lost, the window left
  if (scroller) {
    let down = null;
    const end = () => {
      if (!down) return;
      const { id } = down;
      down = null;
      if (scroller.hasPointerCapture?.(id)) scroller.releasePointerCapture(id);
    };
    scroller.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || e.target.closest("button") || down) return;
      down = { id: e.pointerId, x: e.clientX, left: scroller.scrollLeft };
      scroller.setPointerCapture?.(e.pointerId);
    });
    scroller.addEventListener("pointermove", (e) => {
      if (!down || e.pointerId !== down.id) return;
      scroller.scrollLeft = down.left - (e.clientX - down.x);
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
      scroller.addEventListener(type, (e) => down && e.pointerId === down.id && end());
    }
    addEventListener("blur", end);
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
      ends[lit]?.classList.remove("is-on");
    }
    lit = key;
    if (key) {
      lines[key]?.classList.add("is-on");
      ties[key]?.classList.add("is-on");
      ends[key]?.classList.add("is-on");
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
    for (const b of buttons) {
      const on = b.dataset.st === key;
      b.setAttribute("aria-pressed", String(on));
      b.tabIndex = on ? 0 : -1; // one stop in the Tab order: the chosen station
    }
    show(key, animate);
    light(key);
  };
  // the arrow keys: to the nearest station in that direction, as laid out now (the map, or a phone's index); past the
  // last one that way, on to the next (or previous) in order. Home and End: the first and the last.
  const DIRS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
  const toward = (from, [dx, dy]) => {
    const a = from.getBoundingClientRect();
    const ax = a.left + a.width / 2;
    const ay = a.top + a.height / 2;
    let best = null;
    let score = Infinity;
    for (const b of buttons) {
      if (b === from) continue;
      const r = b.getBoundingClientRect();
      const along = (r.left + r.width / 2 - ax) * dx + (r.top + r.height / 2 - ay) * dy;
      if (along < 4) continue;
      const across = Math.abs((r.left + r.width / 2 - ax) * dy) + Math.abs((r.top + r.height / 2 - ay) * dx);
      const d = along + across * 2;
      if (d < score) (score = d), (best = b);
    }
    return best;
  };
  map.addEventListener("keydown", (e) => {
    const from = e.target.closest?.("button[data-st]");
    if (!from || e.altKey || e.ctrlKey || e.metaKey) return;
    const n = buttons.length;
    const i = buttons.indexOf(from);
    let to = null;
    if (e.key === "Home") to = buttons[0];
    else if (e.key === "End") to = buttons[n - 1];
    else if (DIRS[e.key]) {
      const step = DIRS[e.key][0] + DIRS[e.key][1];
      to = toward(from, DIRS[e.key]) || buttons[(i + step + n) % n];
    }
    if (!to) return;
    e.preventDefault();
    to.focus();
    select(to.dataset.st);
  });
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

  // ── a phone's index: two columns while every name keeps to one line, one column where one would break ──
  // (a narrow phone, or text set wider by the reader). Each name is measured as one line would set it, against the
  // room a two-column row would give it, so the choice holds steady either way.
  const list = $(".integrations__stations", root);
  if (list && "ResizeObserver" in window) {
    const fit = () => {
      const cs = getComputedStyle(list);
      if (cs.display !== "grid") return list.classList.remove("is-single");
      const inner = list.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const half = (inner - (parseFloat(cs.columnGap) || 0)) / 2;
      let need = 0;
      for (const b of buttons) {
        const bs = getComputedStyle(b);
        const tracks = bs.gridTemplateColumns.split(" ").map(parseFloat);
        const name = $(".integrations__name", b);
        if (tracks.length !== 3 || !name) continue;
        const r = document.createRange();
        r.selectNodeContents(name);
        const text = [...r.getClientRects()].reduce((sum, q) => sum + q.width, 0);
        const rest = tracks[0] + tracks[2] + 2 * (parseFloat(bs.columnGap) || 0) + parseFloat(bs.paddingLeft) + parseFloat(bs.paddingRight);
        need = Math.max(need, text + rest);
      }
      list.classList.toggle("is-single", need > half + 0.5);
    };
    new ResizeObserver(fit).observe(list);
    document.fonts?.ready.then(fit);
  }
}

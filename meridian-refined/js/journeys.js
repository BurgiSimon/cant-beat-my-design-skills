// Journeys: three crew tickets behind real tabs (arrow keys, Home/End, roving tabindex). Choosing one swaps the
// ticket at once (tabs never slide); the engine on the little length of track runs to the tab. A link to #teams,
// #studios or #agencies (ui.js, or a deep link via main.js) arrives as on("journey", id); a change of the address's
// hash that nothing else caught (back and forward, a typed address) opens its ticket too.
import { $, $$, on } from "./core.js";

export default function init(root) {
  const tabs = $$('[role="tab"]', root);
  const panels = tabs.map((t) => document.getElementById(t.getAttribute("aria-controls")));
  const rail = $(".journeys__rail", root);
  const engine = $(".journeys__engine", root);
  if (!tabs.length || panels.some((p) => !p)) return;

  root.classList.add("is-live");
  let current = Math.max(0, tabs.findIndex((t) => t.getAttribute("aria-selected") === "true"));
  panels.forEach((p, i) => p.classList.toggle("is-on", i === current));

  // ── the engine and the inked stretch of track follow the chosen tab ──
  let lastX = null;
  function placeEngine() {
    const tab = tabs[current];
    const box = rail.getBoundingClientRect();
    const r = tab.getBoundingClientRect();
    const x = r.left - box.left + r.width / 2 - 13;
    rail.style.setProperty("--tl", `${r.left - box.left + 14}px`);
    rail.style.setProperty("--tw", `${r.width - 28}px`);
    if (lastX !== null) engine.classList.toggle("is-reversed", x < lastX);
    engine.style.setProperty("--ex", `${x}px`);
    lastX = x;
  }
  placeEngine();
  new ResizeObserver(placeEngine).observe(rail);
  document.fonts?.ready.then(placeEngine);

  // ── choosing a tab ──
  function select(i, { focus = false } = {}) {
    i = (i + tabs.length) % tabs.length;
    if (focus) tabs[i].focus();
    if (i === current) return;
    tabs.forEach((t, k) => {
      t.setAttribute("aria-selected", String(k === i));
      t.tabIndex = k === i ? 0 : -1;
    });
    panels[current].classList.remove("is-on");
    panels[i].classList.add("is-on");
    current = i;
    placeEngine();
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => select(i));
    tab.addEventListener("keydown", (e) => {
      const keys = { ArrowRight: current + 1, ArrowLeft: current - 1, Home: 0, End: tabs.length - 1 };
      if (!(e.key in keys)) return;
      e.preventDefault();
      select(keys[e.key], { focus: true });
    });
  });

  const byId = (id) => panels.findIndex((p) => p.id === id);
  on("journey", (id) => {
    const i = byId(id);
    if (i >= 0) select(i);
  });
  // a deep link straight to a ticket opens it before anything is seen; a later change of the hash opens it too
  const fromHash = () => {
    let id = "";
    try {
      id = decodeURIComponent(location.hash.slice(1));
    } catch {}
    const i = byId(id);
    if (i >= 0) select(i);
  };
  fromHash();
  addEventListener("hashchange", fromHash);
}

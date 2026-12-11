// Journeys: three crew tickets behind real tabs (arrow keys, Home/End, roving tabindex). Choosing one hands the new
// ticket over the counter and takes the old one back; the engine on the little length of track runs to the tab.
// Each stub can be punched: a hole in this ticket's shape, a chad that flies off, a "Checked" stamp. Under them the
// arrivals board clatters its figures into place when it comes into view. A link to #teams, #studios or #agencies
// (ui.js, or a deep link via main.js) arrives as on("journey", id).
import { calm, gsap, $, $$, on, once, onScreen } from "./core.js";
import { Flap } from "./flap.js";

const SHAPES = ["round", "diamond", "star"];

// The arrivals board's flaps are built at boot (main.js calls prepare before the page is first measured), not when the
// module starts as the section comes near: their cards are a little taller than the figures' plain type, and a reader
// who has jumped past the section meanwhile would see the page move by the difference. Until the board is seen, they
// stand blank (under reduced motion, at their figures).
const boards = new WeakMap();
const flapsOf = (board) => {
  if (!boards.has(board))
    boards.set(
      board,
      $$("[data-flap]", board).map((el) => {
        const value = el.textContent.trim();
        const flap = new Flap(el, { length: value.length });
        if (!calm) flap.set("", { instant: true });
        return { value, flap };
      }),
    );
  return boards.get(board);
};
export function prepare(root) {
  const board = $("[data-board]", root);
  if (board) flapsOf(board);
}

export default function init(root) {
  const tabs = $$('[role="tab"]', root);
  const panels = tabs.map((t) => document.getElementById(t.getAttribute("aria-controls")));
  const stage = $("[data-stage]", root);
  const status = $("[data-status]", root);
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
  let busy = null;
  function select(i, { focus = false, instant = false } = {}) {
    i = (i + tabs.length) % tabs.length;
    if (focus) tabs[i].focus();
    if (i === current) return;
    const dir = i > current ? 1 : -1;
    const from = panels[current];
    const to = panels[i];
    tabs.forEach((t, k) => {
      t.setAttribute("aria-selected", String(k === i));
      t.tabIndex = k === i ? 0 : -1;
    });
    current = i;
    placeEngine();

    busy?.progress(1);
    from.classList.remove("is-on");
    to.classList.add("is-on");
    if (calm || instant || !gsap) return;

    // the old ticket is taken back across the counter, the new one handed over in an arc
    from.classList.add("is-leaving");
    busy = gsap
      .timeline({
        onComplete: () => {
          from.classList.remove("is-leaving");
          gsap.set([from, to], { clearProps: "transform,opacity,zIndex,scale" });
          busy = null;
        },
      })
      .set(to, { zIndex: 2 })
      .set(from, { zIndex: 1 })
      .to(from, { x: -dir * 70, y: 30, rotation: -dir * 3.5, scale: 0.97, duration: 0.55, ease: "power2.in" }, 0)
      .to(from, { opacity: 0, duration: 0.3, ease: "power1.in" }, 0.22)
      .fromTo(
        to,
        { x: dir * 180, y: 70, rotation: dir * 7 },
        { x: 0, y: 0, rotation: 0, duration: 0.95, ease: "power3.out" },
        0.08,
      )
      .fromTo(to, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "none" }, 0.08);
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
  // a deep link straight to a ticket opens it before anything is seen
  const hashed = byId(decodeURIComponent(location.hash.slice(1)));
  if (hashed >= 0) select(hashed, { instant: true });

  // ── punching a ticket ──
  panels.forEach((panel, k) => {
    const shape = SHAPES[k % SHAPES.length];
    const stub = $("[data-stub]", panel);
    const holes = $("[data-holes]", panel);
    const stamp = $(".journeys__stamp", panel);
    const stampDate = $(".journeys__stamp-date", panel);
    const button = $("[data-punch]", panel);
    const label = $(".journeys__punch-label", panel);
    if (!stub || !holes || !button) return;
    let count = 0;

    // where the pliers bite: along the fields, never twice in the same place
    const spots = [
      [0.78, 0.13],
      [0.3, 0.13],
      [0.55, 0.47],
      [0.86, 0.6],
      [0.16, 0.6],
    ];

    button.addEventListener("click", () => {
      const field = $(".journeys__fields", stub).getBoundingClientRect();
      const sb = stub.getBoundingClientRect();
      const [fx, fy] = spots[count % spots.length];
      const jx = (Math.random() - 0.5) * 18;
      const jy = (Math.random() - 0.5) * 10;
      const x = field.left - sb.left + field.width * fx + jx;
      const y = field.top - sb.top + field.height * fy + jy;
      const rot = shape === "round" ? 0 : Math.round((Math.random() - 0.5) * 30);
      count++;
      if (holes.children.length >= spots.length) holes.firstElementChild.remove();

      const hole = document.createElement("span");
      hole.className = `journeys__hole journeys__hole--${shape}`;
      hole.style.left = `${x}px`;
      hole.style.top = `${y}px`;
      hole.style.rotate = `${rot}deg`;
      holes.append(hole);

      const first = !panel.classList.contains("is-punched");
      // the stamp carries the day it was checked
      if (first && stampDate) {
        const d = new Date();
        stampDate.textContent = `${String(d.getDate()).padStart(2, "0")} ${d.toLocaleString("en-GB", { month: "short" })} ${String(d.getFullYear()).slice(2)}`;
      }
      panel.classList.add("is-punched");
      label.textContent = "Punch it again";
      const name = ($(".roll > span", tabs[k]) || tabs[k]).textContent.trim().replace(/^For /, "");
      if (status) status.textContent = first ? `${name} ticket punched and checked.` : "Punched again.";

      if (calm || !gsap) return;
      gsap.fromTo(hole, { scale: 0.3 }, { scale: 1, duration: 0.25, ease: "back.out(3)" });
      gsap.fromTo(stub, { x: 0 }, { x: 1.5, duration: 0.05, repeat: 3, yoyo: true, ease: "none", clearProps: "x" });

      // the chad: out of the hole, up a little, then down past the counter, turning as it goes
      const st = stage.getBoundingClientRect();
      const chad = document.createElement("span");
      chad.className = `journeys__chad journeys__chad--${shape}`;
      chad.setAttribute("aria-hidden", "true");
      stage.append(chad);
      const cx = sb.left - st.left + x;
      const cy = sb.top - st.top + y;
      const drift = 40 + Math.random() * 70;
      const fall = Math.min(innerHeight * 0.5, 260) + Math.random() * 80;
      gsap.set(chad, { x: cx, y: cy, rotation: rot });
      gsap
        .timeline({ onComplete: () => chad.remove() })
        .to(chad, { x: cx + drift, duration: 1.3, ease: "power1.out" }, 0)
        .to(chad, { y: cy - 34 - Math.random() * 20, duration: 0.32, ease: "power2.out" }, 0)
        .to(chad, { y: cy + fall, duration: 0.98, ease: "power2.in" }, 0.32)
        .to(chad, { rotation: rot + 260 + Math.random() * 300, rotationX: 540, duration: 1.3, ease: "none" }, 0)
        .to(chad, { opacity: 0, duration: 0.3 }, 1);

      if (first && stamp) {
        gsap.fromTo(
          stamp,
          { opacity: 0, scale: 1.5, rotation: -4 },
          { opacity: 0.86, scale: 1, rotation: -12, duration: 0.42, delay: 0.12, ease: "back.out(2.2)", clearProps: "transform,opacity" },
        );
      }
    });
  });

  // ── the arrivals board ──
  const board = $("[data-board]", root);
  if (!board) return;
  const flaps = flapsOf(board);
  if (!calm) {
    once(
      board,
      () => flaps.forEach(({ flap, value }, i) => flap.set(value, { delay: 0.15 + i * 0.22, stagger: 0.05, speed: 0.06, maxSteps: 12 })),
      "0px 0px -18% 0px",
    );
  }

  // the board's clock keeps the visitor's own time while it's on screen: a timer, not a frame loop. Its colon blinks
  // with the seconds; under reduced motion it rests and the timer wakes only on the minute
  const clock = $("[data-clock]", board);
  if (clock) {
    const pad = (n) => String(n).padStart(2, "0");
    let shown = "";
    let timer = 0;
    const paint = () => {
      const d = new Date();
      const hm = `${pad(d.getHours())}<i>:</i>${pad(d.getMinutes())}`;
      if (hm !== shown) clock.innerHTML = shown = hm;
      if (!calm) clock.classList.toggle("is-tick", d.getMilliseconds() >= 500);
      return d;
    };
    const tick = () => {
      const d = paint();
      const ms = d.getMilliseconds();
      timer = setTimeout(tick, (calm ? 60000 - d.getSeconds() * 1000 - ms : 500 - (ms % 500)) + 5);
    };
    paint();
    onScreen(board, (vis) => {
      clearTimeout(timer);
      if (vis) tick();
    });
  }
}

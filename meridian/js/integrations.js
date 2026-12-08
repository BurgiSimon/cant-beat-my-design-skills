// Integrations: the connections diagram. When it comes into view the main line lays itself from the left and each
// branch follows from its junction. Point at a station (or focus it) and its branch is inked while a data train runs
// from the station down to the main line; choose it and the panel below says what that station carries.
import { $, $$, calm, fine, once, loopWhileVisible } from "./core.js";

const STATIONS = {
  chat: {
    name: "Chat",
    code: "Platform CH · 9 apps",
    list: [
      "Station updates post to the channel that follows the line",
      "A reply in the thread becomes a note on its stop",
      "Ask for any line by name, right in the conversation",
    ],
    dir: "Two-way",
    every: "Instantly",
  },
  code: {
    name: "Code",
    code: "Platform CD · 7 apps",
    list: [
      "A merged change moves its stop along the line",
      "Branches and reviews show on the stop they belong to",
      "A failing build sets that stop's signal to red",
    ],
    dir: "Two-way",
    every: "Instantly",
  },
  design: {
    name: "Design",
    code: "Platform DS · 6 apps",
    list: [
      "Frames attach to the stop they were drawn for",
      "Comments arrive as notes, and close when the frame does",
      "A new version nudges whoever is waiting on it",
    ],
    dir: "Two-way",
    every: "Every 30 seconds",
  },
  docs: {
    name: "Docs",
    code: "Platform DC · 8 apps",
    list: [
      "Briefs and specs travel with the line they describe",
      "A checklist in a doc becomes a run of stops",
      "Release notes write themselves from what arrived",
    ],
    dir: "Two-way",
    every: "Every 30 seconds",
  },
  calendar: {
    name: "Calendar",
    code: "Platform CL · 5 apps",
    list: [
      "Stations appear as markers on everyone's calendar",
      "Leave and holidays move the timetable, not the people",
      "A review books itself when its stop is ready",
    ],
    dir: "Two-way",
    every: "Every 5 minutes",
  },
  mail: {
    name: "Mail",
    code: "Platform ML · 6 apps",
    list: [
      "Forward an email to a line and it becomes a stop",
      "Friday's arrivals board lands in every inbox",
      "Clients answer updates without an account",
    ],
    dir: "In, and a digest out",
    every: "Instantly",
  },
  support: {
    name: "Support",
    code: "Platform SP · 5 apps",
    list: [
      "Pin a ticket to the stop that fixes it",
      "The customer hears when the fix arrives",
      "Volume by line shows up on the board",
    ],
    dir: "Two-way",
    every: "Every minute",
  },
  analytics: {
    name: "Analytics",
    code: "Platform AN · 6 apps",
    list: [
      "Each station can carry the number it should move",
      "After an arrival, the line shows what changed",
      "Charts ride along on the arrivals board",
    ],
    dir: "Read only",
    every: "Hourly",
  },
  webhooks: {
    name: "Webhooks",
    code: "Platform WH · every event",
    list: [
      "Every signal, stop and arrival fires an event",
      "Signed payloads, retried for a full day",
      "Filter by line, crew or station",
    ],
    dir: "Outbound",
    every: "As it happens",
  },
  api: {
    name: "API",
    code: "Platform API · REST",
    list: [
      "Everything the app can do, over a documented API",
      "Tokens scoped to one line or one crew",
      "Typed clients in three languages",
    ],
    dir: "Two-way",
    every: "On request",
  },
};

export default function init(root) {
  const map = $(".integrations__map", root);
  const scroller = $("[data-map]", root);
  const buttons = $$("[data-st]", root);
  const panel = $("[data-panel]", root);
  const train = $(".integrations__train", root);
  if (!map || !buttons.length) return;
  const lines = Object.fromEntries($$("[data-line]", root).map((p) => [p.dataset.line, p]));
  const ties = Object.fromEntries($$("[data-tie]", root).map((p) => [p.dataset.tie, p]));

  // ── the line lays itself ──
  if (calm) map.classList.add("is-laid");
  else {
    // each branch waits for the main line to reach its junction
    for (const [key, p] of Object.entries(lines)) {
      const jx = parseFloat(p.getAttribute("d").slice(1));
      p.style.setProperty("--d", `${(0.25 + (jx / 1000) * 1.1).toFixed(2)}s`);
      const b = buttons.find((x) => x.dataset.st === key);
      b?.style.setProperty("--d", `${(1.2 + (jx / 1000) * 1.1).toFixed(2)}s`);
    }
    once(map, () => {
      map.classList.add("is-laying");
      requestAnimationFrame(() => requestAnimationFrame(() => map.classList.add("is-laid")));
    });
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
  let selected = "chat";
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
  const show = (key) => {
    const s = STATIONS[key];
    if (!s || !panel) return;
    $("[data-p-code]", panel).textContent = s.code;
    $("[data-p-name]", panel).textContent = s.name;
    $("[data-p-dir]", panel).textContent = s.dir;
    $("[data-p-every]", panel).textContent = s.every;
    const list = $("[data-p-list]", panel);
    list.replaceChildren(...s.list.map((t) => Object.assign(document.createElement("li"), { textContent: t })));
    if (!calm) {
      panel.classList.remove("is-changing");
      void panel.offsetWidth;
      panel.classList.add("is-changing");
    }
  };
  const select = (key) => {
    selected = key;
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.st === key));
    show(key);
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
  const run = { key: null, t: 0, len: 0, path: null };
  run.start = (key) => {
    run.key = key;
    run.path = lines[key] || null;
    run.t = 0;
    run.len = run.path ? run.path.getTotalLength() : 0;
  };
  if (!calm && train) {
    loopWhileVisible(root, (time, dt) => {
      if (!run.path || !map.classList.contains("is-laid")) return train.classList.remove("is-running");
      run.t += dt / 1.5;
      const u = run.t % 1.25; // a beat's rest at the junction before the next one sets off
      if (u > 1) return train.classList.remove("is-running");
      train.classList.add("is-running");
      const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      // the path is drawn junction → station: the train runs it backwards
      const p = run.path.getPointAtLength(run.len * (1 - e));
      train.setAttribute("cx", p.x.toFixed(1));
      train.setAttribute("cy", p.y.toFixed(1));
    });
  }
  light(selected);
}

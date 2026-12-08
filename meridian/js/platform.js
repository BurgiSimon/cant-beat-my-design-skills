// Platform — the app mock. Real tabs (arrows, Home/End, roving tabindex) over three views of the Harbour launch:
// the Line (stations you can hover for their detail, an engine that glides to where the work is), the Timetable (a
// "today" line that keeps the time) and the Board (a card moves on, column to column, every few seconds). Mira's
// cursor wanders between the things she would look at. Every loop runs only while the window is on screen.
import { calm, gsap, $, $$, onScreen } from "./core.js";

const STATIONS = [
  {
    name: "Kickoff",
    meta: "Mon 2 Nov · Platform 1, Product",
    status: "Arrived",
    state: "done",
    who: ["id", "ID"],
    owner: "Ines Duarte drove this one",
    stops: [["Kickoff workshop", 1], ["Platforms and drivers named", 1], ["First timetable drafted", 1]],
  },
  {
    name: "Brief signed",
    meta: "Fri 13 Nov · Platform 1, Product",
    status: "Arrived",
    state: "done",
    who: ["ao", "AO"],
    owner: "Ada Okafor drove this one",
    stops: [["Scope & brief", 1], ["What “arrived” means, agreed", 1], ["Budget signed off", 1]],
  },
  {
    name: "Design freeze",
    meta: "Fri 27 Nov · Platform 2, Design",
    status: "Arrived",
    state: "done",
    who: ["ml", "ML"],
    owner: "Mira Lind drove this one",
    stops: [["Flows & screens", 1], ["Prototype tried with 12 people", 1], ["Handover to Core", 1]],
  },
  {
    name: "Beta",
    meta: "Thu 10 Dec · Platform 3, Core",
    status: "Next stop · 72%",
    state: "current",
    who: ["tr", "TR"],
    owner: "Tomás Reyes drives this one",
    stops: [["Crash reporting wired in", 1], ["TestFlight group of 40", 1], ["Onboarding copy pass", 0], ["Release notes, first draft", 0]],
  },
  {
    name: "Store review",
    meta: "Mon 14 Dec · Platform 4, Ops",
    status: "In 6 days",
    state: "next",
    who: ["sh", "SH"],
    owner: "Sol Haddad drives this one",
    stops: [["Store screenshots", 0], ["Privacy answers", 0], ["Submit for review", 0]],
  },
  {
    name: "Launch",
    meta: "Fri 18 Dec · Every platform",
    status: "In 10 days",
    state: "next",
    who: ["ao", "AO"],
    owner: "Ada Okafor drives this one",
    stops: [["Launch email", 0], ["Press kit", 0], ["Arrivals report to the team", 0]],
  },
];

// fresh work for Planned when the board runs low
const POOL = [
  ["Pricing page copy", "Product", "ao", "Ada Okafor"],
  ["App icon, final", "Design", "ml", "Mira Lind"],
  ["Load test, 10k users", "Core", "tr", "Tomás Reyes"],
  ["Support macros", "Ops", "sh", "Sol Haddad"],
  ["Founder’s note", "Product", "id", "Ines Duarte"],
  ["Empty states", "Design", "ml", "Mira Lind"],
  ["Rollback drill", "Core", "tr", "Tomás Reyes"],
];

const NAMES = { line: "Line view", timetable: "Timetable", board: "Board" };

export default function init(root) {
  const app = $(".platform__app", root);
  if (!app) return;
  const tablist = $("[role=tablist]", app);
  const tabs = $$("[role=tab]", tablist);
  const panels = tabs.map((t) => document.getElementById(t.getAttribute("aria-controls")));
  const ink = $(".platform__tab-ink", tablist);
  const viewName = $("[data-view-name]", app);
  let current = Math.max(0, tabs.findIndex((t) => t.getAttribute("aria-selected") === "true"));
  let visible = false;
  const live = new Set(); // things to start and stop with visibility

  // ── tabs: the views share one cell (css), the chosen one shown, so switching never changes the window's height ──
  panels.forEach((p, i) => p.classList.toggle("is-active", i === current));
  function placeInk(instant) {
    const t = tabs[current];
    if (instant) ink.style.transition = "none";
    ink.style.setProperty("--x", `${t.offsetLeft}px`);
    ink.style.setProperty("--w", `${t.offsetWidth}px`);
    if (instant) {
      ink.offsetWidth;
      ink.style.transition = "";
    }
  }
  tablist.classList.add("has-ink");
  placeInk(true);
  document.fonts?.ready.then(() => placeInk(true));
  addEventListener("resize", () => placeInk(true), { passive: true });

  // the rows and cards that follow a view in
  const bitsOf = (p) => $$(".tt tbody tr, .bd__col, .pl-stations li", p);
  function select(i, focus) {
    if (i === current) {
      if (focus) tabs[i].focus();
      return;
    }
    const from = panels[current];
    const to = panels[i];
    tabs.forEach((t, j) => {
      t.setAttribute("aria-selected", String(j === i));
      t.tabIndex = j === i ? 0 : -1;
    });
    if (focus) tabs[i].focus();
    current = i;
    placeInk(calm);
    viewName.textContent = NAMES[to.id.replace("pv-", "")] || "";
    from.classList.remove("is-active");
    to.classList.add("is-active");
    onShow(to.id);
    peer.retarget();
    if (calm || !gsap) return;
    // a view left mid-fade would keep writing inline visibility over the stylesheet's hidden and show through the
    // new one: stop every view's entrance and hand the others back to the stylesheet
    panels.forEach((p) => {
      const ps = [p, ...bitsOf(p)];
      gsap.killTweensOf(ps);
      if (p !== to) gsap.set(ps, { clearProps: "transform,opacity,visibility" });
    });
    gsap.fromTo(to, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.55, ease: "power3.out", clearProps: "transform,opacity,visibility" });
    // the rows and cards of the new view follow each other in
    const bits = bitsOf(to);
    if (bits.length) gsap.fromTo(bits, { autoAlpha: 0, x: -8 }, { autoAlpha: 1, x: 0, duration: 0.5, ease: "power2.out", stagger: 0.035, clearProps: "transform,opacity,visibility" });
  }
  tabs.forEach((t, i) => t.addEventListener("click", () => select(i)));
  tablist.addEventListener("keydown", (e) => {
    const n = tabs.length;
    const k = { ArrowRight: current + 1, ArrowLeft: current - 1, Home: 0, End: n - 1 }[e.key];
    if (k === undefined) return;
    e.preventDefault();
    select((k + n) % n, true);
  });

  // ── Line: the engine runs up to where the work is; stations show their detail ──
  const track = $(".pl-track", app);
  const at = parseFloat(track.style.getPropertyValue("--at")) || 0.55;
  const detail = $(".pl-detail", app);
  const d = Object.fromEntries($$("[data-d]", detail).map((el) => [el.dataset.d, el]));
  const stationBtns = $$("[data-station]", app);
  // authored out of the Tab order (without this script they would do nothing); now they do something, they rejoin it
  stationBtns.forEach((b) => (b.removeAttribute("tabindex"), b.removeAttribute("aria-disabled")));
  let shown = stationBtns.findIndex((b) => b.getAttribute("aria-pressed") === "true");
  let pinned = shown;
  stationBtns.forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.station === shown)));

  function show(i) {
    if (i === shown) return;
    shown = i;
    const s = STATIONS[i];
    d.name.textContent = s.name;
    d.meta.textContent = s.meta;
    d.status.textContent = s.status;
    d.status.dataset.state = s.state;
    d.initials.className = `avatar avatar--${s.who[0]}`;
    d.initials.textContent = s.who[1];
    d.owner.textContent = s.owner;
    d.stops.replaceChildren(
      ...s.stops.map(([text, done]) => {
        const li = document.createElement("li");
        if (done) li.className = "is-done";
        const box = document.createElement("span");
        box.className = "pl-check";
        box.setAttribute("aria-hidden", "true");
        li.append(box, text);
        return li;
      }),
    );
    if (!calm) {
      detail.classList.remove("is-swapping");
      detail.offsetWidth;
      detail.classList.add("is-swapping");
    }
  }
  stationBtns.forEach((b) => {
    const i = +b.dataset.station;
    b.addEventListener("click", () => {
      pinned = i;
      stationBtns.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      show(i);
    });
    b.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && show(i));
    b.addEventListener("focus", () => show(i));
  });
  $(".pl-stations", app).addEventListener("pointerleave", () => show(pinned));
  $(".pl-stations", app).addEventListener("focusout", (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) show(pinned);
  });

  let ran = false;
  function runEngine(from) {
    if (calm) return;
    track.style.transition = "none";
    track.style.setProperty("--at", from);
    track.offsetWidth;
    track.style.transition = "";
    requestAnimationFrame(() => requestAnimationFrame(() => track.style.setProperty("--at", at)));
  }
  track.style.setProperty("--at", calm ? at : 0);

  // on a narrow screen the line scrolls sideways: bring the engine into view the first time
  const plScroll = $(".pl-scroll", app);
  function centreEngine() {
    if (plScroll.scrollWidth <= plScroll.clientWidth + 4) return;
    plScroll.scrollLeft = track.offsetLeft + at * track.offsetWidth - plScroll.clientWidth * 0.5;
  }

  function onShow(id) {
    if (id === "pv-line" && !ran) centreEngine();
    if (id === "pv-line") runEngine(ran ? 0.4 : 0);
    if (id === "pv-timetable") placeNow();
    if (id === "pv-timetable" && !calm && gsap) {
      gsap.fromTo($$(".tt__bar", app), { scaleX: 0 }, { scaleX: 1, duration: 0.9, ease: "expo.out", stagger: 0.04, delay: 0.1, clearProps: "transform" });
    }
    ran = ran || id === "pv-line";
  }

  // ── the clocks: the title bar's time, the timetable's "today" line ──
  const clock = $("[data-now]", app);
  const nowLine = $(".tt__now", app);
  const lane = $("thead .tt__lane", app);
  const DAY = 36; // Tue 8 Dec is day 36 of the seven weeks shown (from Mon 2 Nov)
  function tick() {
    const n = new Date();
    const hh = String(n.getHours()).padStart(2, "0");
    const mm = String(n.getMinutes()).padStart(2, "0");
    clock.textContent = `${hh}:${mm}`;
    clock.dateTime = `${hh}:${mm}`;
    nowLine.style.setProperty("--now", ((DAY + (n.getHours() + n.getMinutes() / 60) / 24) / 49).toFixed(4));
  }
  function placeNow() {
    // measured from the lane itself, so the line stays true when the table scrolls or its columns settle
    if (!lane || !lane.offsetWidth) return;
    const v = parseFloat(nowLine.style.getPropertyValue("--now"));
    nowLine.style.left = `${lane.offsetLeft + 10 + v * (lane.offsetWidth - 20)}px`;
  }
  tick();
  let clockTimer = 0;
  live.add({
    start: () => {
      tick();
      placeNow();
      clockTimer = setInterval(() => {
        tick();
        placeNow();
      }, 15000);
    },
    stop: () => clearInterval(clockTimer),
  });
  addEventListener("resize", placeNow, { passive: true });

  // ── Board: every few seconds a card moves on to the next column ──
  const cols = $$(".bd__col", app);
  const lists = cols.map((c) => $(".bd__cards", c));
  const counts = cols.map((c) => $(".bd__count", c));
  const LABELS = ["Planned", "Boarding", "In transit", "Arrived"];
  let from = 2;
  let pool = 0;
  function recount() {
    lists.forEach((l, i) => {
      counts[i].textContent = l.children.length;
      cols[i].setAttribute("aria-label", `${LABELS[i]}, ${l.children.length} ${l.children.length === 1 ? "card" : "cards"}`);
    });
  }
  function card([title, team, tone, who]) {
    const li = document.createElement("li");
    li.className = "bd__card";
    li.innerHTML = `<span class="bd__title"></span><span class="bd__meta"><span class="tag tag--quiet"></span><span class="avatar avatar--${tone}" role="img"></span></span>`;
    li.querySelector(".bd__title").textContent = title;
    li.querySelector(".tag").textContent = team;
    const av = li.querySelector(".avatar");
    av.textContent = who
      .split(" ")
      .map((w) => w[0])
      .join("");
    av.setAttribute("aria-label", who);
    return li;
  }
  function flip(els, mutate) {
    const before = new Map(els.map((el) => [el, el.getBoundingClientRect()]));
    mutate();
    for (const [el, r] of before) {
      if (!el.isConnected) continue;
      const n = el.getBoundingClientRect();
      const dx = r.left - n.left;
      const dy = r.top - n.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], {
        duration: 760,
        easing: "cubic-bezier(0.2, 0.75, 0.2, 1)",
      });
    }
  }
  function step() {
    const src = lists[from];
    const dst = lists[from + 1];
    const mover = src.firstElementChild;
    if (!mover) {
      from = from === 0 ? 2 : from - 1;
      return;
    }
    const all = $$(".bd__card", app);
    flip(all, () => {
      dst.prepend(mover);
      if (from + 1 === 3) {
        const tag = $(".tag", mover);
        tag.className = "tag tag--go";
        tag.textContent = "Arrived";
        mover.classList.add("is-arrived");
        const stamp = document.createElement("span");
        stamp.className = "bd__stamp";
        stamp.setAttribute("aria-hidden", "true");
        stamp.textContent = "ARRIVED";
        mover.append(stamp);
        stamp.animate(
          [
            { opacity: 0, transform: "scale(1.8)" },
            { opacity: 0.9, transform: "scale(0.94)", offset: 0.55 },
            { opacity: 0.85, transform: "none" },
          ],
          { duration: 420, delay: 640, easing: "cubic-bezier(0.3, 0.7, 0.2, 1)", fill: "backwards" },
        );
        stamp.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 600, delay: 2600, fill: "forwards" }).finished.then(() => stamp.remove());
      }
    });
    mover.classList.add("is-moving");
    setTimeout(() => mover.classList.remove("is-moving"), 760);
    // keep Arrived short, Planned stocked
    if (lists[3].children.length > 3) {
      const old = lists[3].lastElementChild;
      old.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(6px)" }], { duration: 400, fill: "forwards" }).finished.then(() => {
        flip($$(".bd__card", app), () => old.remove());
        recount();
      });
    }
    if (from === 0 && lists[0].children.length < 2) {
      const fresh = card(POOL[pool++ % POOL.length]);
      lists[0].append(fresh);
      fresh.animate([{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], { duration: 500, delay: 300, fill: "backwards" });
    }
    recount();
    from = from === 0 ? 2 : from - 1;
  }
  recount();
  let boardTimer = 0;
  if (!calm) {
    live.add({
      start: () => (boardTimer = setInterval(() => panels[current].id === "pv-board" && !document.hidden && step(), 3600)),
      stop: () => clearInterval(boardTimer),
    });
  }

  // ── Mira's cursor: drifts to what she would be looking at ──
  const peerEl = $(".platform__peer", app);
  const peer = {
    timer: 0,
    target: null,
    retarget() {
      if (!this.on) return;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.move(), 900);
    },
    move() {
      if (!this.on) return;
      const pv = panels[current];
      const picks = $$(".pl-stations button, .tt__bar, .tt__station, .bd__card", pv);
      const box = app.getBoundingClientRect();
      const fit = picks.filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width && r.left > box.left + 20 && r.right < box.right - 60 && r.top > box.top + 90 && r.bottom < box.bottom - 30;
      });
      const options = fit.filter((el) => el !== this.target);
      const el = options[Math.floor(Math.random() * options.length)];
      this.target?.classList.remove("is-peer");
      this.target = el || null;
      if (el) {
        const r = el.getBoundingClientRect();
        const x = r.left - box.left + Math.min(r.width * 0.6, 60) + Math.random() * 10;
        const y = r.top - box.top + r.height * 0.55;
        peerEl.style.setProperty("--px", `${x.toFixed(1)}px`);
        peerEl.style.setProperty("--py", `${y.toFixed(1)}px`);
        // she lands, then looks
        setTimeout(() => this.target === el && el.classList.add("is-peer"), 1500);
      }
      this.timer = setTimeout(() => this.move(), 3000 + Math.random() * 1800);
    },
    on: false,
  };
  if (!calm) {
    live.add({
      start: () => {
        peer.on = true;
        if (!root.classList.contains("has-peer")) {
          // she comes in from the right edge the first time
          peerEl.style.transition = "none";
          peerEl.style.setProperty("--px", `${app.offsetWidth + 20}px`);
          peerEl.style.setProperty("--py", `${app.offsetHeight * 0.6}px`);
          root.classList.add("has-peer");
          peerEl.offsetWidth;
          peerEl.style.transition = "";
        }
        clearTimeout(peer.timer);
        peer.timer = setTimeout(() => peer.move(), 600);
      },
      stop: () => {
        peer.on = false;
        clearTimeout(peer.timer);
      },
    });
  }

  // ── on screen: start what moves; off screen: stop it ──
  onScreen(
    app,
    (vis) => {
      if (vis === visible) return;
      visible = vis;
      root.classList.toggle("is-on", vis);
      for (const l of live) (vis ? l.start : l.stop)();
      if (vis && !ran && panels[current].id === "pv-line") onShow("pv-line");
    },
    "0px 0px -10% 0px",
  );
}

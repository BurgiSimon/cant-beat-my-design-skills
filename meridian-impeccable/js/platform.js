// Platform — the app mock. Real tabs (arrows, Home/End, roving tabindex) over three views of the Harbour launch:
// the Line (stations you can hover for their detail, an engine that glides to where the work is), the Timetable (a
// "today" line that keeps the time) and the Board (the first time it opens, two cards move on, then it rests). Mira's
// cursor tours once when the window first comes on screen, through the empty paper beside what she looks at, then
// rests by her avatar. A link that names a view (data-view, as the hero's "See the timetable") opens that view.
// Nothing here loops: the clocks keep the time while the window is on screen, and that is all.
import { calm, gsap, $, $$, onScreen, once } from "./core.js";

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
  // a link to the platform that names a view opens it, the way a click on its tab would. The link still does what
  // any in-page link does (ui.js glides there and moves focus): nothing is prevented here.
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.('a[data-view][href="#platform"]');
    if (!a) return;
    const i = tabs.findIndex((t) => t.id === `pt-${a.dataset.view}`);
    if (i >= 0) select(i);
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
    if (id === "pv-board") playBoard();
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

  // ── Board: the first time it opens, two cards move on, then it rests ──
  // The moves agree with the Line and the Timetable: the sync fix arrives (API & sync is still in transit at 90%), and
  // the onboarding copy pass, still open under Beta, leaves Boarding. Beta build itself stays in transit at 72%.
  // It plays once (within five seconds) and never again by itself; the board it leaves is the one that stays.
  const cols = $$(".bd__col", app);
  const lists = cols.map((c) => $(".bd__cards", c));
  const counts = cols.map((c) => $(".bd__count", c));
  const LABELS = ["Planned", "Boarding", "In transit", "Arrived"];
  const MOVES = [
    [lists[2]?.children[1], 3, 400], // Sync conflict fix: In transit → Arrived
    [lists[1]?.children[0], 2, 2000], // Onboarding copy pass: Boarding → In transit
  ];
  function recount() {
    lists.forEach((l, i) => {
      counts[i].textContent = l.children.length;
      cols[i].setAttribute("aria-label", `${LABELS[i]}, ${l.children.length} ${l.children.length === 1 ? "card" : "cards"}`);
    });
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
  function move(mover, to) {
    if (!mover?.isConnected || !lists[to] || mover.parentElement === lists[to]) return;
    flip($$(".bd__card", app), () => {
      lists[to].prepend(mover);
      if (to !== 3) return;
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
      stamp.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 600, delay: 2300, fill: "forwards" }).finished.then(() => stamp.remove());
    });
    mover.classList.add("is-moving");
    setTimeout(() => mover.classList.remove("is-moving"), 760);
    recount();
  }
  recount();
  let played = calm; // under reduced motion the board is simply the board
  function playBoard() {
    if (played) return;
    played = true;
    for (const [card, to, at] of MOVES) setTimeout(() => move(card, to), at);
  }

  // ── Mira's cursor: one tour when the window first comes on screen, then she rests by her avatar ──
  // She only ever crosses empty paper: beside the station, the bar or the card she looks at, never over a label, a tag
  // or a tab. The tour takes under five seconds; at rest (and under reduced motion) she stands by her avatar.
  const peerEl = $(".platform__peer", app);
  const mira = $(".platform__aboard .avatar--ml", app);
  const peer = { state: "off" };
  // where her pointer's tip goes: x, y in the window's own coordinates (the svg's tip sits 2px in, 1px down)
  function place(x, y, instant) {
    if (instant) peerEl.style.transition = "none";
    peerEl.style.setProperty("--px", `${(x - 2).toFixed(1)}px`);
    peerEl.style.setProperty("--py", `${(y - 1).toFixed(1)}px`);
    if (instant) {
      peerEl.offsetWidth;
      peerEl.style.transition = "";
    }
  }
  const chip = $(".platform__status", app);
  function restPoint() {
    const r = mira?.getBoundingClientRect();
    if (!r?.width) return null;
    const box = app.getBoundingClientRect();
    let x = r.left + 2;
    // her name hangs to the right of her pointer: it stops short of the status chip below the avatars
    const c = chip?.getBoundingClientRect();
    if (c?.width) x = Math.min(x, c.left - 12 - (peerEl.offsetWidth || 56) + 2);
    return { x: x - box.left, y: r.bottom - box.top + 2 };
  }
  // the empty paper beside what she looks at, in the view that is showing
  function lookPoint() {
    const pv = panels[current];
    const box = app.getBoundingClientRect();
    let el = null;
    let x = 0;
    let y = 0;
    if (pv.id === "pv-line") {
      // above the rail, by the next station down the line (the engine stands well short of it)
      el = $(".pl-stations li.is-current + li button", pv) || $(".pl-stations button[aria-pressed=true]", pv);
      const head = $(".pl-head", pv)?.getBoundingClientRect();
      if (el && head) {
        const r = el.getBoundingClientRect();
        x = r.left + r.width / 2 + 16;
        y = head.bottom + 6;
      }
    } else if (pv.id === "pv-timetable") {
      // in the lane, in the empty weeks before the beta build's bar
      el = $("tr.is-boarding .tt__bar", pv);
      const row = el?.closest("tr")?.getBoundingClientRect();
      if (el && row) {
        x = el.getBoundingClientRect().left - 64;
        y = row.top + 5;
      }
    } else if (pv.id === "pv-board") {
      // under the last card in transit, where the column is empty
      const col = cols[2];
      el = col?.querySelector(".bd__card:last-child");
      if (el) {
        x = col.getBoundingClientRect().left + 18;
        y = el.getBoundingClientRect().bottom + 12;
      }
    }
    if (!el) return null;
    x -= box.left;
    y -= box.top;
    // the whole of her (pointer and name, about 44 × 36) must land inside the window
    if (x < 8 || y < 8 || x + 48 > box.width || y + 40 > box.height) return null;
    return { x, y, el };
  }
  const later = (fn, ms) => setTimeout(fn, ms);
  function rest(instant) {
    const p = restPoint();
    peerEl.classList.toggle("is-away", !p);
    if (p) place(p.x, p.y, instant);
    peer.state = "rest";
  }
  function tour() {
    if (peer.state !== "off") return;
    peer.state = "tour";
    root.classList.add("has-peer");
    const look = lookPoint();
    // she comes in from the right edge, at the height she is going to
    place(app.offsetWidth + 24, look ? look.y : app.offsetHeight * 0.5, true);
    if (!look) return later(() => rest(), 60);
    later(() => place(look.x, look.y), 60);
    later(() => look.el.classList.add("is-peer"), 1300);
    later(() => {
      look.el.classList.remove("is-peer");
      rest();
    }, 2500);
  }
  if (calm) {
    root.classList.add("has-peer");
    rest(true);
  }
  const settle = () => peer.state === "rest" && rest(true);
  addEventListener("resize", settle, { passive: true });
  document.fonts?.ready.then(settle);
  // the tour waits until the window is well up the screen, so it is seen
  if (!calm) once(app, tour, "0px 0px -35% 0px");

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

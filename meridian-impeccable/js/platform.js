// Platform — the app mock. Real tabs (arrows, Home/End, roving tabindex) over three views of the Harbour launch:
// the Line (stations you can hover for their detail, an engine that glides to where the work is), the Timetable (a
// "today" line that keeps the time) and the Board (the first time it opens, two cards move on, then it rests). Mira's
// cursor tours once when the window first comes on screen, through the empty paper beside what she looks at, then
// rests by her avatar. A link that names a view (data-view, as the hero's "See the timetable") opens that view, and so
// does a name in the key under the window (data-key-view).
// Nothing here loops: the clocks keep the time while the window is on screen, and that is all.
import { calm, gsap, $, $$, onScreen, once, scrollTo } from "./core.js";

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

  // the key under the window: each view's name opens that view here, and the key marks the one on show. Authored out
  // of the Tab order (without this script they would do nothing); now they do something, they rejoin it.
  const keys = $$("[data-key-view]", root);
  const key = $(".platform__key", root);
  const viewsEl = $(".platform__views", app);
  const syncKeys = () => keys.forEach((k) => k.setAttribute("aria-pressed", String(`pv-${k.dataset.keyView}` === panels[current].id)));
  keys.forEach((k) => {
    k.removeAttribute("tabindex");
    k.removeAttribute("aria-disabled");
    k.addEventListener("click", () => {
      const i = panels.findIndex((p) => p.id === `pv-${k.dataset.keyView}`);
      if (i >= 0) select(i);
      inSight();
    });
  });
  syncKeys();
  // a name pressed while the window has scrolled away (the key under the header, say) brings the window back, so the
  // view it opened is seen: where window and key fit the screen together, the window lands under the header as a
  // link that names a view lands it; where they do not, the key comes to the foot of the screen with as much of the
  // window above it as fits, so the name just pressed (and its focus) stays in sight. While half the views' room (or
  // half the screen, on a short one) is already in sight, the page stays where it is. Glides with the page's own
  // scroll, and jumps under reduced motion (core.js scrollTo).
  function inSight() {
    const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    const v = viewsEl.getBoundingClientRect();
    const seen = Math.min(v.bottom, innerHeight) - Math.max(v.top, pad);
    if (seen >= Math.min(v.height, innerHeight - pad) / 2) return;
    const a = app.getBoundingClientRect();
    const k = key.getBoundingClientRect();
    const margin = parseFloat(getComputedStyle(app).scrollMarginTop) || 0;
    if (k.bottom - a.top + margin <= innerHeight - pad - 16) scrollTo(app);
    else scrollTo(Math.round(scrollY + k.bottom - innerHeight + 16));
  }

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
    syncKeys();
    placeInk(calm);
    viewName.textContent = NAMES[to.id.replace("pv-", "")] || "";
    from.classList.remove("is-active");
    to.classList.add("is-active");
    // a view left mid-fade would keep writing inline visibility over the stylesheet's hidden and show through the
    // new one: stop every view's entrance (and the timetable's bars) and hand the others back to the stylesheet
    if (!calm && gsap) {
      panels.forEach((p) => {
        const ps = [p, ...bitsOf(p)];
        const bars = $$(".tt__bar", p);
        gsap.killTweensOf([...ps, ...bars]);
        if (bars.length) gsap.set(bars, { clearProps: "transform" });
        if (p !== to) gsap.set(ps, { clearProps: "transform,opacity,visibility" });
      });
    }
    // Mira, if she is touring, is planned round the new view as it will stand, before anything in it starts to move
    interrupt(to);
    onShow(to.id);
    if (calm || !gsap) return;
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
  // the engine's run (its css transition takes 1.2s): Mira is never planned across the stretch it still has to go
  const engine = $(".pl-engine", app);
  let engineFrom = 0;
  let engineUntil = 0;
  function runEngine(from) {
    if (calm) return;
    engineFrom = from;
    engineUntil = performance.now() + 1300;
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
  let boardUntil = 0;
  function playBoard() {
    if (played) return;
    played = true;
    // the last card lands at 2.76s and the stamp is gone by 3.3s: until then the board is moving
    boardUntil = performance.now() + 3400;
    for (const [card, to, at] of MOVES) setTimeout(() => move(card, to), at);
  }
  // the Board is moving, or (opened for the first time) about to
  const boardBusy = () => !played || performance.now() < boardUntil;

  // ── Mira's cursor: one tour when the window first comes on screen, then she rests by her avatar ──
  // She only ever crosses empty paper. Each move is planned round what the window shows at that moment (every word,
  // tag, tab, face, bar, card, mark and the Today flag, and the ground of anything still moving) on a 4px grid, then
  // pulled straight between the few corners it needs. She comes in from outside the window, rests beside what she
  // looks at, then goes to her avatar: under five seconds in all. A view change or a new page width mid-tour never
  // leaves her standing on something (interrupt, leave). At rest (and under reduced motion) she stands by her avatar.
  const peerEl = $(".platform__peer", app);
  const mira = $(".platform__aboard .avatar--ml", app);
  const chip = $(".platform__status", app);
  const peer = { state: "off", anim: null, fade: null, el: null, token: 0, vw: 0 };
  // where her pointer's tip stands: x, y in the window's own coordinates (the svg's tip sits 2px in, 1px down). She
  // only ever moves along a planned path (run, below), never by a transition that would cut a corner
  function place(x, y) {
    peerEl.style.setProperty("--px", `${(x - 2).toFixed(1)}px`);
    peerEl.style.setProperty("--py", `${(y - 1).toFixed(1)}px`);
  }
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

  // what she must never cross: anything with words in it, and the window's marks, controls, bars and cards
  const SOLID =
    "[role=tab], .platform__tabs, .chip, .tag, .avatar, .dot, .platform__lamp, .line-mark, .pl-dot, .pl-engine, .pl-rail, .pl-check, .tt__bar, .tt__station, .tt__now > span, .bd__card, .bd__no, svg";
  const worded = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const span = (rs) => ({
    left: Math.min(...rs.map((r) => r.left)),
    top: Math.min(...rs.map((r) => r.top)),
    right: Math.max(...rs.map((r) => r.right)),
    bottom: Math.max(...rs.map((r) => r.bottom)),
  });
  // the stretch the engine runs through from `from` to where the work is (its left is the track's --at, less 90% of
  // its own width), with room over it for the puffs
  function engineSweep(from) {
    const t = track.getBoundingClientRect();
    const e = engine.getBoundingClientRect();
    const x = (v) => t.left + v * t.width - 0.9 * e.width;
    return { left: x(Math.min(from, at)), top: e.top - 8, right: x(Math.max(from, at)) + e.width, bottom: e.bottom };
  }
  // what is still moving in the view that is showing, as areas she keeps out of: the engine on its run, and the
  // Board's cards while its first moves play (a card in flight is caught mid-air, so all the cards' ground is out)
  function moving() {
    const id = panels[current].id;
    if (id === "pv-line" && performance.now() < engineUntil) return [engineSweep(engineFrom)];
    if (id === "pv-board" && boardBusy()) return [span(lists.map((l) => l.getBoundingClientRect()))];
    return [];
  }
  // the paper she can move over, for the view that is showing: a grid of the places her pointer's tip may stand.
  // `extra` are areas (in the page's pixels) she keeps out of besides what the view draws
  function survey(extra = moving()) {
    const box = app.getBoundingClientRect();
    const W = app.clientWidth;
    const H = app.clientHeight;
    const pw = peerEl.offsetWidth || 56;
    const ph = peerEl.offsetHeight || 36;
    // her box, from the tip: the pointer and the name it carries
    const bx0 = -2;
    const by0 = -1;
    const bx1 = pw - 2;
    const by1 = ph - 1;
    const G = 4; // the grid's pitch
    const P = 3 + G; // the paper she keeps clear (3px), plus the reach of one cell
    const ox = -(pw + 16);
    const oy = -(ph + 16);
    const cols = Math.ceil((W - 2 * ox) / G) + 1;
    const rows = Math.ceil((H - 2 * oy) / G) + 1;
    const blocked = new Uint8Array(cols * rows);
    const block = (r) => {
      const l = r.left - box.left;
      const t = r.top - box.top;
      const c0 = Math.max(0, Math.floor((l - bx1 - P - ox) / G));
      const c1 = Math.min(cols - 1, Math.ceil((r.right - box.left - bx0 + P - ox) / G));
      const r0 = Math.max(0, Math.floor((t - by1 - P - oy) / G));
      const r1 = Math.min(rows - 1, Math.ceil((r.bottom - box.top - by0 + P - oy) / G));
      for (let y = r0; y <= r1; y++) if (c1 >= c0) blocked.fill(1, y * cols + c0, y * cols + c1 + 1);
    };
    for (const el of app.querySelectorAll("*")) {
      if (peerEl.contains(el) || !(el.matches(SOLID) || worded(el))) continue;
      const r = el.getBoundingClientRect();
      if ((!r.width && !r.height) || getComputedStyle(el).visibility === "hidden") continue;
      block(r);
    }
    extra.forEach(block);
    const cell = (x, y) => [Math.round((x - ox) / G), Math.round((y - oy) / G)];
    const at = (k) => ({ x: ox + (k % cols) * G, y: oy + Math.floor(k / cols) * G });
    const inside = (x, y) => x + bx0 >= 0 && x + bx1 <= W && y + by0 >= 0 && y + by1 <= H;
    const outside = (x, y) => x + bx0 >= W || x + bx1 <= 0 || y + by0 >= H || y + by1 <= 0;
    function free(x, y, keepIn) {
      const [c, r] = cell(x, y);
      if (c < 0 || r < 0 || c >= cols || r >= rows || blocked[r * cols + c]) return false;
      return !keepIn || inside(x, y);
    }
    // a straight run is clear if every point along it (every 2px) stands on free paper
    function clear(a, b, keepIn) {
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2));
      for (let i = 1; i < n; i++) if (!free(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n, keepIn)) return false;
      return true;
    }
    const STEPS = [1, 0, -1, 0, 0, 1, 0, -1, 1, 1, 1, -1, -1, 1, -1, -1];
    // the way from `from` (or from anywhere outside the window) to `to`: breadth first from `to` over free cells, then
    // pulled straight. Where `to` sits snug under something (her rest, tucked under her avatar), she comes the last
    // few pixels straight up into it.
    function route(from, to, keepIn) {
      let goal = to;
      let dock = null;
      if (!free(to.x, to.y, keepIn)) {
        for (let d = 4; d <= 16 && !dock; d += 4) if (free(to.x, to.y + d, keepIn)) dock = { x: to.x, y: to.y + d };
        if (!dock) return null;
        goal = dock;
      }
      const [gc, gr] = cell(goal.x, goal.y);
      const start = from && cell(from.x, from.y);
      const prev = new Int32Array(cols * rows).fill(-1);
      const queue = new Int32Array(cols * rows);
      let head = 0;
      let tail = 0;
      const g = gr * cols + gc;
      prev[g] = g;
      queue[tail++] = g;
      let s = -1;
      while (head < tail) {
        const k = queue[head++];
        const c = k % cols;
        const r = Math.floor(k / cols);
        const p = at(k);
        if (start ? c === start[0] && r === start[1] : outside(p.x, p.y)) {
          s = k;
          break;
        }
        for (let i = 0; i < 16; i += 2) {
          const nc = c + STEPS[i];
          const nr = r + STEPS[i + 1];
          if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
          const nk = nr * cols + nc;
          if (prev[nk] !== -1) continue;
          const isStart = start && nc === start[0] && nr === start[1];
          const q = at(nk);
          if (!isStart && (blocked[nk] || (keepIn && !inside(q.x, q.y)))) continue;
          prev[nk] = k;
          queue[tail++] = nk;
        }
      }
      if (s < 0) return null;
      const pts = [];
      for (let k = s; ; k = prev[k]) {
        pts.push(at(k));
        if (k === g) break;
      }
      if (from) pts[0] = { x: from.x, y: from.y };
      pts[pts.length - 1] = { x: goal.x, y: goal.y };
      // pull the path straight: from each corner, on to the farthest point it can see
      const out = [pts[0]];
      for (let i = 0; i < pts.length - 1; ) {
        let j = pts.length - 1;
        while (j > i + 1 && !clear(pts[i], pts[j], keepIn)) j--;
        out.push(pts[j]);
        i = j;
      }
      if (dock) out.push({ x: to.x, y: to.y });
      return out;
    }
    return { free, route, pw, ph };
  }

  // where she looks in each view: the empty paper beside one thing, and the thing
  function looks(pw, ph) {
    const pv = panels[current];
    const box = app.getBoundingClientRect();
    const rel = (el) => {
      const r = el.getBoundingClientRect();
      return { l: r.left - box.left, t: r.top - box.top, r: r.right - box.left, b: r.bottom - box.top };
    };
    const grid = (xs, ys) => xs.flatMap((x) => ys.map((y) => ({ x, y })));
    if (pv.id === "pv-line") {
      // above the rail, by the next station down the line
      const el = $(".pl-stations li.is-current + li button", pv) || $(".pl-stations button[aria-pressed=true]", pv);
      const head = $(".pl-head", pv);
      if (!el || !head) return null;
      const r = rel(el);
      const h = rel(head);
      const cx = (r.l + r.r) / 2;
      return { el, points: grid([cx + 16, cx - 8, cx + 40, cx - 40], [h.b + 8, h.b + 12, h.b + 4]) };
    }
    if (pv.id === "pv-timetable") {
      // in the paper over the weeks, just before the Today flag (and as high as the week labels under it need)
      const el = $(".tt__now > span", pv);
      if (!el?.offsetWidth) return null;
      const r = rel(el);
      const x = r.l - 12 - (pw - 2);
      return { el, points: grid([x, x - 12, x - 28, x - 48], [2, -2, -6, -10, -14, -18, -22, -26].map((d) => r.t + d)) };
    }
    if (pv.id === "pv-board") {
      // over the column in transit, above its name
      const el = cols[2];
      const head = el && $(".bd__head", el);
      if (!head) return null;
      const c = rel(el);
      const h = rel(head);
      const y = h.t - 6 - (ph - 1);
      return { el, points: grid([c.l + 18, c.l + 34, c.l + 50], [y, y - 4, y - 8]) };
    }
    return null;
  }

  const ms = (path) => {
    let L = 0;
    for (let i = 1; i < path.length; i++) L += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
    return Math.round(Math.min(1300, Math.max(700, 450 + L * 1.4)));
  };
  // she runs a planned path: straight between its corners, one easing over the whole of it
  function run(path) {
    return new Promise((done) => {
      const len = [0];
      for (let i = 1; i < path.length; i++) len.push(len[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
      const total = len[len.length - 1] || 1;
      const end = path[path.length - 1];
      place(path[0].x, path[0].y);
      const a = peerEl.animate(
        path.map((p, i) => ({ transform: `translate(${(p.x - 2).toFixed(1)}px, ${(p.y - 1).toFixed(1)}px)`, offset: len[i] / total })),
        { duration: ms(path), easing: "cubic-bezier(0.45, 0.05, 0.25, 1)", fill: "forwards" },
      );
      peer.anim = a;
      a.finished.then(
        () => {
          place(end.x, end.y);
          a.cancel();
          peer.anim = null;
          done(true);
        },
        () => done(false),
      );
    });
  }
  const wait = (t) => new Promise((r) => setTimeout(r, t));
  function rest() {
    const p = restPoint();
    peerEl.classList.toggle("is-away", !p);
    if (p) place(p.x, p.y);
    peer.state = "rest";
  }
  // the tour ends at once: she leaves the spot she stood on (it may now be under words) in the same frame, and fades
  // in by her avatar a moment later
  function leave() {
    ++peer.token;
    peer.el?.classList.remove("is-peer");
    peer.el = null;
    peer.anim?.cancel();
    peer.anim = null;
    rest();
    peer.fade?.cancel();
    peer.fade = peerEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, delay: 150, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "backwards" });
  }
  // her way home from where she stands, over the paper `map` surveyed: inside the window if it can be, round by the
  // outside if not, and if there is no way at all, the tour simply ends
  async function home(from, token, map) {
    const p = restPoint();
    const path = p && (map.route(from, p, true) || map.route(from, p, false));
    if (!path) return leave();
    if (path.length > 1) await run(path);
    if (token === peer.token) rest();
  }
  async function tour() {
    if (peer.state !== "off") return;
    peer.state = "tour";
    peer.vw = innerWidth;
    const token = ++peer.token;
    root.classList.add("has-peer");
    const p = restPoint();
    if (!p) return rest();
    const map = survey();
    const look = looks(map.pw, map.ph);
    // the first place beside what she looks at that she can reach from outside and leave for home through the window
    let plan = null;
    for (const pt of look?.points || []) {
      if (!map.free(pt.x, pt.y, true)) continue;
      const into = map.route(null, pt, false);
      const back = into && map.route(pt, p, true);
      if (back) {
        plan = { into, back, el: look.el };
        break;
      }
    }
    if (!plan) {
      // nowhere to look from: she comes straight in to her rest, or is simply there
      const into = map.route(null, p, false);
      if (into) await run(into);
      if (token === peer.token) rest();
      return;
    }
    await run(plan.into);
    if (token !== peer.token) return;
    peer.el = plan.el;
    plan.el.classList.add("is-peer");
    await wait(1100);
    if (token !== peer.token) return;
    plan.el.classList.remove("is-peer");
    peer.el = null;
    await run(plan.back);
    if (token === peer.token) rest();
  }
  // a view changed under her mid-tour (called as the new view is shown, before anything in it moves). The Board's
  // first moves are about to play: she goes straight to rest. Otherwise the new view is surveyed as it will stand; if
  // the spot she is on is not clear of it, all the way through its entrance (it rises 10px, its rows come 8px from
  // the left), the tour ends at once. If it is clear, she stands while the view settles, then goes home round it.
  function interrupt(to) {
    if (peer.state !== "tour") return;
    if (to.id === "pv-board" && boardBusy()) return leave();
    const token = ++peer.token;
    peer.el?.classList.remove("is-peer");
    peer.el = null;
    const m = new DOMMatrixReadOnly(getComputedStyle(peerEl).transform);
    const here = { x: m.m41 + 2, y: m.m42 + 1 };
    place(here.x, here.y);
    peer.anim?.cancel();
    peer.anim = null;
    if (to.id === "pv-line" && !ran) centreEngine();
    // the engine will run up to the work again (onShow, next): that stretch is out too
    const map = survey(to.id === "pv-line" ? [engineSweep(ran ? 0.4 : 0)] : []);
    const ENTRANCE = [[0, 0], [0, -10], [8, 0], [8, -10], [4, -5]];
    if (!ENTRANCE.every(([dx, dy]) => map.free(here.x + dx, here.y + dy, false))) return leave();
    setTimeout(() => token === peer.token && home(here, token, map), 650);
  }
  if (calm) {
    root.classList.add("has-peer");
    rest();
  }
  // at rest she follows her avatar. A tour is planned in the window's own pixels: if the page changes width under
  // it, she goes home at once
  addEventListener(
    "resize",
    () => {
      if (peer.state === "rest") rest();
      else if (peer.state === "tour" && innerWidth !== peer.vw) leave();
    },
    { passive: true },
  );
  document.fonts?.ready.then(() => peer.state === "rest" && rest());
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

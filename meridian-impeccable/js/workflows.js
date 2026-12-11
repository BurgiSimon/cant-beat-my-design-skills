// Workflows — from first idea to arrival. On a wide, tall screen the section pins (for about a screen and a third) and
// the scroll becomes a journey: the line ahead is laid as you go, the footer's train runs it from station to station
// (each car following the curve on its own bogies, steam chuffing by the distance run), each station's card comes up
// as it pulls in, the home signal stands at red until the blocker clears, and the arrivals flap turns over at the end.
// A card still ahead of the train reads whole, its picture and its figures the real ones (the figures the Platform
// shows): only its open ring, its quiet name and a small drop say the train has not called. When it calls, the
// picture answers with a short settle that starts and ends where it stands. The canvas is measured on resize and
// refresh, never inside the frame loop.
// A wide screen where the pinned frame doesn't fit under the header gets the same journey without the pin; narrow
// screens, reduced motion and no script get the stations as a list, at rest. The pin itself is part of the page's
// layout, so it is made at boot (prepare), long before the module starts, and the module takes it over.
import { calm, gsap, ScrollTrigger, lenis, $, $$, clamp, damp, smooth, lerp, onScreen, loopWhileVisible, idle, emit } from "./core.js";
import { makeTrain, drawTrain, Steam, TRAIN } from "./engraving.js";
import { Flap } from "./flap.js";

const VB_W = 1200; // the plate's units (its svg viewBox is 1200 × 280)
const KT = 0.38; // plate units per train unit
const RAIL = 4.5; // from the line's centre to the top of the upper rail, plate units
const STATIONS_X = [150, 450, 750, 1050];
const SIGNAL_X = 766; // where the engine's buffers stop at the home signal (its post stands at 800)
const LEAD = 70; // at a station the engine's front stands this far past the marker, so the cab is at the platform
// each car: the stretch of the train (u) it owns, then the x (u) of its rear and front wheels, its bogies
const CARS = [
  [-16, 128, 28, 96],
  [128, 256, 160, 220],
  [256, 400, 284, 370],
  [400, 664, 430, 612],
];
// the journey against the scroll: [progress, stop]; a stop held over two keys is a dwell
const KEYS = [
  [0, 0],
  [0.1, 1],
  [0.2, 1],
  [0.34, 2],
  [0.44, 2],
  [0.58, 3],
  [0.75, 3],
  [0.89, 4],
  [1, 4],
];
const CLEAR_AT = 0.665; // the blocker clears, the arm drops
const DAYS = [-1, 0, 22, 37, 46]; // the date the plate shows at each stop (days from Mon 2 Nov 2026)
const WIDE = "(min-width: 900px)";

// the pinned frame (its padding clears the header) must fit the screen, or the cards' foot would be cut off
function fits(root, pin) {
  const was = root.classList.contains("is-pinned");
  root.classList.add("is-pinned");
  const cs = getComputedStyle(pin);
  const need = pin.lastElementChild.getBoundingClientRect().bottom - pin.firstElementChild.getBoundingClientRect().top + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  root.classList.toggle("is-pinned", was);
  return need <= innerHeight;
}
// the pin: the frame holds for a screen and a third while the train runs; whoever listens hears how far it has run
function pinRun(pin) {
  const run = { hear: null };
  run.trigger = ScrollTrigger.create({
    trigger: pin,
    start: "top top",
    end: () => `+=${Math.round(innerHeight * 1.3)}`,
    pin: true,
    pinSpacing: true,
    anticipatePin: lenis ? 0 : 1, // Lenis moves the page and ScrollTrigger in the same tick: nothing to anticipate
    invalidateOnRefresh: true,
    onUpdate: (self) => run.hear?.(self.progress),
  });
  return run;
}

// The module starts as the section comes near, or when the page is idle (main.js); a reader who jumps down the page at
// once (End, PageDown, the scrollbar) can be past the section before then. Made only then, the pin would add a screen
// and a third of room, and the frame its own spacing, around what they are reading (and the arrivals flap its cards'
// few pixels). So main.js calls prepare at boot, before the page is first measured: the flap is built, and where the
// journey will pin, the frame takes its pinned layout and its pin now, and the module takes them over when it starts.
// Until then the choice is made again whenever it could change: the window's size, the fonts, the reader's own text
// spacing (the frame's parts change size).
let early = null; // the pin made at boot, until the module takes it over
let stopPreparing = () => {};
const flaps = new WeakMap(); // the arrivals flap built at boot, by its element
const flapOf = (el) => el && (flaps.get(el) || flaps.set(el, new Flap(el, { length: 7 })).get(el));
export function prepare(root) {
  flapOf($("[data-wf-flap]", root));
  const pin = $(".workflows__pin", root);
  if (calm || !gsap || !ScrollTrigger || !pin) return;
  let booted = false;
  const choose = () => {
    const want = matchMedia(WIDE).matches && fits(root, pin);
    if (want === !!early) return;
    if (want) {
      root.classList.add("is-pinned");
      early = pinRun(pin);
    } else {
      early.trigger.kill(true);
      early = null;
      root.classList.remove("is-pinned");
    }
    if (booted) ScrollTrigger.refresh(); // (at boot the page's first measure follows)
  };
  choose();
  booted = true;
  // (asked in the next frame: a choice changes the size of what is observed)
  let raf = 0;
  const later = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(choose);
  };
  const ro = new ResizeObserver(later);
  for (const el of pin.children) ro.observe(el);
  addEventListener("resize", later);
  stopPreparing = () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    removeEventListener("resize", later);
  };
}

// (its start is split over idle moments: the route is sampled in four parts, and the engine is drawn in a fifth)
export default async function init(root) {
  const pin = $(".workflows__pin", root);
  const plate = $(".workflows__plate", root);
  const svg = $(".workflows__svg", root);
  const route = $("#wf-route", root);
  const laid = $(".wf-laid", root);
  const canvas = $(".workflows__train", root);
  const steps = $$(".wf-step", root);
  const stops = $$(".wf-stop", root);
  const sigCard = $(".wf-sig", root);
  const dateEl = $("[data-wf-date]", root);
  const flapEl = $("[data-wf-flap]", root);
  if (!plate || !route || !canvas) return;
  const ctx = canvas.getContext("2d");
  const flap = flapOf(flapEl) || null;

  // ── the route, sampled by length ──
  const total = route.getTotalLength();
  const N = 1000;
  const xs = new Float32Array(N + 1);
  const ys = new Float32Array(N + 1);
  for (let i = 0; i <= N; i++) {
    if (i % 250 === 249) await idle(300);
    const p = route.getPointAtLength((i / N) * total);
    xs[i] = p.x;
    ys[i] = p.y;
  }
  function at(s) {
    const f = clamp(s / total, 0, 1) * N;
    const i = Math.min(N - 1, Math.floor(f));
    const t = f - i;
    return { x: lerp(xs[i], xs[i + 1], t), y: lerp(ys[i], ys[i + 1], t) };
  }
  // a point on the upper rail: the centre line pushed up along its normal
  function rail(s) {
    const a = at(s - 2);
    const b = at(s + 2);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1;
    const c = at(s);
    return { x: c.x + (dy / l) * RAIL, y: c.y - (dx / l) * RAIL };
  }
  function lengthAtX(x) {
    let lo = 0;
    let hi = N;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (xs[mid] < x) lo = mid;
      else hi = mid;
    }
    return (hi / N) * total;
  }
  const STOP = [lengthAtX(40), ...STATIONS_X.map((x, i) => (i === 2 ? lengthAtX(SIGNAL_X) : lengthAtX(x) + LEAD))];
  const S_END = lengthAtX(VB_W + 40);

  function frontAt(p) {
    for (let i = 1; i < KEYS.length; i++) {
      const [p1, k1] = KEYS[i];
      if (p <= p1) {
        const [p0, k0] = KEYS[i - 1];
        const t = smooth(clamp((p - p0) / (p1 - p0)));
        return lerp(STOP[k0], STOP[k1], t);
      }
    }
    return STOP[4];
  }
  function dayAt(F) {
    for (let i = 1; i < STOP.length; i++) if (F <= STOP[i]) return lerp(DAYS[i - 1], DAYS[i], clamp((F - STOP[i - 1]) / (STOP[i] - STOP[i - 1])));
    return DAYS[4];
  }
  const fmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
  let lastDay = null;
  function showDay(F) {
    const d = Math.max(0, Math.round(dayAt(F)));
    if (d === lastDay || !dateEl) return;
    lastDay = d;
    dateEl.textContent = fmt.format(new Date(2026, 10, 2 + d)).replace(",", "");
  }

  // ── state ──
  const st = {
    mode: "rest", // rest | journey
    p: 1,
    F: STOP[4],
    speed: 0,
    turn: 0,
    chuff: 0,
    draft: 0,
    simmer: 0,
    whistle: 0,
    here: -1,
    red: false,
    w: 0,
    h: 0,
    S: 1,
    dpr: 1,
    sprites: null,
  };
  const steam = new Steam(4);

  // ── sizing ──
  function size() {
    const r = plate.getBoundingClientRect();
    const w = Math.round(r.width);
    const h = Math.round(r.height);
    if (!w || !h) return false;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (w === st.w && h === st.h && dpr === st.dpr && st.sprites) return false;
    st.w = w;
    st.h = h;
    st.dpr = dpr;
    st.S = (w / VB_W) * dpr; // device px per plate unit
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    st.sprites = makeTrain(st.S * KT);
    return true;
  }

  // ── the cars along the curve ──
  function carFrame(F, [, , wr, wf]) {
    const pR = rail(F - (TRAIN.length - wr) * KT);
    const pF = rail(F - (TRAIN.length - wf) * KT);
    return { x: pR.x, y: pR.y, a: Math.atan2(pF.y - pR.y, pF.x - pR.x), wr };
  }
  function toPlate(fr, u, v) {
    const c = Math.cos(fr.a);
    const s = Math.sin(fr.a);
    const du = (u - fr.wr) * KT;
    const dv = v * KT;
    return { x: fr.x + c * du - s * dv, y: fr.y + s * du + c * dv };
  }

  function draw() {
    if (!st.sprites) return;
    const S = st.S;
    const k = S * KT;
    const lw = 0.8 / k + 0.15;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // the steam, in train units over the plate, fading before the plate's caption
    ctx.setTransform(k, 0, 0, k, 0, 0);
    steam.draw(ctx, { lw, top: 34 / KT });
    const bob = Math.sin(st.turn * 0.09) * 0.3 * Math.min(1, Math.abs(st.speed) / 40);
    for (const car of CARS) {
      const fr = carFrame(st.F, car);
      if (fr.x + (car[1] - fr.wr) * KT < -20 || fr.x + (car[0] - fr.wr) * KT > VB_W + 20) continue;
      ctx.save();
      ctx.setTransform(S, 0, 0, S, 0, 0);
      ctx.translate(fr.x, fr.y);
      ctx.rotate(fr.a);
      ctx.scale(KT, KT);
      ctx.translate(-fr.wr, 0);
      ctx.beginPath();
      ctx.rect(car[0], -TRAIN.height - 20, car[1] - car[0], TRAIN.height + 34);
      ctx.clip();
      drawTrain(ctx, st.sprites, 0, 0, st.turn, { lw, bob });
      ctx.restore();
    }
  }

  // ── steam: by the distance run, a simmer at rest, the whistle on arrival ──
  function breathe(dt, dF) {
    const engine = carFrame(st.F, CARS[3]);
    const chimney = toPlate(engine, TRAIN.chimney.x, TRAIN.chimney.y - 3);
    const cx = chimney.x / KT;
    const cy = chimney.y / KT;
    const du = dF / KT; // distance run, train units
    const v = du / Math.max(dt, 1e-3);
    st.turn += du;
    if (Math.abs(du) > 0.01) {
      // a chuff every half turn of the drivers at a walk; when the scroll hurries it, the beats run together
      const every = Math.PI * 18 * (1 + Math.min(2, Math.abs(v) / 500));
      st.chuff += Math.abs(du);
      while (st.chuff > every) {
        st.chuff -= every;
        if (Math.random() < 0.12 || steam.puffs.length > 70) continue;
        steam.emit(cx + (Math.random() - 0.5) * 3, cy, { vx: v * 0.08, vy: -48 - Math.random() * 26, size: 0.55 + Math.random() * 0.45 });
      }
      st.draft += dt;
      while (st.draft > 0.06) {
        st.draft -= 0.06;
        if (Math.abs(v) > 30 && steam.puffs.length < 90) steam.emit(cx + (Math.random() - 0.5) * 2, cy + 2, { vx: v * 0.4, vy: -76 - Math.random() * 22, kind: "draft" });
      }
    }
    if (Math.abs(v) < 20) {
      // standing: the engine simmers
      st.simmer -= dt;
      if (st.simmer <= 0) {
        st.simmer = 0.16 + Math.random() * 0.3;
        steam.emit(cx + (Math.random() - 0.5) * 2, cy + 2, { vx: (Math.random() - 0.5) * 6, vy: -34 - Math.random() * 14, kind: "draft", size: 0.6 });
        if (Math.random() < 0.06) steam.emit(cx, cy, { vx: 0, vy: -30, size: 0.45 });
      }
    }
    if (st.whistle > 0) {
      st.whistle -= dt;
      st._w = (st._w || 0) + dt;
      const wpt = toPlate(engine, TRAIN.whistle.x, TRAIN.whistle.y);
      while (st._w > 0.05) {
        st._w -= 0.05;
        steam.emit(wpt.x / KT, wpt.y / KT, { vx: (Math.random() - 0.5) * 16, vy: -140 - Math.random() * 40, kind: "whistle" });
      }
    }
    steam.update(dt, { wind: -10 });
  }

  // ── what the journey shows: laid track, stations, cards, signal, date, flap ──
  function setLaid(L) {
    laid.style.strokeDasharray = `${Math.max(0, L).toFixed(1)} ${Math.ceil(total + 10)}`;
  }
  function setRed(red) {
    if (red === st.red) return;
    st.red = red;
    root.classList.toggle("is-red", red);
    sigCard.dataset.state = red ? "red" : "clear";
  }
  // the two cards with a picture: the roadmap (0) and the live status (1). Their pictures and figures never change: the
  // roadmap is always drawn, the status always reads 72%, 90% and 15%, ahead of the train or not. A card is owed its
  // settle while the train is still to come, and plays it once when the train calls: the roadmap's stations and the
  // status bars each give a short pulse, from the picture as it stands and back to it.
  const marks = $$(".wf-plan__lane b", steps[0]);
  const bars = $$(".wf-track__bar", steps[1]);
  const owed = [false, false];
  function still(j) {
    for (const el of j === 0 ? marks : bars) for (const a of el.getAnimations()) a.cancel();
  }
  function owe(j) {
    still(j);
    owed[j] = true;
  }
  function settle(j) {
    still(j);
    owed[j] = false;
  }
  const pulse = (els, peak) =>
    els.forEach((el, i) =>
      el.animate([{ transform: "none" }, { transform: peak, offset: 0.4 }, { transform: "none" }], {
        duration: 560,
        delay: 150 + i * 90,
        easing: "cubic-bezier(0.33, 1, 0.68, 1)",
      }),
    );
  const arrive = [
    () => {
      owed[0] = false;
      pulse(marks, "scale(1.45)");
    },
    () => {
      owed[1] = false;
      pulse(bars, "scaleY(2.2)");
    },
    () => {},
    () => {
      flap?.set("ARRIVED", { stagger: 0.04, speed: 0.05 });
      st.whistle = 0.9;
    },
  ];
  function setHere(i, animate) {
    if (i === st.here) return;
    const forward = i > st.here;
    st.here = i;
    steps.forEach((s, j) => {
      s.classList.toggle("is-here", j === i);
      s.classList.toggle("is-past", j < i);
      s.classList.toggle("is-ahead", j > i);
    });
    stops.forEach((s, j) => {
      s.classList.toggle("is-reached", j <= i);
      s.classList.toggle("is-here", j === i);
    });
    if (i < 3) flap?.set("ON TIME", { instant: !animate, stagger: 0.03 });
    for (let j = 0; j < 2; j++) {
      if (j > i) owed[j] || owe(j);
      else if (owed[j]) animate && forward && j === i ? arrive[j]() : settle(j);
    }
    if (animate && forward && i >= 2) arrive[i]();
  }
  function reflect(animate) {
    const F = st.F;
    let i = -1;
    for (let j = 0; j < 4; j++) if (F >= STOP[j + 1] - 8) i = j;
    setHere(i, animate);
    setRed(st.p < CLEAR_AT);
    showDay(F);
    const lin = lerp(STOP[0] + 160, S_END, clamp(st.p / 0.92));
    setLaid(Math.max(lin, F + 70));
  }

  // ── the loop ──
  function frame(t, dt) {
    const target = frontAt(st.p);
    const F0 = st.F;
    st.F = Math.abs(target - st.F) < 0.05 ? target : damp(st.F, target, 3.2, dt);
    const dF = st.F - F0;
    st.speed = dF / Math.max(dt, 1e-3);
    breathe(dt, dF);
    reflect(true);
    draw();
  }

  // ── at rest: the train at the last station, the line laid, everything shown ──
  function rest() {
    st.mode = "rest";
    root.classList.remove("is-running", "is-pinned", "is-red");
    st.p = 1;
    st.F = STOP[4];
    st.red = false;
    sigCard.dataset.state = "clear";
    setLaid(total);
    steps.forEach((s) => s.classList.add("is-past"));
    steps.forEach((s) => s.classList.remove("is-here", "is-ahead"));
    settle(0);
    settle(1);
    stops.forEach((s) => s.classList.add("is-reached"));
    st.here = 3;
    flap?.set("ARRIVED", { instant: true });
    if (dateEl) dateEl.textContent = "Fri 18 Dec";
    // a still plume, simulated a few seconds ahead so the picture has its steam
    steam.puffs.length = 0;
    for (let i = 0; i < 60; i++) {
      if (i % 22 === 0) {
        const c = toPlate(carFrame(st.F, CARS[3]), TRAIN.chimney.x, TRAIN.chimney.y - 3);
        steam.emit(c.x / KT, c.y / KT, { vx: 0, vy: -44, size: 0.7 });
      }
      breathe(1 / 15, 0);
    }
    if (size() || st.sprites) draw();
  }

  // ── narrow: the stations as a list; each comes in once, the signal clears, the flap turns over ──
  function list() {
    rest();
    if (calm) return () => {};
    steps.forEach((s) => (s.classList.remove("is-past"), s.classList.add("is-ahead")));
    owe(0);
    owe(1);
    sigCard.dataset.state = "red";
    flap?.set("ON TIME", { instant: true });
    const offs = steps.map((s, i) => {
      let done = false;
      return onScreen(
        s,
        (vis) => {
          if (!vis || done) return;
          done = true;
          s.classList.add("is-past");
          s.classList.remove("is-ahead");
          if (i === 2) setTimeout(() => (sigCard.dataset.state = "clear"), 900);
          if (i === 3) flap?.set("ARRIVED", { delay: 0.5, stagger: 0.04 });
          if (i < 2) arrive[i]();
        },
        "0px 0px -25% 0px",
      );
    });
    return () => offs.forEach((off) => off());
  }

  // ── wide: the journey, pinned when the screen is tall enough ──
  function journey(pinned) {
    st.mode = "journey";
    root.classList.add("is-running");
    root.classList.toggle("is-pinned", pinned);
    st.p = 0;
    st.F = STOP[0];
    st.here = -2;
    st.red = null;
    steam.puffs.length = 0;
    reflect(false);
    let trigger;
    if (pinned) {
      // (the pin made at boot, where there is one)
      const run = early || pinRun(pin);
      early = null;
      run.hear = (p) => (st.p = p);
      trigger = run.trigger;
    } else
      trigger = ScrollTrigger.create({
        trigger: plate,
        start: "top 85%",
        end: "bottom 15%",
        invalidateOnRefresh: true,
        onUpdate: (self) => (st.p = self.progress),
      });
    st.p = trigger.progress;
    st.F = frontAt(st.p);
    size();
    reflect(false);
    const off = loopWhileVisible(plate, frame, "160px 0px");
    return () => {
      off();
      trigger.kill(true);
      root.classList.remove("is-running", "is-pinned");
    };
  }

  // ScrollTrigger keeps the scroll's pixels, not the place: a pin made (or unmade) while the reader is already past its
  // start and can see what follows the section (a jump down the page before this module had started: End, find in
  // page, the scrollbar, a long fling of the wheel) adds its room above what they see (or takes it away), and would
  // carry it by a screen and a third. The view moves with that room, so what they see stays where it was, and a glide
  // under way carries on to where it was going, moved with it. A reader above the pin's start, or inside its run with
  // nothing below the section in sight, is left alone: the journey plays as they come.
  function keepPast(change) {
    const next = root.nextElementSibling;
    const past = next && pin.getBoundingClientRect().top < 0 && next.getBoundingClientRect().top < innerHeight;
    const was = past ? next.getBoundingClientRect().top : 0;
    const out = change();
    const by = past ? Math.round(next.getBoundingClientRect().top - was) : 0;
    if (by) {
      const y = scrollY + by;
      if (lenis) {
        const glide = lenis.animate;
        const to = glide?.isRunning && typeof glide.to === "number" ? glide.to + by : null;
        lenis.resize(); // (its limit is measured on a debounce: the page has just changed length)
        lenis.scrollTo(y, { immediate: true, force: true });
        if (to !== null) lenis.scrollTo(to, { force: true });
      } else window.scrollTo({ top: y, behavior: "instant" });
      emit("scroll:jump");
      ScrollTrigger.update();
    }
    return out;
  }

  // ── choose, and choose again when the screen changes ──
  await idle(300);
  new ResizeObserver(() => {
    if (size() && st.mode === "rest") rest();
  }).observe(plate);

  if (calm || !gsap || !ScrollTrigger) {
    rest();
    return;
  }
  // the pin made at boot is this module's now: let it go where the screen no longer pins
  stopPreparing();
  const drop = () => {
    if (!early) return;
    early.trigger.kill(true);
    early = null;
    root.classList.remove("is-pinned");
  };
  const mm = gsap.matchMedia();
  // ("all" keeps the handler running when the other doesn't match)
  mm.add({ all: "all", wide: WIDE }, (c) => {
    const clear = () => steps.forEach((s) => s.classList.remove("is-here", "is-past", "is-ahead"));
    if (!c.conditions.wide) {
      keepPast(drop);
      const undo = list();
      return () => (undo(), clear());
    }
    // pinned where it fits; asked again after every refresh (a resize, the fonts), once the pins have settled
    let pinned = fits(root, pin);
    let undo = keepPast(() => (pinned || drop(), journey(pinned)));
    let raf = 0;
    const recheck = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (fits(root, pin) === pinned) return;
        keepPast(() => {
          undo();
          pinned = !pinned;
          undo = journey(pinned);
          ScrollTrigger.refresh(); // the pin's room came or went: everything below moved
        });
      });
    };
    ScrollTrigger.addEventListener("refresh", recheck);
    // the canvas is measured here and in the ResizeObserver, never in the frame loop
    ScrollTrigger.addEventListener("refresh", size);
    return () => {
      cancelAnimationFrame(raf);
      ScrollTrigger.removeEventListener("refresh", recheck);
      ScrollTrigger.removeEventListener("refresh", size);
      undo();
      clear();
    };
  });
}

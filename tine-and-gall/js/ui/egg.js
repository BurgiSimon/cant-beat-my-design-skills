// The master's hand (the egg, SPEC 6.11). Three drops in one place and the founder finishes them: a ghost needle
// signed I.V. 1931 comes in from the tray's edge and draws a tulip into the visitor's own bath (user ops, so it stirs
// and prints like anything they made). The next time he draws another, mirrored; the time after, a drop of ox gall
// clears the bath, which rests and re-blooms, and the cycle starts again (the count is kept for the tab).
// Never in the way: only three drops in one place call him, the needle and the caption keep to the open water and
// take no pointer, and turning the page sends him off. Escape takes the last flower (or the gall) back exactly.
// The keyboard calls him with Enter three times on the focused tray. Off without the bath and over a print.
import { gsap } from "gsap";
import { store } from "../core/store.js";
import { scramble } from "../core/motion.js";
import { qs, waterClip, store_, clamp } from "../core/util.js";

const KEY = "tg:egg";
const STEPS = [
  { kind: "lale", side: -1, heart: 2, cap: "Lale · after I. Vey, 1931" },
  { kind: "lale", side: 1, heart: 1, cap: "Lale · he never pulled the same one twice" },
  { kind: "gall", cap: "Enough. The bath needs to rest." },
];
const LEAD = 0.55; // the needle's entry, before the first drop falls (s)

export function initEgg({ bath }) {
  const html = document.documentElement;
  const st = store.state;
  const root = qs(".egg");
  if (!root) return { run() {} };
  const svg = qs(".egg__svg", root);
  const at = qs(".egg__at", root);
  const needle = qs(".egg__needle", root);
  const shadow = qs(".egg__shadow", root);
  const cap = qs(".egg__cap", root);
  const capName = qs(".egg__name", cap);
  const announce = (t) => {
    const a = document.getElementById("announce");
    if (a) a.textContent = t;
  };

  let count = clamp(+store_.get("sessionStorage", KEY) || 0, 0, STEPS.length - 1) | 0;
  let run = null; // the hand at work: { tl, h, timers } for a flower, { gall, timers, cancelled } for the gall
  let last = null; // what Escape takes back: { ids, step (the count to return to), gall }
  let capTimer = null;
  let lastClip = "";

  const p = { x: 0, y: 0, lift: 1, lean: 0 };
  function place() {
    at.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
    // lifted, the needle rides higher and its shadow falls away from the tip; touching, they meet
    const h = 12 * p.lift;
    needle.setAttribute("transform", `translate(0 ${(-h).toFixed(1)}) rotate(${p.lean.toFixed(2)})`);
    shadow.setAttribute("transform", `translate(${(h * 0.55).toFixed(1)} ${(h * 0.2).toFixed(1)}) scale(${(1 + p.lift * 0.6).toFixed(2)})`);
    shadow.style.opacity = (0.5 - p.lift * 0.3).toFixed(2);
  }
  const fit = () => {
    svg.setAttribute("viewBox", `0 0 ${innerWidth} ${innerHeight}`);
    lastClip = "";
  };
  fit();
  store.on("resize", fit);

  function show(on) {
    root.classList.toggle("is-on", on);
  }
  function setCount(n) {
    count = ((n % STEPS.length) + STEPS.length) % STEPS.length;
    store_.set("sessionStorage", KEY, String(count));
  }

  // the caption beside the flower, on open water: right of it, else left, else under it, else over it
  function caption(text, x, y, R) {
    clearTimeout(capTimer);
    // a caption still fading out must not hide this one when its fade ends
    gsap.killTweensOf(cap);
    gsap.set(cap, { opacity: 1 });
    cap.hidden = false;
    cap.style.visibility = "hidden";
    capName.textContent = text.toUpperCase();
    const w = cap.offsetWidth;
    const h = cap.offsetHeight;
    const t = st.tray;
    const m = 16;
    const gap = 18;
    const spots = [
      [x + R * 1.25 + gap, y - R * 1.3 - h / 2],
      [x - R * 1.25 - gap - w, y - R * 1.3 - h / 2],
      [x - w / 2, y + R * 2.9 + gap],
      [x - w / 2, y - R * 2.2 - gap - h],
    ];
    const fits = ([l, tp]) =>
      l > t.x + m && l + w < t.x + t.w - m && tp > t.y + m && tp + h < t.y + t.h - m &&
      !store.onScreen.some((o) => o.lay > 0.02 && l < o.x + o.w + 12 && l + w > o.x - 12 && tp < o.y + o.h + 12 && tp + h > o.y - 12);
    let [left, top] = spots.find(fits) || spots[0];
    left = clamp(left, t.x + m, t.x + t.w - m - w);
    top = clamp(top, t.y + m, t.y + t.h - m - h);
    cap.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
    cap.style.visibility = "";
    capName.textContent = " ";
    scramble(capName, text.toUpperCase(), { duration: 0.9 });
    capTimer = setTimeout(hideCaption, st.calm ? 7000 : 6000);
  }
  function hideCaption() {
    clearTimeout(capTimer);
    if (cap.hidden) return;
    if (st.calm) {
      cap.hidden = true;
      return;
    }
    gsap.to(cap, {
      opacity: 0,
      duration: 0.4,
      onComplete: () => {
        cap.hidden = true;
        gsap.set(cap, { opacity: 1 });
      },
    });
  }

  // the nearest point outside the tray's edge, where the needle comes in from and leaves by
  function edgeFrom(x, y) {
    const t = st.tray;
    const d = [
      [x - t.x, t.x - 40, y],
      [t.x + t.w - x, t.x + t.w + 40, y],
      [y - t.y, x, t.y - 40],
      [t.y + t.h - y, x, t.y + t.h + 40],
    ].sort((a, b) => a[0] - b[0])[0];
    return { x: d[1], y: d[2] };
  }
  // a curved path (one quadratic Bézier, bowing to one side) on a tween's progress
  function curve(tl, from, to, dur, ease, pos) {
    const mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2;
    const nx = -(to.y - from.y) * 0.28, ny = (to.x - from.x) * 0.28;
    const c = { x: mx + nx, y: my + ny };
    const k = { u: 0 };
    tl.to(k, {
      u: 1,
      duration: dur,
      ease,
      onUpdate: () => {
        const u = k.u, v = 1 - u;
        p.x = v * v * from.x + 2 * u * v * c.x + u * u * to.x;
        p.y = v * v * from.y + 2 * u * v * c.y + u * u * to.y;
      },
    }, pos);
  }

  // the needle's timeline from the engine's script: dip at each drop, ride each pull's tip from A to B, lift between
  function needleTimeline(h) {
    const tl = gsap.timeline({ paused: true, onUpdate: lean });
    const first = h.steps[0];
    const start = edgeFrom(first.a[0], first.a[1]);
    gsap.set(p, { x: start.x, y: start.y, lift: 1, lean: 0 });
    let cur = { x: start.x, y: start.y };
    let t = 0;
    for (const s of h.steps) {
      const a = { x: s.a[0], y: s.a[1] };
      const travel = Math.max(0.12, s.at - t - 0.06);
      if (t === 0) curve(tl, cur, a, Math.max(0.3, s.at - 0.06), "expo.out", 0);
      else tl.to(p, { x: a.x, y: a.y, duration: travel, ease: "power2.inOut" }, t);
      tl.to(p, { lift: 0, duration: 0.08, ease: "power2.in" }, s.at - 0.08);
      if (s.kind === "stroke") {
        tl.to(p, { x: s.b[0], y: s.b[1], duration: s.dur, ease: "none" }, s.at);
        tl.to(p, { lift: 1, duration: 0.12, ease: "power2.out" }, s.at + s.dur);
        cur = { x: s.b[0], y: s.b[1] };
        t = s.at + s.dur + 0.06;
      } else {
        tl.to(p, { lift: 1, duration: 0.14, ease: "power2.out" }, s.at + 0.05);
        cur = a;
        t = s.at + 0.12;
      }
    }
    const out = edgeFrom(cur.x, cur.y);
    curve(tl, cur, out, 0.5, "expo.in", t + 0.25);
    return tl;
  }
  let lx = 0;
  let ticks = 0;
  function lean() {
    const dx = p.x - lx;
    lx = p.x;
    // the needle leans into its motion, up to 18°, eased
    const target = clamp(dx * 2.2, -18, 18);
    p.lean += (target - p.lean) * 0.25;
    // the cards move under a scroll: the water's outline is re-read every few frames
    if (!lastClip || ticks++ % 6 === 0) clip();
    place();
  }
  function clip() {
    const c = waterClip(st.tray, store.onScreen);
    if (c !== lastClip) root.style.clipPath = lastClip = c;
  }

  // the visitor's last drops that the bath took: the hand only answers three in one place
  let drops = [];
  store.on("drop", (d) => {
    if (d.id == null || d.id < 0) return;
    const now = performance.now();
    drops = drops.filter((q) => now - q.t < 1600).concat({ x: d.x, y: d.y, t: now });
  });
  const dropsNear = (x, y) => drops.filter((q) => performance.now() - q.t < 1600 && Math.hypot(q.x - x, q.y - y) < 30).length;
  function blocked() {
    return (
      bath.isNull ||
      html.classList.contains("no-gl") ||
      !html.classList.contains("gl-live") ||
      st.skin < 0.5 ||
      (st.P > 0.02 && st.P < 0.98) ||
      !!st.jump
    );
  }

  function start({ x, y }) {
    if (run || blocked() || dropsNear(x, y) < 3) return;
    drops = [];
    const step = STEPS[count];
    if (step.kind === "gall") return gall(x, y, step);
    const h = bath.hand("lale", { x, y, side: step.side, heart: step.heart, delay: st.calm ? 0 : LEAD });
    if (!h) return;
    setCount(count + 1);
    hideCaption();
    last = { ids: h.ids, step: count === 0 ? STEPS.length - 1 : count - 1 };
    store.emit("hand", { steps: h.steps, end: h.end });
    announce("The founder's hand finished your drops into a tulip. Escape takes it back.");
    if (st.calm) {
      caption(step.cap, h.x, h.y, h.R);
      return;
    }
    const tl = needleTimeline(h);
    run = { tl, h, timers: [] };
    lx = p.x;
    lastClip = "";
    clip();
    place();
    show(true);
    tl.eventCallback("onComplete", () => {
      show(false);
      run = null;
    });
    tl.play(0);
    run.timers.push(setTimeout(() => caption(step.cap, h.x, h.y, h.R), (h.end + 0.15) * 1000));
  }

  // the gall: one drop of ox gall at the visitor's drops races out past the far corner, shoving every colour to the rim;
  // the bath rests, then re-blooms and the count starts again
  function gall(x, y, step) {
    const t = st.tray;
    const far = Math.max(...[[t.x, t.y], [t.x + t.w, t.y], [t.x, t.y + t.h], [t.x + t.w, t.y + t.h]].map(([cx, cy]) => Math.hypot(cx - x, cy - y)));
    const before = new Set(bath.userOps.map((o) => o.id));
    const done = bath.runFront("gall", { x, y, r: far * 0.97, duration: 1.4 });
    const gallId = bath.userOps.find((o) => !before.has(o.id) && o.type === 2)?.id;
    setCount(0);
    hideCaption();
    last = { ids: gallId != null ? [gallId] : [], step: STEPS.length - 1, gall: true };
    store.emit("gall", { duration: 1.4 });
    announce("A drop of ox gall cleared the bath. It rests, then blooms again. Escape takes the gall back.");
    caption(step.cap, x, y, 24);
    const r = { gall: true, timers: [], cancelled: false };
    run = r;
    Promise.resolve(done)
      .then(() => new Promise((res) => r.timers.push(setTimeout(res, st.calm ? 300 : 1500))))
      .then(() => {
        if (r.cancelled || run !== r) return;
        // the rest is over: the plate re-blooms from the gall's centre and the visitor's drops are let go
        last = null;
        store.emit("rewet", { bloom: true });
        return bath.runFront("rewet", { x, y, wet: true, duration: 1.2 });
      })
      .finally(() => {
        if (run === r) run = null;
      });
  }

  // the hand leaves without taking anything back (a page turn, a Pull, the bath gone)
  function leave() {
    if (!run) return;
    run.cancelled = true;
    run.timers.forEach(clearTimeout);
    if (run.tl) {
      const tl = run.tl;
      tl.pause();
      const out = edgeFrom(p.x, p.y);
      gsap.to(p, { x: out.x, y: out.y, lift: 1, duration: 0.35, ease: "expo.in", onUpdate: lean, onComplete: () => show(false) });
    }
    run = null;
  }
  function takeBack() {
    if (!last || !last.ids.length) return false;
    const live = new Set(bath.userOps.map((o) => o.id));
    const ids = last.ids.filter((id) => live.has(id));
    if (!ids.length) {
      last = null;
      return false;
    }
    leave();
    bath.undo(ids, { duration: last.gall ? 1.1 : 0.5 });
    setCount(last.step);
    last = null;
    hideCaption();
    announce("Taken back.");
    store.emit("say", { text: "Taken back." });
    return true;
  }

  addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || !last) return;
    // Escape belongs first to what is open over the bath: an isolated pigment (Pl. I) or the hung proof
    if (qs('.swatch[aria-pressed="true"]') || (qs(".proof") && !qs(".proof").hidden)) return;
    if (takeBack()) e.preventDefault();
  });
  // turning the page, a Pull, the skin or the bath going away: he leaves, and the flower goes with the sheet as usual
  const away = () => {
    leave();
    hideCaption();
    last = null;
  };
  store.on("section", away);
  store.on("pull", away);
  store.on("nogl", away);
  store.on("frame", () => {
    if (run && st.P > 0.02 && st.P < 0.98) away();
  });

  return {
    run: start,
    takeBack,
    get count() {
      return count;
    },
    get running() {
      return !!run;
    },
  };
}

// Product: one idea through the four movements. On desktop the stage pins for about four screens and the app window
// is scrubbed from a 2 a.m. note to a launch: the note types itself into the quick-capture palette and drops into the
// night's inbox; its row opens into a one-page brief where Wren asks two questions; a card crosses the board while a
// Focus field counts down; the waitlist rolls up and the Launch button is pressed, letting go of a few iris pixels
// (once each time you arrive there). The steps beside it follow along and take you to their stage.
// At rest every step has its own small window (the HTML: what phones, reduced motion, short screens and no scripts get);
// the pin moves the four screens out of them into the one app window. On phones each small window plays its little
// moment once as it comes into view. Under calm: all at rest.
import { $, $$, calm, gsap, ScrollTrigger, scrollTo, onScreen, once, loopWhileVisible, clamp, damp } from "./core.js";

const NOTE = "an app that pairs pressed flowers with the stories behind them?";
const BOUNDS = [0, 0.98, 1.93, 2.9, 4]; // where each movement begins on the scrubbed timeline (its length is 4)
const STOPS = [0.66, 1.86, 2.8, 3.84]; // where a step's button takes you
const PRESS = 3.66; // the Launch button goes down here
const FOCUS_START = 24 * 60 + 12; // River · 24:12
const FOCUS_TOTAL = 25 * 60;
const RING = 40.84; // 2π · 6.5
const WAIT = [248, 1204];
const CELLS = 5000;

// typing is never quite even: a little faster, a little slower, always forward
const typing = (p) => p + 0.018 * Math.sin(p * Math.PI * 14);

/** Layout offset of el inside an ancestor (transforms ignored, so it holds mid-animation). */
function offsetIn(el, anc) {
  let x = 0;
  let y = 0;
  for (let n = el; n && n !== anc; n = n.offsetParent) {
    x += n.offsetLeft;
    y += n.offsetTop;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

export default function init(root) {
  const q = (s) => $(s, root);
  const qa = (s) => $$(s, root);
  const el = {
    stage: q("[data-product-stage]"),
    mock: q(".product__mock"),
    screens: qa("[data-pm-screen]"),
    steps: qa(".product__step"),
    gos: qa(".product__go"),
    titles: qa("[data-pm-title]"),
    pill: q("[data-pm-pill]"),
    items: qa("[data-pm-item]"),
    proj: q("[data-pm-proj]"),
    inboxCount: q("[data-pm-inbox-count]"),
    typed: q("[data-pm-typed]"),
    pal: q("[data-pm-pal]"),
    veil: q("[data-pm-veil]"),
    enter: q("[data-pm-enter]"),
    newRow: q("[data-pm-newrow]"),
    earlier: qa(".pm-group--earlier, .pm-rows--earlier"),
    brief: q("[data-pm-brief]"),
    wrens: qa("[data-pm-wren]"),
    board: q("[data-pm-board]"),
    moving: q("[data-pm-moving]"),
    lift: q("[data-pm-lift]"),
    ghost: q("[data-pm-ghost]"),
    slot: q("[data-pm-slot]"),
    next: q("[data-pm-next]"),
    follower: q("[data-pm-follower]"),
    nNow: q("[data-pm-n-now]"),
    nNext: q("[data-pm-n-next]"),
    time: q("[data-pm-time]"),
    arc: q("[data-pm-arc]"),
    launch: q("[data-pm-launch]"),
    odo: q("[data-pm-odo]"),
    cells: qa("[data-pm-cells] i"),
    go: q("[data-pm-go]"),
    burst: q("[data-pm-burst]"),
  };
  if (!el.stage || el.screens.length !== 4 || el.steps.length !== 4) return;
  const uis = el.screens.map((s) => $(".pm-ui", s));
  const stageReveals = qa(".product__stage [data-reveal]");
  const area = q("[data-pm-area]");
  const minis = el.steps.map((li) => $(".pm-mini", li));
  const homes = el.screens.map((s) => s.parentNode); // each screen lives in its step's small window
  const state = { st: null, active: -1, focusOn: false, remaining: FOCUS_START, armed: true, pressed: true, typed: -1, want: 0, shown: null };

  // CSS loops (the caret, Wren's dots, the Focus field's bars, the live dot) only run while the section is on screen
  if (!calm) onScreen(root, (v) => root.classList.toggle("is-on", v), "0px");

  // ── the small renderers both modes share ──
  let typingTimer = 0;
  const showTyped = (n) => {
    n = Math.round(n);
    if (n === state.typed) return;
    state.typed = n;
    el.typed.textContent = NOTE.slice(0, n);
    el.pal.classList.add("is-typing"); // a solid caret while the keys are going, blinking again when they stop
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => el.pal.classList.remove("is-typing"), 420);
  };
  const text = (node, v) => node.textContent !== v && (node.textContent = v);
  const setInbox = (n) => text(el.inboxCount, String(n));
  const setCounts = (moved) => {
    text(el.nNow, moved ? "3" : "2");
    text(el.nNext, moved ? "2" : "3");
  };
  const drawFocus = () => {
    const s = Math.max(0, Math.ceil(state.remaining));
    el.time.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    el.arc.style.strokeDashoffset = (RING * (1 - s / FOCUS_TOTAL)).toFixed(2);
  };
  // the waitlist: the scroll sets where it should be; the reels roll there and always come to rest on whole digits
  let odo = null;
  const setWaitlist = (v) => {
    state.want = v;
    if (state.shown === null) {
      state.shown = Math.round(v);
      odo?.set(state.shown);
    }
    const on = Math.max(1, Math.round((v / CELLS) * el.cells.length));
    el.cells.forEach((c, i) => c.classList.toggle("is-on", i < on));
  };

  // one loop, only while the section is on screen: the reels settle, and the Focus field counts down on the board
  if (!calm) {
    loopWhileVisible(root, (t, dt) => {
      if (odo && state.shown !== null) {
        const goal = Math.round(state.want);
        if (state.shown !== goal) {
          state.shown = Math.abs(goal - state.shown) < 0.01 ? goal : damp(state.shown, goal, 12, dt);
          odo.set(state.shown);
        }
      }
      if (!state.focusOn) return;
      const before = Math.ceil(state.remaining);
      state.remaining -= dt;
      if (state.remaining <= 0) state.remaining = FOCUS_START;
      if (Math.ceil(state.remaining) !== before) drawFocus();
    });
  }

  // ── Launch: the press, and the pixels it lets go of ──
  function press(on, host) {
    state.pressed = on;
    if (!gsap) return el.launch.classList.toggle("is-live", on);
    gsap.killTweensOf(el.go);
    if (!on) {
      el.launch.classList.remove("is-live");
      gsap.to(el.go, { scale: 1, duration: 0.3, ease: "power2.out" });
      return;
    }
    gsap
      .timeline()
      .to(el.go, { scale: 0.93, duration: 0.13, ease: "power2.out" })
      .add(() => {
        el.launch.classList.add("is-live");
        if (state.armed) {
          state.armed = false;
          burst(host);
        }
      })
      .to(el.go, { scale: 1, duration: 0.9, ease: "elastic.out(1, 0.42)" });
  }
  function burst(host) {
    if (!host) return;
    const hr = host.getBoundingClientRect();
    const br = el.go.getBoundingClientRect();
    if (!br.width || br.bottom < 0 || br.top > innerHeight) return; // not for a button the reader has left behind
    const cx = br.left + br.width / 2 - hr.left;
    const cy = br.top + br.height * 0.3 - hr.top;
    const colors = ["var(--iris-mark)", "var(--iris-hi)", "var(--violet)", "var(--iris-mark)", "var(--lilac)", "var(--iris)"];
    const sizes = [4, 6, 5, 7, 4, 6, 8, 5];
    const n = 22;
    for (let i = 0; i < n; i++) {
      const p = document.createElement("i");
      const s = sizes[i % sizes.length];
      p.className = "pm-px";
      p.style.cssText = `width:${s}px;height:${s}px;background:${colors[i % colors.length]}`;
      host.appendChild(p);
      // a fan opening upward, wider at the edges of the button
      const spread = (i / (n - 1)) * 2 - 1;
      const a = ((-90 + spread * 78 + (Math.random() - 0.5) * 18) * Math.PI) / 180;
      const d = 54 + Math.random() * 104;
      gsap.set(p, { x: cx - s / 2 + spread * br.width * 0.32, y: cy - s / 2 });
      gsap
        .timeline({ onComplete: () => p.remove() })
        .to(p, { x: `+=${(Math.cos(a) * d).toFixed(1)}`, duration: 1.5, ease: "power3.out" }, 0)
        .to(p, { y: `+=${(Math.sin(a) * d).toFixed(1)}`, duration: 0.62, ease: "power3.out" }, 0)
        .to(p, { y: `+=${(46 + Math.random() * 64).toFixed(1)}`, duration: 0.95, ease: "power2.in" }, 0.62)
        .to(p, { rotation: (Math.random() - 0.5) * 140, duration: 1.6, ease: "power1.out" }, 0)
        .to(p, { opacity: 0, duration: 0.5, ease: "power1.in" }, 0.95 + Math.random() * 0.4);
    }
  }

  // ── each movement's own motion, written once: (timeline, where it starts, time scale: 1 = timeline units) ──
  // What a tween cannot draw by itself (the typed note, the counts, the waitlist) is read off its values by a reader.
  // The readers also run after a jump: a refresh (a deep link, a resize) moves the scrubbed timeline without callbacks.
  let readers = [];
  const reader = (fn) => (readers.push(fn), fn);
  function captureMotion(tl, at, k) {
    const p = { n: 0 };
    showTyped(0);
    tl.fromTo(p, { n: 0 }, { n: NOTE.length, duration: 0.5 * k, ease: typing, onUpdate: reader(() => showTyped(p.n)) }, at);
    return tl;
  }
  // ↵, the palette drops away and the note lands under the night's earlier notes; the week's older ones make room
  function landMotion(tl, at, k) {
    const inbox = { n: 3 };
    setInbox(3);
    tl.to(el.enter, { scale: 0.84, duration: 0.025 * k, ease: "power1.in" }, at)
      .to(el.enter, { scale: 1, duration: 0.05 * k, ease: "power2.out" }, at + 0.025 * k)
      .fromTo(el.pal, { autoAlpha: 1, y: 0, scale: 1 }, { autoAlpha: 0, y: 22, scale: 0.97, duration: 0.13 * k, ease: "power2.in" }, at + 0.06 * k)
      .fromTo(el.veil, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.16 * k, ease: "power1.out" }, at + 0.1 * k)
      .fromTo(el.earlier, { y: () => -el.newRow.offsetHeight }, { y: 0, duration: 0.18 * k, ease: "power2.inOut" }, at + 0.12 * k)
      .fromTo(el.newRow, { autoAlpha: 0, y: -18 }, { autoAlpha: 1, y: 0, duration: 0.18 * k, ease: "back.out(1.6)" }, at + 0.14 * k)
      .fromTo(inbox, { n: 3 }, { n: 4, duration: 0.01 * k, ease: "none", onUpdate: reader(() => setInbox(inbox.n > 3.5 ? 4 : 3)) }, at + 0.18 * k);
    return tl;
  }
  function shapeMotion(tl, at, k) {
    // the brief closes up where Wren will speak, and opens again as the first question arrives
    const first = el.wrens[0];
    const after = el.wrens[1]?.closest(".pm-brief__sec");
    if (first && after) {
      const room = () => -(first.offsetHeight + (parseFloat(getComputedStyle(first).marginTop) || 0));
      tl.fromTo(after, { y: room }, { y: 0, duration: 0.11 * k, ease: "power2.inOut" }, at - 0.05 * k);
    }
    el.wrens.forEach((w, i) => {
      const s = at + i * 0.22 * k;
      const dots = $("[data-pm-dots]", w);
      const ask = $("[data-pm-q]", w);
      tl.fromTo(w, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.1 * k, ease: "power2.out" }, s)
        .fromTo(dots, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.03 * k, ease: "none" }, s + 0.03 * k)
        .to(dots, { autoAlpha: 0, duration: 0.03 * k, ease: "none" }, s + 0.11 * k)
        .fromTo(ask, { autoAlpha: 0, y: 5 }, { autoAlpha: 1, y: 0, duration: 0.08 * k, ease: "power2.out" }, s + 0.12 * k);
    });
    return tl;
  }
  function buildMotion(tl, at, k) {
    const from = () => {
      const a = offsetIn(el.slot, el.board);
      const b = offsetIn(el.next, el.board);
      return { x: b.x - a.x, y: b.y - a.y };
    };
    const push = () => el.slot.offsetHeight + (parseFloat(getComputedStyle(el.next).rowGap) || 8);
    const c = { moved: 0 };
    tl.fromTo(el.lift, { opacity: 0 }, { opacity: 1, duration: 0.07 * k, ease: "power2.out" }, at)
      .fromTo(el.moving, { scale: 1, rotation: 0 }, { scale: 1.04, rotation: -2.4, duration: 0.07 * k, ease: "power2.out" }, at)
      .fromTo(el.ghost, { opacity: 0 }, { opacity: 1, duration: 0.08 * k, ease: "none" }, at + 0.06 * k)
      .fromTo(el.moving, { x: () => from().x, y: () => from().y }, { x: 0, y: 0, duration: 0.3 * k, ease: "power2.inOut" }, at + 0.05 * k)
      .fromTo(el.follower, { y: push }, { y: 0, duration: 0.2 * k, ease: "power2.inOut" }, at + 0.14 * k)
      .fromTo(c, { moved: 0 }, { moved: 1, duration: 0.01 * k, ease: "none", onUpdate: reader(() => setCounts(c.moved > 0.5)) }, at + 0.2 * k)
      .to(el.ghost, { opacity: 0, duration: 0.05 * k, ease: "none" }, at + 0.33 * k)
      .to(el.moving, { scale: 1, rotation: 0, duration: 0.09 * k, ease: "power2.inOut" }, at + 0.33 * k)
      .to(el.lift, { opacity: 0, duration: 0.1 * k, ease: "power2.inOut" }, at + 0.33 * k);
    setCounts(false);
    return tl;
  }
  function launchMotion(tl, at, k) {
    const c = { v: WAIT[0] };
    setWaitlist(WAIT[0]);
    tl.fromTo(c, { v: WAIT[0] }, { v: WAIT[1], duration: 0.42 * k, ease: "power1.inOut", onUpdate: reader(() => setWaitlist(c.v)) }, at);
    return tl;
  }

  // ── desktop: the pinned, scrubbed story ──
  function pinMode() {
    el.screens.forEach((s) => area.appendChild(s));
    root.classList.add("is-pinned");
    readers = [];
    state.shown = null;
    el.gos.forEach((b) => (b.hidden = false));
    odo = odometer(el.odo);
    el.launch.classList.remove("is-live");
    state.pressed = false;
    state.armed = true;
    state.active = -1;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ paused: true, defaults: { ease: "power2.inOut" } });
      gsap.set([uis[1], uis[2], uis[3]], { autoAlpha: 0 });
      gsap.set(el.titles.slice(1), { autoAlpha: 0 });
      setInbox(3);

      // 1 · Capture: the note types itself, ↵, and it drops into the inbox under the night's earlier notes
      captureMotion(tl, 0.06, 1);
      landMotion(tl, 0.6, 1);

      // → 2 · Shape: that row opens into the brief
      const rowClip = () => {
        const r = offsetIn(el.newRow, el.screens[0]);
        const W = el.screens[1].offsetWidth;
        const H = el.screens[1].offsetHeight;
        return `inset(${r.y}px ${W - r.x - r.w}px ${H - r.y - r.h}px ${r.x}px round 10px)`;
      };
      tl.fromTo(uis[1], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.03, ease: "none" }, 0.98)
        .fromTo(uis[1], { clipPath: rowClip, backgroundColor: "#f6f7ff" }, { clipPath: "inset(0px 0px 0px 0px round 0px)", backgroundColor: "#ffffff", duration: 0.3, ease: "power3.inOut" }, 0.98)
        .fromTo(el.brief, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.22, ease: "power2.out" }, 1.05)
        .to(uis[0], { autoAlpha: 0, duration: 0.02, ease: "none" }, 1.3)
        .fromTo(el.pill, { y: () => el.items[0].offsetTop }, { y: () => el.items[1].offsetTop, duration: 0.2 }, 1.0)
        .fromTo(el.proj, { autoAlpha: 0, x: -8 }, { autoAlpha: 1, x: 0, duration: 0.14, ease: "power2.out" }, 1.1);
      swapTitle(tl, 0, 1, 1.0);
      shapeMotion(tl, 1.38, 1);

      // → 3 · Build (one screen leaves before the next arrives: no double exposure if the scroll rests between them)
      tl.to(uis[1], { autoAlpha: 0, x: -24, duration: 0.12, ease: "power2.in" }, 1.93).fromTo(
        uis[2],
        { autoAlpha: 0, x: 28 },
        { autoAlpha: 1, x: 0, duration: 0.22, ease: "power3.out" },
        2.04,
      );
      swapTitle(tl, 1, 2, 1.95);
      buildMotion(tl, 2.26, 1);

      // → 4 · Launch
      tl.to(uis[2], { autoAlpha: 0, y: -16, duration: 0.12, ease: "power2.in" }, 2.9)
        .fromTo(uis[3], { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.22, ease: "power3.out" }, 3.01)
        .to(el.pill, { y: () => el.items[2].offsetTop, duration: 0.2 }, 2.9);
      swapTitle(tl, 2, 3, 2.92);
      launchMotion(tl, 3.16, 1);
      tl.set({}, {}, 4);

      // everything around the tweens follows the timeline's time; after a jump (jumped = true) it lands on the frame
      // as it is: the readers catch up, the reels stand on the number, and a launch already made is not made again
      const sync = (jumped) => {
        const t = tl.time();
        let idx = 0;
        while (idx < 3 && t >= BOUNDS[idx + 1]) idx++;
        follow(idx, t);
        const nav = t < 0.99 ? 0 : t < 2.9 ? 1 : 2;
        el.items.forEach((it, i) => it.classList.toggle("is-on", i === nav));
        state.focusOn = idx === 2;
        if (t < BOUNDS[3]) state.armed = true; // the pixels fly once per arrival at Launch
        const live = t >= PRESS;
        if (jumped) {
          readers.forEach((r) => r());
          state.shown = Math.round(state.want);
          odo?.set(state.shown);
          if (live !== state.pressed) {
            state.pressed = live;
            state.armed = !live;
            gsap.killTweensOf(el.go);
            gsap.set(el.go, { scale: 1 });
            el.launch.classList.toggle("is-live", live);
          }
        }
        if (live !== state.pressed) press(live, el.burst);
      };
      tl.eventCallback("onUpdate", () => sync(false));

      state.st = ScrollTrigger.create({
        trigger: el.stage,
        start: "top top",
        end: () => `+=${Math.round(innerHeight * 3.2)}`,
        pin: true,
        pinSpacing: true,
        scrub: 0.9,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        animation: tl,
        // while pinned nothing in the stage moves up any further, so whatever has not faded in yet does so now
        // (on a short screen the call to action sits below the reveal line and would otherwise never appear)
        onToggle: (self) => self.isActive && stageReveals.forEach((r) => r.classList.add("is-in")),
        onRefresh: () => sync(true),
      });
      sync(true);
      ScrollTrigger.sort();
    }, root);

    return () => {
      ctx.revert();
      state.st = null;
      root.classList.remove("is-pinned");
      el.gos.forEach((b) => {
        b.hidden = true;
        b.removeAttribute("aria-current");
      });
      el.steps.forEach((s) => {
        s.classList.remove("is-active", "is-done");
        s.style.removeProperty("--p");
      });
      gsap.killTweensOf(el.go);
      gsap.set(el.go, { clearProps: "transform" });
      odo?.revert();
      odo = null;
      el.screens.forEach((s, i) => homes[i].appendChild(s));
    };
  }
  function swapTitle(tl, a, b, at) {
    tl.to(el.titles[a], { autoAlpha: 0, y: -6, duration: 0.08, ease: "power1.in" }, at).fromTo(
      el.titles[b],
      { autoAlpha: 0, y: 6 },
      { autoAlpha: 1, y: 0, duration: 0.1, ease: "power2.out" },
      at + 0.06,
    );
  }
  // the steps follow the window: the active one in ink, an iris hairline filling beside it
  function follow(idx, t) {
    if (idx !== state.active) {
      state.active = idx;
      el.steps.forEach((s, i) => {
        s.classList.toggle("is-active", i === idx);
        s.classList.toggle("is-done", i < idx);
      });
      el.gos.forEach((b, i) => (i === idx ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")));
    }
    el.steps.forEach((s, i) => s.style.setProperty("--p", clamp((t - BOUNDS[i]) / (BOUNDS[i + 1] - BOUNDS[i])).toFixed(4)));
  }
  // a step's button takes you to its stage (the window plays its way there)
  el.gos.forEach((b, i) =>
    b.addEventListener("click", () => {
      const st = state.st;
      if (!st) return;
      scrollTo(Math.round(st.start + (STOPS[i] / 4) * (st.end - st.start)), { duration: 1.6 });
    }),
  );

  // ── phones, reduced motion, short screens, no GSAP: the small window in each step (as the HTML has it) ──
  function stackMode() {
    root.classList.add("is-stacked");
    readers = [];
    let ctx = null;
    let dead = false;
    if (!calm && gsap) {
      state.shown = null;
      odo = odometer(el.odo);
      el.launch.classList.remove("is-live");
      state.pressed = false;
      state.armed = true;
      root.classList.add("is-lively"); // the note can land in the list here too
      ctx = gsap.context(() => {
        const plays = [
          landMotion(captureMotion(gsap.timeline({ paused: true }), 0.35, 5), 3.35, 4),
          shapeMotion(gsap.timeline({ paused: true }), 0.35, 5),
          buildMotion(gsap.timeline({ paused: true, onStart: () => (state.focusOn = true) }), 0.45, 4.2),
          launchMotion(gsap.timeline({ paused: true }), 0.3, 4).call(() => press(true, el.steps[3]), null, "+=0.35"),
        ];
        // each plays its moment once, when most of its window is in view
        // (Launch waits until its button is in view, so the press is seen)
        minis.forEach((m, i) =>
          once(i === 3 ? el.go : m, () => !dead && plays[i].invalidate().play(0), i === 3 ? "0px 0px -12% 0px" : "0px 0px -30% 0px"),
        );
      }, root);
    }
    return () => {
      dead = true;
      ctx?.revert();
      root.classList.remove("is-stacked", "is-lively");
      if (gsap) {
        gsap.killTweensOf(el.go);
        gsap.set(el.go, { clearProps: "transform" });
      }
      odo?.revert();
      odo = null;
    };
  }

  // everything back to the resting, complete state (what the page shows without scripts)
  function rest() {
    clearTimeout(typingTimer);
    el.pal.classList.remove("is-typing");
    el.typed.textContent = NOTE;
    state.typed = NOTE.length;
    el.launch.classList.add("is-live");
    state.pressed = true;
    el.cells.forEach((c, i) => c.classList.toggle("is-on", i < 5));
    setCounts(true);
    setInbox(4);
    el.items.forEach((it, i) => it.classList.toggle("is-on", i === 0));
    state.focusOn = false;
    state.remaining = FOCUS_START;
    drawFocus();
    $$(".pm-px", root).forEach((p) => p.remove());
  }

  const wide = matchMedia("(min-width: 900px) and (min-height: 620px)"); // the stage fits the screen (see the css)
  const pinnable = () => wide.matches && !calm && !!gsap && !!ScrollTrigger;
  let teardown = null;
  let mode = null;
  const apply = (first) => {
    const next = pinnable() ? "pin" : "stack";
    if (next === mode) return;
    teardown?.();
    rest();
    mode = next;
    teardown = next === "pin" ? pinMode() : stackMode();
    if (!first) ScrollTrigger?.refresh();
  };
  apply(true);
  wide.addEventListener?.("change", () => apply(false));
}

// A waitlist counter that rolls like an odometer: each digit on its own reel, carried by the one below it.
function odometer(node) {
  const text = node.textContent;
  node.textContent = "";
  node.classList.add("is-odo");
  const reel = () => {
    const col = document.createElement("span");
    col.className = "pm-odo__col";
    const r = document.createElement("span");
    r.className = "pm-odo__reel";
    r.innerHTML = "01234567890"
      .split("")
      .map((d) => `<span>${d}</span>`)
      .join("");
    col.appendChild(r);
    return { col, r };
  };
  const lead = document.createElement("span");
  lead.className = "pm-odo__lead";
  const reels = [reel(), reel(), reel(), reel()]; // ones, tens, hundreds, thousands
  const comma = document.createElement("span");
  comma.className = "pm-odo__comma";
  comma.textContent = ",";
  lead.append(reels[3].col, comma);
  node.append(lead, reels[2].col, reels[1].col, reels[0].col);
  node.style.setProperty("--lead-w", "0.52em"); // the thousands reel (0.3em) and its comma (0.22em)
  const set = (v) => {
    for (let k = 0; k < 4; k++) {
      const p = 10 ** k;
      let r = Math.floor(v / p) % 10;
      r += k === 0 ? v % 1 : clamp((v % p) - (p - 1));
      reels[k].r.style.transform = `translate3d(0, ${(-r * 1.12).toFixed(3)}em, 0)`;
    }
    node.style.setProperty("--lead", clamp((v - 992) / 8).toFixed(3));
  };
  set(1204);
  return {
    set,
    revert() {
      node.classList.remove("is-odo");
      node.style.removeProperty("--lead");
      node.style.removeProperty("--lead-w");
      node.textContent = text;
    },
  };
}

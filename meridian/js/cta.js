// All aboard: the station clock keeps the visitor's own time the way a railway clock does. The seconds hand sweeps
// the dial in 58.5 seconds and waits at the top; at the minute it is released and the minute hand jumps, with the
// small recoil of a real movement. The departures board counts down, on flaps, to the next quarter-hour train.
// Everything runs only while the section is on screen, and nothing runs every frame: the sweep is a Web Animation,
// the spring runs from the minute until it settles, the board is set on the second. Under reduced motion the hands
// simply show the time, set on the minute.
import { $, calm, loop, onScreen, once } from "./core.js";
import { Flap } from "./flap.js";

const SWEEP = 58.5; // seconds for the seconds hand to go round

export default function init(root) {
  clock(root);
  board(root);
}

function clock(root) {
  const svg = $("[data-clock]", root);
  if (!svg) return;
  // the hands are layered over the dial (90-cta.html), so they are found in the section, not in its drawing
  const hand = (k) => ({ els: [$(`[data-hand="${k}"]`, root), $(`[data-hand-shadow="${k}"]`, root)].filter(Boolean), a: NaN });
  const H = hand("hour");
  const M = hand("minute");
  const S = hand("second");
  // the hour and minute hands turn by their CSS transform about the dial's centre (90-cta.css), and only when their
  // angle has moved: no attribute is written, and a hand at rest costs nothing
  const turn = (h, a) => {
    if (Math.abs(a - h.a) < 0.01) return;
    h.a = a;
    const t = `rotate(${a.toFixed(3)}deg)`;
    for (const el of h.els) el.style.transform = t;
  };
  const caption = $("[data-cta-now]", root);

  // the minute and hour hands sit on a stiff spring: they jump, overshoot a hair and settle
  const spring = { m: null, mv: 0, h: null, hv: 0 };
  const near = (from, to) => from + ((((to - from) % 360) + 540) % 360) - 180; // the same angle, the short way round
  let lastMinute = -1;

  /** Set the hour and minute hands (on their spring, dt in s); true once they have settled. */
  const frame = (dt) => {
    const now = new Date();
    const m = now.getMinutes();
    const h = now.getHours();
    const mt = m * 6;
    const ht = ((h % 12) + m / 60) * 30;
    if (spring.m === null || calm) {
      spring.m = mt;
      spring.h = ht;
    }
    const tm = near(spring.m, mt);
    const th = near(spring.h, ht);
    if (!calm) {
      const k = 900;
      const c = 26;
      const step = Math.min(dt, 1 / 30);
      spring.mv += ((tm - spring.m) * k - spring.mv * c) * step;
      spring.m += spring.mv * step;
      spring.hv += ((th - spring.h) * k - spring.hv * c) * step;
      spring.h += spring.hv * step;
    }
    turn(M, spring.m);
    turn(H, spring.h);
    if (m !== lastMinute) {
      lastMinute = m;
      if (caption) caption.textContent = `Railway time · ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    }
    return Math.abs(tm - spring.m) < 0.01 && Math.abs(th - spring.h) < 0.01 && Math.abs(spring.mv) + Math.abs(spring.hv) < 0.05;
  };
  frame(0);

  // everything else happens on the minute, while the clock is on screen
  let id = 0;
  const everyMinute = (fn) =>
    onScreen(svg, (vis) => {
      clearTimeout(id);
      if (!vis) return void fn(false);
      const next = () => {
        fn(true);
        id = setTimeout(next, 60000 - (Date.now() % 60000) + 20);
      };
      next();
    }, "80px 0px");

  if (calm) {
    // at rest there is no sweep to show: the seconds hand is put away, and the others are set on the minute
    S.els.forEach((el) => (el.style.display = "none"));
    everyMinute((vis) => vis && frame(0));
    return;
  }

  // the seconds hand: a minute-long Web Animation (a sweep of SWEEP seconds, then a wait at the top for the minute
  // to be given), put in step with the clock. The hand and its shadow are layers of their own, turned whole, so the
  // browser runs it on the compositor: no frame loop, and the clock is never laid out again as it turns
  const sweep = S.els.map((el) =>
    el.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)", offset: SWEEP / 60 }, { transform: "rotate(360deg)" }], {
      duration: 60000,
      iterations: Infinity,
    }),
  );
  const inStep = () => {
    const now = new Date();
    const at = now.getSeconds() * 1000 + now.getMilliseconds();
    for (const a of sweep) {
      a.currentTime = at;
      a.play();
    }
  };
  // the hour and minute hands run on their spring only while it moves: from the minute until they have settled
  let stop = null;
  const settle = (t, dt) => {
    if (frame(dt) && stop) {
      stop();
      stop = null;
    }
  };
  everyMinute((vis) => {
    if (!vis) {
      sweep.forEach((a) => a.pause());
      stop?.();
      stop = null;
      return;
    }
    inStep();
    if (!stop) stop = loop(settle);
  });
}

function board(root) {
  const atEl = $("[data-cta-at]", root);
  const inEl = $("[data-cta-in]", root);
  if (!atEl || !inEl) return;
  // the markup carries the rest pose for a page without scripts; with one, the board starts blank and falls into the time
  atEl.textContent = inEl.textContent = "--:--";
  const at = new Flap(atEl, { length: 5 });
  const left = new Flap(inEl, { length: 5 });
  let lastAt = "";
  let lastIn = "";
  let first = true;
  const pad = (n) => String(n).padStart(2, "0");
  const tick = () => {
    const now = new Date();
    const into = (now.getMinutes() % 15) * 60 + now.getSeconds();
    const rem = 900 - into; // 1…900 seconds to the next quarter hour
    const dep = new Date(now.getTime() + rem * 1000);
    const atText = `${pad(dep.getHours())}:${pad(dep.getMinutes())}`;
    const inText = `${pad(Math.floor(rem / 60))}:${pad(rem % 60)}`;
    if (atText !== lastAt) {
      lastAt = atText;
      at.set(atText, first ? { stagger: 0.05, speed: 0.06 } : { stagger: 0.06, speed: 0.07 });
    }
    if (inText !== lastIn) {
      // the first time, every card falls; after that only the ones that change, quickly
      left.set(inText, first ? { delay: 0.25, stagger: 0.05, speed: 0.06 } : { stagger: 0.015, speed: 0.05, maxSteps: 3 });
      lastIn = inText;
      inEl.classList.toggle("is-due", rem <= 60);
    }
    first = false;
  };
  // the board changes once a second: it is set on the second while it is on screen (a timer, not a frame loop)
  let id = 0;
  const next = () => {
    tick();
    id = setTimeout(next, 1000 - (Date.now() % 1000) + 20);
  };
  const run = (vis) => {
    clearTimeout(id);
    if (vis) next();
  };
  if (calm) {
    // no motion, but the board still tells the truth
    tick();
    onScreen(inEl, run);
    return;
  }
  // wait until the board is well in view the first time, so the flaps are seen falling
  once(inEl, () => onScreen(inEl, run, "0px"), "0px 0px -8% 0px");
}

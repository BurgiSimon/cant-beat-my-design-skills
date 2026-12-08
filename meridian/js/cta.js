// All aboard: the station clock keeps the visitor's own time the way a railway clock does. The seconds hand sweeps
// the dial in 58.5 seconds and waits at the top; at the minute it is released and the minute hand jumps, with the
// small recoil of a real movement. The departures board counts down, on flaps, to the next quarter-hour train.
// Everything runs only while the section is on screen; under reduced motion the hands simply show the time.
import { $, calm, loopWhileVisible, once } from "./core.js";
import { Flap } from "./flap.js";

const CX = 240;
const CY = 276;
const SWEEP = 58.5; // seconds for the seconds hand to go round

export default function init(root) {
  clock(root);
  board(root);
}

function clock(root) {
  const svg = $("[data-clock]", root);
  if (!svg) return;
  const hand = (k) => ({ g: $(`[data-hand="${k}"]`, svg), shadow: $(`[data-hand-shadow="${k}"]`, svg) });
  const H = hand("hour");
  const M = hand("minute");
  const S = hand("second");
  const turn = (h, a) => {
    const t = `rotate(${a.toFixed(3)} ${CX} ${CY})`;
    h.g?.setAttribute("transform", t);
    h.shadow?.setAttribute("transform", t);
  };
  const caption = $("[data-cta-now]", root);

  // the minute and hour hands sit on a stiff spring: they jump, overshoot a hair and settle
  const spring = { m: null, mv: 0, h: null, hv: 0 };
  const near = (from, to) => from + ((((to - from) % 360) + 540) % 360) - 180; // the same angle, the short way round
  let lastMinute = -1;

  const frame = (t, dt) => {
    const now = new Date();
    const s = now.getSeconds() + now.getMilliseconds() / 1000;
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
    // the seconds hand: a sweep, then a wait at the top for the minute to be given
    turn(S, calm ? 0 : Math.min(s / SWEEP, 1) * 360);
    if (m !== lastMinute) {
      lastMinute = m;
      if (caption) caption.textContent = `Railway time · ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    }
  };
  // at rest there is no sweep to show: the seconds hand is put away
  if (calm) [S.g, S.shadow].forEach((el) => el && (el.style.display = "none"));
  frame(0, 0);
  loopWhileVisible(svg, frame, "80px 0px");
}

function board(root) {
  const atEl = $("[data-cta-at]", root);
  const inEl = $("[data-cta-in]", root);
  if (!atEl || !inEl) return;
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
  if (calm) {
    tick();
    // no motion, but the board still tells the truth: re-set it every few seconds while on screen
    let last = 0;
    loopWhileVisible(inEl, (t) => {
      if (t - last > 1) {
        last = t;
        tick();
      }
    });
    return;
  }
  // wait until the board is well in view the first time, so the flaps are seen falling
  let shown = false;
  once(inEl, () => (shown = true), "0px 0px -8% 0px");
  loopWhileVisible(inEl, () => shown && tick(), "0px");
}

// The church bell, synthesised: a few sine partials in a bell's proportions (the hum an octave below, the minor third,
// the fifth, the nominal an octave above, a few higher ones), each struck at once and dying away at its own pace, a
// little detuned so they beat. It plays only when the visitor rings the bell, which is the visitor's own asking for
// sound; once it has played, a mute button shows in the bar, and the choice is kept (localStorage "chestene-sound").

const KEY = "chestene-sound";
const PARTIALS = [
  // ratio to the strike note, loudness, seconds to die away
  [0.5, 0.42, 4.2],
  [1, 0.32, 3.0],
  [1.19, 0.26, 2.4],
  [1.5, 0.12, 1.8],
  [2, 0.3, 1.6],
  [2.52, 0.1, 1.1],
  [3, 0.08, 0.9],
  [4.08, 0.05, 0.6],
];
const NOTE = 311; // the strike note, about E flat

let ctx = null;
let master = null;
let muted = (() => {
  try {
    return localStorage.getItem(KEY) === "off";
  } catch {
    return false;
  }
})();
const listeners = new Set();

export const isMuted = () => muted;
export const onChange = (fn) => listeners.add(fn);

export function setMuted(m) {
  muted = m;
  try {
    localStorage.setItem(KEY, m ? "off" : "on");
  } catch {
    /* private mode: the choice lasts as long as the page */
  }
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.16, ctx.currentTime, 0.05);
  listeners.forEach((fn) => fn(m));
}

/** Ring the bell `strikes` times, `gap` seconds apart. Returns whether it sounded (it does not when muted). */
export function ring(strikes = 3, gap = 1.25) {
  listeners.forEach((fn) => fn(muted, true));
  if (muted) return false;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  try {
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.16;
      const soft = ctx.createBiquadFilter();
      soft.type = "lowpass";
      soft.frequency.value = 3200;
      master.connect(soft).connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    const now = ctx.currentTime + 0.03;
    for (let s = 0; s < strikes; s++) {
      const t = now + s * gap;
      PARTIALS.forEach(([ratio, amp, decay], k) => {
        const o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.value = NOTE * ratio + (k % 2 ? 0.6 : -0.4);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(amp * (s === strikes - 1 ? 1 : 0.9), t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + decay * 1.7);
        o.connect(g).connect(master);
        o.start(t);
        o.stop(t + decay * 1.8);
      });
    }
    return true;
  } catch {
    return false;
  }
}

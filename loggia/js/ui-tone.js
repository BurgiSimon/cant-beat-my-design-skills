// Room tone: what a room sounds like when nobody is talking. One small WebAudio graph for the whole visit (a loop of
// brown noise through a high- and a low-pass filter, its level breathing on a slow LFO, and one low sine), retuned
// per room with a slow crossfade: the hill's breeze at the entrance, the river in Noon, a hum in a helmet in Above,
// paper in Winter Print, a low drone in the dark of The Reach, the lab's lights in Conservation (100 Hz: the mains
// hum of a ballast, twice the 50 Hz it runs on). Very quiet, about −40 dBFS.
// Off until the visitor turns it on (a press: browsers only let sound start from one); the choice is kept (core.sound),
// and a page that remembers "on" waits for the first press anywhere before it starts.
import { $$, html, on, sound } from "./core.js";

// hp/lp: the noise's band (Hz); noise: its level; lfo: the breathing (Hz) and how deep; hz/sine: the low tone.
// Levels are set by ear and by meter so that every room sits between about −39 and −46 dBFS RMS (brown noise has little
// energy up where paper lives, so the paper rooms ask for more of it).
const ROOMS = {
  entrance: { hp: 60, lp: 620, noise: 1, lfo: 0.09, depth: 0.55, hz: 0, sine: 0 }, // the breeze over the hill
  hang: { hp: 40, lp: 420, noise: 0.4, lfo: 0.05, depth: 0.15, hz: 100, sine: 0.5 }, // a quiet room, its lights
  noon: { hp: 700, lp: 2600, noise: 1.75, lfo: 0.37, depth: 0.22, hz: 0, sine: 0 }, // the river
  above: { hp: 80, lp: 360, noise: 0.45, lfo: 0.22, depth: 0.3, hz: 98, sine: 0.9 }, // a hum in a helmet, and breath
  print: { hp: 2400, lp: 6200, noise: 2.1, lfo: 0.55, depth: 0.7, hz: 0, sine: 0 }, // paper, handled
  reach: { hp: 20, lp: 150, noise: 0.7, lfo: 0.04, depth: 0.25, hz: 55, sine: 1 }, // a low drone in the dark
  behind: { hp: 200, lp: 1200, noise: 0.36, lfo: 0, depth: 0, hz: 100, sine: 0.65 }, // the lab's lights
  take: { hp: 2000, lp: 5000, noise: 1.7, lfo: 0.42, depth: 0.6, hz: 0, sine: 0 }, // the print room: paper again
  edition: { hp: 40, lp: 260, noise: 0.55, lfo: 0.06, depth: 0.2, hz: 65, sine: 0.5 }, // oak, and the dark
  visit: { hp: 60, lp: 520, noise: 0.85, lfo: 0.07, depth: 0.5, hz: 0, sine: 0 }, // the night air at the door
};
const NOISE = 0.04; // the noise's gain at level 1 (the buffer's RMS is 0.25: ≈ −40 dBFS)
const SINE = 0.014; // the sine's peak at level 1 (RMS ≈ 0.01: −40 dBFS)
const GLIDE = 0.9; // s: the time constant of a room's crossfade (about 3 s to arrive)

let ctx = null;
let nodes = null;

export function roomTone() {
  const switches = $$("[data-sound]");
  const show = () => switches.forEach((b) => b.setAttribute("aria-checked", String(sound.on)));
  show();
  for (const b of switches) b.addEventListener("click", () => sound.set(!sound.on));
  on("sound", (v) => {
    show();
    if (v) start();
    else stop();
  });
  on("room", (id) => nodes && tune(id));
  // remembered as on: the first press anywhere starts it (a press is what a browser needs)
  if (sound.on) {
    const first = () => {
      removeEventListener("pointerdown", first, true);
      removeEventListener("keydown", first, true);
      if (sound.on) start();
    };
    addEventListener("pointerdown", first, true);
    addEventListener("keydown", first, true);
  }
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else if (sound.on) ctx.resume();
  });
}

function build() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  // eight seconds of brown noise, looped (long enough that no one hears the seam), normalised to RMS 0.25
  const len = ctx.sampleRate * 8;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  let sum = 0;
  for (let i = 0; i < len; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last;
    sum += last * last;
  }
  const k = 0.25 / Math.sqrt(sum / len);
  // fade the loop's ends into each other so the seam has no click
  const fade = Math.floor(ctx.sampleRate * 0.05);
  for (let i = 0; i < len; i++) data[i] *= k;
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    data[i] = data[i] * t + data[len - fade + i] * (1 - t);
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  src.loopEnd = (len - fade) / ctx.sampleRate;
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.Q.value = 0.5;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.Q.value = 0.5;
  const noise = ctx.createGain();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.value = 0.1;
  lfo.connect(lfoGain).connect(noise.gain);
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.value = 100;
  const tone = ctx.createGain();
  tone.gain.value = 0;
  const master = ctx.createGain();
  master.gain.value = 0;
  src.connect(hp).connect(lp).connect(noise).connect(master);
  osc.connect(tone).connect(master);
  master.connect(ctx.destination);
  src.start();
  lfo.start();
  osc.start();
  nodes = { hp, lp, noise, lfo, lfoGain, osc, tone, master };
  return true;
}

// retune the one graph for a room: everything glides there together
function tune(id, glide = GLIDE) {
  const P = ROOMS[id] ?? ROOMS.entrance;
  const t = ctx.currentTime;
  const n = nodes;
  n.hp.frequency.setTargetAtTime(P.hp, t, glide);
  n.lp.frequency.setTargetAtTime(P.lp, t, glide);
  n.noise.gain.setTargetAtTime(P.noise * NOISE, t, glide);
  n.lfoGain.gain.setTargetAtTime(P.noise * NOISE * P.depth, t, glide);
  if (P.lfo) n.lfo.frequency.setTargetAtTime(P.lfo, t, glide);
  if (P.hz) n.osc.frequency.setTargetAtTime(P.hz, t, glide * 1.5);
  n.tone.gain.setTargetAtTime(P.sine * SINE, t, glide);
}

function start() {
  if (!ctx && !build()) return;
  ctx.resume();
  tune(html.dataset.room || "entrance", 0.01);
  nodes.master.gain.cancelScheduledValues(ctx.currentTime);
  nodes.master.gain.setTargetAtTime(1, ctx.currentTime, 0.6);
}

function stop() {
  if (!ctx) return;
  nodes.master.gain.cancelScheduledValues(ctx.currentTime);
  nodes.master.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
  setTimeout(() => !sound.on && ctx.suspend(), 900);
}

// Room III — the sounds of the press, only while the visitor has room tone on (core.sound): the hiss of the baren on
// the back of the sheet, following how fast it moves, the tock of a block dropped into its kentō, and the seal. Very
// quiet (about −40 dBFS, like the room tone), made from one noise buffer; nothing is loaded.
import { sound, on } from "./core.js";

let ac = null;
let hiss = null; // the baren: band-passed noise, its gain following the rubbing
let noiseBuf = null;

function ctx() {
  if (ac || !sound.on) return ac;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    ac = new AC();
  } catch {
    return null;
  }
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const bp = ac.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 2400;
  bp.Q.value = 0.6;
  const hp = ac.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 700;
  const g = ac.createGain();
  g.gain.value = 0;
  src.connect(bp).connect(hp).connect(g).connect(ac.destination);
  src.start();
  hiss = { g, bp };
  return ac;
}

on("sound", (v) => {
  if (!v && hiss) hiss.g.gain.setTargetAtTime(0, ac.currentTime, 0.05);
});

/** The baren moving at `speed` (0..1): call it every frame while rubbing (0 when it stops). */
export function rub(speed) {
  if (!sound.on && !hiss) return;
  if (!ctx() || !hiss) return;
  if (ac.state === "suspended") ac.resume();
  const level = sound.on ? Math.min(1, speed) * 0.012 : 0;
  hiss.g.gain.setTargetAtTime(level, ac.currentTime, 0.04);
  hiss.bp.frequency.setTargetAtTime(1900 + speed * 1400, ac.currentTime, 0.08);
}

/** A short knock: a block into its kentō (light), the seal (heavier). */
export function knock(heavy = false) {
  if (!sound.on || !ctx()) return;
  const t = ac.currentTime;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(heavy ? 150 : 420, t);
  o.frequency.exponentialRampToValueAtTime(heavy ? 70 : 260, t + 0.09);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(heavy ? 0.03 : 0.012, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.22 : 0.1));
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + 0.25);
  // and the dry tick of wood (or paper under the seal)
  const n = ac.createBufferSource();
  n.buffer = noiseBuf;
  const f = ac.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = heavy ? 900 : 3200;
  const ng = ac.createGain();
  ng.gain.setValueAtTime(heavy ? 0.02 : 0.008, t);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  n.connect(f).connect(ng).connect(ac.destination);
  n.start(t, Math.random());
  n.stop(t + 0.06);
}

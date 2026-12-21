// The light of any minute. A few hand-set hours, by how high the sun stands (morning and evening have their own skies),
// and everything between them mixed. The sun's and the sky's light are linear; the sky's own colours are what you see.

import { lerp, clamp } from "./noise.js";

const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
//   sun °   the sun's light        the sky's light        haze       sky looking away from the sun (top … horizon)     and towards it
const KEYS = [
  [-18, [0, 0, 0], [0.021, 0.03, 0.074], "#1c2748", ["#0b1230", "#121b40", "#1a2650", "#24325e"], ["#0b1230", "#121b40", "#1a2650", "#24325e"]],
  [-11, [0, 0, 0], [0.026, 0.037, 0.09], "#26335c", ["#101a40", "#1a2856", "#2a3a6e", "#3c4c82"], ["#111a42", "#202b5c", "#46447a", "#7a5c80"]],
  [-6, [0, 0, 0], [0.047, 0.063, 0.135], "#48557f", ["#1b2a5a", "#2f4279", "#5a6a9e", "#8a8bb2"], ["#1d2a5c", "#3f4681", "#8a6590", "#d98a7c"]],
  [-3, [0.5, 0.1, 0.07], [0.072, 0.092, 0.18], "#6e769f", ["#24386e", "#435a92", "#8288b4", "#c49fb0"], ["#263a70", "#5a5c94", "#b4788e", "#f09a6c"]],
  [-0.5, [1.2, 0.3, 0.12], [0.098, 0.125, 0.225], "#8d8fb2", ["#2c4882", "#5272aa", "#a09bc0", "#e6aeb0"], ["#2f4a86", "#6f74aa", "#cc8c92", "#f8b06c"]],
  [3, [1.36, 0.54, 0.17], [0.125, 0.16, 0.275], "#a3a7c2", ["#305493", "#5f8abf", "#aab6d0", "#e8c4b4"], ["#33569a", "#7f94c0", "#dcae9c", "#fbcb82"]],
  [9, [1.26, 0.8, 0.44], [0.16, 0.205, 0.32], "#a9bcd6", ["#2f62a8", "#5b98d0", "#a3c6e2", "#d8dfe0"], ["#3565aa", "#76a2d0", "#c2cfd8", "#f3dfb4"]],
  [20, [1.1, 0.9, 0.66], [0.19, 0.25, 0.37], "#a9c6e2", ["#2866b4", "#4f97d8", "#9accea", "#d3e8f0"], ["#2d69b4", "#5c9ed8", "#a8d0ea", "#e4ecea"]],
  [45, [1.0, 0.92, 0.78], [0.215, 0.285, 0.41], "#aecbe6", ["#2262b6", "#4793da", "#93caec", "#cfe7f2"], ["#2262b6", "#4793da", "#93caec", "#d8eaf0"]],
];
const KEY = KEYS.map(([el, sun, amb, haze, away, to]) => ({ el, sun, amb, haze: hex(haze), away: away.map(hex), to: to.map(hex) }));
const mix = (a, b, t) => a.map((v, i) => (Array.isArray(v) ? mix(v, b[i], t) : lerp(v, b[i], t)));

/** The light when the sun stands at { az, el }, seen looking to `view` degrees; snow: all is white below. */
export const lightAt = (sun, { view = 236, snow = false } = {}) => {
  let i = 0;
  while (i < KEY.length - 2 && sun.el > KEY[i + 1].el) i++;
  const a = KEY[i], b = KEY[i + 1], t = clamp((sun.el - a.el) / (b.el - a.el));
  const to = clamp((Math.cos(((sun.az - view) * Math.PI) / 180) + 0.35) / 1.2);
  const sky = mix(mix(a.away, b.away, t), mix(a.to, b.to, t), to);
  const L = { sun: mix(a.sun, b.sun, t), amb: mix(a.amb, b.amb, t), haze: mix(a.haze, b.haze, t), sky, to, el: sun.el, az: sun.az, moon: 0 };
  if (snow) L.amb = L.amb.map((v, k) => v * [1.2, 1.28, 1.34][k]); // the snow throws the sky's light back
  // in the evening the last light is redder than the first
  if (sun.az > 180 && sun.el < 6) L.sun = L.sun.map((v, k) => v * [1, 0.88, 1.05][k]);
  // by night the moon stands in for the sun, high in the south-east, behind the drone's left shoulder
  const night = clamp((-6 - sun.el) / 6);
  if (night > 0) {
    L.moon = night;
    L.sun = [0.05 * night, 0.071 * night, 0.142 * night];
    L.az = 128;
    L.el = 38;
  }
  L.night = clamp((2 - sun.el) / 8);
  return L;
};

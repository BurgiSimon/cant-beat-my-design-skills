// The rack railway's day, after the pattern of the real timetable: a train up every 24 minutes, 33 minutes to the top,
// 44 back down; and where each train is at any minute.

import { STOPS } from "./scene/lines.js";

const every = (a, b, step) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step);

/** Departures from Zermatt and from the Gornergrat, in minutes after midnight. */
export const UP = [420, 456, ...every(480, 1104, 24), 1170, 1230];
export const DOWN = [464, ...every(499, 1171, 24), 1213];

/**
 * Where a train is `t` minutes after it left, in whatever is given for each stop (its altitude, or metres of track);
 * null when it is not on the line. It stands a little at every halt.
 */
export const along = (t, up, vals) => {
  const n = STOPS.length, k = up ? "up" : "down", at = (i) => (up ? i : n - 1 - i);
  if (t < 0 || t > STOPS[at(n - 1)][k]) return null;
  for (let i = 1; i < n; i++) {
    const a = at(i - 1), b = at(i), ta = STOPS[a][k] + (i > 1 ? 0.7 : 0), tb = STOPS[b][k];
    if (t <= tb) return vals[a] + (vals[b] - vals[a]) * Math.min(1, Math.max(0, (t - ta) / (tb - ta)));
  }
  return vals[at(n - 1)];
};
const HEIGHTS = STOPS.map((s) => s.z);

/** The trains on the line at `min`: { up, dep, at }, at being the altitude unless other values are given for the stops. */
export const trainsAt = (min, vals = HEIGHTS) => {
  const out = [];
  for (const [list, up] of [[UP, true], [DOWN, false]])
    for (const dep of list) {
      const v = along(min - dep, up, vals);
      if (v !== null) out.push({ up, dep, at: v });
    }
  return out;
};

export { STOPS };

/** The gondola's hours, first and last cabin. */
export const LIFT = { from: 510, to: 1010 };

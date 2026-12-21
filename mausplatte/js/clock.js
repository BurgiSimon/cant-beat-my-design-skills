// The time on the mountain. It runs a minute every second, it can be held, set, or run fast to another hour.

import { SEASONS, seasonOf, sunTimes, DAYS } from "./scene/sun.js";

const DAY = 1440, wrap = (m) => ((m % DAY) + DAY) % DAY;

/** When the picture opens by day (the light is halfway down the Matterhorn) and by night (the village is lit). */
export const OPEN = {
  spring: { light: 388, dark: 1310 },
  summer: { light: 372, dark: 1354 },
  autumn: { light: 478, dark: 1212 },
  winter: { light: 503, dark: 1120 },
};

export class Clock extends EventTarget {
  constructor({ season, min, running = true }) {
    super();
    this.season = season;
    this.min = min;
    this.running = running;
    this.lapse = null;
  }

  /** Moves on by dt seconds. */
  tick(dt) {
    const was = this.min;
    if (this.lapse) {
      const l = this.lapse;
      l.t = Math.min(1, l.t + dt / l.dur);
      const k = l.t * l.t * (3 - 2 * l.t);
      this.min = wrap(l.from + l.way * k);
      if (l.t >= 1) {
        this.lapse = null;
        this.dispatchEvent(new Event("arrive"));
      }
    } else if (this.running) this.min = wrap(this.min + dt);
    if (this.min !== was) this.dispatchEvent(new Event("tick"));
  }

  set(min) {
    this.lapse = null;
    this.min = wrap(min);
    this.dispatchEvent(new Event("tick"));
  }

  /** Runs forward to another hour in `dur` seconds. */
  runTo(min, dur = 4) {
    if (dur <= 0) return this.set(min);
    this.lapse = { from: this.min, way: wrap(min - this.min), t: 0, dur };
  }

  hold(on = !this.running) {
    this.running = on;
    this.dispatchEvent(new Event("hold"));
  }
}

export const hhmm = (m) => {
  const v = Math.floor(wrap(m));
  return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
};

/** The season and hour to open with: from the address (?season=winter&at=08:20), else from the visitor's date. */
export const opening = (theme) => {
  const q = new URLSearchParams(location.search), s = q.get("season"), at = /^(\d{1,2}):?(\d{2})$/.exec(q.get("at") || "");
  const season = SEASONS.includes(s) ? s : seasonOf(new Date().getMonth());
  return { season, min: at ? wrap(+at[1] * 60 + +at[2]) : OPEN[season][theme] };
};

export { sunTimes, DAYS, SEASONS };

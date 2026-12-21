// The gondola's control, as a real one behaves: it watches the wind by itself, warns, slows down, clears the rope and
// stops. The emergency stop cuts in at once. Neither letting go of its button nor the end of a storm starts anything:
// that takes a hand of its own.

import { LIFT } from "../timetable.js";

export const WARN = 40, ALARM = 60; // km/h

export class Plant extends EventTarget {
  constructor() {
    super();
    this.wind = 14; // what the gauge reads
    this.set = null; // what the visitor asked for
    this.v = 6; // metres a second on the rope
    this.state = "run";
    this.pressed = false;
    this.latched = false; // stopped by the button until somebody starts it again
    this.blown = false; // stopped by the wind, the rope empty, until somebody starts it again
    this.calm = true; // the wind lets it be started
    this.clear = 0; // seconds since the line began to empty
  }

  /** The wind of the hour when nobody has touched the control: light at night, up in the afternoon. */
  static breeze(min, t) {
    const h = min / 60;
    return 9 + 11 * Math.exp(-(((h - 15) / 3.6) ** 2)) + 3 * Math.sin(t * 0.21) + 2 * Math.sin(t * 0.67 + 1);
  }

  tick(dt, t, min) {
    const aim = this.set === null ? Plant.breeze(min, t) : this.set + (this.set > 4 ? Math.sin(t * 1.3) * (1 + this.set * 0.03) : 0);
    this.wind += (aim - this.wind) * Math.min(1, dt * 1.6);
    const open = min >= LIFT.from && min < LIFT.to, calm = this.wind <= ALARM - (this.calm ? 6 : 12), turned = calm !== this.calm;
    this.calm = calm;
    if (!open) this.blown = false; // it opens in the morning by hand anyway
    let s;
    if (this.pressed) s = "estop";
    else if (this.latched) s = "held";
    else if (!open) s = "closed";
    else if (this.blown) s = "windstop";
    else if (this.wind >= ALARM || (this.state === "alarm" && !calm)) s = this.clear > 7 ? "windstop" : "alarm";
    else if (this.wind >= WARN || (this.state === "warn" && this.wind > WARN - 5)) s = "warn";
    else s = "run";
    if (s === "windstop") this.blown = true;
    this.clear = s === "alarm" || s === "windstop" ? this.clear + dt : 0;
    const v = { run: 6, warn: 4, alarm: 2, windstop: 0, estop: 0, held: 0, closed: 0 }[s];
    this.v += (v - this.v) * Math.min(1, dt * (s === "estop" ? 5 : 0.9));
    if (Math.abs(this.v - v) < 0.02) this.v = v;
    // told again when the wind has dropped under a stopped gondola: now somebody can start it
    if (s !== this.state || (s === "windstop" && turned)) {
      const was = this.state;
      this.state = s;
      this.dispatchEvent(new CustomEvent("state", { detail: { was, now: s } }));
    }
  }

  press() {
    this.pressed = this.latched = true;
  }
  release() {
    this.pressed = false;
  }
  /** The empty rope stays where it is while the wind is still up. */
  start() {
    if (this.pressed) return;
    this.latched = false;
    if (this.calm) this.blown = false;
  }

  /** Whether somebody has to go and look. */
  get needsHand() {
    return this.state === "estop" || this.state === "held" || this.state === "alarm" || this.state === "windstop";
  }
}

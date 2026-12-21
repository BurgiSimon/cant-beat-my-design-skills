// The desk under the picture: the clock, the day as a graphic timetable to drag through, the wind, the gondola's state
// and its emergency stop. It only shows and asks; the clock and the plant decide.

import { hhmm, sunTimes } from "./clock.js";
import { UP, DOWN, along, trainsAt, STOPS } from "./timetable.js";
import { nowText, liftText, STOP, STARTS } from "./words.js";
import { L } from "./lang.js";

const $ = (s, r = document) => r.querySelector(s);
const Z0 = STOPS[0].z, Z1 = STOPS[STOPS.length - 1].z;

export function mountDesk(app) {
  const { clock, plant } = app, desk = $("[data-desk]");
  const time = $("[data-time]", desk), now = $("[data-now]", desk), scrub = $("[data-scrub]", desk);
  const strip = $("[data-strip]", desk), ctx = strip.getContext("2d");
  const wind = $("[data-wind]", desk), out = $("[data-wind-out]", desk), lift = $("[data-lift]", desk), said = $("[data-lift-text]", desk);
  const stop = $("[data-estop]", desk), stopText = $("span", stop);
  const put = (el, t) => el.textContent !== t && (el.textContent = t);

  // ── the strip: two CSS pixels to one of its own, on a phone one
  let W = 0, H = 0, back = null;
  const size = () => {
    const r = strip.getBoundingClientRect(), k = r.width < 480 ? 1 : 2;
    W = strip.width = Math.max(1, Math.round(r.width / k));
    H = strip.height = Math.max(1, Math.round(r.height / k));
    back = null;
  };
  const xOf = (m) => (m / 1440) * W, yOf = (z) => H - 3 - ((z - Z0) / (Z1 - Z0)) * (H - 7);
  const colours = () => {
    const c = getComputedStyle(desk), v = (n) => c.getPropertyValue(n).trim();
    return { ink: v("--ink"), soft: v("--soft"), line: v("--line"), well: v("--well"), page: v("--page"), hand: v("--hand") };
  };
  const paint = () => {
    const c = colours(), cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const g = cv.getContext("2d"), dark = app.theme === "dark";
    const { rise, set } = sunTimes(clock.season);
    // the night is dark, the day is light, and between them the dither
    g.fillStyle = dark ? "#3c4860" : "#f6f8f9";
    g.fillRect(0, 0, W, H);
    g.fillStyle = dark ? "#0c0f16" : "#aeb7be";
    const depth = (m) => Math.max(0, Math.min(1, (m < 720 ? rise + 15 - m : m - set + 15) / 60));
    const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let x = 0; x < W; x++) {
      const d = depth((x / W) * 1440);
      for (let y = 0; y < H; y++) if (d * 16 > bayer[(y & 3) * 4 + (x & 3)]) g.fillRect(x, y, 1, 1);
    }
    // hours, and the heights of the stations
    g.fillStyle = dark ? "#5f6d87" : "#8d979f";
    for (let h = 1; h < 24; h++) g.fillRect(Math.round(xOf(h * 60)), h % 6 ? H - 3 : 0, 1, h % 6 ? 3 : H);
    g.fillStyle = c.ink;
    for (const [list, up] of [[UP, true], [DOWN, false]])
      for (const dep of list) {
        const dur = STOPS[up ? STOPS.length - 1 : 0][up ? "up" : "down"], a = xOf(dep), b = xOf(dep + dur), n = Math.ceil(Math.max(b - a, H)) * 2;
        for (let i = 0; i <= n; i++) {
          const m = (i / n) * dur, z = along(m, up, STOPS.map((s) => s.z));
          if (z !== null) g.fillRect(Math.round(xOf(dep + m)), Math.round(yOf(z)), 1, 1);
        }
      }
    back = { cv, c };
  };
  let was = "";
  const draw = () => {
    const x = Math.round(xOf(clock.min)), key = `${x}|${W}|${H}|${app.theme}|${clock.season}|${back ? 1 : 0}`;
    if (key === was && back) return;
    if (!back) paint();
    was = `${x}|${W}|${H}|${app.theme}|${clock.season}|1`;
    ctx.drawImage(back.cv, 0, 0);
    ctx.fillStyle = back.c.ink;
    ctx.fillRect(x - 2, 0, 5, H);
    ctx.fillStyle = back.c.hand;
    ctx.fillRect(x - 1, 0, 3, H);
    ctx.fillRect(x - 3, 0, 7, 4);
    ctx.fillStyle = "#161b26";
    for (const t of trainsAt(clock.min)) ctx.fillRect(x - 1, Math.round(yOf(t.at)), 3, 2);
  };
  new ResizeObserver(() => {
    size();
    draw();
  }).observe(strip);
  size();

  // ── a finger that lands on a slider and then scrolls the page has not meant the slider: the browser moves it first and
  // gives the touch away afterwards, and what it moved goes back
  const spare = (input, read, write) => {
    let old = null;
    input.addEventListener("pointerdown", () => (old = [read()]));
    input.addEventListener("pointercancel", () => {
      if (old) write(old[0]);
      old = null;
      app.nudge();
    });
  };

  // ── the clock. While the slider has the focus its own value stays as it was set, or a screen reader would read out
  // every minute that passes; a key starts from the minute it is by then
  const tellTime = () => {
    scrub.value = Math.floor(clock.min);
    scrub.setAttribute("aria-valuetext", `${hhmm(clock.min)}. ${nowText(clock.season, Math.floor(clock.min))}`);
  };
  const showTime = () => {
    put(time, hhmm(clock.min));
    put(now, nowText(clock.season, Math.floor(clock.min)));
    if (document.activeElement !== scrub) tellTime();
    draw();
  };
  const setTime = (min) => {
    clock.set(min);
    tellTime();
    app.nudge();
  };
  let last = -1;
  clock.addEventListener("tick", () => {
    const m = Math.floor(clock.min);
    if (m !== last) (last = m), showTime();
  });
  for (const e of ["focus", "pointerdown"]) scrub.addEventListener(e, tellTime);
  scrub.addEventListener("input", () => setTime(+scrub.value));
  scrub.addEventListener("keydown", (e) => {
    // the arrows move a minute; with Page up and down an hour
    const d = { PageUp: 60, PageDown: -60 }[e.key];
    if (d) {
      e.preventDefault();
      setTime(clock.min + d);
    } else if (e.key.startsWith("Arrow")) scrub.value = Math.floor(clock.min);
  });
  spare(scrub, () => clock.min, setTime);

  // ── the wind and the gondola
  let own = null; // the wind that was set here
  const tellWind = () => {
    wind.value = Math.round(plant.set ?? plant.wind);
    wind.setAttribute("aria-valuetext", L(`${wind.value} kilometres an hour`, `${wind.value} Kilometer pro Stunde`));
  };
  for (const e of ["focus", "pointerdown"]) wind.addEventListener(e, tellWind);
  wind.addEventListener("input", () => {
    plant.set = own = +wind.value;
    tellWind();
    app.nudge();
  });
  spare(wind, () => plant.set, (v) => {
    plant.set = v;
    tellWind();
  });
  const showLift = () => {
    const step = plant.pressed ? "release" : plant.latched || (plant.blown && plant.calm) ? "start" : "press";
    lift.dataset.state = plant.state;
    lift.toggleAttribute("data-hand", plant.needsHand);
    put(said, liftText(plant));
    if (stop.dataset.step === step) return;
    stop.dataset.step = step;
    stopText.textContent = STOP[step][0];
    stop.setAttribute("aria-label", STOP[step][1]);
  };
  stop.setAttribute("aria-describedby", "lift-state");
  // the desk says aloud what was done here, by the button or the wind; what others do to the gondola they say themselves,
  // and its ordinary opening and closing nobody does
  let pushed = false;
  stop.addEventListener("click", () => {
    if (plant.pressed) plant.release();
    else if (stop.dataset.step === "start") plant.start();
    else plant.press();
    pushed = true;
    plant.tick(0, app.stage.t, clock.min);
    pushed = false;
    showLift();
    app.nudge();
  });
  plant.addEventListener("state", ({ detail: { was, now } }) => {
    showLift();
    if (!pushed && (own === null || plant.set !== own || clock.lapse || now === "closed" || was === "closed")) return;
    app.say(pushed && (now === "run" || now === "warn") ? STARTS : liftText(plant));
  });
  let beat = 0;
  app.stage.addEventListener("frame", () => {
    if (++beat % 5) return;
    put(out, String(Math.max(0, Math.round(plant.wind))));
    if (document.activeElement !== wind) tellWind();
    showLift();
  });

  app.addEventListener("theme", () => {
    back = null;
    draw();
  });
  showTime();
  showLift();
}

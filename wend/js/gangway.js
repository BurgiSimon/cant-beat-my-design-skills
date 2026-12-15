// #gangway: the section module. The questions are plain <details> (the browser does the keyboard and the toggling);
// this file only sets the timetable's now-tick from the visitor's own clock: a 24 px signal bar at the left of the
// row of the last stop she has reached by the timetable (its arrival, or its departure for Meander), and a line
// under the table that says the same in words. Read from the trip clock (minutes since 07:10), never from where her
// section sits on the page, so the tick and the line change on the timetable's minute. On the ground (Tuesdays, and
// 06:15–07:10) the tick is on the last row, at Pier 3. Live and in the poster book alike; without JS neither shows.
// It checks again every 30 s while the section is near the screen, and when the tab comes back.
import { STOPS, DEPART, whereIsShe } from "./route.js";
import { minutes } from "./core.js";

const pad = (n) => String(n).padStart(2, "0");
const hhmm = (m) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
const trip = (clock) => (clock - DEPART + 1440) % 1440;
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// where she is on the timetable at `now` → { row, text }
export function nowRow(now = new Date()) {
  const w = whereIsShe(now);
  if (!w.flying) return { row: STOPS.length - 1, text: w.text };
  const m = now.getHours() * 60 + now.getMinutes(), t = trip(m);
  let row = 0;
  STOPS.forEach((s, i) => { if (i < STOPS.length - 1 && trip(minutes(s.arrives ?? s.departs)) <= t) row = i; });
  const s = STOPS[row], next = STOPS[row + 1];
  const then = next ? `; ${next.name} is next, at ${next.arrives}` : "";
  let says;
  if (s.departs && s.arrives && t < trip(minutes(s.departs))) {
    says = s.moored ? `She’s moored at ${s.name} until ${s.departs}` : `She’s stopped at the Lookout, over ${s.name}, until ${s.departs}`;
    if (s.name === "Rome") says = `She’s moored in Rome until ${s.departs}; the passengers are ashore for lunch`;
  } else if (s.departs) says = `She left ${s.name} at ${s.departs}${then}`;
  else says = `She’s been over ${s.name} since ${s.arrives}${then}`;
  return { row, text: `It’s ${hhmm(m)}. ${cap(says)}.` };
}

export default function init(root, env) {
  const rows = [...root.querySelectorAll("tr[data-stop]")];
  const line = root.querySelector(".gangway__now"), where = line?.querySelector(".gangway__where");
  if (!rows.length) return;

  let last = "";
  const tick = () => {
    let n;
    try { n = nowRow(new Date()); } catch { return; }
    const key = `${n.row}|${n.text}`;
    if (key === last) return;
    last = key;
    for (const tr of rows) {
      const on = +tr.dataset.stop === n.row;
      tr.classList.toggle("is-now", on);
      if (on) tr.setAttribute("aria-current", "time"); else tr.removeAttribute("aria-current");
    }
    // a number keeps its unit on its line
    if (where) { where.textContent = n.text.replace(/(\d) (m|km\/h)\b/g, "$1 $2"); line.hidden = false; }
  };
  tick();

  let timer = 0;
  const run = (on) => {
    clearInterval(timer);
    timer = on ? setInterval(tick, 30000) : 0;
    if (on) tick();
  };
  let near = false;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => { near = e.isIntersecting; run(near && !document.hidden); }, { rootMargin: "50% 0px" }).observe(root);
  }
  document.addEventListener("visibilitychange", () => run(near && !document.hidden));
}

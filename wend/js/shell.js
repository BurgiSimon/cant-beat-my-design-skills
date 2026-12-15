// Wend — the shell (foundation; read-only). Page-wide paperwork, so sections never build it:
// the header (ticket, punches, cues, heading, instruments, seatbelt, Timetable, Hold a berth), the PA, the timetable
// dialog, the timetable cut and data-jump links, --alt-wght and --lean, the clock's widening, tab titles, the favicon,
// "while you were away" and the console line.
//
//   shell.say(key, { who, text }?)     play a PA line: a section's p.pa[data-pa=key], or an extra with its own text
//   shell.hush(key?)                   send the toast away now (only if it is playing `key`, when given) → bool
//   shell.bindSwitch(button, "seatbelt" | "announcements" | "sound")    wire another role="switch" to the same setting
//   shell.setSeatbelt(on)              stores wend:seatbelt and reloads in place (live ↔ poster is never switched live)
//   shell.openTimetable()
import * as core from "./core.js";
import { on, emit, fmt, minutes, clamp, altWeight, leanOf, store, prefs, sound, holes, _setJumper, _weightChanged } from "./core.js";
import { journey } from "./journey.js";
import { frame } from "./frame.js";
import { STOPS, whereIsShe, DEPART, LOOP } from "./route.js";

const $ = (s, r = document) => r.querySelector(s);
const root = document.documentElement;
const SEC_STOP = { departure: 0, climb: 0, clearline: 1, rome: 2, "snow-coast": 3, verdigris: 4, stair: 5, umber: 6, fares: 6, gangway: 6, arrival: 7 };
const STOP_TRIP = STOPS.map((s, i) => (i === STOPS.length - 1 ? LOOP : (minutes(s.arrives || s.departs) - DEPART + 1440) % 1440));
// the tab's place: one phrase, or [before she gets there, once she is there]; "there" is the stop's arrival on the
// clock (the third item: another time), so a descent never reads as moored and the night never as home
const PLACE = {
  departure: ["at Pier 3, Meander", "leaving Meander", "07:12"], climb: "climbing through the cloud", clearline: "above the weather",
  rome: ["coming down into Rome", "ashore in Rome"], "snow-coast": ["on the way to the Snow Coast", "over the Snow Coast"],
  verdigris: ["on the way to the Verdigris", "over the Verdigris"], stair: ["coming down at the Stair", "moored at the Stair"],
  umber: ["on the way to the Umber", "over the Umber"], fares: "fares, please", gangway: "over the Umber, in the quiet hours",
  arrival: ["on the way home to Meander", "back at Pier 3"],
};
function placeOf(id, clock) {
  const v = PLACE[id];
  if (!v) return "on the loop";
  if (typeof v === "string") return v;
  const there = v[2] ? tripOf(id, minutes(v[2])) : STOP_TRIP[SEC_STOP[id]];
  return tripOf(id, clock) >= there ? v[1] : v[0];
}
const LEG_COLOUR = { valley: "#DAF4F5", astronaut: "#72A0A0", rome: "#16130F", fuji: "#F1EDE0", verdigris: "#183F3E", arch: "#022EB3", figure: "#16130F", dawn: "#F3C9A8" };
const PA_MAX = 12;

let env = { mode: "live", calm: false, sky: null };
const hdr = {};
let ticketHoles = null, stopX = [], stopY = [], ticketW = 0, punched = -1, cur = -1, paCount = 0;
const cueT = [];
const saidExtras = new Set();

// ── trip minutes (0 = 07:10 departure … 1385 = 06:15 back) from a section and its clock ───────────────────────────
function tripOf(id, time) {
  let t = (time - DEPART + 1440) % 1440;
  if (id === "arrival" && t < 600) t += 1440; // the turnaround ends at 07:10 again: 1440, not 0
  if (id === "departure" && t > 1200) t = 0;
  return t;
}
function curStop(st) {
  const id = st.seam && st.s < 0.5 ? st.prev : st.id;
  return SEC_STOP[id] ?? 0;
}
// the sections by id, and what each declares for the header: data-ink-at (the seam's s at which its ink takes the
// header; 0.5 when not given, read once) and data-hdr-band (the backing band while it is under the header: read
// live, since a section may drop it for a while, as the footer's turnaround does before the loop)
const secInfo = new Map();
function info(id) {
  let v = secInfo.get(id);
  if (!v) {
    const s = journey.sec(id);
    const n = parseFloat(s?.el.dataset.inkAt);
    v = { sec: s, inkAt: Number.isFinite(n) ? clamp(n) : 0.5 };
    secInfo.set(id, v);
  }
  return v;
}
const hasBand = (id) => !!info(id).sec?.el.hasAttribute("data-hdr-band");
// the section whose page is under the header's lower edge: live, from the real scroll (the text moves with it, not
// with the spring); in the poster book, the current one
function underHeader(st) {
  if (env.mode !== "live") return st.id;
  const y = journey.scrollY + (core.phone ? 56 : 64) + 0.5;
  let id = st.id;
  for (const s of journey.sections) if (s.top <= y) id = s.id;
  return id;
}

// ── the header ───────────────────────────────────────────────────────────────────────────────────────────────────
function initHeader() {
  const h = $("#hdr");
  Object.assign(hdr, {
    el: h, clock: $("#hdr-clock"), alt: $(".hdr__altv", h), spd: $(".hdr__spdv", h),
    ticket: $(".hdr__ticket", h), stops: [...h.querySelectorAll(".ticket__stop")], heading: $(".ticket__heading", h),
    fill: $(".hdr__fill", h), line: $(".hdr__line", h), belt: $(".hdr__belt", h), tt: $("button.hdr__tt", h),
  });
  // the phone's progress line: seven notches, at the stops' times
  hdr.notches = STOPS.slice(1).map((s, i) => {
    const n = document.createElement("span");
    n.className = "hdr__notch";
    n.style.left = `${(STOP_TRIP[i + 1] / LOOP) * 100}%`;
    hdr.line.appendChild(n);
    return n;
  });
  ticketHoles = holes(hdr.ticket, { open: false });
  punched = Math.min(parseInt(store.get("punched") ?? "-1", 10), STOPS.length - 1);
  for (let i = 0; i <= punched; i++) { ticketHoles.open(i, true, false); hdr.stops[i].classList.add("is-punched"); hdr.notches[i - 1]?.classList.add("is-punched"); }
  measureTicket();
  on("resize", measureTicket);
  if (hdr.tt) hdr.tt.addEventListener("click", openTimetable);
  if (hdr.belt) bindSwitch(hdr.belt, "seatbelt");
}
// the stops' holes, in the ticket's own pixels: read on load and after every layout ("resize" follows the fonts too),
// never inside a frame (the heading marker and the chads use them)
function measureTicket() {
  if (!hdr.ticket) return;
  const b = hdr.ticket.getBoundingClientRect();
  ticketW = b.width;
  stopX = []; stopY = [];
  for (const s of hdr.stops) {
    const q = s.querySelector(".punch").getBoundingClientRect();
    stopX.push(q.left + q.width / 2 - b.left);
    stopY.push(q.top - b.top);
  }
  last.trip = -1;
}

function punch(k, animate) {
  if (k <= punched) return;
  for (let i = punched + 1; i <= k; i++) {
    ticketHoles.open(i, true, animate);
    hdr.stops[i]?.classList.add("is-punched");
    hdr.notches[i - 1]?.classList.add("is-punched");
    if (animate && !env.calm && hdr.stops[i]) chad(i);
    emit("stop", { id: STOPS[i].section });
  }
  if (animate) sound.punch();
  punched = k;
  store.set("punched", punched);
}
function chad(i) {
  if (!ticketW || stopX[i] == null) return;   // no ticket on screen (under 1000 px: the line's notch punches instead)
  const c = document.createElement("span");
  c.className = "ticket__chad";
  c.style.left = `${stopX[i] - 4}px`;
  c.style.top = `${stopY[i]}px`;
  hdr.ticket.appendChild(c);
  setTimeout(() => c.remove(), 520);
}
function reissue() {
  for (let i = 0; i < STOPS.length; i++) { ticketHoles.open(i, false, false); hdr.stops[i].classList.remove("is-punched"); hdr.notches[i - 1]?.classList.remove("is-punched"); }
  punched = -1; cur = -1;
  store.set("punched", null);
  last.trip = -1;
}
// the next stop's ring blinks twice (a CSS animation, restarted without a forced style flush: if it is already
// running, it is taken off now and put back on the next frame)
function cue(k) {
  const s = hdr.stops[k];
  if (!s || env.calm) return;
  clearTimeout(cueT[k]);
  if (s.classList.contains("is-cue")) { s.classList.remove("is-cue"); requestAnimationFrame(() => s.classList.add("is-cue")); }
  else s.classList.add("is-cue");
  cueT[k] = setTimeout(() => s.classList.remove("is-cue"), 760);
}

// the backing band, while a data-hdr-band section's page is under the header (every moving frame, and whenever a
// section sets or drops its data-hdr-band: that can happen on a frame after the header's, with no frame to follow)
function syncBand(st = journey.state) {
  const band = hasBand(underHeader(st));
  if (band !== last.band) { last.band = band; hdr.el.toggleAttribute("data-band", band); }
}
function watchBands() {
  if (typeof MutationObserver !== "function") return;
  const mo = new MutationObserver(() => syncBand());
  for (const s of journey.sections) mo.observe(s.el, { attributes: true, attributeFilter: ["data-hdr-band"] });
}

// what the header last wrote: numbers are compared before any string is built (this runs every moving frame)
const last = { cm: -1, alt: NaN, spd: -1, wght: 0, lean: NaN, theme: "", band: null, trip: -1, wd: NaN, tcm: -1, tid: null, cueY: 0 };
function syncHeader(st) {
  const cm = ((Math.floor(st.time + 0.1) % 1440) + 1440) % 1440;   // the minute the clock shows (fmt.time's rounding)
  if (cm !== last.cm) { last.cm = cm; hdr.clock.textContent = fmt.time(cm); }
  const alt = Math.round(st.alt);
  if (alt !== last.alt) { last.alt = alt; hdr.alt.textContent = fmt.alt(alt); }
  const spd = Math.round(80 + 60 * clamp(Math.abs(st.V) / 3000));
  if (spd !== last.spd) { last.spd = spd; hdr.spd.textContent = String(spd); }
  // the theme: the previous section's ink until the seam reaches the new section's data-ink-at
  const id = st.seam && st.s < info(st.id).inkAt ? st.prev : st.id;
  const theme = info(id).sec?.ink === "night" ? "night" : "day";
  if (theme !== last.theme) { last.theme = theme; hdr.el.dataset.theme = theme; }
  syncBand(st);
  const w = altWeight(st.alt);
  if (w !== last.wght) { last.wght = w; root.style.setProperty("--alt-wght", w); _weightChanged(); }
  const lean = Math.round(leanOf(st.V) * 10);
  if (lean !== last.lean) { last.lean = lean; root.style.setProperty("--lean", env.calm ? "0deg" : `${(lean / 10).toFixed(1)}deg`); }
  // the clock's digits widen while p is in the section's data-clock-wide range
  const a = info(st.id).sec;
  let wd = 100;
  if (a?.clockWide && st.p >= a.clockWide[0] && st.p <= a.clockWide[1]) wd = 100 + 12.5 * Math.sin(Math.PI * clamp((st.p - a.clockWide[0]) / (a.clockWide[1] - a.clockWide[0])));
  const wide = Math.round(wd * 10);
  if (wide !== last.wd) { last.wd = wide; hdr.clock.style.fontStretch = `${(wide / 10).toFixed(1)}%`; }
  // the ticket: the current stop's ring, punches, the heading marker, the phone's line
  const c = curStop(st);
  if (c !== cur) {
    if (cur >= 0) hdr.stops[cur]?.classList.remove("ticket__stop--on");
    cur = c;
    hdr.stops[cur]?.classList.add("ticket__stop--on");
    hdr.stops.forEach((s, i) => (i === cur ? s.setAttribute("aria-current", "location") : s.removeAttribute("aria-current")));
    if (cur - 1 > punched) punch(cur - 1, env.mode === "live");
  }
  const trip = tripOf(st.id, st.time);
  if (Math.abs(trip - last.trip) > 0.05) {
    last.trip = trip;
    const f = clamp(trip / LOOP);
    if (hdr.fill) hdr.fill.style.transform = `scaleX(${f.toFixed(4)})`;
    if (stopX.length && hdr.heading) {
      let k = 0;
      while (k < STOP_TRIP.length - 2 && trip >= STOP_TRIP[k + 1]) k++;
      const u = clamp((trip - STOP_TRIP[k]) / (STOP_TRIP[k + 1] - STOP_TRIP[k]));
      const x = stopX[k] + (stopX[k + 1] - stopX[k]) * u;
      const home = trip >= 600 && trip < LOOP + 50;
      hdr.heading.style.transform = `translateX(${(x - 10).toFixed(1)}px) scaleX(${home ? 1 : -1})`;
    }
  }
  // the cue: one screen before a seam begins, the next stop's ring blinks twice
  const yy = st.y;
  if (env.mode === "live") {
    for (const s of journey.sections) {
      if (!s.seam) continue;
      const at = s.top - journey.vh;
      if (last.cueY < at && yy >= at) cue(SEC_STOP[s.id]);
    }
    last.cueY = yy;
  }
  // the tab's title
  if (!document.hidden && (cm !== last.tcm || st.id !== last.tid)) {
    last.tcm = cm; last.tid = st.id;
    document.title = `Wend · ${fmt.time(cm)}, ${placeOf(st.id, cm)}`;
  }
}

// ── the favicon: the ellipse on the country's colour ────────────────────────────────────────────────────────────
let favLeg = "";
function favicon(leg) {
  if (!leg || leg === favLeg) return;
  favLeg = leg;
  const bg = LEG_COLOUR[leg] || "#14213D";
  const mark = leg === "dawn" ? "#14213D" : "#DE4E2A";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="${bg}"/><ellipse cx="16" cy="16.5" rx="11.5" ry="4.75" fill="${mark}"/></svg>`;
  let link = $('link[rel="icon"]');
  if (!link) { link = document.createElement("link"); link.rel = "icon"; document.head.appendChild(link); }
  link.type = "image/svg+xml";
  link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

// ── the PA ───────────────────────────────────────────────────────────────────────────────────────────────────────
// Where the toast docks: data-pa-dock on the line's p.pa, else on its section (an extra line: the current section),
// else "top bottom". One value for every width, or two: the first from 700 px up, the second on phones.
// Docks: "top" (under the header, columns 2–11; full width on phones), "bottom" (the same, at the foot),
// "bottom-right" (the foot, columns 14–23, sliding in from the right; on phones the same as "bottom").
// data-pa-above="<selector>" on the line: while the toast is docked at the foot and would cover that element (the
// departure board on a phone), it sits just above the element's top instead, following it.
const pa = { el: null, slip: null, who: null, line: null, t1: 0, t2: 0, key: null, show: 0, above: null, track: 0, base: -1, bottom: "" };
const DOCKS = ["top", "bottom", "bottom-right"];
const PA_GAP = 8;
const announcements = () => prefs.get("pa") !== "off";
function dockOf(lineEl) {
  const secEl = lineEl?.closest(".leg") || journey.sec(journey.state.id)?.el;
  const v = (lineEl?.dataset.paDock || secEl?.dataset.paDock || "").trim().split(/\s+/).filter((d) => DOCKS.includes(d));
  const wide = v[0] || "top", narrow = v.length > 1 ? v[1] : v[0] || "bottom";
  return core.phone ? narrow : wide;
}
export function say(key, extra = null) {
  if (env.mode !== "live" || env.calm || !announcements() || paCount >= PA_MAX) return false;
  let who, text, el = null;
  if (extra) ({ who, text } = extra);
  else {
    el = document.querySelector(`.pa[data-pa="${key}"]`);
    if (!el) return false;
    const w = el.querySelector(".pa__who");
    who = w ? w.textContent : "";
    text = el.textContent.slice(who.length).trim();
  }
  if (saidExtras.has(key)) return false;
  saidExtras.add(key);
  paCount++;
  // the old line goes at once; the new one is set now and slides in on the next frame, from its own dock's side
  // (no forced style flush inside the frame)
  reset();
  pa.key = key;
  pa.el.dataset.dock = dockOf(el);
  pa.who.textContent = who.replace(/:\s*$/, "");
  pa.line.textContent = text;
  pa.above = aboveOf(el);
  pa.show = requestAnimationFrame(() => {
    pa.show = 0;
    if (pa.above) track();
    pa.el.classList.add("is-in");
    sound.chime();
    pa.t1 = setTimeout(() => pa.el.classList.add("is-out"), 6000);
    pa.t2 = setTimeout(reset, 6400);
  });
  return true;
}
// the toast gone: no line, no timers, back on its dock
function reset() {
  clearTimeout(pa.t1); clearTimeout(pa.t2);
  cancelAnimationFrame(pa.show); cancelAnimationFrame(pa.track);
  pa.show = pa.track = 0;
  pa.el?.classList.remove("is-in", "is-out");
  pa.key = null; pa.above = null;
  if (pa.bottom) { pa.bottom = ""; pa.el.style.bottom = ""; }
}
const hushPA = reset;
// a section sends its own announcement away early (the usual 300 ms fade); with a key, only if that line is playing
export function hush(key = null) {
  if (key != null && key !== pa.key) return false;
  if (pa.show) { reset(); return true; }   // set to play on the next frame: it never shows
  if (!pa.el?.classList.contains("is-in") || pa.el.classList.contains("is-out")) return false;
  clearTimeout(pa.t1); clearTimeout(pa.t2);
  pa.el.classList.add("is-out");
  pa.t2 = setTimeout(reset, 400);
  return true;
}
function aboveOf(lineEl) {
  const sel = lineEl?.dataset.paAbove;
  if (!sel) return null;
  try { return lineEl.closest(".leg")?.querySelector(sel) || document.querySelector(sel); } catch { return null; }
}
// data-pa-above: read at the very start of each frame, before the frame's own writes, so the reads cost no layout
// (this rAF is always queued ahead of frame.js's next tick); runs only while such a line is on screen
function track() {
  pa.track = 0;
  if (!pa.above || pa.key == null) return;
  let bottom = "";
  if (pa.el.dataset.dock !== "top") {
    if (pa.base < 0) pa.base = parseFloat(getComputedStyle(pa.el).bottom) || 12;   // the dock's own bottom (no inline style yet)
    const H = innerHeight, h = pa.slip.offsetHeight, r = pa.above.getBoundingClientRect();
    const shown = r.height > 0 && r.bottom > 0 && r.top < H && pa.above.checkVisibility({ visibilityProperty: true, opacityProperty: true });
    // it would cover the element where it docks, and it fits between the element and the header: lift it
    if (shown && r.top < H - pa.base && r.bottom > H - pa.base - h) {
      const want = H - r.top + PA_GAP;
      if (want > pa.base && want + h <= H - (core.phone ? 56 : 64) - PA_GAP) bottom = `${Math.round(want)}px`;
    }
  }
  if (bottom !== pa.bottom) { pa.bottom = bottom; pa.el.style.bottom = bottom; }
  pa.track = requestAnimationFrame(track);
}
function initPA() {
  pa.el = $("#pa"); pa.slip = $(".patoast__slip", pa.el); pa.who = $(".patoast__who", pa.el); pa.line = $(".patoast__line", pa.el);
  on("pa", ({ key }) => say(key));
  // "while you were away": on return after ≥ 60 s, the distance at 80 km/h
  let away = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { away = Date.now(); document.title = "Wend · still flying"; }
    else {
      last.tcm = -1;
      const mins = (Date.now() - away) / 60000;
      if (away && mins >= 1) {
        const km = Math.round((80 * mins) / 60);
        say("away", { who: "From the flight deck:", text: `welcome back. While you were away we covered ${fmt.int(km)} km.` });
      }
      away = 0;
      frame.wake(100);
    }
  });
}
let fastFor = 0, fastT = 0;
function syncFast(st) {
  const t = performance.now();
  const dt = fastT ? (t - fastT) / 1000 : 0;
  fastT = t;
  fastFor = Math.abs(st.V) > 6000 ? fastFor + dt : 0;
  if (fastFor > 1.5 && !saidExtras.has("fast")) say("fast", { who: "From the flight deck:", text: "we do eighty. You’re welcome to go faster. The view isn’t." });
}

// ── switches: seatbelt, announcements, cabin sound ──────────────────────────────────────────────────────────────
const switchState = { seatbelt: () => env.calm, announcements: announcements, sound: () => sound.on };
const switches = new Set();
function reflect() { for (const b of switches) b.setAttribute("aria-checked", String(!!switchState[b.dataset.switch]())); }
export function bindSwitch(btn, kind) {
  if (!btn) return;
  btn.dataset.switch = kind;
  btn.setAttribute("role", "switch");
  switches.add(btn);
  btn.addEventListener("click", () => {
    if (kind === "seatbelt") return setSeatbelt(!env.calm, btn);
    if (kind === "announcements") prefs.set("pa", announcements() ? "off" : null);
    if (kind === "sound") { sound.on = !sound.on; sound.chime(); }
    reflect();
  });
  reflect();
}
// from: the switch that was used. After the reload main.js gives it focus again (see focusAfterReload in main.js)
export function setSeatbelt(onOff, from = null) {
  prefs.set("seatbelt", onOff ? "on" : "off");
  store.set("restore", journey.state.id || null);
  store.set("focus", switchKey(from));
  store.set("boarded", "1");
  const u = new URL(location.href);
  u.searchParams.delete("calm"); u.searchParams.delete("at");
  location.replace(u.pathname + u.search);
}

// a selector that finds the same switch after a reload: the header's, the dialog's, or one in a section
function switchKey(btn) {
  if (!btn?.dataset.switch) return null;
  if (btn.id) return `#${btn.id}`;
  const sw = `[data-switch="${btn.dataset.switch}"]`;
  if (btn.closest("#hdr")) return `#hdr ${sw}`;
  if (btn.closest("#timetable")) return `#timetable ${sw}`;
  const leg = btn.closest(".leg[id]");
  return leg ? `#${leg.id} ${sw}` : null;
}

// ── the timetable dialog ────────────────────────────────────────────────────────────────────────────────────────
let dialog = null;
function initTimetable() {
  dialog = $("#timetable");
  if (!dialog) return;
  dialog.setAttribute("data-lenis-prevent", "");
  const rows = $(".ttd__rows", dialog);
  rows.innerHTML = "";
  STOPS.forEach((s, i) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `<th scope="row"><button class="ttd__stop" type="button"><span class="punch" aria-hidden="true"></span><span class="t-label"></span></button></th><td></td><td></td><td></td><td class="ttd__rhyme"></td>`;
    tr.querySelector(".t-label").textContent = s.label;
    // the two Meanders: which one, for a list of the buttons alone
    const which = i === 0 ? `, departs ${s.departs}` : i === STOPS.length - 1 ? `, back at ${s.arrives}` : "";
    if (which) tr.querySelector(".t-label").insertAdjacentHTML("afterend", `<span class="sr-only">${which}</span>`);
    const td = tr.querySelectorAll("td");
    td[0].textContent = s.arrives || "—"; td[1].textContent = s.departs || "—"; td[2].textContent = s.altText; td[3].textContent = s.rhymes || "—";
    tr.querySelector("button").addEventListener("click", () => {
      const t = s.arrives && i > 0 ? journey.locate(minutes(s.arrives), s.section) : null;
      closeTo(t ? `${t.id}:${t.p.toFixed(4)}` : `#${s.section}`);
    });
    rows.appendChild(tr);
  });
  dialog.querySelectorAll(".ttd__go").forEach((b) => b.addEventListener("click", () => closeTo(b.dataset.to)));
  $(".ttd__close", dialog).addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => core.lenis?.start());
  $(".ttd__join", dialog).addEventListener("click", () => { const w = whereIsShe(new Date(), locateAt); closeTo(`${w.section}:${(w.p || 0).toFixed(4)}`); });
  dialog.querySelectorAll(".sw[data-switch]").forEach((b) => bindSwitch(b, b.dataset.switch));
}
// a clock time → where she is on the page then, and her altitude there (not the stop's)
function locateAt(clock) {
  const t = journey.locate(clock);
  return t && { id: t.id, p: t.p, alt: journey.altAt(t.id, t.p) };
}
export function openTimetable() {
  if (!dialog) return;
  const w = whereIsShe(new Date(), locateAt);
  $(".ttd__where", dialog).textContent = w.text;
  dialog.querySelectorAll(".ttd__stop").forEach((b, i) => b.classList.toggle("is-now", i === cur));
  reflect();
  core.lenis?.stop();
  dialog.showModal();
}
function closeTo(target) {
  dialog.close();
  jump(target);
}

// ── jumps and the timetable cut ─────────────────────────────────────────────────────────────────────────────────
const cut = { el: null, time: null, name: null, busy: false };
const GLYPHS = "ABCDEFGHJKLMNOPRSTUVWXYZ0123456789";
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function flip(el, text, ms = 220) {
  return new Promise((done) => {
    const t0 = performance.now(), chars = [...text];
    const step = () => {
      const k = (performance.now() - t0) / ms;
      el.textContent = chars.map((c, i) => {
        if (c === " " || c === ":" || c === "·") return c;
        const local = clamp(k * 1.3 - (i / chars.length) * 0.3);
        return local >= 1 ? c : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      }).join("");
      if (k < 1) setTimeout(step, ms / 4); else { el.textContent = text; done(); }
    };
    step();
  });
}
function nameOf(id) {
  const stop = STOPS.find((s) => s.section === id);
  if (stop) return stop.label;
  const h = document.getElementById(`${id}-title`);
  return (h?.textContent || id).trim().toUpperCase();
}
function focusSection(id) {
  const h = document.getElementById(`${id}-title`) || document.getElementById(id);
  if (!h) return;
  if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1");
  h.focus({ preventScroll: true });
}
async function jump(target) {
  const r = journey.resolve(target);
  if (!r) {
    const el = document.getElementById(String(target).replace(/^#/, ""));
    el?.scrollIntoView();
    return;
  }
  const from = journey.state.index, to = journey.sec(r.id).index;
  if (env.mode !== "live" || env.calm) {
    await journey.go(r.id, r.p, { snap: true });
  } else if (Math.abs(to - from) <= 1) {
    await journey.go(r.id, r.p, { smooth: true, duration: 1.0 + 0.4 * Math.abs(to - from) });
  } else if (!cut.busy) {
    cut.busy = true;
    cut.time.textContent = cut.name.textContent = "";
    cut.el.classList.add("is-on");
    await nextFrame(); await nextFrame();
    hushPA();   // the old place's announcement does not follow the ship through the cut
    const t0 = performance.now();
    const flipping = Promise.all([flip(cut.time, fmt.time(journey.timeAt(r.id, r.p))), flip(cut.name, nameOf(r.id))]);
    journey.go(r.id, r.p, { snap: true });
    const sky = env.sky;
    const legs = [journey.state.to, journey.state.from].filter(Boolean);
    await Promise.race([sky ? Promise.all(legs.map((l) => sky.legReady(l))) : Promise.resolve(), wait(1200)]);
    await flipping;
    if (performance.now() - t0 < 230) await wait(230 - (performance.now() - t0));
    await nextFrame();
    cut.el.classList.remove("is-on");
    cut.busy = false;
  }
  focusSection(r.id);
  emit("jump", { to: r.id });
}

// ── start ────────────────────────────────────────────────────────────────────────────────────────────────────────
export function startShell(e) {
  env = e;
  initHeader();
  initPA();
  initTimetable();
  cut.el = $("#cut"); cut.time = $(".cut__time", cut.el); cut.name = $(".cut__name", cut.el);
  _setJumper(jump);
  // data-jump links: the target is data-jump's value ("rome:f1215") or the href; without JS the href just works
  document.addEventListener("click", (ev) => {
    const a = ev.target.closest?.("a[data-jump]");
    if (!a || ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    const target = a.dataset.jump || a.getAttribute("href");
    if (!target || (!target.startsWith("#") && !target.includes(":"))) return;
    ev.preventDefault();
    jump(target);
  });
  journey.onFrame((st) => { syncHeader(st); if (env.mode === "live") syncFast(st); });
  on("leg", ({ id }) => favicon(id));
  on("loop", () => { reissue(); syncHeader(journey.state); });
  watchBands();
  syncHeader(journey.state);
  favicon(journey.state.leg || "valley");
  reflect();
  console.log("WEND⬬  The long way round, on purpose. Daily at 07:10, except Tuesdays.");
}

export const shell = { say, hush, bindSwitch, setSeatbelt, openTimetable, jump, start: startShell };

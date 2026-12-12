// Loggia — page-wide small things (the shell). The frame round every room:
//   anchors that glide · red dots · .roll labels · keys 1–5 and ? · the tab's icon, title and colour per room ·
//   the citation on copy · the lights (Room IV dims the chrome) · toasts · the arch in the console
// and, from their own modules: the cursor (ui-cursor), the focus marks (ui-focus), wires and hold-to-part
// (ui-stages), the doorways (ui-doorway), the Plan (ui-plan), room tone (ui-tone).
import { $, $$, html, calm, fine, walkTo, on, emit, taken, ROOMS, setFavicon, clamp } from "./core.js";
import { cursor } from "./ui-cursor.js";
import { focusMarks } from "./ui-focus.js";
import { stagesKit } from "./ui-stages.js";
import { doorways } from "./ui-doorway.js";
import { plan } from "./ui-plan.js";
import { roomTone } from "./ui-tone.js";

export default function init() {
  const parts = [anchors, dots, rolls, keys, tab, citation, lights, toasts, topLayer, plan, roomTone, focusMarks, stagesKit, doorways, signature];
  if (!calm && fine) parts.push(cursor);
  for (const part of parts) {
    try {
      part();
    } catch (err) {
      console.error(`[loggia] ui/${part.name}:`, err);
    }
  }
}

// in-page links glide (Lenis) and move focus to their target for keyboard and screen-reader users (core.walkTo: a
// pinned room is walked to where its pin begins, so the wordmark and key 1 bring you back to the painting, not to the
// far side of its door)
function anchors() {
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.('a[href^="#"]');
    // (the Plan's opener is a link to #plan only for a page without scripts: ui-plan.js opens the dialog instead)
    if (!a || a.matches("[data-plan-open]") || e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    let id = "";
    try {
      id = decodeURIComponent(a.getAttribute("href").slice(1));
    } catch {}
    if (id && walkTo(id)) e.preventDefault();
  });
}

// the red dots: [data-dot="<scene id>"] shows once that work has been taken home (core.take)
function dots() {
  const sync = () => {
    for (const el of $$("[data-dot]")) el.classList.toggle("is-taken", taken.has(el.dataset.dot));
  };
  sync();
  on("taken", sync);
  // sections draw their labels late (a table, a tab): mark those too
  on("ready", sync);
}

// .roll: a label with one copy of its text rolls to a second copy on hover (01-base.css); give it the second copy
function rolls() {
  const make = (el) => {
    if (el.children.length || !el.textContent.trim()) return;
    const t = el.textContent.trim();
    el.textContent = "";
    const a = document.createElement("span");
    const b = document.createElement("span");
    a.textContent = b.textContent = t;
    b.setAttribute("aria-hidden", "true");
    el.append(a, b);
  };
  $$(".roll").forEach(make);
  on("ready", () => $$(".roll").forEach(make));
}

// keys 1–5 walk to the five works; ? opens the plan. Never while typing, never with a modifier, never in a dialog.
const WORKS = Object.keys(ROOMS).filter((id) => ROOMS[id].key);
function keys() {
  addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const t = e.target;
    if (t?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="slider"], [role="spinbutton"], [role="textbox"], dialog[open]')) return;
    if (document.querySelector("dialog[open]")) return;
    if (e.key === "?") {
      e.preventDefault();
      emit("plan");
      return;
    }
    if (e.shiftKey) return;
    const id = WORKS.find((w) => ROOMS[w].key === e.key);
    if (!id) return;
    e.preventDefault();
    walkTo(id);
  });
}

// the tab: its icon is the arch's opening on Klein, filled with the room's wall (the dark room: a black square and one
// pale point of light); its title says where you are; leave the tab and someone is still in there
const ICON = (fill) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#0a2fb4"/><path d="M10 28V11a6 6 0 0 1 12 0v17z" fill="${fill}"/></svg>`;
const DARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#121110"/><rect x="17" y="13" width="3" height="3" fill="#e6dccb"/></svg>`;
function tab() {
  const theme = $('meta[name="theme-color"]');
  let room = html.dataset.room || "entrance";
  let icon = "";
  const titleOf = (id) => {
    const R = ROOMS[id];
    if (!R || id === "entrance") return "Loggia — Five Rooms Deep";
    return R.guide ? `${R.name} · ${R.title} — Loggia` : `${R.name} — Loggia`;
  };
  // each room's wall, read once, now (one look at the page's styles, at the start), never at a change of room: there,
  // in the middle of a walk, a read would have the browser work out the whole page's styles again on the spot
  const walls = new Map();
  const read = () => {
    walls.clear();
    for (const el of $$("main [data-room], body > footer[data-room]")) {
      if (!walls.has(el.dataset.room)) walls.set(el.dataset.room, getComputedStyle(el).getPropertyValue("--wall").trim());
    }
  };
  read();
  const fillOf = (id) => {
    if (id === "entrance" || id === "hang") return "#f2efe8"; // through the door the lights are on: gesso
    if (id === "visit") return "#f4e7b8"; // the arch at night, moonlit
    return walls.get(id) || "#f2efe8";
  };
  const set = () => {
    document.title = document.hidden ? "Someone is still in Room IV" : titleOf(room);
    const next = room === "reach" ? DARK : ICON(fillOf(room));
    if (next !== icon) {
      icon = next;
      setFavicon(icon);
    }
    // the browser's own chrome (phones) takes the room's wall
    if (theme) theme.content = walls.get(room) || "#0a2fb4";
  };
  on("room", (id) => {
    room = id;
    set();
  });
  document.addEventListener("visibilitychange", set);
  // after 22:00 the entrance's sky is a shade deeper (html.is-late, kept by the header): the walls are read again then
  let late = html.classList.contains("is-late");
  new MutationObserver(() => {
    if (html.classList.contains("is-late") === late) return;
    late = !late;
    read();
    set();
  }).observe(html, { attributes: true, attributeFilter: ["class"] });
  set();
}

// copying from a wall text takes its citation along, as a catalogue would print it
const SHOW = "Five Rooms Deep";
function citation() {
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  document.addEventListener("copy", (e) => {
    const sel = getSelection();
    if (!sel || sel.isCollapsed || !e.clipboardData) return;
    const at = (n) => (n?.nodeType === 1 ? n : n?.parentElement)?.closest(".wall-text");
    const wall = at(sel.anchorNode) || at(sel.focusNode);
    if (!wall) return;
    const text = sel.toString().trim();
    if (!text) return;
    const room = ROOMS[wall.closest("[data-room]")?.dataset.room]?.name ?? "Loggia";
    e.clipboardData.setData("text/plain", `${text}\n— Wall text, ${room}, ${SHOW}, Loggia`);
    e.clipboardData.setData("text/html", `<p>${esc(text)}</p><p>— Wall text, ${esc(room)}, <em>${SHOW}</em>, Loggia</p>`);
    e.preventDefault();
  });
}

// Room IV asks for the dark ({ level } 0..1, every frame while your eyes adjust): the header and the cursor dim with
// it. Only they are told (--lights on each, not on the page: a property every element inherits would restyle all of
// them on every frame), and only when the level has moved by a step of 0.05; CSS eases between the steps. Dimmed, the
// chrome's words turn to the room's muted colour (still 6:1 on the dark wall) and its lines and lamps fade.
function lights() {
  const parts = [$("[data-header]"), $(".cursor")].filter(Boolean);
  let shown = 0;
  on("lights", (d) => {
    const level = Math.round(clamp(Number(typeof d === "number" ? d : d?.level) || 0) * 20) / 20;
    if (level === shown) return;
    shown = level;
    for (const el of parts) {
      el.style.setProperty("--lights", String(level));
      el.classList.toggle("is-dim", level >= 0.25);
    }
  });
}

// toasts (core.toast): one at a time, polite, gone after a few seconds. A note about a painting (avoid: its canvas)
// does not hang over it: where its usual place would cover the painting, it hangs in the wall beside it, as wide as
// that wall allows (a short landscape phone's text column), or else at the other end of the screen, whichever is clear
// of it; a painting that fills the screen leaves it in its usual place.
function toasts() {
  const el = $(".toast");
  const p = $(".toast__text", el);
  if (!el || !p) return;
  let timer = 0;
  on("toast", ({ text, duration = 4, avoid = null } = {}) => {
    if (!text) return;
    clearTimeout(timer);
    p.textContent = text;
    hang(el, p, avoid);
    el.classList.add("is-on");
    timer = setTimeout(() => el.classList.remove("is-on"), duration * 1000);
  });
}
const TOAST_GAP = 16; // px of wall kept between a note and the painting it is about
const TOAST_MIN = 180; // px: the narrowest a note is set beside a painting (three or four short lines)
function hang(el, p, avoid) {
  const dock = (where = "", w = 0) => {
    if (where) el.dataset.dock = where;
    else delete el.dataset.dock;
    if (w) el.style.setProperty("--toast-w", `${Math.floor(w)}px`);
    else el.style.removeProperty("--toast-w");
  };
  // (moved while out of sight: it must come in at its new place, not glide over from its last one)
  el.style.transition = "none";
  dock();
  const a = avoid?.isConnected ? avoid.getBoundingClientRect() : null;
  const top = $(".header")?.getBoundingClientRect().bottom ?? 0;
  // the painting as seen (its canvas, within the screen and below the header), with a margin of wall round it
  const P = a && { l: Math.max(0, a.left) - TOAST_GAP, r: Math.min(innerWidth, a.right) + TOAST_GAP, t: Math.max(top, a.top) - TOAST_GAP, b: Math.min(innerHeight, a.bottom) + TOAST_GAP };
  if (P && P.r - P.l > 2 * TOAST_GAP && P.b - P.t > 2 * TOAST_GAP) {
    // where the note hangs once it is in (its rect less the few px it drops or rises by as it comes in)
    const at = () => {
      const r = p.getBoundingClientRect();
      const dy = parseFloat(getComputedStyle(el).translate.split(" ")[1]) || 0;
      return { l: r.left, r: r.right, t: r.top - dy, b: r.bottom - dy };
    };
    const covers = (r) => r.r > P.l && r.l < P.r && r.b > P.t && r.t < P.b;
    const home = at();
    if (covers(home)) {
      // the wall left free beside the painting, on either side, measured from the note's own margins (the wider
      // first), then the other end of the screen: the first place clear of the painting. None (a painting that fills
      // the screen): its usual place.
      dock("right");
      const tries = [
        ["right", at().r - P.r],
        ["", P.l - home.l],
      ]
        .filter(([, w]) => w >= TOAST_MIN)
        .sort((x, y) => y[1] - x[1]);
      tries.push(["flip", 0]);
      const fit = tries.find(([where, w]) => (dock(where, w), !covers(at())));
      dock(...(fit ?? []));
    }
  }
  void el.offsetWidth; // its place taken before it comes in
  el.style.removeProperty("transition");
}

// a modal dialog lives in the top layer, above everything: while one is open, the cursor goes in with it
function topLayer() {
  const cur = $(".cursor");
  if (!cur) return;
  const sync = () => {
    const open = [...document.querySelectorAll("dialog[open]")].filter((d) => d.matches(":modal")).pop();
    const home = open ?? document.body;
    if (cur.parentElement !== home) home.append(cur);
  };
  new MutationObserver(sync).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });
}

// the arch, in the console: the site's only ASCII
function signature() {
  // width : height to the springing ≈ 0.7, as everywhere else (a mono cell is about 0.6 as wide as a line is tall)
  const arch = [
    "       _.-'''-._",
    "     .'         '.",
    "    /             \\",
    ...Array(10).fill("    |             |"),
    " ___|_____________|___",
  ].join("\n");
  console.log(`%c${arch}`, "font: 12px/1.15 ui-monospace, Menlo, monospace; color: #0a2fb4");
  console.log("%cThe planes are in /loggia/assets/scenes/. Take them.", "font: 12px ui-monospace, Menlo, monospace; color: #5c584f");
}

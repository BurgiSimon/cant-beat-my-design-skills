// The Plan: the whole gallery as a floor plan drawn in hairlines, in the colours of the room you are standing in (a
// blueprint in the entrance, a washi proof in Room III). One way round: in by the arch, the introduction, four rooms
// in an enfilade (their doorways on one axis), Conservation, the Print Room, the edition, and out by the same door. Each
// room is a link that closes the plan and walks you there; "You are here" marks the room. A guide keypad takes the
// five works' numbers (101–105) by touch, click or the keyboard's digits and Enter.
// A modal <dialog>: Esc closes, focus stays inside it (Tab wraps), the page behind does not scroll.
import { $, $$, html, calm, on, emit, ROOMS, roomOfGuide, walkTo, stopScroll, resumeScroll } from "./core.js";

const NS = "http://www.w3.org/2000/svg";

// ── the building, in plan units. Landscape: the enfilade along the top, the way back along the bottom. Portrait (phones)
// is the same building turned a quarter: the enfilade runs down the left. ──
const WIDE = {
  size: [1000, 580],
  rooms: {
    hang: [40, 40, 180, 250],
    noon: [220, 40, 190, 250],
    above: [410, 40, 230, 250],
    print: [640, 40, 190, 250],
    reach: [830, 40, 130, 250],
    entrance: [40, 290, 180, 200],
    edition: [220, 290, 190, 200],
    take: [410, 290, 230, 200],
    behind: [640, 290, 320, 200],
  },
  // doorways: [x, y, "h" | "v" (the wall they cut), width]
  doors: [
    [130, 290, "h", 36], // entrance → introduction
    [220, 165, "v", 36], // the enfilade, on one axis
    [410, 165, "v", 36],
    [640, 165, "v", 36],
    [830, 165, "v", 36],
    [895, 290, "h", 36], // Room IV → conservation
    [640, 390, "v", 36], // the way back
    [410, 390, "v", 36],
    [220, 390, "v", 36],
    [130, 490, "h", 40], // the door: in and out
  ],
  // the walk: in by the arch, round, and out by it again
  walk: [
    [121, 572],
    [121, 165],
    [887, 165],
    [887, 390],
    [139, 390],
    [139, 572],
  ],
  arrows: [
    [525, 165, "r"],
    [887, 340, "d"],
    [525, 390, "l"],
  ],
  arch: [130, 572], // the arch's sill, centred on the door
  exit: [156, 506, 230, 66], // the link for "Out the same door", beside the arch
};

// a quarter turn: (x, y) → (y, x); rooms keep their names, so the walk reads the same. Across, the two columns are
// given the same width (a phone is narrow; the way back's rooms need room for their names).
const across = (y) => (y <= 290 ? 40 + ((y - 40) * 230) / 250 : y <= 490 ? 270 + ((y - 290) * 230) / 200 : 500 + (y - 490));
const turn = ([x, y]) => [across(y), x];
const TALL = {
  size: [670, 1000],
  rooms: Object.fromEntries(Object.entries(WIDE.rooms).map(([k, [x, y, w, h]]) => [k, [across(y), x, across(y + h) - across(y), w]])),
  doors: WIDE.doors.map(([x, y, o, w]) => [across(y), x, o === "h" ? "v" : "h", w]),
  // the walk comes in from the arch, which stands outside the door on the right
  walk: WIDE.walk.map(turn).map(([x, y]) => [Math.min(x, 526), y]),
  arrows: WIDE.arrows.map(([x, y, d]) => [across(y), x, { u: "l", d: "r", l: "u", r: "d" }[d]]),
  arch: [552, 154],
  exit: [514, 164, 156, 110],
};

// "You are in …"
const HERE = {
  entrance: "the Entrance",
  hang: "the Introduction",
  noon: "Room I",
  above: "Room II",
  print: "Room III",
  reach: "Room IV",
  behind: "Conservation",
  take: "the Print Room",
  edition: "the edition",
  visit: "the doorway, on the way out",
};

export function plan() {
  const dlg = $("[data-plan]");
  if (!dlg || typeof dlg.showModal !== "function") {
    // no <dialog>: the plan buttons stay hidden (CSS, .no-plan)
    html.classList.add("no-plan");
    return;
  }
  const svg = $("[data-plan-walls]", dlg);
  const map = $("[data-plan-map]", dlg);
  const links = $$("[data-plan-room]", dlg);
  const where = $("[data-plan-where]", dlg);
  const tall = matchMedia("(max-width: 760px)");
  let opener = null;
  let drawn = null;

  // ── drawing ──
  const draw = () => {
    const G = tall.matches ? TALL : WIDE;
    if (drawn === G) return;
    drawn = G;
    const [W, H] = G.size;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    map.style.setProperty("--plan-aspect", `${W} / ${H}`);
    svg.replaceChildren();
    const g = (cls) => {
      const el = document.createElementNS(NS, "g");
      el.setAttribute("class", cls);
      svg.append(el);
      return el;
    };
    const path = (parent, d, cls) => {
      const el = document.createElementNS(NS, "path");
      el.setAttribute("d", d);
      if (cls) el.setAttribute("class", cls);
      parent.append(el);
      return el;
    };
    // the floor of each room (washed for the room you are in, faintly for the one under the pointer)
    const floors = g("plan__floors");
    for (const [id, [x, y, w, h]] of Object.entries(G.rooms)) path(floors, `M${x} ${y}h${w}v${h}h${-w}z`, "plan__floor").dataset.floor = id;
    // and, inset in each, the frame that lights for the room you are in
    for (const [id, [x, y, w, h]] of Object.entries(G.rooms)) path(floors, `M${x + 7} ${y + 7}h${w - 14}v${h - 14}h${14 - w}z`, "plan__lit").dataset.floor = id;
    // the walls: one hairline per room edge; the outside wall doubled, as a drawn plan shows its thickness. The doorways
    // are cut out of the walls (a mask), not painted over them, so the floors run on unbroken through every door.
    const xs = Object.values(G.rooms);
    const L = Math.min(...xs.map((r) => r[0])), T = Math.min(...xs.map((r) => r[1]));
    const R = Math.max(...xs.map((r) => r[0] + r[2])), B = Math.max(...xs.map((r) => r[1] + r[3]));
    const doorways = G.doors.map(([x, y, o, w]) => {
      const outer = (o === "h" && (y === B || y === T)) || (o === "v" && (x === R || x === L));
      const depth = outer ? 14 : 5;
      const k = w / 2;
      if (o === "h") {
        const y0 = outer ? (y === B ? y - 2 : y - 12) : y - 2.5;
        return { gap: `M${x - k} ${y0}h${w}v${depth}h${-w}z`, jamb: `M${x - k} ${y0}v${depth}M${x + k} ${y0}v${depth}` };
      }
      const x0 = outer ? (x === R ? x - 2 : x - 12) : x - 2.5;
      return { gap: `M${x0} ${y - k}h${depth}v${w}h${-depth}z`, jamb: `M${x0} ${y - k}h${depth}M${x0} ${y + k}h${depth}` };
    });
    const defs = document.createElementNS(NS, "defs");
    const mask = document.createElementNS(NS, "mask");
    mask.setAttribute("id", "plan-doorways");
    mask.setAttribute("maskUnits", "userSpaceOnUse");
    for (const [k, v] of Object.entries({ x: -20, y: -20, width: W + 40, height: H + 40 })) mask.setAttribute(k, v);
    path(mask, `M-20 -20H${W + 20}V${H + 20}H-20z`).setAttribute("fill", "#fff");
    path(mask, doorways.map((dw) => dw.gap).join("")).setAttribute("fill", "#000");
    defs.append(mask);
    svg.prepend(defs);
    const walls = g("plan__lines");
    walls.setAttribute("mask", "url(#plan-doorways)");
    let d = "";
    for (const [x, y, w, h] of xs) d += `M${x} ${y}h${w}v${h}h${-w}z`;
    d += `M${L - 6} ${T - 6}H${R + 6}V${B + 6}H${L - 6}z`;
    path(walls, d, "plan__wall");
    // and a jamb at each side of every doorway
    const doors = g("plan__doors");
    for (const dw of doorways) path(doors, dw.jamb, "plan__jamb");
    // the walk: a dashed line through every doorway, with a few chevrons for the way round
    const walk = g("plan__route");
    path(walk, `M${G.walk.map((p) => p.join(" ")).join("L")}`, "plan__walk");
    const chevron = { u: [[-5, 4], [0, -2], [5, 4]], d: [[-5, -4], [0, 2], [5, -4]], l: [[4, -5], [-2, 0], [4, 5]], r: [[-4, -5], [2, 0], [-4, 5]] };
    for (const [x, y, dir] of G.arrows) path(walk, `M${chevron[dir].map(([a, b]) => `${x + a} ${y + b}`).join("L")}`, "plan__chevron");
    // the arch, standing in its doorway: the one curve on the plan
    const [ax, ay] = G.arch;
    const aw = 30, hs = aw / 0.7, r = aw / 2;
    const arch = g("plan__archg");
    // (in the turned plan the door is in the right-hand wall, and the arch stands outside it, upright, where the walk ends)
    path(arch, `M${ax - r} ${ay}V${ay - hs}A${r} ${r} 0 0 1 ${ax + r} ${ay - hs}V${ay}`, "plan__arch");
    // the rooms' links, laid over their rooms (percentages of the plan, so they scale with it)
    for (const a of links) {
      const id = a.dataset.planRoom;
      const rect = id === "visit" ? G.exit : G.rooms[id];
      if (!rect) continue;
      const [x, y, w, h] = rect;
      a.style.left = `${(x / W) * 100}%`;
      a.style.top = `${(y / H) * 100}%`;
      a.style.width = `${(w / W) * 100}%`;
      a.style.height = `${(h / H) * 100}%`;
    }
    // drawn paths know their lengths (for the draw-in)
    for (const p of $$("path", svg)) {
      try {
        p.style.setProperty("--len", Math.ceil(p.getTotalLength() + 2));
      } catch {}
    }
  };
  // one screen pixel in plan units: hairlines stay hairlines however large the plan is drawn. And each work's cue
  // ("101 · Perspective") is kept only where its room can hold it on one line (measured as the plan opens or resizes)
  const hair = () => {
    const w = svg.clientWidth;
    if (w) svg.style.setProperty("--u", (drawn.size[0] / w).toFixed(3));
    const nos = $$(".plan__no", dlg);
    nos.forEach((no) => no.classList.remove("is-tight"));
    const tight = nos.filter((no) => {
      const room = no.closest(".plan__room");
      const cs = getComputedStyle(room);
      return no.offsetWidth > room.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    });
    tight.forEach((no) => no.classList.add("is-tight"));
  };
  tall.addEventListener("change", () => dlg.open && (draw(), hair()));
  addEventListener("resize", () => dlg.open && hair());

  // ── where you are ──
  const mark = () => {
    const room = html.dataset.room || "entrance";
    for (const a of links) {
      if (a.dataset.planRoom === room) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    }
    for (const f of $$(".plan__floor, .plan__lit", svg)) f.classList.toggle("is-here", f.dataset.floor === room);
    if (where) where.textContent = HERE[room] ?? ROOMS[room]?.name ?? "the gallery";
  };
  on("room", () => dlg.open && mark());
  // the floor under a pointer or a focused link lights faintly
  const hover = (a, v) => {
    a.classList.toggle("is-near", v);
    for (const f of $$(".plan__floor", svg)) if (f.dataset.floor === a.dataset.planRoom) f.classList.toggle("is-near", v);
  };
  for (const a of links) {
    a.addEventListener("pointerenter", () => hover(a, true));
    a.addEventListener("pointerleave", () => hover(a, false));
    a.addEventListener("focus", () => hover(a, true));
    a.addEventListener("blur", () => hover(a, false));
  }

  // ── open and close ──
  const open = (focusKeypad = false) => {
    if (dlg.open) return;
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    draw();
    mark();
    keypad.reset();
    dlg.classList.remove("is-closing");
    dlg.showModal();
    hair();
    html.classList.add("is-plan");
    stopScroll();
    if (!calm) {
      dlg.classList.remove("is-in");
      void dlg.offsetWidth; // restart the draw-in
      dlg.classList.add("is-in");
    } else dlg.classList.add("is-in");
    (focusKeypad ? $("[data-key='1']", dlg) : ($(".plan__room[aria-current]", dlg) ?? $("[data-plan-close]", dlg)))?.focus({ preventScroll: true });
    emit("plan:open");
  };
  // close, then (maybe) walk somewhere: the page has to be scrollable again before it can glide
  const close = (then) => {
    if (!dlg.open || dlg.classList.contains("is-closing")) return;
    const done = () => {
      dlg.classList.remove("is-closing", "is-in");
      dlg.close();
      html.classList.remove("is-plan");
      resumeScroll();
      if (then) then();
      else opener?.isConnected && opener.focus({ preventScroll: true });
      emit("plan:close");
    };
    if (calm) return done();
    dlg.classList.add("is-closing");
    setTimeout(done, 220);
  };
  // (core.walkTo goes to where a pinned room's pin begins: Entrance on the plan is the painting, not its far side)
  const go = (id) => close(() => walkTo(id));

  const keypad = guideKeypad(dlg, go);

  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-plan-open]");
    if (b) {
      e.preventDefault();
      open(b.dataset.planOpen === "keypad");
    }
  });
  on("plan", (detail) => open(detail === "keypad"));
  // a link to #plan from outside (the address bar, a bookmark) opens it, once the rooms are hung
  if (location.hash === "#plan") {
    history.replaceState(null, "", location.pathname + location.search);
    on("ready", () => open());
  }
  $("[data-plan-close]", dlg)?.addEventListener("click", () => close());
  dlg.addEventListener("cancel", (e) => {
    e.preventDefault();
    close();
  });
  // a click on the paper round the plan is not a click on the plan: nothing happens (no accidental closing)
  for (const a of links)
    a.addEventListener("click", (e) => {
      e.preventDefault();
      go(a.getAttribute("href").slice(1));
    });

  // Tab wraps inside the plan
  dlg.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const f = $$("a[href], button:not([disabled])", dlg).filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
}

// ── the guide keypad: three digits, then Enter ──
function guideKeypad(dlg, go) {
  const root = $("[data-keypad]", dlg);
  const cells = $$("[data-digit]", root);
  const say = $("[data-keypad-say]", root);
  const enter = $("[data-key='enter']", root);
  const HINT = "101 to 105, from the wall labels.";
  let digits = "";
  let sayTimer = 0;

  const show = () => {
    cells.forEach((c, i) => {
      c.textContent = digits[i] ?? "";
      c.classList.toggle("is-next", i === digits.length);
    });
    const id = digits.length === 3 ? roomOfGuide(digits) : null;
    root.classList.toggle("is-ready", !!id);
    enter.setAttribute("aria-disabled", String(!id));
    let line = HINT;
    if (digits.length === 3) line = id ? `${digits} · ${ROOMS[id].name}, ${ROOMS[id].title}. Enter to go.` : `There is no stop ${digits}. The guide runs from 101 to 105.`;
    else if (digits) line = `${digits}…`;
    // speak at most every 250 ms (a run of digits is one thought)
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => (say.textContent = line), digits.length === 3 || !digits ? 0 : 250);
    root.classList.toggle("is-wrong", digits.length === 3 && !id);
  };
  const press = (k) => {
    if (/^\d$/.test(k)) {
      if (digits.length === 3) digits = "";
      digits += k;
    } else if (k === "clear") digits = "";
    else if (k === "back") digits = digits.slice(0, -1);
    else if (k === "enter") {
      const id = digits.length === 3 && roomOfGuide(digits);
      if (id) return go(id);
    }
    show();
    // the key itself answers: a short press-in
    const key = $(`[data-key="${k}"]`, root);
    if (key) {
      key.classList.remove("is-hit");
      void key.offsetWidth;
      key.classList.add("is-hit");
    }
  };
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-key]");
    if (b) press(b.dataset.key);
  });
  // the keyboard's digits work anywhere in the plan; Enter goes when a number is ready (otherwise Enter is Enter)
  dlg.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^\d$/.test(e.key)) {
      e.preventDefault();
      press(e.key);
    } else if (e.key === "Backspace") {
      e.preventDefault();
      press("back");
    } else if (e.key === "Enter" && digits.length === 3 && !e.target.closest?.("[data-plan-close]")) {
      // a whole number typed is an intention: Enter takes it, wherever the focus happens to be
      e.preventDefault();
      press("enter");
    }
  });
  return {
    reset() {
      digits = "";
      show();
      say.textContent = HINT;
    },
  };
}

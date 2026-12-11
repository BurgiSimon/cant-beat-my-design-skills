// The Print Room — take one home. Every work in the show, free, at the size it was painted.
//   re-hang      a 2D preview of the chosen work in the chosen shape (your screen, 16:9, 21:9, a phone), hung on a
//                picture rail at the eye line with its honest size drawn beside it. The backcloth is cut to fit; the
//                free planes are hung again for the shape (take-hang.js) and glide to their new places; drag them, or
//                select one and use the arrow keys on the picture. A painted edge or the arch's missing feet hold
//                a plane where it must stay, and (once you have pushed against it a moment) the caption says why.
//   download     a PNG at the honest size (the painting's own height, or its own width for 21:9), from the 2048
//                planes; take(id) hangs a red dot beside the work everywhere on the page.
//   the time     a switch hangs the local time between two planes ("behind the hill"), where every figure can be
//                read; its minutes roll over on the real minute; it may be dragged; it stops in the download.
//   always on    The Reach in one bit a pixel, and how many pixels that lights.
//   checklist    plain links (they work without scripts); a click on any also takes the work home.
//   calm         everything works; nothing glides or rolls; the preview draws once per change.
import { $, $$, calm, on, take, taken, loop, onScreen, clamp, lerp } from "./core.js";
import { SCENES } from "./scenes.js";
import {
  WORKS, PHONE, honest, frameOf, load, curated, limit, rideOf, timeOf, legible, boxOf, timeRect, limitTime, clockText, draw, dither, TIME_FONT,
} from "./take-hang.js";

const SHAPES = { screen: null, "16:9": 16 / 9, "21:9": 21 / 9, phone: PHONE };
const SHAPE_NAME = { screen: "your screen", "16:9": "16:9", "21:9": "21:9", phone: "a phone" };
const NUDGE = 8; // painted px an arrow key moves a plane (Shift: six times as far)
const GLIDE = 0.9; // s for a plane to reach its new place when the frame changes shape
const WARN = 3600; // ms a limit's note stays under the picture
const PATIENCE = 300; // ms a hand must push against a limit before the note says why (riding one is no mistake)
const SHOVE = 60; // painted px past a limit that needs no patience

const ALT = {
  arch: "The Threshold: a white marble stair climbs a hill of poppies and cornflowers to a stone arch and a cypress, under a flat ultramarine sky with a thin crescent moon.",
  valley: "Noon: a river winds through a green valley between forested ridges under towering summer cumulus, seen past a dark branch of pine and leaves in the foreground.",
  astronaut: "Above: an astronaut in an orange suit stands on a small floating rock above a sea of pale clouds, looking at a huge cratered, ringed planet in a teal sky.",
  fuji: "Winter Print: snow-capped Mount Fuji under a sky of seigaiha wave-scales in indigo, with a flock of cranes and snowy pines in front.",
  figure: "The Reach: a gaunt, chalk-pale figure in a black cloak, his head thrown back and one arm reaching, against a dark wall crossed by a shaft of light.",
};
// what the caption says under each work: an instruction, then the rule
const HINT = {
  arch: "Drag the arch and its cypress along the hill.",
  valley: "Drag the branch.",
  astronaut: "Drag the planet, or the lookout.",
  fuji: "Drag the cranes.",
  figure: "He stays where the light found him.",
};
// why a plane stops ({name} is the plane's name)
const LIMIT = {
  t: "The top of the {name} was never painted. It can go up, not down.",
  b: "The foot of the {name} was never painted. It can go down, not up.",
  l: "The {name} stops at the frame's edge, where the painter stopped. It can go further out, not in.",
  r: "The {name} stops at the frame's edge, where the painter stopped. It can go further out, not in.",
  feet: "The arch was painted without feet: the hill always hid them. Wherever it goes, it stands in the hill.",
  sink: "Any lower and the hill would have it.",
  keep: "That is as far as it goes: some of it stays in the frame.",
};
const easeCam = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2); // --ease-camera, near enough
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const Q = new URLSearchParams(location.search).get("q"); // ?q=low|high pins the planes' tier, as on every stage

export default function init(root) {
  const wall = $("[data-wall]", root);
  const frameEl = $("[data-frame]", root);
  const canvas = $(".take__canvas", root);
  if (!wall || !frameEl || !canvas) return;
  const figure = wall.closest(".take__wall") || wall;
  const still = $("[data-still]", root);
  const handles = $("[data-handles]", root);
  const el = {
    hint: $("[data-hint]", root),
    warn: $("[data-warn]", root),
    say: $("[data-say]", root),
    desc: $("[data-desc]", root),
    planes: $("[data-plane-list]", root),
    none: $("[data-none]", root),
    back: $("[data-back]", root),
    time: $("[data-time]", root),
    word: $("[data-word]", root),
    timeNote: $("[data-time-note]", root),
    aodField: $("[data-aod-field]", root),
    aod: $("[data-aod]", root),
    lit: $("[data-lit]", root),
    download: $("[data-download]", root),
    size: $("[data-size]", root),
    honest: $("[data-honest]", root),
    status: $("[data-status]", root),
    dimW: $('[data-dim="w"]', root),
    dimH: $('[data-dim="h"]', root),
  };
  frameEl.tabIndex = 0;
  frameEl.setAttribute("role", "application");
  frameEl.setAttribute("aria-roledescription", "re-hang");
  frameEl.setAttribute("aria-describedby", "take-desc");
  canvas.width = canvas.height = 1;

  // ── your screen: its real pixels (a 1280 × 800 screen at 2× is 2560 × 1600) ──
  const dpr = devicePixelRatio || 1;
  const screenPx = [Math.round(screen.width * dpr), Math.round(screen.height * dpr)];
  SHAPES.screen = screenPx[0] / screenPx[1];
  const screenEl = $("[data-screen]", root);
  if (screenEl) screenEl.textContent = `${screenPx[0]} × ${screenPx[1]}`;

  const st = {
    id: "arch",
    shape: "screen",
    time: false,
    aod: false,
    sel: null, // the selected free plane: its z, or "time"
    hang: null, // { scene, imgs, frame, pos } as drawn
    clock: null, // { text, F, at, home, ink, box, stack, roll, own, w }
    kept: new Map(), // "id|shape" → { pos, at, own } where the visitor left things
    moved: new Set(), // the "id|shape"s the visitor has moved anything in
    near: false,
    token: 0,
  };

  // ── drawing: one frame per change, or every frame while something glides ──
  const ctx = canvas.getContext("2d");
  const shadows = {}; // the time's shadows, kept between frames (take-hang.js draw)
  let pending = false;
  const invalidate = () => {
    if (pending || running) return;
    pending = true;
    const stop = loop(() => {
      stop();
      pending = false;
      paint();
    });
  };
  const anims = new Set();
  let running = null;
  function animate(step) {
    anims.add(step);
    if (running) return;
    running = loop(() => {
      const now = performance.now();
      for (const s of anims) if (!s(now)) anims.delete(s);
      paint();
      if (!anims.size) {
        running();
        running = null;
        placeHandles(); // the handles were left where they were while things moved; now they catch up
      }
    });
  }

  let aodX = null;
  function paint() {
    const h = st.hang;
    if (!h || canvas.width < 2) return;
    const k = canvas.width / h.frame.W;
    const time = st.time ? st.clock : null;
    if (aodOn()) {
      // always on: drawn where it can be read back cheaply, then one bit a pixel onto the preview
      aodX ||= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const c = aodX.canvas;
      if (c.width !== canvas.width || c.height !== canvas.height) [c.width, c.height] = [canvas.width, canvas.height];
      aodX.setTransform(k, 0, 0, k, 0, 0);
      draw(aodX, h, { time, cache: shadows });
      aodX.setTransform(1, 0, 0, 1, 0, 0);
      const img = aodX.getImageData(0, 0, c.width, c.height);
      dither(img);
      ctx.putImageData(img, 0, 0);
    } else {
      ctx.setTransform(k, 0, 0, k, 0, 0);
      draw(ctx, h, { time, cache: shadows });
    }
    frameEl.classList.add("is-live");
    // the handles are page layout: while a plane is dragged only its own follows; while things glide, none do
    if (drag) placeHandles(drag.z);
    else if (!running) placeHandles();
  }
  const aodOn = () => st.aod && st.id === "figure";

  // ── the wall: the frame hung on the rail at the eye line, sized to fit; the wires and the honest size round it ──
  const wide = matchMedia("(min-width: 1000px)");
  let box = { fx: 0, fy: 0, fw: 1, fh: 1 };
  // the frame's place on the wall for a frame of this shape: as large as the wall allows, under the rail, with room
  // for the measure beside it and below. On a phone the painting leads: as tall as most of the screen.
  function fit(f) {
    const aspect = f.W / f.H;
    const ww = wall.clientWidth;
    const top = wide.matches ? 64 : 44; // the rail and the wires
    const foot = 44; // the width's dimension line
    const right = wide.matches ? 72 : 40; // the height's dimension line
    const left = wide.matches ? 72 : 0; // (the same on the left, on a wide wall, to centre it)
    let wh = 0;
    if (wide.matches) {
      wall.style.height = "";
      wh = wall.clientHeight;
    }
    const maxH = (wide.matches ? wh : Math.min(innerHeight * 0.8, 720)) - top - foot;
    const fw = Math.max(40, Math.min(ww - left - right, maxH * aspect));
    const fh = fw / aspect;
    if (!wide.matches) wh = Math.round(fh + top + foot);
    return { fx: Math.round(left + (ww - left - right - fw) / 2), fy: Math.round(top + (wh - top - foot - fh) / 2), fw: Math.round(fw), fh: Math.round(fh), wh };
  }
  function layout() {
    const f = st.hang?.frame || frameOf(st.id, SHAPES[st.shape]);
    box = fit(f);
    if (!wide.matches) wall.style.height = `${box.wh}px`;
    for (const k of ["fx", "fy", "fw", "fh"]) figure.style.setProperty(`--${k}`, `${box[k]}px`);
    figure.classList.toggle("is-narrow", box.fw < 300);
    wall.classList.add("is-hung");
    const d = Math.min(2, dpr);
    const cw = Math.round(box.fw * d);
    const ch = Math.round(box.fh * d);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    el.dimW.textContent = f.W;
    el.dimH.textContent = f.H;
    paint();
  }
  new ResizeObserver(() => st.hang && layout()).observe(wall);
  wide.addEventListener?.("change", () => st.hang && layout());

  // the planes for the preview: the 1280 ones are plenty unless the canvas shows the painting nearly pixel for pixel
  // (a phone-shaped frame on a dense screen); the download always draws from the 2048 ones
  const tierFor = (f) => (Q === "low" ? "s" : Q === "high" ? "l" : (fit(f).fw * Math.min(2, dpr)) / f.W > 0.68 ? "l" : "s");

  // ── hanging a work in a shape ──
  // where the visitor moved things, kept per work and shape, so going back finds them as they were left
  const key = () => `${st.id}|${st.shape}`;
  const keep = () =>
    st.hang && st.moved.has(key()) && st.kept.set(key(), { pos: { ...st.hang.pos }, at: st.clock?.own ? [...st.clock.at] : null });

  async function rehang({ glide = !calm, from = null } = {}) {
    const token = ++st.token;
    const id = st.id;
    const frame = frameOf(id, SHAPES[st.shape]);
    const { scene, imgs } = await load(id, tierFor(frame));
    if (token !== st.token) return;
    const want = curated(scene, frame);
    const kept = st.kept.get(key());
    const pos = kept ? { ...kept.pos } : want;
    // where the planes start from: where they hung a moment ago (a new shape), or where they were painted (a new work)
    const start = from || Object.fromEntries(Object.keys(pos).map((z) => [z, [0, 0]]));
    st.hang = { scene, imgs, frame, pos: glide ? { ...start } : pos };
    if (st.sel == null || (st.sel !== "time" && !scene.layers[st.sel]?.free)) st.sel = firstFree(scene);
    hangClock({ at: kept?.at, glide: glide && from, pos });
    layout();
    for (const z of Object.keys(pos)) if (glide) glideTo(+z, start[z] || [0, 0], pos[z]);
    words();
    if (st.id === "figure") countLit();
  }
  const firstFree = (scene) => scene.layers.find((L) => L.free)?.z ?? (st.time ? "time" : null);

  function glideTo(z, a, b, dur = GLIDE) {
    if (calm || (Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5)) {
      set(z, b);
      return invalidate();
    }
    const t0 = performance.now();
    animate((now) => {
      const p = clamp((now - t0) / (dur * 1000));
      const e = easeCam(p);
      set(z, [lerp(a[0], b[0], e), lerp(a[1], b[1], e)]);
      return p < 1;
    });
  }
  const set = (z, v) => {
    if (z === "time") st.clock && (st.clock.at = v);
    else if (st.hang) st.hang.pos[z] = v;
  };
  const get = (z) => (z === "time" ? st.clock?.at : st.hang?.pos[z]) || [0, 0];

  // ── the time ──
  let fontReady = null;
  let minute = 0;
  // hang the clock where every figure can be read against the planes as they will hang (pos); or where the visitor
  // left it (at)
  function hangClock({ at = null, glide = false, pos } = {}) {
    if (!st.time || !st.hang) return;
    const text = clockText();
    const T = timeOf(st.hang, text, pos || st.hang.pos);
    const before = st.clock?.at;
    st.clock = { text, F: T.F, at: at || T.at, home: T.at, stack: T.stack, ink: T.ink, box: T.box, roll: null, own: !!at, w: null };
    if (at) st.clock.box = boxOf(st.clock);
    if (glide && before && !at) {
      st.clock.at = before;
      glideTo("time", before, T.at);
    }
  }
  function tick() {
    clearTimeout(minute);
    if (!st.time) return;
    const now = clockText();
    const c = st.clock;
    if (c && st.hang && now !== c.text) {
      const from = c.text;
      c.text = now;
      c.box = boxOf(c);
      // new figures may not read where the old ones did (a 1 hid where a 4 can't): if so, and the visitor hasn't
      // hung the time themselves, it moves the least it must
      if (!c.own && !legible(st.hang, c)) {
        const T = timeOf(st.hang, now);
        Object.assign(c, { ink: T.ink, home: T.at, box: T.box });
        glideTo("time", [...c.at], T.at, 0.6);
      }
      if (st.id === "figure") countLit();
      if (calm || !st.near) invalidate();
      else {
        // the minute turns over: the old digits roll up out of their line as the new ones rise into it
        const t0 = performance.now();
        c.roll = { from, p: 0 };
        animate((t) => {
          const p = clamp((t - t0) / 900);
          if (c.roll) c.roll.p = p;
          return p < 1;
        });
      }
    }
    minute = setTimeout(tick, 60000 - (Date.now() % 60000) + 40);
  }
  el.time?.addEventListener("click", async () => {
    st.time = !st.time;
    el.time.setAttribute("aria-checked", String(st.time));
    if (st.time) {
      fontReady ||= document.fonts?.load(`300 100px ${TIME_FONT}`).catch(() => {}) ?? Promise.resolve();
      await fontReady;
      if (!st.time) return;
      hangClock({ at: st.kept.get(key())?.at });
      st.sel = "time";
      tick();
    } else {
      clearTimeout(minute);
      if (st.sel === "time") st.sel = st.hang ? firstFree(st.hang.scene) : null;
    }
    planeList();
    words();
    invalidate();
    if (st.id === "figure") countLit();
  });

  // ── always on: The Reach in one bit; the share of pixels lit is counted on the full-size picture (whether or not
  // the switch is on, so the number is there to read before you try it) ──
  el.aod?.addEventListener("click", () => {
    st.aod = !st.aod;
    el.aod.setAttribute("aria-checked", String(st.aod));
    frameEl.classList.toggle("is-aod", aodOn());
    words();
    invalidate();
  });
  let litTimer = 0;
  function countLit() {
    clearTimeout(litTimer);
    litTimer = setTimeout(async () => {
      if (st.id !== "figure" || !st.hang) return;
      const c = await render(true);
      if (!c) return;
      const x = c.getContext("2d", { willReadFrequently: true });
      const share = dither(x.getImageData(0, 0, c.width, c.height), { write: false });
      el.lit.textContent = `${(share * 100).toFixed(1)}%`;
    }, 220);
  }

  // ── the full-size picture, from the 2048 planes ──
  async function render(read = false) {
    const h = st.hang;
    if (!h) return null;
    const { imgs } = await load(st.id, "l");
    if (st.hang !== h) return null; // the work or the shape changed while the planes came
    const { W, H } = h.frame;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const x = c.getContext("2d", { willReadFrequently: read || aodOn() });
    draw(x, { ...h, imgs }, { time: st.time && st.clock ? { ...st.clock, roll: null } : null });
    if (aodOn()) {
      const img = x.getImageData(0, 0, W, H);
      dither(img);
      x.putImageData(img, 0, 0);
    }
    return c;
  }
  let busy = false;
  el.download?.addEventListener("click", async () => {
    if (busy || !st.hang) return;
    busy = true;
    el.download.setAttribute("aria-busy", "true");
    root.classList.add("is-taking");
    const id = st.id;
    try {
      const c = await render();
      const blob = c && (await new Promise((r) => c.toBlob(r, "image/png")));
      if (!blob) throw new Error("no picture");
      const W = c.width;
      const H = c.height;
      const w = WORKS[id];
      const name = `loggia-${w.guide}-${w.slug}-${W}x${H}${aodOn() ? "-always-on" : ""}.png`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.hidden = true;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 20000);
      const again = taken.has(id);
      take(id);
      el.status.textContent = again
        ? `Taken home again: ${SCENES[id].title}, ${W} × ${H}. Take it as often as you like.`
        : `Taken home: ${SCENES[id].title}, ${W} × ${H}. A red dot now hangs beside it: in a gallery that means sold, and this one was free.`;
    } catch {
      el.status.textContent = "It would not come off the wall. Try again, or take the still from the checklist below.";
    } finally {
      busy = false;
      el.download.removeAttribute("aria-busy");
      root.classList.remove("is-taking");
    }
  });

  // ── the free planes: handles over their paint, a drag, the keys ──
  function handleItems() {
    const h = st.hang;
    const items = [];
    for (const L of h.scene.layers) {
      if (L.free) {
        const [dx, dy] = h.pos[L.z] || [0, 0];
        const r = [L.px[0] + L.paint[0] + dx - h.frame.x0, L.px[1] + L.paint[1] + dy - h.frame.y0, L.paint[2], L.paint[3]];
        items.push({ z: L.z, name: L.label, r });
      }
      if (st.time && st.clock && L.z === h.scene.cfg.time.after) {
        const [x, y, w, hh] = timeRect(st.clock);
        items.push({ z: "time", name: "The time", r: [x - h.frame.x0, y - h.frame.y0, w, hh] });
      }
    }
    return items;
  }
  // only: place just this handle (the one under the hand)
  function placeHandles(only = null) {
    const h = st.hang;
    if (!h) return;
    const s = box.fw / h.frame.W; // CSS px per output px
    const items = handleItems();
    const want = items.map((i) => String(i.z)).join();
    if (handles.dataset.set !== want) {
      handles.dataset.set = want;
      only = null;
      handles.replaceChildren(
        ...items.map((i) => {
          const d = document.createElement("div");
          d.className = "take__handle";
          d.dataset.z = i.z;
          d.dataset.cursor = "Move";
          const t = document.createElement("span");
          t.className = "take__tag";
          t.textContent = i.name;
          d.append(t);
          return d;
        }),
      );
    }
    const { W, H } = h.frame;
    items.forEach((i, n) => {
      if (only != null && String(i.z) !== String(only)) return;
      const d = handles.children[n];
      // only the part inside the frame can be taken hold of
      const x = clamp(i.r[0], 0, W);
      const y = clamp(i.r[1], 0, H);
      const w = Math.max(0, Math.min(W, i.r[0] + i.r[2]) - x);
      const hh = Math.max(0, Math.min(H, i.r[1] + i.r[3]) - y);
      // left/top, not a transform: a transform would make the handle its own stacking context, and its marks would
      // blend with nothing instead of with the painting. Written only when they change.
      const geo = [x, y, w, hh].map((v) => (v * s).toFixed(1));
      if (d.dataset.geo !== geo.join()) {
        d.dataset.geo = geo.join();
        d.style.left = `${geo[0]}px`;
        d.style.top = `${geo[1]}px`;
        d.style.width = `${geo[2]}px`;
        d.style.height = `${geo[3]}px`;
      }
      d.classList.toggle("is-sel", String(st.sel) === String(i.z));
      // its name card goes above it, or below where there is no room above; and leans left where it would leave
      // the frame on the right (its width reckoned from its letters: no reading of layout)
      d.classList.toggle("is-low", y * s < 28);
      d.classList.toggle("is-right", x * s + i.name.length * 7.8 + 18 > box.fw);
    });
  }

  const nameOf = (z) => (z === "time" ? "time" : st.hang.scene.layers[z].cfg.name);
  // move a plane toward where it is wanted, as far as it may go. want[1] is measured down from the crest for the
  // arch (rideOf), so a hand dragging it sideways walks it along the hill. give: under a hand, the frame's limit
  // gives a little.
  function move(z, want, { give = false, keys = false } = {}) {
    const h = st.hang;
    const r =
      z === "time"
        ? limitTime(h.frame, st.clock, want, { give: give && !calm })
        : limit(h.scene, h.frame, z, want[0], want[1], { give: give && !calm, ride: true });
    const was = get(z);
    set(z, r.at);
    st.moved.add(key());
    if (z === "time") st.clock.own = true;
    pushed(r, z, keys ? Math.hypot(r.at[0] - was[0], r.at[1] - was[1]) < NUDGE * 0.9 : false);
    invalidate();
    if (st.id === "figure") countLit(); // waits for the hand to rest
    return r;
  }

  // a limit's note. Under a hand it waits until the push has lasted a moment (or is a shove): riding the hill or
  // brushing the frame's edge is not a mistake to be told about. From the keys it shows when a key moved the plane
  // less than it asked, and says so again each time.
  let pushT = 0;
  let pushing = "";
  function pushed(r, z, stuck) {
    if (!r.hit || r.over < 1) {
      clearTimeout(pushT);
      pushing = "";
      return;
    }
    const text = LIMIT[r.hit].replace("{name}", nameOf(z));
    if (stuck) return warn(text, { again: true });
    if (r.over > SHOVE) return warn(text);
    if (pushing === text) return;
    pushing = text;
    clearTimeout(pushT);
    pushT = setTimeout(() => warn(text), PATIENCE);
  }
  let warnTimer = 0;
  let lastWarn = "";
  function warn(text, { again = false } = {}) {
    clearTimeout(warnTimer);
    if (text !== lastWarn || again) {
      // a live region speaks only when its words change: clear it first to say the same thing twice
      el.warn.textContent = "";
      lastWarn = text;
      setTimeout(() => lastWarn === text && (el.warn.textContent = text), again ? 60 : 0);
    }
    root.classList.add("is-warned");
    warnTimer = setTimeout(() => {
      root.classList.remove("is-warned");
      el.warn.textContent = lastWarn = "";
    }, WARN);
  }
  function hush() {
    clearTimeout(pushT);
    clearTimeout(warnTimer);
    pushing = lastWarn = "";
    el.warn.textContent = "";
    root.classList.remove("is-warned");
  }

  let drag = null;
  handles.addEventListener("pointerdown", (e) => {
    const hd = e.target.closest(".take__handle");
    if (!hd || !st.hang || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    const z = hd.dataset.z === "time" ? "time" : +hd.dataset.z;
    choose(z);
    hd.setPointerCapture?.(e.pointerId);
    const r = frameEl.getBoundingClientRect();
    const from = [...get(z)];
    if (z !== "time") from[1] = rideOf(st.hang.scene, z, from);
    drag = { id: e.pointerId, z, hd, x: e.clientX, y: e.clientY, s: st.hang.frame.W / r.width, from };
    hd.classList.add("is-drag");
    root.classList.add("is-dragging");
  });
  handles.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    move(drag.z, [drag.from[0] + (e.clientX - drag.x) * drag.s, drag.from[1] + (e.clientY - drag.y) * drag.s], { give: true });
  });
  const drop = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { z, hd } = drag;
    drag = null;
    clearTimeout(pushT);
    pushing = "";
    hd.classList.remove("is-drag");
    root.classList.remove("is-dragging");
    // let go past the frame's limit: it settles back onto it
    const h = st.hang;
    const at = get(z);
    const r = z === "time" ? limitTime(h.frame, st.clock, at) : limit(h.scene, h.frame, z, at[0], at[1]);
    glideTo(z, at, r.at, 0.32);
    placeHandles();
    setTimeout(keep, calm ? 0 : 340);
    say(z, r.at);
  };
  handles.addEventListener("pointerup", drop);
  handles.addEventListener("pointercancel", drop);

  for (const ev of ["pointerdown", "blur"]) frameEl.addEventListener(ev, () => frameEl.classList.remove("is-keys"));
  frameEl.addEventListener("keydown", (e) => {
    if (!st.hang || e.altKey || e.metaKey || e.ctrlKey) return;
    frameEl.classList.add("is-keys"); // show the chosen plane's marks while the keys move it
    const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const d = dirs[e.key];
    if (d && st.sel != null) {
      e.preventDefault();
      const n = NUDGE * (e.shiftKey ? 6 : 1);
      const at = [...get(st.sel)];
      if (st.sel !== "time") at[1] = rideOf(st.hang.scene, st.sel, at);
      const r = move(st.sel, [at[0] + d[0] * n, at[1] + d[1] * n], { keys: true });
      keep();
      say(st.sel, r.at);
    } else if (d && !choices().length) {
      // nothing here moves: say so once, rather than nothing at all
      e.preventDefault();
      const none = el.none.textContent.trim();
      if (el.say.textContent !== none) el.say.textContent = none;
    } else if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
      e.preventDefault();
      const list = choices();
      if (list.length) choose(list[(list.indexOf(st.sel) + 1) % list.length], { announce: true });
    } else if (e.key === "Home" && st.sel != null) {
      e.preventDefault();
      putBack([st.sel]);
    }
  });

  // what a screen reader hears after a move: where the plane is against where it was painted (the time: where it
  // was first hung)
  let sayTimer = 0;
  function say(z, at) {
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => {
      const h = st.hang;
      if (!h || (z === "time" && !st.clock)) return;
      const ref = z === "time" ? st.clock.home : [0, 0];
      const dx = Math.round(at[0] - ref[0]);
      const dy = Math.round(at[1] - ref[1]);
      const part = (v, a, b) => (v ? `${Math.abs(v)} px ${v < 0 ? a : b}` : "");
      const where = [part(dx, "left", "right"), part(dy, "up", "down")].filter(Boolean).join(" and ");
      const of = z === "time" ? "where it was first hung" : "where it was painted";
      el.say.textContent = `${cap(nameOf(z))}: ${where ? `${where} of ${of}` : `exactly ${of}`}.`;
    }, 450);
  }

  // ── the controls ──
  const choices = () => [...(st.hang ? st.hang.scene.layers.filter((L) => L.free).map((L) => L.z) : []), ...(st.time ? ["time"] : [])];
  function choose(z, { announce = false } = {}) {
    st.sel = z;
    for (const r of $$('input[name="take-plane"]', root)) r.checked = r.value === String(z);
    placeHandles();
    if (announce) el.say.textContent = `${cap(nameOf(z))} selected.`;
  }
  function planeList() {
    const list = choices();
    el.planes.replaceChildren(
      ...list.map((z) => {
        const lab = document.createElement("label");
        lab.className = "tab take__opt";
        const input = document.createElement("input");
        input.type = "radio";
        input.name = "take-plane";
        input.value = z;
        input.checked = String(z) === String(st.sel);
        input.addEventListener("change", () => input.checked && choose(z));
        const n = document.createElement("span");
        n.className = "take__opt-name";
        n.textContent = z === "time" ? "The time" : st.hang.scene.layers[z].label;
        const px = document.createElement("span");
        px.className = "take__opt-px";
        const after = st.hang.scene.cfg.time.after;
        px.textContent = z === "time" ? `Between planes ${after} and ${after + 1}` : `Plane ${z}`;
        lab.append(input, n, px);
        return lab;
      }),
    );
    el.none.hidden = list.length > 0;
    el.back.hidden = list.length === 0;
  }
  function putBack(zs = choices()) {
    const h = st.hang;
    if (!h || !zs.length) return;
    const want = curated(h.scene, h.frame);
    for (const z of zs) {
      if (z === "time") {
        if (st.clock) {
          st.clock.own = false;
          glideTo("time", [...st.clock.at], st.clock.home, 0.6);
        }
      } else glideTo(z, [...get(z)], want[z], 0.6);
    }
    if (zs.length === choices().length) {
      st.kept.delete(key());
      st.moved.delete(key());
    } else setTimeout(keep, calm ? 0 : 640);
    hush();
    el.say.textContent = zs.length > 1 ? "Hung again as curated." : `${cap(nameOf(zs[0]))} hung again as curated.`;
  }
  el.back?.addEventListener("click", () => putBack());

  // a new work or a new shape: what was said about the last one no longer holds
  const fresh = () => {
    hush();
    clearTimeout(sayTimer);
    el.say.textContent = "";
    el.status.textContent = "";
  };
  for (const r of $$('input[name="take-work"]', root))
    r.addEventListener("change", () => {
      if (!r.checked || r.value === st.id) return;
      keep();
      fresh();
      st.id = r.value;
      st.sel = null;
      showStill();
      rehang();
    });
  for (const r of $$('input[name="take-format"]', root))
    r.addEventListener("change", () => {
      if (!r.checked || r.value === st.shape) return;
      keep();
      fresh();
      const from = st.hang && st.hang.scene.id === st.id ? { ...st.hang.pos } : null;
      st.shape = r.value;
      rehang({ from });
    });

  // the still, cut about the focus as the backcloth will be: what shows while the planes come in (and without them)
  function showStill() {
    frameEl.classList.remove("is-live");
    const sc = SCENES[st.id];
    still.srcset = `assets/scenes/${st.id}-still-s.webp 1280w, assets/scenes/${st.id}-still-l.webp ${sc.frame[0]}w`;
    still.src = `assets/scenes/${st.id}-still-l.webp`;
    still.alt = ALT[st.id];
    still.style.objectPosition = `${(WORKS[st.id].focusX ?? sc.focus[0]) * 100}% ${WORKS[st.id].focusY * 100}%`;
  }

  // every word that depends on the work and the shape
  function words() {
    const h = st.hang;
    if (!h) return;
    const { frame, scene } = h;
    const sc = SCENES[st.id];
    const T = scene.cfg.time;
    for (const [shape, a] of Object.entries(SHAPES)) {
      const out = $(`[data-px="${shape}"]`, root);
      if (out) {
        const { W, H } = honest(st.id, a);
        out.textContent = `${W} × ${H}`;
      }
    }
    el.size.textContent = `${frame.W} × ${frame.H}`;
    el.honest.textContent =
      frame.by === "height"
        ? `The painting's own height, ${frame.H} px. Your screen may enlarge it; we won't.`
        : `The painting's own width, ${frame.W} px: ${SHAPE_NAME[st.shape]} is wider than it was painted, so the top and the foot are trimmed instead. Your screen may enlarge it; we won't.`;
    el.word.textContent = T.word === "him" ? "him" : `the ${T.word}`;
    el.timeNote.textContent = `Set in Cormorant and hung between plane ${T.after} and plane ${T.after + 1}, so ${T.word === "him" ? "he stands" : `the ${T.word} ${T.word.endsWith("s") ? "stand" : "stands"}`} in front of it. In the download it stops: the time you took it home.`;
    el.aodField.hidden = st.id !== "figure";
    frameEl.classList.toggle("is-aod", aodOn());
    const free = scene.layers.filter((L) => L.free);
    const timeHint = st.time ? (free.length ? " The time moves too." : " Only the time moves.") : "";
    const rest = free.length ? " The rest is cut to fit, never enlarged." : " The wall is cut to fit, never enlarged.";
    el.hint.textContent = `${HINT[st.id]}${timeHint}${rest}`;
    planeList();
    const freeSay = free.length ? `Free to move: ${free.map((L) => `the ${L.cfg.name}`).join(" and ")}.` : "Neither plane moves.";
    const timeSay = st.time && st.clock ? ` The time, ${st.clock.text}, hangs behind ${T.word === "him" ? "the figure" : `the ${T.word}`}.` : "";
    el.desc.textContent = `${ALT[st.id]} Re-hung for ${SHAPE_NAME[st.shape]} at ${frame.W} × ${frame.H} pixels, the rest cut to fit about the painting's focus. ${freeSay}${timeSay}${aodOn() ? " Shown in one bit, as an always-on display would." : ""}${choices().length ? " The arrow keys move the selected plane, with Shift further; Enter selects the next; Home puts it back." : ""}`;
    frameEl.setAttribute("aria-label", `Re-hang preview: ${sc.title}, ${frame.W} × ${frame.H}`);
  }

  // ── the checklist and the red dots ──
  for (const a of $$("[data-take]", root)) a.addEventListener("click", () => take(a.dataset.take));
  const tally = () => {
    const n = $("[data-taken-n]", root);
    if (n) n.textContent = taken.size;
    for (const s of $$("[data-taken-say]", root)) s.textContent = taken.has(s.dataset.takenSay) ? ", taken home" : "";
  };
  tally();
  on("taken", tally);

  // ── start when the room is near: the planes load, the wall is hung ──
  onScreen(
    root,
    (v) => {
      st.near = v;
      if (v && !st.hang) {
        showStill();
        rehang({ glide: false });
      }
    },
    "100% 0px",
  );
}

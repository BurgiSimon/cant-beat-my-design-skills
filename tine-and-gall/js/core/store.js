// The one clock. Each ticker frame it reads the scroll once, works out the section, the transition progress P and
// every plate's T, and pushes them (with the sheets' and rows' rects, from offsets cached on resize) to the bath.
import { gsap } from "gsap";
import { clamp, smoothstep, PLATES, env, qsa, debounce } from "./util.js";

const html = document.documentElement;
const listeners = new Map();

const state = {
  scroll: 0,
  vw: innerWidth,
  vh: innerHeight, // the plate clock's viewport: only changes when the width does
  maxScroll: 1,
  section: 0,
  sectionId: "cover",
  plate: 0,
  P: 0,
  lay: 0,
  lift: 0,
  a: 0,
  b: 0,
  Ta: PLATES[0].tEnd,
  Tb: PLATES[0].tEnd,
  T: PLATES.map((p) => p.tEnd),
  skin: 1,
  night: 0,
  progress: 0,
  tray: { x: 20, y: 76, w: innerWidth - 40, h: innerHeight - 104 },
  phone: env.phone,
  calm: env.calm,
  coverT: PLATES[0].tEnd, // the intro drives this while it throws the cover
  jump: null, // a programmatic jump: the bath cuts to its plate
  gliding: false, // a long programmatic glide (the rewind): no captures
  cut: false,
  pointer: { x: -1, y: -1, inside: false, inTray: false },
  frame: 0,
};

const sections = []; // { id, el, plate, top, h, H }
const sheets = []; // cached sheet geometry and per-sheet state
const rows = []; // VI's index rows, registered by edge.js
let bath = null;
let scrollApi = null;
let cutFrames = 0;
// the reader's place, kept each frame while the layout is settled (a resize lands back on it)
let place = null;
let resizing = false;
let snapFrames = 0; // a snapped jump (deep link, __tg.goto): the bath changes plate with no lift at all

export const store = {
  state,
  sections,
  sheets,
  rows,
  onScreen: [], // this frame's sheets on the tray (viewport rects), as sent to the bath
  on(type, fn) {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type).add(fn);
    return () => store.off(type, fn);
  },
  off(type, fn) {
    listeners.get(type)?.delete(fn);
  },
  emit(type, data) {
    listeners.get(type)?.forEach((fn) => {
      try {
        fn(data, state);
      } catch (e) {
        console.warn(`[tine-and-gall] ${type} listener failed:`, e);
      }
    });
  },
  init({ bath: b, scroll }) {
    bath = b;
    scrollApi = scroll;
    setVh(innerHeight);
    store.measure();
    let lastW = innerWidth;
    // the reader's place (section and progress through it) as it was before the first resize event of a burst
    let held = null;
    const onResize = debounce(() => {
      const wChanged = innerWidth !== lastW;
      lastW = innerWidth;
      state.phone = env.phone;
      // the plate clock never re-times when a phone's URL bar comes and goes
      if (wChanged || !state.vh) setVh(innerHeight);
      bath.resize();
      store.measure();
      // a new width re-lays every section: land on the same section at the same progress, and let the bath cut
      if (wChanged && held && !state.jump) store.goto(held.id, held.p, { glide: false });
      held = null;
      resizing = false;
      store.emit("resize", { widthChanged: wChanged });
    }, 150);
    addEventListener("resize", () => {
      // the place as of the last frame: by the time this event fires the page has already re-laid out at the new
      // width (and the browser may have moved scrollY), while the cached section tops are still the old ones
      held = held || place || store.anchor();
      resizing = true;
      onResize();
    });
    // a devicePixelRatio change with no CSS resize (a window dragged to a Retina screen, a zoom with no reflow) re-sizes
    // the bath too. Read once a frame: a resolution media query does not fire in every browser (or under emulation).
    let dpr = devicePixelRatio;
    store.on("frame", () => {
      if (devicePixelRatio === dpr) return;
      dpr = devicePixelRatio;
      onResize();
    });
    // late content (fonts, thumbnails) changes heights: re-measure
    const ro = new ResizeObserver(debounce(() => store.measure(), 120));
    ro.observe(document.querySelector("main"));
    // and a sheet that grows on its own (the docket's prediction, a sticky card) without moving the page: the bath
    // paints the paper from these rects, so text would otherwise run off the painted sheet
    qsa("[data-sheet]").forEach((el) => ro.observe(el));
    document.fonts?.ready.then(() => store.measure());
  },
  setBath(b) {
    bath = b;
  },
  setTray(r) {
    state.tray = r;
  },
  // read the layout once: section tops, card holds, sheet and row offsets (never per frame)
  measure() {
    state.phone = env.phone;
    const vh = state.vh;
    const tray = state.tray;
    const trayBottom = tray.y + tray.h;
    // 1 · each chapter's card holds still long enough that the section keeps its authored height
    for (const sec of qsa(".sec--chapter")) {
      const stick = sec.querySelector(":scope > .stick");
      const sheet = stick?.firstElementChild;
      if (!stick || !sheet) continue;
      if (state.phone) {
        stick.style.height = "";
        sheet.style.removeProperty("--stick-at");
        continue;
      }
      const H = parseFloat(sec.dataset.h || "2") * vh;
      const cs = getComputedStyle(sec);
      const pads = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      let slips = 0;
      for (const s of sec.querySelectorAll(":scope > .sheet--slip")) slips += s.offsetHeight + parseFloat(getComputedStyle(s).marginTop);
      const sh = sheet.offsetHeight;
      stick.style.height = `${Math.max(sh + 0.3 * vh, H - pads - slips)}px`;
      // a card taller than the tray sticks by its foot, so it can be read to the end
      const stickTop = tray.y + 36;
      const avail = trayBottom - stickTop - 18;
      if (sh > avail) sheet.style.setProperty("--stick-at", `${Math.round(trayBottom - 18 - sh)}px`);
      else sheet.style.removeProperty("--stick-at");
    }
    // 2 · sticky offsets as CSS resolves them (read before sticky is switched off for measuring)
    const sheetEls = qsa("[data-sheet]");
    const stickAt = sheetEls.map((el) => {
      const cs = getComputedStyle(el);
      return cs.position === "sticky" ? parseFloat(cs.top) || 0 : null;
    });
    // 3 · natural positions, with sticky off for one layout
    html.classList.add("tg-measuring");
    const sy = scrollY;
    sections.length = 0;
    for (const el of qsa("main > .sec, body > .sec")) {
      const r = el.getBoundingClientRect();
      sections.push({ id: el.id, el, plate: +el.dataset.plate || 0, top: r.top + sy, h: r.height, H: parseFloat(el.dataset.h || "0") });
    }
    sections.sort((p, q) => p.top - q.top);
    const old = new Map(sheets.map((c) => [c.el, c]));
    sheets.length = 0;
    sheetEls.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const c = old.get(el) || { el, lay: 0, laid: false, wick: 0, hover: null, locked: false, tween: null, out: { x: 0, y: 0, w: 0, h: 0, lay: 0, wick: 0, hover: null } };
      c.docTop = r.top + sy;
      c.x = r.left;
      c.w = r.width;
      c.h = r.height;
      c.sticky = stickAt[i] !== null;
      c.stickAt = stickAt[i] ?? 0;
      if (c.sticky) {
        const p = el.parentElement.getBoundingClientRect();
        c.wrapBottom = p.bottom + sy;
      }
      c.nopaint = el.hasAttribute("data-nopaint");
      sheets.push(c);
    });
    for (const r of rows) {
      const b = r.el.getBoundingClientRect();
      r.docTop = b.top + sy;
      r.x = b.left;
      r.w = b.width;
      r.h = b.height;
    }
    html.classList.remove("tg-measuring");
    state.maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    store.emit("measure", state);
  },
  // where a section (and p of its height) sits in the scroll
  yFor(id, p = 0) {
    const s = sections.find((q) => q.id === id);
    if (!s) return 0;
    return clamp(s.top + p * s.h, 0, state.maxScroll);
  },
  sectionIndex(id) {
    return sections.findIndex((q) => q.id === id);
  },
  // where the reader is: the section under the viewport's top and the progress through it (survives a re-layout)
  anchor(s = scrollY) {
    if (!sections.length) return null;
    let q = sections[0];
    for (const x of sections) if (x.top <= s + 1) q = x;
    return { id: q.id, p: clamp((s - q.top) / Math.max(1, q.h), 0, 0.999) };
  },
  // a jump the store did not glide (a native hash or focus jump): the bath cuts and the line is populated
  markJump() {
    cutFrames = Math.max(cutFrames, 2);
  },
  // jump to a section: glide (Lenis 1.2 s, the bath cuts behind a single lift) or snap (tests, deep links)
  goto(id, p = 0, { glide = false, duration = 1.2, snap = !glide } = {}) {
    const y = store.yFor(id, p);
    const idx = store.sectionIndex(id);
    if (idx < 0) return Promise.resolve();
    const plate = sections[idx].plate;
    if (!glide || state.calm || !scrollApi?.lenis) {
      state.jump = null;
      scrollApi?.to(y, { immediate: true });
      cutFrames = 2;
      if (snap) snapFrames = 2;
      store.emit("landed", { id, plate });
      return Promise.resolve();
    }
    state.jump = { idx, y };
    return new Promise((res) => {
      scrollApi.to(y, {
        duration,
        easing: (t) => 1 - Math.pow(2, -10 * t),
        onComplete: () => {
          // hold the jump one more frame, so the last section change of the glide is still read as part of it
          requestAnimationFrame(() => {
            state.jump = null;
            store.emit("landed", { id, plate });
            res();
          });
        },
      });
    });
  },
  // a small glide within the current section (no plate change, so no cut)
  nudge(dy, { duration = 0.7 } = {}) {
    const y = clamp(scrollY + dy, 0, state.maxScroll);
    if (!scrollApi || Math.abs(dy) < 1) return Promise.resolve();
    if (state.calm || !scrollApi.lenis) {
      scrollApi.to(y, { immediate: true });
      return Promise.resolve();
    }
    return new Promise((res) => scrollApi.to(y, { duration, easing: (t) => 1 - Math.pow(2, -10 * t), onComplete: res }));
  },
  setSkin(v) {
    if (state.skin === v) return;
    state.skin = v;
    bath?.setSkin(v);
    store.emit("skin", v);
  },
  sheetRect(c, s = state.scroll) {
    let y = c.docTop - s;
    if (c.sticky && y < c.stickAt) y = Math.min(c.stickAt, c.wrapBottom - c.h - s);
    return y;
  },
  tick(time, dt) {
    state.frame++;
    const prev = state.scroll;
    const s = (state.scroll = scrollY);
    const vh = state.vh;
    // more than a viewport and a half in one frame is a jump (a hash, a focus, find-in-page), never a scroll: cut
    if (state.frame > 2 && !state.jump && Math.abs(s - prev) > 1.5 * vh) cutFrames = Math.max(cutFrames, 2);
    const n = sections.length;
    if (!n) return;
    if (!resizing) place = store.anchor(s);
    state.progress = clamp(s / state.maxScroll);
    state.night = clamp((s - (state.maxScroll - 0.8 * vh)) / (0.8 * vh));

    // each section's T: viewports since its top reached the viewport top (phones: normalised to the section)
    const T = state.T;
    for (let i = n - 1; i >= 0; i--) {
      const q = sections[i];
      const end = PLATES[q.plate]?.tEnd ?? 1;
      let t;
      if (state.calm) t = end;
      else if (q.plate === 0) t = state.coverT;
      // phones: the plate blooms in its first window of open water (0.75 vh), above the card, where it is seen
      else if (state.phone) t = clamp((s - q.top) / (0.75 * vh)) * end;
      else t = (s - q.top) / vh;
      q.T = t;
      // order and night share the finale's plate: the first of them owns its T
      T[q.plate] = t;
    }

    // the current section changes at P = 0.5 of the boundary into it
    let cur = 0;
    for (let i = 1; i < n; i++) if (s >= sections[i].top - 0.5 * vh) cur = i;
    // the boundary being crossed (if any): P in (0, 1), and only between different plates
    let k = -1;
    let P = 0;
    for (let i = n - 1; i >= 1; i--) {
      const p = clamp((s - (sections[i].top - vh)) / vh);
      if (p > 0 && p < 1 && sections[i].plate !== sections[i - 1].plate) {
        k = i;
        P = p;
        break;
      }
    }
    // calm: no fronts; the plate simply changes at P = 0.5 (a cut the engine crossfades)
    if (state.calm) {
      k = -1;
      P = 0;
    }
    const lift = smoothstep(0.54, 0.92, P);
    state.P = P;
    state.lay = smoothstep(0.08, 0.46, P);
    state.lift = lift;

    let a, Ta, b, Tb;
    const jumping = !!state.jump;
    if (jumping) {
      // the plates in between are skipped: the bath cuts to the destination behind one lift
      const q = sections[state.jump.idx];
      a = b = q.plate;
      Ta = Tb = state.calm ? PLATES[q.plate].tEnd : q.plate === 0 ? state.coverT : (state.jump.y - q.top) / vh;
      P = 0;
    } else if (k > 0) {
      a = sections[k - 1].plate;
      Ta = sections[k - 1].T;
      b = sections[k].plate;
      Tb = -0.35 * (1 - lift);
    } else {
      a = b = sections[cur].plate;
      Ta = Tb = sections[cur].T;
    }
    state.a = a;
    state.b = b;
    state.Ta = Ta;
    state.Tb = Tb;
    const cut = state.calm || jumping || cutFrames > 0;
    const snap = snapFrames > 0;
    if (cutFrames > 0) cutFrames--;
    if (snapFrames > 0) snapFrames--;
    state.cut = cut;

    if (cur !== state.section) {
      const from = state.section;
      state.section = cur;
      state.sectionId = sections[cur].id;
      state.plate = sections[cur].plate;
      store.emit("section", { from, to: cur, dir: cur > from ? 1 : -1, fromPlate: sections[from]?.plate, plate: state.plate, jump: jumping || cut, snap });
    }
    const curT = sections[cur].T;
    const end = PLATES[state.plate]?.tEnd ?? 1;
    if (!state._done && curT >= end) {
      state._done = true;
      store.emit("plateDone", state.plate);
    } else if (state._done && curT < end - 0.05) state._done = false;

    bath.setTray(state.tray);
    bath.setScroll({ a, Ta, b, Tb, P, dialect: b, cut, snap });
    store.onScreen = frameSheets(s, dt);
    bath.setSheets(store.onScreen);
    bath.setRows(frameRows(s));
    bath.setNight(state.night);
  },
};

function setVh(h) {
  state.vh = h;
  state.vw = innerWidth;
  html.style.setProperty("--vh", `${h}px`);
}

// the ≤ 8 sheets on screen this frame, laid as they enter and reset once they are below the fold again
const outSheets = [];
function frameSheets(s, dt) {
  outSheets.length = 0;
  const { tray } = state;
  const top = tray.y;
  const bottom = tray.y + tray.h;
  const px = state.pointer.x;
  const py = state.pointer.y;
  const k = 1 - Math.exp(-(dt / 1000) * 2.2);
  for (const c of sheets) {
    const y = store.sheetRect(c, s);
    if (y > innerHeight + 40 && !c.locked) {
      // gone below: the next entrance lays it again
      if (c.laid) {
        c.tween?.kill();
        c.lay = 0;
        c.laid = false;
        store.emit("sheet:reset", c);
      }
      writeLay(c);
      continue;
    }
    if (y + c.h < top || y > bottom) continue;
    if (!c.laid && !c.locked && y < bottom - 0.06 * state.vh) {
      c.laid = true;
      if (state.calm) c.lay = 1;
      else c.tween = gsap.to(c, { lay: 1, duration: 0.9, ease: "expo.out" });
      store.emit("sheet:laid", c);
    }
    writeLay(c);
    const over = !!state.pointer.inTray && px >= c.x && px <= c.x + c.w && py >= y && py <= y + c.h;
    // paper does not un-absorb: wicking only deepens
    if (over) c.wick += (1 - c.wick) * k;
    const o = c.out;
    o.x = c.x;
    o.y = y;
    o.w = c.w;
    o.h = c.h;
    o.lay = c.lay;
    o.wick = c.wick;
    o.hover = over ? [px, py] : null;
    c.y = y;
    if (outSheets.length < 8) outSheets.push(o);
  }
  return outSheets;
}

// the DOM card follows its paper: --lay clips the contents to the laid part (written only when it changes)
function writeLay(c) {
  const v = Math.round(c.lay * 1000) / 1000;
  if (c._lay === v) return;
  c._lay = v;
  c.el.style.setProperty("--lay", String(v));
}

const outRows = [];
function frameRows(s) {
  outRows.length = 0;
  const { tray } = state;
  for (const r of rows) {
    if (r.el.hidden || !r.w) continue;
    const y = r.docTop - s;
    if (y + r.h < tray.y || y > tray.y + tray.h) continue;
    if (outRows.length >= 8) break;
    r.out = r.out || { x: 0, y: 0, w: 0, h: 0, plate: 0, dip: null };
    r.out.x = r.x;
    r.out.y = y;
    r.out.w = r.w;
    r.out.h = r.h;
    r.out.plate = r.plate;
    r.out.dip = r.dip;
    r.y = y;
    outRows.push(r.out);
  }
  return outRows;
}

// One pointer state machine on the tray layer (the water: anything that is not a sheet, link, button, input, label or
// [role=button]). A quick release throws a drop, movement is the pressed stylus, a still hold charges a sheet and
// commits a Pull at lay 0.72. Touch: tap = drop, a horizontal drag = stylus (vertical stays native scroll),
// long-press = charge. Keyboard: Enter on the focused tray = a drop at the centre, Space held = charge.
import { gsap } from "gsap";
import { store } from "./store.js";
import { env, PLATES } from "./util.js";

const NOT_WATER = 'a, button, input, select, textarea, label, summary, [role="button"], [data-sheet], [data-nopaint], .glassine, .hdr, .readouts, .proof';
const CLICK_MS = 180;
const SLOP = 6;
const TOUCH_SLOP = 8;
const LONG_PRESS = 450;
const COMMIT = 0.72;

export function createGesture({ bath, onCommit, onTriple, onDrop }) {
  const html = document.documentElement;
  const st = store.state;
  st.charge = 0;
  st.stylusM = 0;
  st.nextPig = 0;
  let pigCycle = 0;
  let mode = "idle"; // idle | pressed | drag | charging | committed | scroll
  let press = null;
  let chargeTw = null;
  let holdTimer = 0;
  let lastX = -1;
  let lastY = -1;
  let clicks = [];
  let lastType = "mouse";
  let enabled = false;
  const charge = { v: 0 };

  const isPrint = () => st.skin < 0.5;
  const inTray = (x, y) => {
    const t = st.tray;
    return x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h;
  };
  const onWater = (e) => inTray(e.clientX, e.clientY) && !(e.target instanceof Element && e.target.closest(NOT_WATER));

  // the pigment the next drop will be: cycles through the live plate's palette (cover: 04, 07, 03, 01)
  const palette = () => (st.plate === 0 ? [4, 7, 3, 1] : PLATES[st.plate]?.pigs || [4]);
  const peekPig = () => palette()[pigCycle % palette().length];
  st.nextPig = peekPig();

  function forward(x, y, down, inside) {
    bath.pointer({ x, y, down, inside, t: performance.now() / 1000 });
  }

  function throwAt(x, y) {
    if (!enabled || isPrint()) return;
    const pig = peekPig();
    pigCycle++;
    st.nextPig = peekPig();
    const r = st.tray.h * 0.034 * (0.8 + Math.random() * 0.45);
    const id = bath.throwDrop(x, y, { pigment: pig - 1, r, grow: st.calm ? 0 : 0.45 });
    onDrop?.({ x, y, pigment: pig, id });
    store.emit("drop", { x, y, pigment: pig, id });
  }

  function startCharge() {
    if (!enabled) return;
    mode = "charging";
    html.classList.add("is-laying");
    chargeTw?.kill();
    chargeTw = gsap.to(charge, {
      v: 1,
      duration: (1 - charge.v) * 1.0,
      ease: "power2.inOut",
      onUpdate: () => {
        st.charge = charge.v;
        bath.charge(charge.v);
        if (charge.v >= COMMIT && mode === "charging") commit();
      },
    });
    store.emit("charge", { on: true, x: press.x, y: press.y });
  }
  function releaseCharge() {
    html.classList.remove("is-laying");
    chargeTw?.kill();
    chargeTw = gsap.to(charge, {
      v: 0,
      duration: Math.max(0.2, charge.v * 0.6),
      ease: "power2.out",
      onUpdate: () => {
        st.charge = charge.v;
        bath.charge(charge.v);
      },
    });
    store.emit("charge", { on: false });
  }
  function commit() {
    mode = "committed";
    chargeTw?.kill();
    html.classList.remove("is-laying");
    const at = { x: press.x, y: press.y };
    // the sheet is down: let the charge go quietly while the Pull takes over
    gsap.to(charge, { v: 0, duration: 0.5, ease: "power2.out", onUpdate: () => ((st.charge = charge.v), bath.charge(charge.v)) });
    store.emit("charge", { on: false, committed: true });
    onCommit?.(at);
  }

  function down(e) {
    lastType = e.pointerType;
    if (!enabled || e.button > 0 || !e.isPrimary) return;
    if (!onWater(e)) return;
    press = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, type: e.pointerType };
    mode = "pressed";
    clearTimeout(holdTimer);
    if (e.pointerType === "touch") {
      // a long press lays the sheet; the ring shows from 200 ms so the wait never feels dead
      holdTimer = setTimeout(() => mode === "pressed" && store.emit("charge", { on: true, pending: true, x: press.x, y: press.y }), 200);
      holdTimer = setTimeout(() => mode === "pressed" && startCharge(), LONG_PRESS);
    } else {
      holdTimer = setTimeout(() => mode === "pressed" && !isMoved() && startCharge(), CLICK_MS);
    }
  }
  let curX = 0;
  let curY = 0;
  const isMoved = () => press && Math.hypot(curX - press.x, curY - press.y) > SLOP;

  function move(e) {
    lastType = e.pointerType;
    curX = e.clientX;
    curY = e.clientY;
    const over = onWater(e);
    st.pointer.x = curX;
    st.pointer.y = curY;
    st.pointer.inside = over;
    // over the tray at all (a card included): the sheets wick where the pointer rests on them
    st.pointer.inTray = inTray(curX, curY);
    // the stylus's travel over the water, at the tray's real scale (70 cm wide)
    if (over && lastX >= 0 && !isPrint()) st.stylusM += (Math.hypot(curX - lastX, curY - lastY) * 0.7) / st.tray.w;
    lastX = curX;
    lastY = curY;
    if (!enabled) return;
    if (press && e.pointerId === press.id) {
      const dx = curX - press.x;
      const dy = curY - press.y;
      if (press.type === "touch" && mode === "pressed") {
        if (Math.hypot(dx, dy) > TOUCH_SLOP) {
          clearTimeout(holdTimer);
          store.emit("charge", { on: false });
          if (Math.abs(dx) > 1.4 * Math.abs(dy)) mode = "drag";
          else {
            mode = "scroll";
            return;
          }
        }
      } else if ((mode === "pressed" || mode === "charging") && Math.hypot(dx, dy) > SLOP) {
        clearTimeout(holdTimer);
        if (mode === "charging") releaseCharge();
        mode = "drag";
      }
    }
    if (isPrint()) {
      forward(curX, curY, false, false);
      return;
    }
    forward(curX, curY, mode === "drag", over || mode === "drag");
  }

  function up(e) {
    if (!press || e.pointerId !== press.id) return;
    clearTimeout(holdTimer);
    const dt = performance.now() - press.t;
    const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y);
    const wasMode = mode;
    if (wasMode === "charging") releaseCharge();
    else if (wasMode === "pressed") store.emit("charge", { on: false });
    if ((wasMode === "pressed" && dt < (press.type === "touch" ? LONG_PRESS : CLICK_MS + 40) && moved < (press.type === "touch" ? TOUCH_SLOP : SLOP)) || (wasMode === "charging" && charge.v < 0.08 && moved < SLOP)) {
      click(press.x, press.y);
    }
    if (wasMode === "drag") forward(e.clientX, e.clientY, false, onWater(e));
    press = null;
    mode = "idle";
  }
  function cancel(e) {
    if (!press || e.pointerId !== press.id) return;
    clearTimeout(holdTimer);
    if (mode === "charging") releaseCharge();
    store.emit("charge", { on: false });
    press = null;
    mode = "idle";
  }

  function click(x, y) {
    const now = performance.now();
    clicks = clicks.filter((c) => now - c.t < 1200 && Math.hypot(c.x - x, c.y - y) < 24);
    clicks.push({ x, y, t: now });
    if (isPrint()) {
      if (clicks.length >= 3) {
        clicks = [];
        store.emit("say", { text: "You can't draw on a dry sheet.", x, y });
      }
      return;
    }
    throwAt(x, y);
    if (clicks.length >= 3) {
      clicks = [];
      onTriple?.({ x, y });
    }
  }

  addEventListener("pointerdown", down, { passive: true });
  addEventListener("pointermove", move, { passive: true });
  addEventListener("pointerup", up, { passive: true });
  addEventListener("pointercancel", cancel, { passive: true });
  document.addEventListener("pointerleave", () => {
    st.pointer.inside = false;
    st.pointer.inTray = false;
    forward(st.pointer.x, st.pointer.y, false, false);
  });
  // a press on the water is a stylus, not a text selection: a drag (or a triple-click) would otherwise select the
  // copy on the cards it passes
  document.addEventListener("selectstart", (e) => {
    if (press && press.type !== "key" && press.type !== "pill") e.preventDefault();
  });
  // the long press must not open the callout or the context menu, on the water only
  addEventListener("contextmenu", (e) => {
    if (lastType === "touch" && onWater(e)) e.preventDefault();
  });

  // keyboard on the focused tray: Enter = a drop at the centre, Space held = charge
  const tray = document.querySelector(".tray-focus");
  tray?.addEventListener("keydown", (e) => {
    if (!enabled) return;
    const c = { x: st.tray.x + st.tray.w / 2, y: st.tray.y + st.tray.h / 2 };
    if (e.key === "Enter") {
      e.preventDefault();
      click(c.x, c.y);
    } else if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      if (e.repeat || mode !== "idle") return;
      press = { ...c, t: performance.now(), id: "key", type: "key" };
      startCharge();
    }
  });
  tray?.addEventListener("keyup", (e) => {
    if ((e.key === " " || e.code === "Space") && press?.id === "key") {
      if (mode === "charging") releaseCharge();
      press = null;
      mode = "idle";
    }
  });

  return {
    enable(v = true) {
      enabled = v;
    },
    get enabled() {
      return enabled;
    },
    // the header's PULL pill and the hidden "Pull a sheet" button commit at the tray's centre
    pullAtCentre() {
      const c = { x: st.tray.x + st.tray.w / 2, y: st.tray.y + st.tray.h / 2 };
      press = { ...c, t: performance.now(), id: "pill", type: "pill" };
      commit();
      press = null;
      mode = "idle";
    },
    throwAt,
    get pointerType() {
      return lastType;
    },
  };
}

export const isCoarse = () => env.coarse;

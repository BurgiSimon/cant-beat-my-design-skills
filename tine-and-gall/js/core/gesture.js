// One pointer state machine on the tray layer (the water: anything that is not a sheet, link, button, input, label or
// [role=button]). A quick release throws a drop, movement is the pressed stylus, a still hold charges a sheet and
// commits a Pull at lay 0.72. Touch: tap = drop, a horizontal drag = stylus (vertical stays native scroll),
// long-press = charge. Keyboard: Enter on the focused tray = a drop on open water, Space held = charge, Escape = put
// the sheet back.
//
// Hold vs drag is decided on rendered frames, never on a timer: pointer moves are delivered before each frame's rAF,
// so a check made in the frame sees every move up to that frame, however long the frame before it took. The charge
// is clocked by the same frames with a capped step, so a stalled main thread (a plate rebuild, a readback, a GC pause)
// can never jump it past the commit point: a Pull always takes about twenty rendered frames of a visibly closing ring.
import { gsap } from "gsap";
import { store } from "./store.js";
import { env, PLATES } from "./util.js";

const NOT_WATER = 'a, button, input, select, textarea, label, summary, [role="button"], [data-sheet], [data-nopaint], .glassine, .hdr, .readouts, .proof';
const CLICK_MS = 180; // a still press this long starts the charge
const SLOP = 6; // travel that turns a press into a stroke
const HOLD_SLOP = 4; // once the ring is closing, a smaller move already reads as a stroke
const TOUCH_SLOP = 8;
const LONG_PRESS = 450;
const RING_MS = 200; // touch: the ring shows this early so the wait never feels dead
const COMMIT = 0.72;
const CHARGE_S = 1.0; // the lay's whole run (power2.inOut), as if it were a 1 s tween
const MAX_STEP = 1 / 30; // no single frame advances the charge more than ~3 %
const MIN_HOLD_MS = 600; // wall time on the charge before it may commit
const MIN_FRAMES = 8; // and rendered frames, so the closing ring was seen

const ease = (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
const unease = (v) => (v < 0.5 ? Math.sqrt(v / 2) : 1 - Math.sqrt(2 * (1 - v)) / 2);

export function createGesture({ bath, onCommit, onTriple, onDrop }) {
  const html = document.documentElement;
  const st = store.state;
  st.charge = 0;
  st.stylusM = 0;
  st.nextPig = 0;
  let pigCycle = 0;
  let mode = "idle"; // idle | pressed | drag | charging | committed | scroll
  let press = null;
  let releaseTw = null;
  let lastX = -1;
  let lastY = -1;
  let curX = 0;
  let curY = 0;
  let clicks = [];
  let lastType = "mouse";
  let enabled = false;
  // p: the charge's linear progress (frame-clocked); v: the eased lay the bath and the cursor read
  const charge = { p: 0, v: 0, t0: 0, last: 0, frames: 0, x: 0, y: 0 };

  const isPrint = () => st.skin < 0.5;
  const canPull = () => !bath.isNull && !html.classList.contains("no-gl");
  const inTray = (x, y) => {
    const t = st.tray;
    return x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h;
  };
  const onWater = (e) => inTray(e.clientX, e.clientY) && !(e.target instanceof Element && e.target.closest(NOT_WATER));
  const keyLike = () => press && (press.type === "key" || press.type === "pill");
  // the furthest the pointer has strayed from the press (coalesced moves included, so out-and-back still counts)
  const strayed = () => (keyLike() ? 0 : press ? press.max : 0);
  const fromCharge = () => (keyLike() ? 0 : Math.hypot(curX - charge.x, curY - charge.y));

  // the pigment the next drop will be: cycles through the live plate's palette (cover: 04, 07, 03, 01)
  const palette = () => (st.plate === 0 ? [4, 7, 3, 1] : PLATES[st.plate]?.pigs || [4]);
  const peekPig = () => palette()[pigCycle % palette().length];
  st.nextPig = peekPig();

  function forward(x, y, down, inside) {
    // a pressed stroke over the water (the sound's stirring hiss reads it)
    st.pointer.down = !!down;
    bath.pointer({ x, y, down, inside, t: performance.now() / 1000 });
  }

  function throwAt(x, y) {
    // without the bath the water is a still picture: a click there throws nothing and counts nothing
    if (!enabled || isPrint() || bath.isNull || document.documentElement.classList.contains("no-gl")) return;
    const pig = peekPig();
    pigCycle++;
    st.nextPig = peekPig();
    const r = st.tray.h * 0.034 * (0.8 + Math.random() * 0.45);
    const id = bath.throwDrop(x, y, { pigment: pig - 1, r, grow: st.calm ? 0 : 0.45 });
    onDrop?.({ x, y, pigment: pig, id });
    store.emit("drop", { x, y, pigment: pig, id });
  }

  function setCharge(v) {
    charge.v = v;
    st.charge = v;
    bath.charge(v);
  }

  function startCharge(now = performance.now()) {
    if (!enabled || !press) return;
    // without the bath there is no sheet to lay: a hold is simply nothing (a click still throws)
    if (!canPull()) {
      press.noCharge = true;
      return;
    }
    mode = "charging";
    html.classList.add("is-laying");
    releaseTw?.kill();
    releaseTw = null;
    // a charge re-taken while its last one is still letting go continues from where the ring is
    charge.p = unease(charge.v);
    charge.t0 = now;
    charge.last = now;
    charge.frames = 0;
    charge.x = curX;
    charge.y = curY;
    store.emit("charge", { on: true, x: press.x, y: press.y });
  }
  function releaseCharge() {
    html.classList.remove("is-laying");
    releaseTw?.kill();
    releaseTw = gsap.to(charge, {
      v: 0,
      duration: Math.max(0.2, charge.v * 0.6),
      ease: "power2.out",
      onUpdate: () => setCharge(charge.v),
    });
    store.emit("charge", { on: false });
  }
  function commit() {
    mode = "committed";
    html.classList.remove("is-laying");
    const at = { x: press.x, y: press.y };
    // the sheet is down: let the charge go quietly while the Pull takes over
    releaseTw?.kill();
    releaseTw = gsap.to(charge, { v: 0, duration: 0.5, ease: "power2.out", onUpdate: () => setCharge(charge.v) });
    store.emit("charge", { on: false, committed: true });
    // a key has no release to wait for (and may never send one if focus leaves): the press ends here
    if (keyLike()) {
      press = null;
      mode = "idle";
    }
    onCommit?.(at);
  }
  // let a press go without a drop or a Pull (Escape, focus lost, the tab hidden)
  function putBack(why) {
    if (!press) return;
    const was = mode;
    if (was === "charging") releaseCharge();
    else if (was === "pressed") store.emit("charge", { on: false });
    if (was === "drag") forward(curX, curY, false, false);
    press = null;
    mode = "idle";
    if (why && was === "charging") announce(why);
  }

  // every rendered frame: the hold starts here (after this frame's moves), and the charge advances by its capped step
  store.on("frame", () => {
    if (!press) return;
    const now = performance.now();
    if (mode === "pressed" && !press.noCharge) {
      press.frames++;
      const held = now - press.t0;
      if (press.type === "touch") {
        if (!press.ring && held >= RING_MS) {
          press.ring = true;
          if (canPull()) store.emit("charge", { on: true, pending: true, x: press.x, y: press.y });
        }
        if (held >= LONG_PRESS && press.frames >= 2) startCharge(now);
      } else if (held >= CLICK_MS && press.frames >= 2 && strayed() <= SLOP) startCharge(now);
    } else if (mode === "charging") {
      const step = Math.min(MAX_STEP, Math.max(0, now - charge.last) / 1000);
      charge.last = now;
      charge.frames++;
      charge.p = Math.min(1, charge.p + step / CHARGE_S);
      setCharge(ease(charge.p));
      const still = strayed() <= (press.type === "touch" ? TOUCH_SLOP : SLOP) && fromCharge() <= HOLD_SLOP;
      if (charge.v >= COMMIT && now - charge.t0 >= MIN_HOLD_MS && charge.frames >= MIN_FRAMES && still) commit();
    }
  });

  function down(e) {
    lastType = e.pointerType;
    if (!enabled || e.button > 0 || !e.isPrimary) return;
    if (!onWater(e)) return;
    curX = e.clientX;
    curY = e.clientY;
    press = { x: curX, y: curY, t0: performance.now(), ts: e.timeStamp, id: e.pointerId, type: e.pointerType, max: 0, frames: 0, ring: false, noCharge: false };
    mode = "pressed";
  }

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
      // every sample since the last frame, so a quick out-and-back is still travel
      const samples = e.getCoalescedEvents?.() || [];
      for (const s of samples) press.max = Math.max(press.max, Math.hypot(s.clientX - press.x, s.clientY - press.y));
      press.max = Math.max(press.max, Math.hypot(curX - press.x, curY - press.y));
      const dx = curX - press.x;
      const dy = curY - press.y;
      if (press.type === "touch" && mode === "pressed") {
        if (press.max > TOUCH_SLOP) {
          store.emit("charge", { on: false });
          if (Math.abs(dx) > 1.4 * Math.abs(dy)) mode = "drag";
          else {
            mode = "scroll";
            return;
          }
        }
      } else if (mode === "pressed" && press.max > SLOP) mode = "drag";
      else if (mode === "charging" && (press.max > SLOP || fromCharge() > HOLD_SLOP)) {
        // the ring was closing and the hand moved: it was a stroke after all
        releaseCharge();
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
    // the event clock, not the main thread's: a real click stays a click even if the page was busy
    const dt = e.timeStamp - press.ts;
    const touch = press.type === "touch";
    const still = Math.max(press.max, Math.hypot(e.clientX - press.x, e.clientY - press.y)) < (touch ? TOUCH_SLOP : SLOP);
    const wasMode = mode;
    if (wasMode === "charging") releaseCharge();
    else if (wasMode === "pressed") store.emit("charge", { on: false });
    if (still && ((wasMode === "pressed" && dt < (touch ? LONG_PRESS : CLICK_MS + 40)) || (wasMode === "charging" && charge.v < 0.08))) {
      click(press.x, press.y);
    }
    if (wasMode === "drag") forward(e.clientX, e.clientY, false, onWater(e));
    press = null;
    mode = "idle";
  }
  function cancel(e) {
    if (!press || e.pointerId !== press.id) return;
    putBack();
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

  function announce(text) {
    const a = document.getElementById("announce");
    if (a) a.textContent = text;
  }

  // open water for the keyboard: where the pointer last rested on the water, or the free point nearest the centre
  // (never under the cover label or a chapter card, where a drop would land unseen)
  function openWater() {
    const t = st.tray;
    const m = 28;
    const free = (x, y) => !store.onScreen.some((o) => o.lay > 0.02 && x > o.x - m && x < o.x + o.w + m && y > o.y - m && y < o.y + o.h + m);
    const p = st.pointer;
    if (p.inside && inTray(p.x, p.y) && free(p.x, p.y)) return { x: p.x, y: p.y };
    const cx = t.x + t.w / 2;
    const cy = t.y + t.h / 2;
    let best = null;
    let bd = Infinity;
    for (let i = 1; i < 16; i++) {
      for (let j = 1; j < 10; j++) {
        const x = t.x + (t.w * i) / 16;
        const y = t.y + (t.h * j) / 10;
        if (!free(x, y)) continue;
        const d = Math.hypot((x - cx) / t.w, (y - cy) / t.h);
        if (d < bd) {
          bd = d;
          best = { x, y };
        }
      }
    }
    return best || { x: cx, y: cy };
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
    if (press && !keyLike()) e.preventDefault();
  });
  // the long press must not open the callout or the context menu, on the water only
  addEventListener("contextmenu", (e) => {
    if (lastType === "touch" && onWater(e)) e.preventDefault();
  });
  // Escape puts the sheet back; losing the window or the tab mid-press does the same (the release would never come)
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && press && (mode === "pressed" || mode === "charging")) putBack("The sheet is put back.");
  });
  addEventListener("blur", () => putBack());
  document.addEventListener("visibilitychange", () => document.hidden && putBack());

  // keyboard on the focused tray: Enter = a drop on open water, Space held = charge
  const tray = document.querySelector(".tray-focus");
  tray?.addEventListener("keydown", (e) => {
    if (!enabled) return;
    if (e.key === "Enter") {
      e.preventDefault();
      const c = openWater();
      click(c.x, c.y);
    } else if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      if (e.repeat || mode !== "idle") return;
      const c = openWater();
      curX = c.x;
      curY = c.y;
      press = { ...c, t0: performance.now(), ts: e.timeStamp, id: "key", type: "key", max: 0, frames: 0, noCharge: false };
      mode = "pressed";
      startCharge();
      if (press?.noCharge) {
        press = null;
        mode = "idle";
      }
    }
  });
  tray?.addEventListener("keyup", (e) => {
    if ((e.key === " " || e.code === "Space") && press?.id === "key") putBack();
  });
  // Tab away mid-charge: keyup will go elsewhere, so the charge is let go here
  tray?.addEventListener("blur", () => press?.id === "key" && putBack());

  return {
    enable(v = true) {
      enabled = v;
      if (!v) putBack();
    },
    get enabled() {
      return enabled;
    },
    get mode() {
      return mode;
    },
    // the header's PULL pill and the hidden "Pull a sheet" button commit at the tray's centre
    pullAtCentre() {
      const c = { x: st.tray.x + st.tray.w / 2, y: st.tray.y + st.tray.h / 2 };
      press = { ...c, t0: performance.now(), ts: 0, id: "pill", type: "pill", max: 0, frames: 0 };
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

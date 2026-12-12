// What the shell does to every registered painting (core.addStage):
//   Wires         the planes hang on wires: the scroll's speed sets them swinging a little (d.set({ swing }), a damped
//                 spring, ≤ 0.012 rad), and they settle. Not under calm.
//   Hold to part  on stages registered with hold: true, a 500 ms press parts the planes (explode 0.32, a little orbit
//                 that follows the pointer) until release; then they fall back together and find their register in
//                 three 120 ms steps, as a print's blocks do. The first time ever, a polite note from the attendant.
import { html, calm, loop, damp, clamp, stages, on, emit, toast } from "./core.js";
import { SCENES } from "./scenes.js";

const SWING = 0.012; // rad: the most a plane swings on its wires
const FAST = 2400; // px/s of scroll that swings them that far
const HOLD_MS = 500;
const SLOP = 8; // px a press may wander before it is a drag or a scroll, not a hold
const EXPLODE = 0.32;
const ORBIT = 0.08; // rad, at the canvas's edge
const STEP_MS = 120; // a registration step
const FALL_MS = 420; // let go: the panes back together

export function stagesKit() {
  if (calm) return;
  wires();
  for (const s of stages) hold(s);
  // a stage registered is wired; a stage taken down has its listeners taken down with it (sections destroy and remake
  // their Dioramas as you walk, and a listener left behind would keep a destroyed one alive)
  on("stages", (s) => (stages.has(s) ? hold(s) : wired.get(s)?.abort()));
}

// ── wires: one spring for the whole page, driven by how fast the page is moving ──
function wires() {
  let at = scrollY; // the scroll, as of the last scroll event: read there, never in the frame, where other loops have
  // already written their styles and a read would make the browser lay the page out again on the spot
  let y = at;
  let v = 0; // px/s, damped
  let a = 0; // the swing, rad
  let w = 0; // its angular speed
  let stop = null;
  const set = (val) => {
    for (const s of stages) s.d.set({ swing: val });
  };
  const tick = (t, dt) => {
    if (dt <= 0) return;
    const ny = at;
    v = damp(v, (ny - y) / dt, 7, dt);
    y = ny;
    // the planes lag behind the page and swing back past their rest: a spring that rings two or three times
    const target = clamp(-v / FAST, -1, 1) * SWING;
    w += (-(a - target) * 70 - w * 5.2) * dt;
    a = clamp(a + w * dt, -SWING, SWING);
    set(a);
    if (Math.abs(v) < 2 && Math.abs(a) < 2e-5 && Math.abs(w) < 2e-4) {
      a = w = v = 0;
      set(0);
      stop();
      stop = null;
    }
  };
  addEventListener(
    "scroll",
    () => {
      at = scrollY;
      if (!stop) stop = loop(tick);
    },
    { passive: true },
  );
  // a jump (a deep link landing, a key to a room) is not speed
  on("scroll:jump", () => {
    y = at = scrollY;
    v = 0;
  });
}

// ── hold to part ──
let lastHold = 0; // when a hold ended (ms): the click that follows a release is not a click
addEventListener(
  "click",
  (e) => {
    if (performance.now() - lastHold < 350 && [...stages].some((s) => s.canvas === e.target)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },
  true,
);

const wired = new Map(); // stage → the AbortController of its listeners
function hold(s) {
  if (!s.hold || wired.has(s)) return;
  const ac = new AbortController();
  const signal = ac.signal;
  wired.set(s, ac);
  const { canvas } = s;
  canvas.classList.add("is-holdable");
  let press = null; // { id, x, y, timer }
  let parted = false;

  const orbit = (x, y) => {
    const r = canvas.getBoundingClientRect();
    const nx = clamp(((x - r.left) / r.width) * 2 - 1, -1, 1);
    const ny = clamp(((y - r.top) / r.height) * 2 - 1, -1, 1);
    return [nx * ORBIT, ny * ORBIT * 0.6];
  };
  const cancel = () => {
    if (!press) return;
    clearTimeout(press.timer);
    press = null;
    if (!parted) emit("hold", { state: "" });
  };
  const part = () => {
    if (!press || !stages.has(s)) return cancel();
    parted = true;
    s.d.set({ explode: EXPLODE, orbit: orbit(press.x, press.y) });
    emit("hold", { state: "part", stage: s });
    html.classList.add("is-parting");
    try {
      if (!localStorage.getItem("loggia:parted")) {
        localStorage.setItem("loggia:parted", "1");
        toast("Please don’t touch the paintings. Parting them is allowed.", { avoid: canvas });
      }
    } catch {}
  };
  const release = () => {
    const was = parted;
    cancel();
    if (!was) return;
    parted = false;
    lastHold = performance.now();
    html.classList.remove("is-parting");
    emit("hold", { state: "" });
    fall(s, () => register(s));
  };

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (press || (e.pointerType === "mouse" && e.button !== 0) || s.d.busy) return;
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, timer: setTimeout(part, HOLD_MS) };
      emit("hold", { state: "press", stage: s });
    },
    { signal },
  );
  addEventListener(
    "pointermove",
    (e) => {
      if (!press || e.pointerId !== press.id) return;
      if (parted) return s.d.set({ orbit: orbit(e.clientX, e.clientY) });
      // a finger that travels is scrolling the page; a mouse that travels is dragging something else
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > SLOP) cancel();
    },
    { passive: true, signal },
  );
  addEventListener("pointerup", (e) => press && e.pointerId === press.id && release(), { signal });
  addEventListener("pointercancel", (e) => press && e.pointerId === press.id && release(), { signal });
  addEventListener("blur", release, { signal });
  // once parted under a finger, the finger steers the orbit instead of scrolling the page
  canvas.addEventListener("touchmove", (e) => parted && e.cancelable && e.preventDefault(), { passive: false, signal });
  canvas.addEventListener("contextmenu", (e) => (press || parted) && e.preventDefault(), { signal });
  // taken down mid-press or mid-part: the page lets go of it
  signal.addEventListener("abort", () => {
    wired.delete(s);
    if (![...stages].some((o) => o.hold && o.canvas === canvas)) canvas.classList.remove("is-holdable");
    if (press) clearTimeout(press.timer);
    press = null;
    if (parted) {
      parted = false;
      html.classList.remove("is-parting");
      emit("hold", { state: "" });
    }
  });
}

// let go, the panes fall back together under their own weight: slow to leave, quick to land (an ease-in), the way a
// stack of glass drops into its frame. (Not the engine's own ease, which lingers on the last few hundredths of the
// spread: there the camera is still turned while the planes' edges are already bled for rest, and the bleed shows as
// streaks down the painting's edge. Falling, the stack crosses that stretch in a few frames.)
function fall(s, then) {
  const d = s.d;
  const ex = d.view.explode;
  const o = [...d.view.orbit];
  const t0 = performance.now();
  const at = (k) => {
    // (the view and its target together: the explode and orbit are the shell's alone on a stage that parts)
    d.view.explode = d.target.explode = ex * (1 - k);
    d.view.orbit = [o[0] * (1 - k), o[1] * (1 - k)];
    d.target.orbit = [...d.view.orbit];
  };
  const stop = loop(() => {
    const k = clamp((performance.now() - t0) / FALL_MS);
    if (!stages.has(s) || d.busy) return stop();
    at(k * k * k);
    if (k >= 1) {
      stop();
      then();
    }
  });
}

// the planes have come back together a hair out of register, and are knocked true in three steps
function register(s) {
  const d = s.d;
  const id = d.scene;
  const n = SCENES[id]?.layers.length ?? 0;
  if (d.busy || d.scene !== id || n < 2) return;
  // each plane in front of the back one gets its own small error; it flips and halves, then it is gone
  const err = [];
  for (let z = 1; z < n; z++) err.push([(Math.random() - 0.5) * 0.007, (Math.random() - 0.5) * 0.005]);
  const prev = err.map(() => [0, 0]);
  [1, -0.45, 0].forEach((k, i) =>
    setTimeout(() => {
      if (d.scene !== id || d.busy) return;
      err.forEach(([ex, ey], j) => {
        const P = d.pose(j + 1);
        P.x += ex * k - prev[j][0];
        P.y += ey * k - prev[j][1];
        prev[j] = [ex * k, ey * k];
      });
    }, i * STEP_MS),
  );
}

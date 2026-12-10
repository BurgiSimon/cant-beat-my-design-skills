// A split-flap display, the kind that clatters on a station's departures board. Each cell is a card on a spindle:
// to go from one character to another it falls through every character between them (as the real ones do), a top
// leaf folding down over the bottom half while the next one's bottom half swings into place.
//
//   import { Flap } from "./flap.js";
//   const f = new Flap(el, { length: 10 });   // el gets the cells; its text (if any) is the first value
//   f.set("ON TIME");                          // returns a promise that settles when every cell has landed
//   f.set("BOARDING", { delay: 0.2, stagger: 0.025, speed: 0.06 });
//
// The element keeps a visually hidden copy of its current text for assistive tech; the cells are aria-hidden.
// Under reduced motion every set() lands at once. A resting cell is flat (no leaves, no 3D); only a turning one is.
// Only a cell whose character changes turns, and at most TURNING cells (on every display on the page together) turn
// at once: the rest wait for a free spindle, so a whole board landing together runs as a ripple, not one long frame.
import { calm } from "./core.js";

const TURNING = 40;
let turning = 0;
const queue = [];
const spindle = () => (turning < TURNING ? (turning++, Promise.resolve()) : new Promise((go) => queue.push(go)));
const release = () => {
  const next = queue.shift();
  if (next) next();
  else turning--;
};

export const SPINDLE = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:.-+&/%·→✓";

export class Flap {
  constructor(el, { length, spindle = SPINDLE, align = "left" } = {}) {
    this.el = el;
    this.spindle = spindle;
    this.align = align;
    const initial = (el.textContent || "").trim().toUpperCase();
    this.length = length || Math.max(1, initial.length);
    el.textContent = "";
    el.classList.add("flap");
    this.label = document.createElement("span");
    this.label.className = "visually-hidden";
    const row = document.createElement("span");
    row.className = "flap__row";
    row.setAttribute("aria-hidden", "true");
    this.cells = [];
    for (let i = 0; i < this.length; i++) {
      const c = document.createElement("span");
      c.className = "flap__cell";
      c.innerHTML =
        '<span class="flap__half flap__top"><b> </b></span><span class="flap__half flap__bottom"><b> </b></span>' +
        '<span class="flap__leaf flap__leaf--top"><b> </b></span><span class="flap__leaf flap__leaf--bottom"><b> </b></span>';
      const [top, bottom, leafTop, leafBottom] = c.children;
      this.cells.push({ el: c, top, bottom, leafTop, leafBottom, ch: " ", busy: null, anims: null });
      row.append(c);
    }
    el.append(this.label, row);
    if (initial) this.set(initial, { instant: true });
  }

  pad(text) {
    const t = String(text).toUpperCase().slice(0, this.length);
    if (this.align === "right") return t.padStart(this.length, " ");
    if (this.align === "center") {
      const left = Math.floor((this.length - t.length) / 2);
      return (" ".repeat(left) + t).padEnd(this.length, " ");
    }
    return t.padEnd(this.length, " ");
  }

  /** Flip to `text`. Options: instant, delay (s), stagger (s per cell), speed (s per flip), maxSteps. */
  set(text, { instant = false, delay = 0, stagger = 0.022, speed = 0.055, maxSteps = 14 } = {}) {
    const target = this.pad(text);
    this.text = target.trimEnd();
    this.label.textContent = target.trim();
    this.el.dataset.value = target.trim();
    const jobs = this.cells.map((cell, i) => {
      const to = this.spindle.includes(target[i]) ? target[i] : target[i] || " ";
      if (instant || calm) {
        cell.busy?.cancel();
        paint(cell, to);
        return Promise.resolve();
      }
      return this.run(cell, to, delay + i * stagger, speed, maxSteps);
    });
    return Promise.all(jobs);
  }

  run(cell, to, delay, speed, maxSteps) {
    cell.busy?.cancel();
    if (cell.ch === to) {
      // already there, unless a turn away from it is still in flight: land it back
      if (cell.anims) paint(cell, to);
      return Promise.resolve();
    }
    // the characters between here and there on the spindle (going round, as it only turns one way)
    const S = this.spindle;
    const from = S.indexOf(cell.ch);
    const goal = S.indexOf(to);
    const seq = [];
    if (from < 0 || goal < 0) seq.push(to);
    else {
      let i = from;
      while (i !== goal) {
        i = (i + 1) % S.length;
        seq.push(S[i]);
      }
    }
    // a long way round is shortened to its last few cards
    const steps = seq.length > maxSteps ? seq.slice(-maxSteps) : seq;
    let cancelled = false;
    const job = { cancel: () => (cancelled = true) };
    cell.busy = job;
    return new Promise((resolve) => {
      const go = async () => {
        if (cancelled) return resolve();
        await spindle();
        try {
          // the cell is 3D (its leaves out, on their own layers) for its whole turn, not card by card
          if (!cancelled) cell.el.classList.add("is-flipping");
          for (const next of steps) {
            if (cancelled) break;
            await flipOnce(cell, next, speed);
          }
        } finally {
          release();
        }
        if (cell.busy === job) {
          cell.busy = null;
          settle(cell);
        } else if (!cell.anims) cell.el.classList.remove("is-flipping"); // turned over to a turn still waiting
        resolve();
      };
      if (delay > 0) setTimeout(go, delay * 1000);
      else go();
    });
  }
}

function paint(cell, ch) {
  settle(cell);
  cell.ch = ch;
  cell.top.firstChild.textContent = ch;
  cell.bottom.firstChild.textContent = ch;
  cell.leafTop.firstChild.textContent = ch;
  cell.leafBottom.firstChild.textContent = ch;
}

// stop a turn in flight (an instant set, or a new turn, lands over it) and lay the cell flat again
function settle(cell) {
  stop(cell);
  cell.el.classList.remove("is-flipping");
}
// stop the leaves where they are (the cell stays 3D: the next card turns at once)
function stop(cell) {
  if (!cell.anims) return;
  for (const a of cell.anims) a.cancel();
  cell.anims = null;
}

function flipOnce(cell, next, speed) {
  stop(cell);
  const cur = cell.ch;
  // behind: the next card's top half is already there; the current card's bottom half still shows below
  cell.top.firstChild.textContent = next;
  cell.bottom.firstChild.textContent = cur;
  cell.leafTop.firstChild.textContent = cur;
  cell.leafBottom.firstChild.textContent = next;
  const half = (speed * 1000) / 2;
  const a = cell.leafTop.animate([{ transform: "rotateX(0deg)" }, { transform: "rotateX(-90deg)" }], {
    duration: half,
    easing: "cubic-bezier(0.55, 0, 1, 0.45)",
    fill: "forwards",
  });
  const b = cell.leafBottom.animate([{ transform: "rotateX(90deg)" }, { transform: "rotateX(0deg)" }], {
    duration: half,
    delay: half,
    easing: "cubic-bezier(0.2, 0.9, 0.3, 1.25)",
    fill: "forwards",
  });
  const anims = [a, b];
  cell.anims = anims;
  return b.finished
    .catch(() => {})
    .then(() => {
      if (cell.anims !== anims) return; // something landed over this turn meanwhile
      stop(cell);
      cell.ch = next;
      cell.bottom.firstChild.textContent = next;
      cell.leafTop.firstChild.textContent = next;
    });
}

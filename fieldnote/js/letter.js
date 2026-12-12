// Editor's letter (p. 008): "Look up.", by Ines Calloway.
//   · the letter is read word by word: each word lights from faint to white as it passes the reader's eye line
//     (scrubbed with ScrollTrigger; once read, a word stays lit)
//   · she signs it when you reach the end (a pen with an angled nib, stroke by stroke)
//   · Fig. 1, the weather at the moment of the cover, comes in on a teleprinter (its readings' names are printed on
//     the form; the values type in); its vane swings round into the wind and hunts in it a little, as a vane does
//     in a force 4
//   · the letter closes on one quiet dateline: when it is out, and how long until then, to the minute
//   · a gust down the page lifts the free end of Fig. 1's strip off the page, a degree or two, and it drops back
// Without scripts, and under calm, everything is simply there: lit, printed, signed, final.
import { $, $$, calm, gsap, ScrollTrigger, clamp, smooth, loop, loopWhileVisible, onScreen, once, on, WIND, RELEASE, isOut, whenOut } from "./core.js";

// Issue 14 is out at 09:00 in London on Monday 21 December 2026 (core.js: RELEASE, the page's one moment)
const NB = "\u00a0"; // between a number and its unit: never split over two lines
// printing lays the page out again at the paper's width (and counts its pages before scripts can answer): nothing
// here measures itself again for it
const printing = matchMedia("print");

export default function init(root) {
  dateline(root); // keeps time under calm too: it changes once a minute, and nothing about it moves
  if (calm) return;
  root.classList.add("is-armed");
  read(root);
  sign(root);
  teleprint(root);
  vane(root);
  gusts(root);
}

// ── the letter, read word by word ──
function read(root) {
  const text = $("[data-letter-text]", root);
  if (!text || !gsap || !ScrollTrigger) return; // no scrub: the letter stays fully lit, as printed
  const words = wrapWords(text);
  if (!words.length) return;

  // where each word is "reached": its line's top, plus how far along the line it sits (so a line lights left to
  // right as the eye line passes down through it)
  let at = new Float32Array(words.length);
  let height = 1;
  let soft = 60;
  const measure = () => {
    if (printing.matches) return; // the print lights every word (30-letter.css); keep the screen's measure
    const box = text.getBoundingClientRect();
    const lh = parseFloat(getComputedStyle(text).lineHeight) || 40;
    height = Math.max(1, box.height);
    soft = lh * 2.6; // the light's soft edge: about two and a half lines between unread and read
    at = new Float32Array(words.length);
    words.forEach((w, i) => {
      const r = w.getBoundingClientRect();
      at[i] = r.top - box.top + clamp((r.left - box.left) / Math.max(1, box.width)) * lh;
    });
  };

  const state = { p: 0 };
  const lit = new Float32Array(words.length).fill(-1);
  let reached = 0; // the furthest the reader has got (0..1): a word once read stays lit
  const paint = () => {
    reached = Math.max(reached, state.p);
    const y = reached * (height + soft);
    for (let i = 0; i < words.length; i++) {
      const v = smooth(clamp((y - at[i]) / soft));
      if (Math.abs(v - lit[i]) > 0.004 || (v !== lit[i] && (v === 0 || v === 1))) {
        lit[i] = v;
        words[i].style.setProperty("--l", v.toFixed(3));
      }
    }
  };

  measure();
  paint();
  // the eye line sits a little below the middle of the screen; it runs from the letter's top to just past its end
  gsap.to(state, {
    p: 1,
    ease: "none",
    onUpdate: paint,
    scrollTrigger: {
      trigger: text,
      start: "top 78%",
      end: () => {
        measure();
        return `bottom+=${Math.round(soft)} 78%`;
      },
      scrub: 0.8,
      invalidateOnRefresh: true,
      // whatever is already above the eye line (a deep link, a reload half way down) is read: no lit-dim-lit flash
      onRefresh: (self) => {
        reached = Math.max(reached, self.progress);
        paint();
      },
    },
  });
}

/** Wrap every word of an element's text in a span (keeps <em> and the spaces between words as they are). */
function wrapWords(el) {
  const words = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const parts = node.nodeValue.split(/(\s+)/);
    if (!parts.some((p) => p.trim())) continue;
    const frag = document.createDocumentFragment();
    for (const part of parts) {
      if (!part) continue;
      if (!part.trim()) {
        frag.append(part);
        continue;
      }
      const span = document.createElement("span");
      span.className = "letter__w";
      span.textContent = part;
      frag.append(span);
      words.push(span);
    }
    node.replaceWith(frag);
  }
  return words;
}

// ── her signature: three strokes, at the speed of a hand (the cap's swash, then "Ines" in one, then the line under) ──
function sign(root) {
  const box = $("[data-letter-sign]", root);
  if (!box) return;
  const strokes = $$(".letter__stroke", box).map((g) => {
    const paths = $$("path", g);
    let len = 0;
    try {
      len = paths[0].getTotalLength();
    } catch {}
    return { paths, len };
  });
  if (!strokes.every((s) => s.len > 0)) {
    box.classList.add("is-signed");
    return;
  }
  for (const { paths, len } of strokes) {
    for (const p of paths) {
      p.style.strokeDasharray = `${len + 1} ${len + 40}`;
      p.style.strokeDashoffset = `${len + 1}`;
    }
  }
  const write = () => {
    const SPEED = 270; // viewBox units a second: a quick, sure hand
    let t = 0.1;
    strokes.forEach(({ paths, len }, i) => {
      const dur = Math.max(0.32, len / SPEED);
      for (const p of paths) {
        p.style.transition = `stroke-dashoffset ${dur.toFixed(2)}s cubic-bezier(0.42, 0.08, 0.5, 0.98) ${t.toFixed(2)}s`;
      }
      t += dur + (i === 0 ? 0.16 : 0.22); // the pen lifts between strokes
    });
    box.getBoundingClientRect(); // commit the start before the transition
    for (const { paths } of strokes) for (const p of paths) p.style.strokeDashoffset = "0";
    setTimeout(() => box.classList.add("is-signed"), (t - 0.5) * 1000);
  };
  // she signs when you get to the end of the letter
  once(box, write, "0px 0px -24% 0px");
}

// ── Fig. 1 on the teleprinter: the form is printed (each reading's name and its leader); the values type in, line by
//    line, a character at a time, as soon as a fifth of it is on screen ──
function teleprint(root) {
  const tape = $("[data-wx-tape]", root);
  if (!tape) return;
  const rows = $$(".letter__row", tape)
    .map((row) => {
      const out = $("[data-type]", row);
      if (!out) return null;
      const text = out.textContent;
      // the reading, whole, for anyone not watching it print
      const whole = document.createElement("span");
      whole.className = "visually-hidden";
      whole.textContent = text;
      out.setAttribute("aria-hidden", "true");
      out.after(whole);
      // what has printed, and what is still to come (laid out but unseen, so the value holds its place and prints
      // left to right, as a teleprinter does)
      const done = document.createElement("span");
      const rest = document.createElement("span");
      rest.className = "letter__rest";
      rest.textContent = text;
      out.textContent = "";
      out.append(done, rest);
      return { row, out, done, rest, text, shown: -1 };
    })
    .filter(Boolean);
  if (!rows.length) return;

  const caret = document.createElement("span");
  caret.className = "letter__caret";
  caret.setAttribute("aria-hidden", "true");
  const NOISE = "·.:;-~=+*/";
  const CHAR = 0.011; // s a character
  const LEAD = 0.05; // s for the carriage to come to the value
  // the schedule: when each row starts
  let t = 0;
  const starts = rows.map((r) => {
    const s = t;
    t += LEAD + r.text.length * CHAR + 0.03;
    return s;
  });
  const total = t;

  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      const t0 = performance.now();
      const stop = loop(() => {
        const e = (performance.now() - t0) / 1000;
        let head = null;
        rows.forEach((r, i) => {
          if (e < starts[i]) return;
          if (!r.row.classList.contains("is-on")) {
            r.row.classList.add("is-on");
            tape.style.setProperty("--feed", i + 1); // the paper feeds up a line, sprocket holes and all
          }
          const k = (e - starts[i] - LEAD) / CHAR;
          const n = clamp(Math.floor(k), 0, r.text.length);
          // the character under the hammer flickers for a frame before it lands
          const flick = n < r.text.length && k > 0 && k - n > 0.5 && r.text[n] !== " ";
          const key = n * 2 + (flick ? 1 : 0);
          if (key !== r.shown) {
            r.shown = key;
            const m = n + (flick ? 1 : 0);
            r.done.textContent = r.text.slice(0, n) + (flick ? NOISE[(Math.random() * NOISE.length) | 0] : "");
            r.rest.textContent = r.text.slice(m);
          }
          head = r;
        });
        // the head sits just after the last character printed (it takes no room of its own)
        if (head && caret.previousSibling !== head.done) head.done.after(caret);
        if (e >= total) {
          stop();
          rows.forEach((r) => {
            r.done.textContent = r.text;
            r.rest.textContent = "";
          });
          caret.classList.add("is-done");
        }
      });
    },
    { threshold: 0.2 },
  );
  io.observe(tape);
}

// ── the vane in Fig. 1: swings round into the wind when it first comes on screen, then hunts in it a little ──
function vane(root) {
  const el = $("[data-vane]", root);
  if (!el) return;
  const REST = -22.5; // toward the east-north-east: 67.5° from north, drawn pointing east
  let a = -90; // pointing north (up), before the wind has it
  let v = 0;
  let started = false;
  el.style.transform = `rotate(${a}deg)`;
  const svg = el.ownerSVGElement || el;
  loopWhileVisible(
    svg,
    (time, dt) => {
      started = true;
      // a force 4 is not steady: the vane hunts a few degrees either side of the mean, slowly
      const target = REST + Math.sin(time * 0.71) * 2.6 + Math.sin(time * 1.93 + 1.3) * 1.3 + Math.sin(time * 4.1 + 0.4) * 0.5;
      const k = 26;
      const c = 3.6; // under-damped: it swings past and settles, as a vane does
      const acc = k * (target - a) - c * v;
      v += acc * dt;
      a += v * dt;
      el.style.transform = `rotate(${a.toFixed(2)}deg)`;
    },
    "0px",
  );
  // if it never came on screen before a deep link scrolled past it, it should not be left pointing north
  onScreen(
    svg,
    (vis) => {
      if (!vis && !started && svg.getBoundingClientRect().bottom < 0) {
        a = REST;
        el.style.transform = `rotate(${REST}deg)`;
      }
    },
    "0px",
  );
}

// ── a gust: Fig. 1's strip is taped to the page by its upwind corner, and a gust down the page gets under the free
//    end: it lifts a degree or two the way the wind blows and drops back, in under a second, easing out. Only while
//    the plate is well on screen, and only if no other print on the screen is answering (the contents' print, when
//    one is up there: one thing a screen) ──
const LIFT = 0.95; // s
// 0 at the gust, 1 at its height (0.16 s), and 0 again by LIFT
const lift = (s) => (s <= 0 || s >= LIFT ? 0 : (s / 0.16) * Math.exp(1 - s / 0.16) * (1 - smooth(clamp((s - 0.55) / (LIFT - 0.55)))));
function gusts(root) {
  const plate = $("[data-wx-plate]", root);
  if (!plate?.animate) return;
  let near = false;
  onScreen(plate, (vis) => (near = vis), "0px");
  on("wind:gust", ({ strength = 0.6 } = {}) => {
    if (!near || document.hidden || printing.matches) return;
    const r = plate.getBoundingClientRect();
    const mid = (r.top + r.bottom) / 2;
    if (mid < innerHeight * 0.15 || mid > innerHeight * 0.85) return;
    const up = $(".contents__plate.is-shown");
    if (up && up.getBoundingClientRect().bottom > 0) return;
    // the free end rises: a turn against the clock about the tape (the wind runs right, and a little up)
    const deg = -(1 + clamp(strength)) * (Math.sign(WIND.x) || 1);
    const frames = [];
    for (let i = 0; i <= 19; i++) frames.push({ offset: i / 19, transform: `rotate(${(lift((i / 19) * LIFT) * deg).toFixed(3)}deg)` });
    plate.getAnimations().forEach((a) => a.id === "gust" && a.cancel());
    plate.animate(frames, { duration: LIFT * 1000, easing: "linear", id: "gust" });
  });
}

// ── the dateline that closes the letter: when it is out (printed), and how long until then, to the minute ──
//    It changes once a minute, only while it is on screen; nothing about it moves, so it is the same under calm.
function dateline(root) {
  const line = $("[data-date]", root);
  const left = $("[data-left]", root);
  if (!line || !left) return;
  const k = $("[data-date-k]", line);
  const plural = (n, w) => `${n}${NB}${w}${n === 1 ? "" : "s"}`;
  const two = (n) => String(n).padStart(2, "0");
  let shown = "";
  let timer = 0;
  let on = false;
  // from 09:00 on the day it is out (at that minute, if the page is open then, on screen or not), as the masthead's
  // Pre-order turns over
  whenOut(() => {
    shown = "out";
    clearTimeout(timer);
    left.hidden = true;
    if (k) k.textContent = "Out since";
    $$("[data-cta-text]", root).forEach((s) => (s.textContent = "Order Issue 14"));
  });
  const tick = () => {
    clearTimeout(timer);
    if (shown === "out" || isOut()) return;
    const ms = RELEASE - Date.now();
    const mins = Math.floor(ms / 60000);
    const d = Math.floor(mins / 1440);
    const h = Math.floor((mins % 1440) / 60);
    const m = mins % 60;
    const key = `${d}:${h}:${m}`;
    if (key !== shown) {
      shown = key;
      // set for the eye in the issue's own short units (9 d 05 h 07 m); said in words
      let seen;
      let said;
      if (d > 0) {
        seen = `${d}<i>${NB}d</i> ${two(h)}<i>${NB}h</i> ${two(m)}<i>${NB}m</i>`;
        said = `${plural(d, "day")}, ${plural(h, "hour")} and ${plural(m, "minute")}`;
      } else if (h > 0) {
        seen = `${h}<i>${NB}h</i> ${two(m)}<i>${NB}m</i>`;
        said = `${plural(h, "hour")} and ${plural(m, "minute")}`;
      } else if (m > 0) {
        seen = `${m}<i>${NB}m</i>`;
        said = plural(m, "minute");
      } else {
        seen = said = "under a minute";
      }
      left.innerHTML = `<span aria-hidden="true"><b>·</b> in ${seen}</span><span class="visually-hidden">, in ${said}</span>`;
      left.hidden = false;
    }
    // the next change: when the next whole minute has gone
    if (on && !document.hidden) timer = setTimeout(tick, (ms % 60000) + 40);
  };
  tick();
  onScreen(line, (vis) => {
    on = vis;
    if (vis) tick();
    else clearTimeout(timer);
  });
  document.addEventListener("visibilitychange", () => (document.hidden ? clearTimeout(timer) : on && tick()));
}

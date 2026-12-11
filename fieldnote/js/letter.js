// Editor's letter (p. 008): "Look up.", by Ines Calloway.
//   · the letter is read word by word: each word lights from faint to white as it passes the reader's eye line
//     (scrubbed with ScrollTrigger; once read, a word stays lit)
//   · she signs it when you reach the end (a pen with an angled nib, stroke by stroke)
//   · Fig. 1, the weather at the moment of the cover, comes in on a teleprinter; its vane swings round into the wind
//     and hunts in it a little, as a vane does in a force 4
//   · the issue in numbers counts up once; the clock to the release rolls digit by digit, like an odometer
// Without scripts, and under calm, everything is simply there: lit, printed, signed, final.
import { $, $$, calm, gsap, ScrollTrigger, clamp, smooth, loop, loopWhileVisible, onScreen, once, countUp } from "./core.js";

// Issue 14 is out at 09:00 in London on Monday 21 December 2026 (GMT in December, so 09:00 UTC)
const RELEASE = Date.UTC(2026, 11, 21, 9, 0, 0);

export default function init(root) {
  const count = $("[data-count]", root);
  if (count) clock(count); // the clock keeps time under calm too (it just doesn't roll)
  if (calm) return;
  root.classList.add("is-armed");
  read(root);
  sign(root);
  teleprint(root);
  vane(root);
  numbers(root);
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

// ── Fig. 1 on the teleprinter: each reading's name, its leader, then its value, a character at a time ──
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
  const CHAR = 0.016; // s a character
  const LEAD = 0.12; // s for the name and the leader before the value prints
  // the schedule: when each row starts
  let t = 0;
  const starts = rows.map((r) => {
    const s = t;
    t += LEAD + r.text.length * CHAR + 0.04;
    return s;
  });
  const total = t;

  once(
    tape,
    () => {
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
    "0px 0px -18% 0px",
  );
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

// ── the issue in numbers: count up once, the first time they are seen ──
function numbers(root) {
  const box = $("[data-numbers]", root);
  if (!box || !gsap) return;
  const items = $$("[data-to]", box).map((dd) => {
    const to = parseInt(dd.dataset.to, 10) || 0;
    // the eye sees the count; a screen reader gets the number
    dd.innerHTML = `<span aria-hidden="true">0</span><span class="visually-hidden">${to}</span>`;
    return { el: dd.firstChild, to };
  });
  once(
    box,
    () => items.forEach(({ el, to }, i) => gsap.delayedCall(i * 0.14, () => countUp(el, to, { duration: to > 9 ? 1.8 : 0.9 }))),
    "0px 0px -15% 0px",
  );
}

// ── the clock to the release: days, hours, minutes and seconds, each digit on its own wheel ──
function clock(el) {
  const wheels = $$("[data-odo]", el).map(wheel);
  if (wheels.length !== 8) return;
  const sr = $("[data-count-sr]", el);
  const when = $(".letter__when", el);
  el.classList.add("is-live");
  let last = -1;
  let lastMin = -1;
  let isOut = false;
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const tick = (animate) => {
    const now = Date.now();
    const sec = Math.floor(now / 1000);
    if (sec === last || isOut) return;
    last = sec;
    const left = Math.ceil((RELEASE - now) / 1000);
    if (left <= 0) {
      isOut = true;
      el.dataset.state = "out";
      $$("[data-cta-text]", el).forEach((s) => (s.textContent = "Order Issue 14"));
      if (when?.firstChild?.nodeType === 3) when.firstChild.nodeValue = "Issue 14 came out on ";
      if (sr) sr.textContent = "Issue 14 is out now.";
      return;
    }
    const d = Math.min(99, Math.floor(left / 86400));
    const h = Math.floor((left % 86400) / 3600);
    const m = Math.floor((left % 3600) / 60);
    const s = left % 60;
    [(d / 10) | 0, d % 10, (h / 10) | 0, h % 10, (m / 10) | 0, m % 10, (s / 10) | 0, s % 10].forEach((n, i) => wheels[i].set(n, animate));
    if (sr && m !== lastMin) {
      lastMin = m;
      sr.textContent = `${plural(d, "day")}, ${plural(h, "hour")} and ${plural(m, "minute")} to go.`;
    }
  };
  tick(false);
  // once a second while it is on screen (rolled; under calm, it simply changes)
  loopWhileVisible(el, () => tick(!calm));
}

/** One wheel of the odometer: the digits 0–9 stacked, with one spare cell above the 0 for a wheel turning over. */
function wheel(win) {
  const col = document.createElement("span");
  col.className = "letter__odo-col";
  const spare = document.createElement("span");
  col.append(spare);
  for (let n = 0; n <= 9; n++) {
    const c = document.createElement("span");
    c.textContent = n;
    col.append(c);
  }
  win.textContent = "";
  win.append(col);
  let cur = null;
  let timer = 0;
  const place = (i, snap) => {
    if (snap) col.classList.add("is-snap");
    col.style.setProperty("--i", i);
    if (snap) {
      col.getBoundingClientRect();
      col.classList.remove("is-snap");
    }
  };
  return {
    set(n, animate) {
      if (n === cur) return;
      clearTimeout(timer);
      if (!animate || cur === null) place(n + 1, true);
      else if (n < cur) place(n + 1, false); // counting down: the wheel turns back, the next digit comes down from above
      else {
        // turning over (0 to 9, 0 to 5, 00 to 23): the new digit comes round from above, then the wheel resets under it
        spare.textContent = n;
        place(0, false);
        timer = setTimeout(() => place(n + 1, true), 800);
      }
      cur = n;
    },
  };
}

// The motion grammar. Hovers are paused linear timelines from "off" to "on" that handlers only ever tweenTo (so an
// interrupted hover reverses smoothly from where it is); focus plays the same timeline. Type is never faded: serif
// lines clip-rise, italic pattern names are combed straight, mono labels scramble out of comb marks.
import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText.js";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin.js";
import { CustomEase } from "gsap/CustomEase.js";
import { COMB, env, qsa } from "./util.js";

gsap.registerPlugin(SplitText, ScrambleTextPlugin, CustomEase);
CustomEase.create("tg.draw", "M0,0 C0.12,0.22 0.7,0.98 1,1");
CustomEase.create("tg.stair", "M0,0 C0.72,0.16 0.19,0.96 1,1");

const calm = env.calm;
const SPEEDS = [0.6, 0.4, 0.5, 0.3];
let speedIx = 0;

// a paused linear timeline with labels off/on, driven by hover and focus
export function hoverTl(el, build, { target = el, duration = 0.9 } = {}) {
  const tl = gsap.timeline({ paused: true, defaults: { ease: "none" } });
  tl.addLabel("off", 0);
  build(tl);
  tl.addLabel("on", tl.duration());
  const go = (label) => (calm ? tl.seek(label) : tl.tweenTo(label, { duration, ease: "expo.out", overwrite: true }));
  const on = () => go("on");
  const off = () => go("off");
  target.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && on());
  target.addEventListener("pointerleave", (e) => e.pointerType !== "touch" && off());
  target.addEventListener("focusin", (e) => e.target.matches(":focus-visible") && on());
  target.addEventListener("focusout", off);
  tl.on = on;
  tl.off = off;
  return tl;
}

// The accessible text never animates. An sr-only twin carries the words (and the id a region may be named by), and
// the animated copy is hidden from assistive tech, so a blank, scrambled or split frame is never what gets read.
export function twin(el) {
  if (!el || el._twin) return el?._twin;
  const t = document.createElement("span");
  t.className = "sr-only";
  t.textContent = el.textContent.replace(/\s+/g, " ").trim();
  if (el.id) {
    t.id = el.id;
    el.removeAttribute("id");
  }
  el.setAttribute("aria-hidden", "true");
  el.after(t);
  el._twin = t;
  return t;
}

// serif headlines: lines rise out of a slot
export function clipRise(el) {
  if (el._rise) return el._rise;
  let tl = null;
  let played = false;
  const api = { el };
  const make = (self) => {
    tl = gsap.timeline({ paused: true });
    tl.fromTo(
      self.lines,
      { yPercent: 110, clipPath: "inset(-50% -4% 150% -4%)" },
      { yPercent: 0, clipPath: "inset(-50% -4% 0% -4%)", duration: 1.4, ease: "expo.out", stagger: 0.08 },
    );
    if (played) tl.progress(1);
    return tl;
  };
  if (!calm) {
    twin(el);
    SplitText.create(el, { type: "lines", linesClass: "split-line", autoSplit: true, aria: "none", onSplit: make });
  }
  api.play = (delay = 0) => {
    played = true;
    if (!tl) return;
    gsap.delayedCall(delay, () => tl.play());
  };
  api.reset = () => {
    played = false;
    if (tl) tl.pause(0);
  };
  api.hideNow = () => tl?.pause(0);
  el._rise = api;
  return api;
}

// italic pattern names: combed straight, as if a comb pulled the word level
export function combStraight(el) {
  if (el._comb) return el._comb;
  const api = { el, play() {}, reset() {} };
  el._comb = api;
  if (calm) return api;
  twin(el);
  const split = SplitText.create(el, { type: "chars", charsClass: "comb-char", aria: "none" });
  const chars = split.chars;
  const tl = gsap.timeline({ paused: true });
  tl.fromTo(
    chars,
    { x: (i) => 14 * Math.sin(i * 0.9), skewX: 10, clipPath: "inset(100% -20% -20% -20%)" },
    { x: 0, skewX: 0, clipPath: "inset(-30% -20% -20% -20%)", duration: 1.2, ease: "expo.out", stagger: 0.012 },
  );
  api.play = (delay = 0) => gsap.delayedCall(delay, () => tl.play());
  api.reset = () => tl.pause(0);
  return api;
}

// mono labels: scramble from comb marks; speeds cycle so a line resolves unevenly
export function scramble(el, text = el.textContent, { duration, delay = 0, speed } = {}) {
  if (calm || !el) {
    if (el) el.textContent = text;
    return null;
  }
  const sp = speed ?? SPEEDS[speedIx++ % SPEEDS.length];
  gsap.killTweensOf(el, "scrambleText");
  return gsap.to(el, {
    duration: duration ?? 0.6 + sp * 0.5,
    delay,
    ease: "none",
    scrambleText: { text, chars: COMB, speed: sp, revealDelay: 0.08, tweenLength: false },
  });
}

// a label that will scramble in: blank it now, keep its text for later
export function prepScramble(el) {
  if (calm || el._scrText != null) return;
  twin(el);
  el._scrText = el.textContent;
  el.style.minWidth = `${el.offsetWidth}px`;
  el.textContent = " ";
}
export function playScramble(el, delay = 0) {
  if (el._scrText == null) return;
  const t = el._scrText;
  scramble(el, t, { delay });
}
export function resetScramble(el) {
  if (calm || el._scrText == null) return;
  gsap.killTweensOf(el);
  el.textContent = " ";
}

// text links: the characters roll, and the underline (an SVG path) is dragged into a gentle sine by a tine
export function rollLink(el, { underline = true } = {}) {
  if (el._roll) return el._roll;
  const text = el.textContent;
  el.textContent = "";
  el.setAttribute("aria-label", el.getAttribute("aria-label") || text);
  const roll = document.createElement("span");
  roll.className = "roll";
  roll.setAttribute("aria-hidden", "true");
  const face = document.createElement("span");
  face.className = "roll__face";
  const clone = document.createElement("span");
  clone.className = "roll__face roll__clone";
  for (const ch of text) {
    const a = document.createElement("span");
    a.className = "roll__c";
    a.textContent = ch;
    face.appendChild(a);
    const b = a.cloneNode(true);
    clone.appendChild(b);
  }
  roll.append(face, clone);
  el.appendChild(roll);
  let path = null;
  let w = 0;
  const wave = { a: 0 };
  if (underline) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "link__line");
    svg.setAttribute("aria-hidden", "true");
    path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    svg.appendChild(path);
    el.appendChild(svg);
  }
  const draw = () => {
    if (!path) return;
    w = w || el.offsetWidth || 100;
    path.parentNode.setAttribute("viewBox", `0 0 ${w} 6`);
    let d = `M0 ${3}`;
    for (let x = 2; x <= w; x += 2) d += ` L${x} ${(3 + wave.a * Math.sin((x / 9) * Math.PI * 2)).toFixed(2)}`;
    path.setAttribute("d", d);
  };
  draw();
  addEventListener("resize", () => ((w = 0), draw()));
  const tl = hoverTl(el, (t) => {
    t.fromTo(face.children, { yPercent: 0 }, { yPercent: -100, duration: 0.5, stagger: 0.025 }, 0);
    t.fromTo(clone.children, { yPercent: 100 }, { yPercent: 0, duration: 0.5, stagger: 0.025 }, 0);
    if (path) t.fromTo(wave, { a: 0 }, { a: 1.5, duration: 0.6, onUpdate: draw }, 0);
  });
  el._roll = tl;
  return tl;
}

// counters tick as integers
export function countTo(el, to, { duration = 0.8, pad = 0, prefix = "" } = {}) {
  const from = parseFloat((el.textContent || "0").replace(/[^\d.-]/g, "")) || 0;
  const o = { v: from };
  const fmt = (v) => prefix + String(Math.round(v)).padStart(pad, "0");
  if (calm || from === to) {
    el.textContent = fmt(to);
    return null;
  }
  return gsap.to(o, { v: to, duration, ease: "expo.out", onUpdate: () => (el.textContent = fmt(o.v)) });
}

// a sheet's reveal: its kicker scrambles, its title clip-rises, its pattern names are combed straight
export function sheetReveal(sheet) {
  if (sheet._reveal) return sheet._reveal;
  const rises = qsa("[data-rise]", sheet).map(clipRise);
  const combs = qsa("[data-comb]", sheet).map(combStraight);
  const scrs = qsa("[data-scr]", sheet);
  scrs.forEach(prepScramble);
  const api = {
    played: false,
    play(delay = 0) {
      if (api.played) return;
      api.played = true;
      scrs.forEach((s, i) => playScramble(s, delay + 0.05 * i));
      rises.forEach((r, i) => r.play(delay + 0.12 + i * 0.1));
      combs.forEach((c, i) => c.play(delay + 0.4 + i * 0.12));
    },
    reset() {
      if (!api.played) return;
      api.played = false;
      scrs.forEach(resetScramble);
      rises.forEach((r) => r.reset());
      combs.forEach((c) => c.reset());
    },
  };
  sheet._reveal = api;
  return api;
}

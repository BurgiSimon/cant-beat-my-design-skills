// Manifesto: the statement lights up word by word as it is read (scrubbed with the scroll, so it dims again on the
// way back); the pressed iris in the margin draws itself alongside — stem, leaves, bracts, standards, falls, veins —
// then takes its wash of colour and is taped down. On narrow screens the iris stands beside the facts and draws as
// it arrives. The facts count up once. Under reduced motion (and without scripts) all of it simply rests, complete.
import { $, $$, calm, gsap, ScrollTrigger, once, countUp } from "./core.js";

const STEP = 0.3; // how far apart, in word-durations, the words light: ~3 words are in transition at a time

export default function init(root) {
  facts(root);
  const statement = $("[data-statement]", root);
  const specimen = $("[data-specimen]", root);
  if (calm || !gsap || !ScrollTrigger || !statement || !specimen) return;

  const words = splitWords(statement);
  if (!words.length) return;
  const css = getComputedStyle(root);
  const c = (name) => css.getPropertyValue(name).trim();
  const dim = c("--m-dim");
  const dimKey = c("--m-dim-key");
  const lit = c("--ink");
  const key = c("--iris");
  const isKey = (w) => w.classList.contains("is-key");
  root.classList.add("is-scrub");

  const mm = gsap.matchMedia();
  mm.add({ wide: "(min-width: 900px)", narrow: "(max-width: 899.98px)" }, (ctx) => {
    root.classList.add("is-drawing");
    const tl = gsap.timeline({ defaults: { ease: "none" } });
    tl.fromTo(
      words,
      { color: (i, w) => (isKey(w) ? dimKey : dim) },
      { color: (i, w) => (isKey(w) ? key : lit), duration: 1, stagger: STEP },
      0,
    );
    const total = tl.duration();
    // fully lit by the time the statement sits in the middle of the screen, where it is read
    const read = { trigger: statement, start: "top 82%", end: "bottom 70%", scrub: 0.7 };

    if (ctx.conditions.wide) {
      // the iris stands beside the statement: it is drawn over the same reading
      draw(tl, specimen, total * 0.03, total);
      ScrollTrigger.create({ animation: tl, ...read });
    } else {
      // the iris stands beside the facts: it draws as it comes up the screen
      ScrollTrigger.create({ animation: tl, ...read });
      const dtl = gsap.timeline({ defaults: { ease: "none" } });
      draw(dtl, specimen, 0, 1);
      ScrollTrigger.create({ animation: dtl, trigger: specimen, start: "top 90%", end: "bottom 64%", scrub: 0.7 });
    }
    return () => root.classList.remove("is-drawing");
  });
}

/** Adds the drawing of the iris to tl, between times a and b. */
function draw(tl, fig, a, b) {
  const span = b - a;
  const at = (p) => a + p * span;
  const len = (p) => p * span;
  const q = (sel) => $$(sel, fig);
  const stroke = (sel, start, dur, stagger = 0, ease = "power1.inOut") => {
    const els = q(sel);
    if (!els.length) return;
    tl.fromTo(els, { strokeDashoffset: 1.02 }, { strokeDashoffset: 0, duration: len(dur), stagger: len(stagger), ease }, at(start));
  };
  stroke(".ln--stem", 0, 0.34, 0.012, "sine.inOut");
  stroke(".ln--leaf", 0.04, 0.3, 0.05);
  stroke(".ln--rib", 0.2, 0.2, 0.04);
  stroke(".ln--branch", 0.25, 0.1, 0.012);
  stroke(".ln--bract", 0.31, 0.13, 0.03);
  stroke(".ln--bud", 0.36, 0.12);
  stroke(".ln--std", 0.42, 0.2, 0.045, "power2.out");
  stroke(".ln--fall", 0.52, 0.22, 0.045, "power2.out");
  stroke(".ln--vein", 0.68, 0.14, 0.01, "power1.out");
  // then the colour, as a wash, and two strips of tape to hold it down
  tl.fromTo(q(".wash, .signal"), { fillOpacity: 0 }, { fillOpacity: 1, duration: len(0.14), stagger: len(0.005), ease: "power1.out" }, at(0.8));
  tl.fromTo(
    q(".tape"),
    { fillOpacity: 0, strokeOpacity: 0, scale: 0.86, transformOrigin: "50% 50%" },
    { fillOpacity: 1, strokeOpacity: 1, scale: 1, duration: len(0.06), stagger: len(0.03), ease: "back.out(2)" },
    at(0.9),
  );
  const label = $("[data-label]", fig);
  if (label) tl.fromTo(label, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: len(0.08), ease: "power2.out" }, at(0.92));
}

/** Wraps each word of el in a span (keeping its markup); words inside <em> are the key words. */
function splitWords(el) {
  const words = [];
  const walk = (node, inKey) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        for (const part of child.textContent.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) {
            frag.appendChild(document.createTextNode(part));
            continue;
          }
          const w = document.createElement("span");
          w.className = inKey ? "manifesto__w is-key" : "manifesto__w";
          w.textContent = part;
          frag.appendChild(w);
          words.push(w);
        }
        child.replaceWith(frag);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        walk(child, inKey || child.tagName === "EM");
      }
    }
  };
  walk(el, false);
  return words;
}

/** The three numbers count up the first time the facts arrive (final values under reduced motion). */
function facts(root) {
  const nums = $$("[data-count]", root);
  const list = $(".manifesto__facts", root);
  if (calm || !gsap || !nums.length || !list) return;
  for (const el of nums) el.textContent = `0${el.dataset.suffix || ""}`;
  once(
    list,
    () =>
      nums.forEach((el, i) => {
        const to = +el.dataset.count;
        gsap.delayedCall(0.2 + i * 0.14, () => countUp(el, to, { duration: to < 10 ? 1.3 : 2.2, suffix: el.dataset.suffix || "" }));
      }),
    "0px 0px -15% 0px",
  );
}

// The intro (first visit, ~6.2 s): the tray outline draws as the progress bar, the size is poured, colour is thrown
// (the cover stone builds itself), the counter flies to the header, the label is laid and its type rises.
// A repeat visit in the tab is short (2.4 s, no pour); a deep link or reduced motion has none.
import { gsap } from "gsap";
import { store } from "../core/store.js";
import { scramble, clipRise, sheetReveal } from "../core/motion.js";
import { PLATES, qs, qsa, store_, wait } from "../core/util.js";

// the place a reload or back/forward should return to (written on pagehide by main.js, read by the inline script)
function restorePoint() {
  const v = document.documentElement.dataset.restore;
  if (!v) return null;
  try {
    const r = JSON.parse(v);
    return r && typeof r.id === "string" && document.getElementById(r.id) && Number.isFinite(r.p) ? r : null;
  } catch {
    return null;
  }
}

export function runIntro({ bath, scroll, gesture, cursor, dryline, cover, engineReady, chrome }) {
  const html = document.documentElement;
  const st = store.state;
  const board = html.classList.contains("board");
  const repeat = html.dataset.visit === "repeat";
  const T_END = PLATES[0].tEnd;
  let resolve;
  const done = new Promise((r) => (resolve = r));
  let finished = false;

  const el = {
    loader: qs(".loader"),
    label: qs(".loader__label"),
    text: qs(".loader__text"),
    count: qs(".loader__count"),
    num: qs(".loader__num"),
    rect: qs(".frame__rect"),
    crops: qsa(".crop"),
    rulers: qsa(".ruler"),
    mark: qs(".mark__word"),
    since: qs(".hdr__since"),
    btns: qsa(".hdr__btn .roll"),
    cta: qs(".cta"),
    booked: qs(".hdr__booked"),
    dryLine: qs(".dryline__line"),
    hooks: qsa(".dryline__hook"),
    pins: qsa(".pin:not(.pin--yours)"),
    dryCount: qs(".dryline__count"),
    ro: qsa(".readouts .ro"),
    readouts: qs(".readouts"),
    caption: qs(".caption"),
    capLines: qsa(".caption__line"),
    labelSheet: qs(".label"),
    hdrKids: qsa(".hdr > *"),
  };
  const coverSheet = () => store.sheets.find((c) => c.el === el.labelSheet);
  const intro = { outline: 0, pour: 0, clock: 0 };
  const push = () => bath.setIntro({ outline: intro.outline, pour: intro.pour, clock: intro.clock });
  // the cover recipe's T follows the intro clock: 3.2 s → T 0 … 4.9 s → T 1.7
  const clockToT = (c) => Math.max(0, Math.min(T_END, ((c - 3.2) / 1.7) * T_END));

  // ── no intro: deep links, reduced motion, ?nointro ──
  if (!board) {
    intro.outline = intro.pour = 1;
    intro.clock = 99;
    push();
    st.coverT = T_END;
    cover.settle();
    const c = coverSheet();
    if (c) c.locked = false;
    if (html.classList.contains("calm")) {
      // the only motion: a 0.4 s crossfade from slate
      el.loader.style.cssText = "display:block;background:var(--bg)";
      gsap.to(el.loader, { opacity: 0, duration: 0.4, ease: "none", onComplete: () => (el.loader.style.cssText = "") });
    }
    // a reload or a step back to this page lands where the reader was (section and progress, so a new width
    // still finds the same place); a deep link lands on its plate. Either way the drying line is populated up to it.
    const back = restorePoint();
    const hash = location.hash.slice(1);
    const sec = back ? document.getElementById(back.id) : hash && document.getElementById(hash)?.closest(".sec");
    if (sec && (sec.id !== "cover" || back)) {
      requestAnimationFrame(() => {
        store.measure();
        store.goto(sec.id, back ? back.p : 0, { glide: false });
        dryline.populateTo(+sec.dataset.plate || 0);
      });
    }
    cursor.arm?.();
    resolve();
    return { done, skip() {} };
  }

  // ── the intro takes over from the CSS that held everything back ──
  const c0 = coverSheet();
  if (c0) {
    c0.locked = true;
    c0.lay = 0;
  }
  gsap.set(el.rect, { strokeDasharray: 1, strokeDashoffset: 1, attr: { "stroke-opacity": 0.9 } });
  gsap.set(el.crops, { scale: 0 });
  const ticks = qsa(".ruler line");
  const rlabels = qsa(".ruler text");
  gsap.set(ticks, { scaleY: 0, transformOrigin: "50% 100%" });
  gsap.set(qsa(".ruler--left line"), { scaleY: 1, scaleX: 0, transformOrigin: "100% 50%" });
  gsap.set(rlabels, { visibility: "hidden" });
  gsap.set(el.mark, { yPercent: 110, clipPath: "inset(-50% -5% 150% -5%)" });
  gsap.set(el.cta, { scaleX: 0 });
  // a booked bath's label waits for the rest of the header, rather than standing alone in it
  const bookedText = el.booked && !el.booked.hidden ? el.booked.textContent : "";
  if (bookedText) el.booked.textContent = " ";
  gsap.set(qs(".cta__label"), { visibility: "hidden" });
  gsap.set(el.dryLine, { strokeDasharray: 1, strokeDashoffset: 1 });
  gsap.set(el.hooks, { scaleY: 0, transformOrigin: "50% 0%" });
  gsap.set(el.pins, { scale: 0, transformOrigin: "50% 0%" });
  gsap.set(el.dryCount, { visibility: "hidden" });
  gsap.set([el.readouts, el.caption, el.labelSheet, qs(".cover__hint"), qs(".cover__cue")], { visibility: "hidden" });
  const scrTexts = [el.since, ...el.btns].map((n) => [n, n.textContent]);
  scrTexts.forEach(([n]) => (n.textContent = " "));
  sheetReveal(el.labelSheet); // split now, so the title is hidden in its slot before the label is laid
  cover.prepare();
  html.classList.remove("board");
  html.classList.add("intro");
  push();

  // the outline's corners, as fractions of its clockwise path from the top-left
  const tr = st.tray;
  const per = 2 * (tr.w + tr.h);
  const corners = [0, tr.w / per, (tr.w + tr.h) / per, (2 * tr.w + tr.h) / per];
  const popped = [false, false, false, false];
  const order = [0, 1, 2, 3]; // tl, tr, br, bl
  const headAt = (f) => {
    let d = f * per;
    if (d <= tr.w) return [tr.x + d, tr.y];
    d -= tr.w;
    if (d <= tr.h) return [tr.x + tr.w, tr.y + d];
    d -= tr.h;
    if (d <= tr.w) return [tr.x + tr.w - d, tr.y + tr.h];
    d -= tr.w;
    return [tr.x, tr.y + tr.h - d];
  };
  const prog = { f: 0, n: 0 };
  const onDraw = () => {
    el.rect.style.strokeDashoffset = String(1 - prog.f);
    intro.outline = prog.f;
    push();
    el.num.textContent = String(Math.round(prog.n));
    const [x, y] = headAt(prog.f);
    // the counter rides just inside the drawing head
    el.count.style.transform = `translate(${(x + 10).toFixed(1)}px, ${(y + 8).toFixed(1)}px)`;
    corners.forEach((c, i) => {
      if (!popped[i] && prog.f >= c - 0.002) {
        popped[i] = true;
        gsap.to(el.crops[order[i]], { scale: 1, duration: 0.6, ease: "expo.out" });
      }
    });
  };
  el.count.style.left = "0px";
  el.count.style.top = "0px";
  onDraw();

  const tl = gsap.timeline({ paused: true });
  const outlineDur = repeat ? 0.6 : 1.6;
  scramble(el.text, el.text.textContent, { duration: 0.8 });
  el.text.textContent = " ";
  // 0 → 80 % (repeat: straight to 100 %), then hold until fonts, shaders and recipes are ready
  tl.to(prog, { f: repeat ? 1 : 0.8, n: repeat ? 100 : 80, duration: outlineDur, ease: "tg.draw", onUpdate: onDraw });

  const ready = Promise.all([document.fonts?.ready, Promise.race([engineReady, wait(9000)])]);
  const rest = gsap.timeline({ paused: true });
  const R = repeat
    ? { complete: 0, rulers: 0.0, pour: null, throw: 0.1, throwDur: 0.9, out: 0.6, lay: 0.7, type: 0.9, chrome: 0.9, read: 1.2, end: 1.8 }
    : { complete: 0, rulers: 0.0, pour: 0.6, throw: 1.6, throwDur: 1.7, out: 3.3, lay: 3.4, type: 3.7, chrome: 3.7, read: 3.9, end: 4.6 };

  // 80 → 100 %, the ruler ticks run along the rims and their labels scramble in
  if (!repeat) rest.to(prog, { f: 1, n: 100, duration: 0.6, ease: "expo.inOut", onUpdate: onDraw }, R.complete);
  rest.to(ticks, { scaleY: 1, scaleX: 1, duration: 0.5, ease: "expo.out", stagger: 0.004 }, R.rulers);
  rest.add(() => rlabels.forEach((t, i) => {
    t.style.visibility = "visible";
    scramble(t, t.textContent, { duration: 0.6, delay: i * 0.02 });
  }), R.rulers + 0.2);
  // pouring the size: a front rising from the bottom
  if (R.pour != null) {
    rest.add(() => scramble(el.text, "Pouring the size".toUpperCase(), { duration: 0.6 }), R.pour);
    rest.to(intro, { pour: 1, duration: 1.0, ease: "power2.inOut", onUpdate: push }, R.pour);
  } else {
    rest.add(() => {
      intro.pour = 1;
      push();
    }, 0);
  }
  // throwing colour: the cover recipe on the intro clock
  rest.add(() => scramble(el.text, "Throwing colour".toUpperCase(), { duration: 0.6 }), R.throw);
  rest.fromTo(intro, { clock: 3.2 }, {
    clock: 4.9,
    duration: R.throwDur,
    ease: "none",
    onUpdate: () => {
      st.coverT = clockToT(intro.clock);
      push();
    },
  }, R.throw);
  // the label clips away, the counter flies to the header and becomes the riding counter
  rest.to(el.text, { yPercent: -100, clipPath: "inset(100% 0 -10% 0)", duration: 0.8, ease: "expo.out" }, R.out);
  rest.add(() => flyCounter(), R.out);
  rest.to(el.dryLine, { strokeDashoffset: 0, duration: 0.9, ease: "expo.inOut" }, R.out);
  rest.to(el.hooks, { scaleY: 1, duration: 0.6, ease: "expo.out", stagger: 0.1 }, R.out);
  rest.to(el.pins, { scale: 1, duration: 0.7, ease: "expo.out", stagger: 0.03 }, R.out + 0.3);
  // the cover label is laid on the board, and its type rises
  rest.add(() => {
    gsap.set(el.labelSheet, { visibility: "visible" });
    const c = coverSheet();
    if (c) gsap.to(c, { lay: 1, duration: 0.6, ease: "expo.out", onComplete: () => (c.laid = true) });
  }, R.lay);
  rest.add(() => {
    sheetReveal(el.labelSheet).play(0);
    cover.reveal(repeat ? 0.1 : 0.2);
  }, R.type);
  // the header and the chrome
  rest.to(el.mark, { yPercent: 0, clipPath: "inset(-50% -5% 0% -5%)", duration: repeat ? 1.0 : 1.4, ease: "expo.out" }, R.chrome);
  rest.add(() => {
    scrTexts.forEach(([n, t], i) => scramble(n, t, { delay: i * 0.08 }));
    if (bookedText) scramble(el.booked, bookedText, { delay: 0.3 });
  }, R.chrome + 0.1);
  rest.to(el.cta, { scaleX: 1, duration: 1.0, ease: "expo.inOut" }, R.chrome);
  rest.add(() => gsap.set(qs(".cta__label"), { visibility: "visible" }), R.chrome + 0.55);
  rest.add(() => {
    gsap.set([el.readouts, el.caption], { visibility: "visible" });
    qsa(".ro", el.readouts).forEach((r, i) => {
      const b = r.querySelectorAll("b");
      gsap.fromTo(r, { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.5, delay: i * 0.06, ease: "expo.out" });
      b.forEach((x) => x.dataset.ro !== "age" && scramble(x, x.textContent, { delay: i * 0.06 }));
    });
    el.capLines.forEach((l, i) => scramble(l, l.textContent, { delay: 0.1 + i * 0.08 }));
  }, R.read);
  rest.add(() => {
    gsap.set([qs(".cover__hint"), qs(".cover__cue")], { visibility: "visible" });
    cover.cue();
  }, R.end - 0.3);
  rest.add(() => finish(), R.end);

  function flyCounter() {
    // FLIP: from the drawing head to the drying line's start, then count down to the page's progress
    const from = el.count.getBoundingClientRect();
    gsap.set(el.dryCount, { visibility: "hidden" });
    const to = el.dryCount.getBoundingClientRect();
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const base = el.count.style.transform;
    gsap.to(el.count, {
      duration: 0.9,
      ease: "expo.inOut",
      transform: `${base} translate(${dx}px, ${dy}px)`,
      onComplete: () => {
        el.count.style.visibility = "hidden";
        gsap.set(el.dryCount, { visibility: "visible" });
        dryline.pctEl.textContent = "100";
        dryline.countTo(Math.round(st.progress * 100));
      },
    });
  }

  function finish() {
    if (finished) return;
    finished = true;
    tl.kill();
    rest.kill();
    gsap.killTweensOf(prog);
    // everything at its final state, whatever moment we arrive from
    prog.f = 1;
    prog.n = 100;
    intro.outline = intro.pour = 1;
    intro.clock = 99;
    push();
    st.coverT = T_END;
    el.rect.style.strokeDashoffset = "0";
    gsap.set(el.rect, { attr: { "stroke-opacity": null } });
    gsap.set([el.rect], { clearProps: "strokeDasharray,strokeDashoffset" });
    gsap.set([...el.crops, ...ticks, el.mark, el.cta, el.dryLine, ...el.hooks, ...el.pins, el.text], { clearProps: "all" });
    // the pins' places on the line are inline transforms: clearing the intro's scale wiped them, so lay them out again
    dryline.layout();
    if (bookedText) {
      gsap.killTweensOf(el.booked);
      el.booked.textContent = bookedText;
    }
    unSkip();
    gsap.set([...rlabels, el.dryCount, el.readouts, el.caption, el.labelSheet, qs(".cta__label"), qs(".cover__hint"), qs(".cover__cue")], { visibility: "visible" });
    qsa(".ro", el.readouts).forEach((r) => gsap.set(r, { clearProps: "clipPath" }));
    scrTexts.forEach(([n, t]) => {
      gsap.killTweensOf(n);
      n.textContent = t;
    });
    const c = coverSheet();
    if (c) {
      gsap.killTweensOf(c);
      c.lay = 1;
      c.laid = true;
      c.locked = false;
    }
    sheetReveal(el.labelSheet).play(0);
    // the cascade and the cue may already be under way: let them finish rather than pop them into place
    cover.reveal(0, true);
    cover.cue();
    el.count.style.visibility = "hidden";
    dryline.pctEl.textContent = String(Math.round(st.progress * 100));
    html.classList.remove("intro");
    store_.set("sessionStorage", "tg:intro", "1");
    cursor.arm?.();
    resolve();
  }

  // a visitor who wants in: any wheel, key or press runs the rest of the intro at six times speed (it still reads as
  // the same choreography, over in under a second) and no longer waits for a slow engine
  let hurried = null;
  const hurry = new Promise((r) => (hurried = r));
  const onSkip = (e) => {
    if (e.type === "keydown" && /^(Shift|Control|Alt|Meta|Tab)$/.test(e.key)) return;
    tl.timeScale(6);
    rest.timeScale(6);
    hurried();
    unSkip();
  };
  const SKIP = ["wheel", "keydown", "pointerdown", "touchstart"];
  SKIP.forEach((t) => addEventListener(t, onSkip, { passive: true }));
  function unSkip() {
    SKIP.forEach((t) => removeEventListener(t, onSkip));
  }

  // run: the outline to 80 %, hold until ready, then the rest
  (async () => {
    await new Promise((r) => tl.eventCallback("onComplete", r).play());
    await Promise.race([ready, hurry]);
    if (!finished) rest.play();
  })();

  return {
    done,
    skip() {
      finish();
    },
  };
}

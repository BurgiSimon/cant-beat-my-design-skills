// p. 014 — "The Beaufort scale, read in a field". Words by Tomas Brandt; drawings by Juno Achebe, set in type.
// Fig. 1 is the hay meadow above the Old Station, drawn in a canvas one character per cell, and every character is
// chosen by the wind going through it: grass leans | / - _ as far as the force and the gusts crossing the field push
// it; the chimney's smoke rises straight at calm, drifts at 1 and is laid flat later; the vane on the roof swings
// round at 2 (not at 1); the flag lifts at 3 and cracks from 6; the pond breaks into crests at 5; leaves, then twigs,
// then slates and a chimney pot go downwind; the hawthorn, wind-shaped all its life, is uprooted at 10; and at 12 the
// page goes white with spray. On a desktop the figure is pinned while the scroll carries the wind from 0 to 12 (a
// plateau at every whole force, so each can be read); on a phone the scroll steps it through as the figure passes.
// On a phone or a tablet the readout, its words and the figure stand still under the masthead (CSS sticky, not a
// pin) while the scroll carries the wind through, so every force is seen with its words.
// The range input under the numerals is always there (on a desktop it scrubs the pinned scroll to its force). With
// the page's Sound on, a filtered-noise wind rises in level and pitch with the force, and the wire sings from 6.
// Under reduced motion: one still frame at force 4 (the cover's wind), redrawn when the scale is set; nothing moves.
// The table at the foot is the source of the words: the readout reads them from it. When a gust goes down the page,
// the barbs on screen quiver, each at its own force. In print, Fig. 1 is the still the page has without scripts (the
// field at force 4, in type), and the whole scale.
import { $, $$, calm, fine, gsap, ScrollTrigger, loop, loopWhileVisible, onScreen, on, emit, sound, clamp, lerp, smooth, damp, rnd, pointer, lenis } from "./core.js";

const COVER = 4; // the cover was photographed at force 4, the wind west-south-west
// where to look in Fig. 1 at each force
const LOOK = [
  "The smoke from the Old Station\u2019s chimney, and the seed hanging over the hay.",
  "The smoke, leaning east; the vane on the mast has not moved.",
  "The vane on the mast, swung round to point into the wind.",
  "The flag, lifted and held out; the hawthorn\u2019s leaves on the move.",
  "The track, where dust and the odd sheet of paper go by; the hay in waves.",
  "The pond, breaking into crests; the hawthorn, swaying.",
  "The wire into the Old Station, shaking; your umbrella.",
  "The hawthorn, trunk and all; you, leaning into it, umbrella inside out.",
  "Twigs in the air. The umbrella has gone east.",
  "The roof: slates, then the chimney pot. You have gone in.",
  "The hawthorn, over.",
  "What is left.",
  "The page.",
];
// the middle of each force's range, in knots (calm is still air)
const KN = [0, 2, 5, 8.5, 13.5, 19, 24.5, 30.5, 37, 44, 51.5, 59.5, 70];
// as a weather map plots them: the middle of each range, to the nearest 5 knots (64 and over as 65)
const MID = [0, 2, 5, 8.5, 13.5, 19, 24.5, 30.5, 37, 44, 51.5, 59.5, 65];
const knots = (f) => {
  const x = clamp(f, 0, 12);
  const i = Math.min(11, Math.floor(x));
  return lerp(KN[i], KN[i + 1], x - i);
};
const ss = (a, b, x) => smooth(clamp((x - a) / (b - a)));
// the scroll's staircase: a plateau at every whole force, the wind getting up between them
const stair = (x) => x - Math.sin(2 * Math.PI * x) / (2 * Math.PI);
// a phone's steps hold longer (a third of each is still) and calm and hurricane a little longer still, so each force
// can be read with its words
const stepAt = (p) => {
  const u = clamp(p, 0, 1) * 12.6 - 0.3;
  const i = Math.floor(u);
  const k = clamp((u - i - 0.17) / 0.66);
  return clamp(i + k * k * (3 - 2 * k), 0, 12);
};
const TAU = Math.PI * 2;

export default function init(root) {
  const canvas = $("[data-beaufort-canvas]", root);
  const plate = $("[data-beaufort-plate]", root);
  const stage = $("[data-beaufort-stage]", root);
  const pin = $("[data-beaufort-pin]", root);
  const input = $("[data-beaufort-input]", root);
  const data = $$("tbody tr[data-force]", root).map((tr) => ({
    name: $("[data-name]", tr).textContent.trim(),
    kn: $("[data-kn]", tr).textContent.trim(),
    kmh: $("[data-kmh]", tr).textContent.trim(),
    land: $("[data-land]", tr).innerHTML.trim(),
    landText: $("[data-land]", tr).textContent.trim(),
    field: $("[data-field]", tr).textContent.trim(),
    barb: $(".beaufort__barb", tr)?.outerHTML || "",
  }));
  if (!canvas || !plate || !stage || !input || data.length !== 13 || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  root.classList.add("is-live"); // the canvas draws the field; the still (for pages without scripts) is kept for print
  // under reduced motion the scroll does not move the wind: the first way to read the figure goes, and the others
  // are numbered again
  if (calm) {
    $(".beaufort__how-scroll", root)?.remove();
    $$(".beaufort__how li > .tnum", root).forEach((n, i) => (n.textContent = String(i + 1).padStart(2, "0")));
  }

  let hold = -1; // a value the reader has just set: the scroll does not argue with it until the wind gets there
  let holdUntil = 0;
  // the wind is still on its way while the force shown is easing towards the one it is going to, or while that one is
  // still moving, or the page is (the scroll carrying it, even across a force's plateau): the speeds' figures settle
  // only once it all rests
  let stirred = 0;
  addEventListener("scroll", () => (stirred = performance.now()), { passive: true });
  const moving = () => Math.abs(shown - target) > 0.02 || performance.now() - stirred < 250;
  const read = readout(root, data, input, () => hold, moving);
  const fig = scene(canvas, plate, ctx);
  const wind = windSound(stage);

  // ── the state: where the wind is going (target) and where it is (shown) ──
  let target = calm ? COVER : 0;
  let shown = target;
  let mode = "free"; // "pin" (desktop, scrubbed), "step" (phones: the scroll steps it), "free" (input only)
  let st = null;
  let manual = false; // a phone's reader has taken the scale: the scroll lets go of it
  let step = null; // a phone's held figure: its scroll trigger, while the figure is held (sticky)
  // where in a phone's held figure the scroll shows force v (the middle of its step)
  const stepY = (v) => step.start + ((v + 0.3) / 12.6) * (step.end - step.start);
  // (the scale, the keys or a number in the table move the page for the reader: the masthead stays as it is on the way)
  const goStep = (v, smooth) => {
    const y = stepY(v);
    emit("scroll:jump");
    if (lenis) lenis.scrollTo(y, { immediate: !smooth, duration: 1.2 });
    else window.scrollTo({ top: y, behavior: smooth ? "smooth" : "instant" });
  };

  read.set(shown, false);
  input.value = String(Math.round(shown));
  wind.set(shown, 0.5);

  // ── the reader sets the wind ──
  const setForce = (v) => {
    v = clamp(Math.round(v), 0, 12);
    if (calm) {
      target = shown = v;
      read.set(v, false);
      fig.still(v);
      wind.set(v, 0.5);
      return;
    }
    hold = v;
    holdUntil = performance.now() + 1600;
    read.hold(v);
    if (mode === "pin" && st) {
      const y = st.start + (v / 12) * (st.end - st.start);
      const far = Math.abs(target - v);
      emit("scroll:jump");
      if (lenis) lenis.scrollTo(y, { duration: clamp(0.6 + far * 0.12, 0.6, 1.8) });
      else window.scrollTo({ top: y, behavior: "instant" });
    } else if (step && scrollY > step.start - 2 && scrollY < step.end + 2) {
      // the figure is held: the scale moves the scroll to its force (unseen: nothing on the screen moves but the wind)
      manual = false;
      goStep(v, false);
    } else {
      manual = true;
      target = v;
    }
  };
  input.addEventListener("input", () => setForce(+input.value));
  input.addEventListener("change", () => setForce(+input.value));
  // the thumb is one thirteenth of the scale wide, so a click lands on the force under it
  const sizeThumb = () => input.style.setProperty("--thumb", `${(input.getBoundingClientRect().width / 13).toFixed(2)}px`);
  sizeThumb();
  addEventListener("resize", sizeThumb);

  // the scroll moves the scale too, but never under the reader's hand
  let dragging = false;
  input.addEventListener("pointerdown", () => (dragging = true));
  addEventListener("pointerup", () => (dragging = false));
  addEventListener("pointercancel", () => (dragging = false));
  const syncInput = (i) => {
    if (hold >= 0) {
      if (performance.now() < holdUntil && Math.abs(shown - hold) > 0.15) return;
      hold = -1;
    }
    if (!dragging && +input.value !== i) input.value = String(i);
  };

  // the numbers in the table show their force in the figure. Each is named by its force (the row's header is the
  // force's name) and described once, by one line no one sees; the reader lands on the scale, under Fig. 1
  const table = $(".beaufort__table", root);
  const how = document.createElement("p");
  how.className = "visually-hidden";
  how.id = "beaufort-show-how";
  how.textContent = "Shows this force in Fig. 1, above, and moves to the scale.";
  table?.after(how);
  for (const tr of $$("tbody tr[data-force]", root)) {
    const f = +tr.dataset.force;
    const n = $(".beaufort__tf", tr);
    if (!n) continue;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "beaufort__tf";
    b.textContent = n.textContent;
    b.setAttribute("aria-label", `Force ${f}`);
    b.setAttribute("aria-describedby", how.id);
    b.dataset.cursor = "Show";
    n.replaceWith(b);
    b.addEventListener("click", () => {
      if (step && !calm) {
        // a phone: back up to the held figure, at this force
        hold = f;
        holdUntil = performance.now() + 2600;
        read.hold(f);
        manual = false;
        goStep(f, true);
      } else setForce(f);
      if (!(mode === "pin" && st) && !(step && !calm)) {
        const top = stage.getBoundingClientRect().top + scrollY - 72 - 8;
        emit("scroll:jump");
        if (lenis) lenis.scrollTo(top, { duration: 1.4 });
        else window.scrollTo({ top, behavior: calm ? "auto" : "smooth" });
      }
      input.value = String(f);
      input.focus({ preventScroll: true });
    });
  }

  if (calm) {
    fig.ready.then(() => fig.still(COVER));
    return;
  }

  // ── a gust down the page: the barbs on screen quiver, each at its own force (a gale's more than a breeze's, calm's
  // ring not at all), and settle within the second. The plotted barb by Fig. 1 while the figure is up; otherwise the
  // table's column, from the top down. Only one of them at a time, and only on screen ──
  let figOn = false;
  let tableOn = false;
  onScreen(stage, (v) => (figOn = v), "0px");
  if (table) onScreen(table, (v) => (tableOn = v), "0px");
  const plot = $("[data-beaufort-barb]", root);
  const column = $$("tbody .beaufort__barb", root);
  const quiver = (svg, f, strength, delay) => {
    if (!svg?.animate || f <= 0) return;
    const a = (0.45 + 0.3 * f) * (0.55 + 0.45 * clamp(strength)); // degrees: about 1.2 at force 2, 4 at force 12
    const k = (deg, offset) => ({ rotate: `${deg.toFixed(2)}deg`, offset, easing: "ease-in-out" });
    svg.animate([k(0, 0), k(a, 0.14), k(-0.55 * a, 0.34), k(0.28 * a, 0.56), k(-0.1 * a, 0.78), k(0, 1)], {
      duration: 720,
      delay,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    });
  };
  on("wind:gust", ({ strength = 0.6 } = {}) => {
    if (document.hidden) return;
    const svg = plot?.querySelector("svg");
    if (figOn && svg && svg.getBoundingClientRect().width > 0) {
      quiver(svg, Math.round(shown), strength, 0);
      return;
    }
    if (!tableOn) return;
    let n = 0;
    column.forEach((b, f) => {
      const r = b.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight) quiver(b, f, strength, 18 * n++);
    });
  });

  // ── the wind runs only while the figure is on screen ──
  let anemoT = 0;
  fig.ready.then(() => {
    let was = target;
    loopWhileVisible(stage, (t, dt) => {
      if (target !== was) {
        was = target;
        stirred = performance.now();
      }
      shown = damp(shown, target, mode === "pin" ? 7 : 3.2, dt);
      if (Math.abs(shown - target) < 0.0005) shown = target;
      fig.frame(dt, shown);
      read.set(shown, true);
      syncInput(clamp(Math.round(shown), 0, 12));
      root.classList.toggle("is-blowing", shown > 0.35);
      anemoT -= dt;
      if (anemoT <= 0) {
        anemoT = 0.25;
        read.anemo(fig.gauge());
      }
      wind.set(shown, fig.gust());
    });
  });

  // ── the scroll: a pin on a desktop, a step through on a phone. A printout is laid out at the paper's width before
  // scripts hear of it, so while printing the mode in use stays as it is and nothing measures itself again: the page
  // that was counted is the page that prints ──
  if (!gsap || !ScrollTrigger || !pin) return;
  const printing = matchMedia("print");
  const desk = matchMedia("(min-width: 1000px)");
  const pinMode = () => {
    mode = "pin";
    root.classList.add("is-pinmode");
    st = ScrollTrigger.create({
      trigger: pin,
      pin: pin,
      start: "top top",
      end: () => "+=" + Math.round(innerHeight * 4.2),
      pinSpacing: true,
      anticipatePin: 1,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        target = clamp(stair(self.progress * 12), 0, 12);
      },
      onToggle: (self) => root.classList.toggle("is-pinned", self.isActive),
    });
    target = clamp(stair(st.progress * 12), 0, 12);
    // the readout keeps to the page. The note on the cover stands beside the numeral, over the barb, if it fits there;
    // and where the longest words would still push the scale past the foot of the screen, the note goes, then the
    // line on where to look
    const scale = $(".beaufort__scale", root);
    const box = $("[data-beaufort-read]", root);
    const note = $("[data-beaufort-note]", root);
    const plot = $(".beaufort__plot", root);
    const num = $(".beaufort__num", root);
    const fitRead = () => {
      if (printing.matches) return;
      root.classList.remove("is-tight", "is-tighter", "is-note-up");
      if (box && note && plot && num) {
        const b = box.getBoundingClientRect();
        box.style.setProperty("--bf-plot-x", `${Math.round(plot.getBoundingClientRect().left - b.left)}px`);
        box.style.setProperty("--bf-note-y", `${Math.round(num.getBoundingClientRect().top - b.top + 2)}px`);
        root.classList.add("is-note-up");
        if (note.getBoundingClientRect().bottom > plot.getBoundingClientRect().top - 8) root.classList.remove("is-note-up");
      }
      const over = () => scale.getBoundingClientRect().bottom - (stage.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(stage).paddingBottom) || 0)) > 1;
      if (over()) root.classList.add("is-tight");
      if (over()) root.classList.add("is-tighter");
    };
    fitRead();
    ScrollTrigger.addEventListener("refreshInit", fitRead);
    return () => {
      ScrollTrigger.removeEventListener("refreshInit", fitRead);
      root.classList.remove("is-tight", "is-tighter", "is-note-up");
      st?.kill();
      st = null;
      mode = "free";
      root.classList.remove("is-pinned", "is-pinmode");
    };
  };
  const stepMode = () => {
    mode = "step";
    // the readout and its words, then the figure, held under the masthead while the wind gets up: the figure takes what
    // the screen has left (square on a phone, 4:3 on a tablet, never less than half as tall as it is wide). A screen
    // too short for that (a phone on its side) lets it all go by in the flow, the wind rising as it passes.
    let held = false;
    const fit = () => {
      if (printing.matches) return;
      root.classList.add("is-stepmode");
      plate.style.removeProperty("--bf-plate-h");
      const w = plate.clientWidth;
      const hh = parseFloat(getComputedStyle(root).getPropertyValue("--header-h")) || 72;
      const above = plate.getBoundingClientRect().top - stage.getBoundingClientRect().top;
      const room = Math.floor(innerHeight - hh - above - 14);
      const most = w * (innerWidth > 720 ? 0.75 : 1);
      held = room >= w * 0.5;
      if (held) plate.style.setProperty("--bf-plate-h", `${Math.round(Math.min(room, most))}px`);
      else root.classList.remove("is-stepmode");
    };
    fit();
    ScrollTrigger.addEventListener("refreshInit", fit);
    const hh = () => parseFloat(getComputedStyle(root).getPropertyValue("--header-h")) || 72;
    const s = ScrollTrigger.create({
      trigger: pin,
      start: () => (held ? `top ${hh()}px` : "top 70%"),
      end: () => (held ? `+=${Math.max(1, pin.offsetHeight - stage.offsetHeight)}` : "bottom 35%"),
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        if (!manual) target = stepAt(self.progress);
      },
      onRefresh: (self) => (step = held ? self : null),
    });
    step = held ? s : null;
    if (!manual) target = stepAt(s.progress);
    return () => {
      s.kill();
      step = null;
      ScrollTrigger.removeEventListener("refreshInit", fit);
      root.classList.remove("is-stepmode");
      plate.style.removeProperty("--bf-plate-h");
      mode = "free";
    };
  };
  let leave = null;
  let kind = "";
  const pick = () => {
    if (printing.matches) return false;
    const next = desk.matches ? "pin" : "step";
    if (next === kind) return false;
    leave?.();
    kind = next;
    leave = next === "pin" ? pinMode() : stepMode();
    return true;
  };
  pick();
  const repick = () => pick() && ScrollTrigger.refresh();
  desk.addEventListener("change", repick);
  printing.addEventListener("change", repick); // back from print: the window may have changed size meanwhile
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// The readout: the numeral on its reel, the plotted barb, the name, the speeds, the words, the scale's needle.
function readout(root, data, input, held, moving) {
  const reel = $("[data-beaufort-reel]", root);
  const marker = $("[data-beaufort-marker]", root);
  const el = {
    name: $("[data-beaufort-name]", root),
    kn: $("[data-beaufort-kn]", root),
    kmh: $("[data-beaufort-kmh]", root),
    land: $("[data-beaufort-land]", root),
    field: $("[data-beaufort-field]", root),
    barb: $("[data-beaufort-barb]", root),
    plot: $("[data-beaufort-plot]", root),
    look: $("[data-beaufort-look]", root),
    status: $("[data-beaufort-status]", root),
    anemo: $("[data-beaufort-anemo]", root),
    stamp: $("[data-beaufort-stamp]", root),
  };
  const bars = $$(".beaufort__bar", root);
  let whole = -1;
  let lastF = -1;
  let said = 0;
  let lastAnemo = "";

  // the words for every force lie in one cell, so the readout keeps the room of the longest, and nothing under it
  // moves as the wind gets up; only the one shown is seen, and read
  const stack = (host, html) => {
    if (!host) return [];
    host.classList.add("beaufort__stack");
    host.textContent = "";
    return html.map((h) => {
      const s = document.createElement("span");
      s.innerHTML = h;
      host.append(s);
      return s;
    });
  };
  const words = {
    land: stack(el.land, data.map((d) => d.land)),
    field: stack(el.field, data.map((d) => d.field)),
    look: stack(el.look, LOOK),
  };
  const kn = ticker(el.kn, moving);
  const kmh = ticker(el.kmh, moving);
  const stamp = ticker(el.stamp);

  // a figure and its unit never part at the end of a line (11–16 kn, 64 kn and over)
  const unit = (v, u) => (v.includes(" and over") ? v.replace(" and over", `\u00a0${u} and over`) : `${v}\u00a0${u}`);
  // said aloud: "less than 1 knot", "1 to 3 knots", "64 knots and over"
  const spoken = (v, one, many) => {
    if (v.startsWith("<")) return `less than ${v.slice(1)}\u00a0${one}`;
    if (v.includes(" and over")) return `${v.replace(" and over", "")}\u00a0${many} and over`;
    return `${v.replace("\u2013", " to ")}\u00a0${many}`;
  };
  const valuetext = (i) => `Force ${i}, ${data[i].name.toLowerCase()}`;
  const show = (i, animate, first) => {
    const d = data[i];
    el.name.textContent = d.name;
    for (const k of ["land", "field", "look"]) words[k].forEach((s, j) => s.classList.toggle("is-now", j === i));
    el.barb.innerHTML = d.barb;
    if (el.plot) el.plot.textContent = i === 0 ? "Plotted calm" : i === 1 ? "Plotted 1\u20132\u00a0kn" : `Plotted ${Math.round(MID[i] / 5) * 5}\u00a0kn`;
    kn(unit(d.kn, "kn"), animate);
    kmh(unit(d.kmh, "km/h"), animate);
    stamp(`Force\u00a0${i}`, false); // one figure: it simply turns, as the numeral does
    root.classList.toggle("is-cover", i === COVER);
    bars.forEach((b, j) => {
      b.classList.toggle("is-on", j <= i);
      b.classList.toggle("is-now", j === i);
    });
    // while the wind is on its way to a force the reader set, the scale says where it is going, not every force it
    // passes on the way
    if (held() < 0) input.setAttribute("aria-valuetext", valuetext(i));
    // the words arrive on the wind: from the windward side, settling
    if (animate && gsap) {
      gsap.fromTo(
        [el.name, words.land[i], words.field[i], el.barb, words.look[i]].filter(Boolean),
        { opacity: 0.2, x: -12 },
        { opacity: 1, x: 0, duration: 0.55, ease: "power3.out", stagger: 0.03, overwrite: true },
      );
    }
    // a screen reader hears where the wind has settled, not every force it passed on the way (and nothing on load)
    clearTimeout(said);
    if (first) return;
    said = setTimeout(() => {
      el.status.textContent = `Force\u00a0${i}, ${d.name.toLowerCase()}: ${spoken(d.kn, "knot", "knots")}, ${spoken(d.kmh, "kilometre an hour", "kilometres an hour")}. ${d.landText}`;
    }, 900);
  };

  return {
    set(f, animate) {
      // the needle on the scale follows the wind as it is; the numeral rolls to the force it rounds to, and rests
      // there, so it never stops between two numbers
      const q = Math.round(f * 400) / 400;
      if (q !== lastF) {
        lastF = q;
        marker.style.setProperty("--f", q);
      }
      const i = clamp(Math.round(f), 0, 12);
      if (i !== whole) {
        const first = whole < 0;
        whole = i;
        reel.style.setProperty("--f", i);
        show(i, animate && !first, first);
      }
    },
    hold(i) {
      input.setAttribute("aria-valuetext", valuetext(i));
    },
    anemo(v) {
      const s = v.toFixed(1);
      if (s !== lastAnemo && el.anemo) el.anemo.textContent = lastAnemo = s;
    },
  };
}

// A short reading that settles like a teleprinter's, but only once the wind has: while the scroll is still carrying
// the force (busy), the line is simply set, the true value; when the wind has rested a moment its figures turn over
// into place. Only the digits turn (as digits), so the line never changes its length or reflows.
function ticker(el, busy) {
  let text = el?.textContent || "";
  let t = 0;
  let stop = null;
  // the wind on the move again while the figures turn (the reader scrolled on): the true value, at once, and they
  // settle again once it rests. Heard on the scroll itself, before the frame it moves is drawn, and on every frame
  const halt = () => {
    if (!stop) return;
    stop();
    stop = null;
    el.textContent = text;
    clearTimeout(t);
    t = setTimeout(settle, 140);
  };
  if (busy) addEventListener("scroll", () => stop && busy() && halt(), { passive: true });
  const settle = () => {
    if (busy?.()) {
      t = setTimeout(settle, 140);
      return;
    }
    const start = performance.now();
    const run = loop(() => {
      if (busy?.()) return halt();
      const p = Math.min(1, (performance.now() - start) / 360);
      const fixed = Math.floor(p * text.length);
      let out = "";
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        out += i < fixed || c < "0" || c > "9" ? c : String((Math.random() * 10) | 0);
      }
      el.textContent = out;
      if (p >= 1) {
        run();
        if (stop === run) stop = null;
      }
    });
    stop = run;
  };
  return (next, animate) => {
    if (!el || next === text) return;
    text = next;
    stop?.();
    stop = null;
    clearTimeout(t);
    el.textContent = next;
    if (animate && !calm && /[0-9]/.test(next)) t = setTimeout(settle, 280);
  };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Fig. 1: the field, in type. A grid of cells; each frame every element writes its characters into the grid (back to
// front), and the grid is drawn from an atlas of glyphs (each colour, at eight strengths of ink).
const GLYPHS = " .,'`-_\u00af~=+*:;|/\\()<>^vo#%&@[]!nT";
const GI = {};
[...GLYPHS].forEach((g, i) => (GI[g] = i));
const INK = 0;
const SOFT = 1;
const MUTED = 2;
const FAINT = 3;
const GRASS = 4;
const RUST = 5;
const LV = 8; // strengths of ink

function scene(canvas, plate, ctx) {
  const css = getComputedStyle(plate);
  const tone = (v, d) => css.getPropertyValue(v).trim() || d;
  const COLS = [tone("--ink", "#15170f"), tone("--ink-soft", "#33352c"), tone("--ink-muted", "#5c5e53"), tone("--ink-faint", "#9a978a"), tone("--grass", "#5c6b2e"), tone("--rust", "#a2532e")];

  let W = 0, H = 0, dpr = 1, fs = 12, cw = 7.2, ch = 14, cols = 0, rows = 0, ox = 0, oy = 0;
  let G = null, C = null, A = null, atlas = null, aw = 0, ah = 0;
  let L = null; // the layout of the field, in px
  let blades = [];
  let parts = [];
  let smoke = [];
  let seeds = [];
  let roof = []; // the slates: cells with the force they go at
  let time = 0;
  let gx = 0; // how far the gusts have travelled
  let sx = 0; // and the streaks of wind in the sky
  let cloudX = 0;
  let lastF = 0;
  let V = 0; // the wind, px/s
  let gustNow = 0;
  let vane = { a: 0.35, w: 0 }; // the vane on the Old Station's mast: it was left pointing east-ish by the last wind
  let cups = 0;
  const acc = { leaf: 0, twig: 0, dust: 0, paper: 0, spray: 0, smoke: 0 };
  let ok = false;

  const put = (c, r, g, col, a) => {
    if (c < 0 || r < 0 || c >= cols || r >= rows || a < 0.07) return;
    const i = r * cols + c;
    G[i] = g;
    C[i] = col;
    A[i] = a >= 1 ? LV : Math.max(1, Math.round(a * LV));
  };
  const at = (x, y, g, col, a) => put(Math.floor(x / cw), Math.floor(y / ch), g, col, a);
  // the character for a stroke going (dx, dy) cells, passing at height fy (0 top .. 1 foot) of its cell
  const dirG = (dx, dy, fy) => {
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (ay > ax * 2.2) return GI["|"];
    if (ax > ay * 2.2) return fy < 0.3 ? GI["\u00af"] : fy > 0.7 ? GI["_"] : GI["-"];
    return dx > 0 === dy < 0 ? GI["/"] : GI["\\"];
  };
  const line = (x0, y0, x1, y1, col, a) => {
    const dx = (x1 - x0) / cw;
    const dy = (y1 - y0) / ch;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 2));
    let lc = -9, lr = -9;
    for (let k = 0; k <= n; k++) {
      const x = x0 + ((x1 - x0) * k) / n;
      const y = y0 + ((y1 - y0) * k) / n;
      const c = Math.floor(x / cw);
      const r = Math.floor(y / ch);
      if (c === lc && r === lr) continue;
      lc = c;
      lr = r;
      put(c, r, dirG(dx, dy, y / ch - r), col, a);
    }
  };

  // ── the wind: a steady push, and gusts that travel across the field with it ──
  const gustAt = (x, y) => {
    const X = (x / W) * 2.4 - gx;
    const n = 0.5 + 0.5 * (0.55 * Math.sin(X * 5.3 + (y / H) * 1.7) + 0.3 * Math.sin(X * 11.1 + 1.7 - (y / H) * 2.3) + 0.3 * Math.sin(X * 2.1 + 4.2));
    return ss(0.42, 0.92, n);
  };
  let GA = 0; // how gusty
  const windAt = (x, y) => V * (1 + GA * (gustAt(x, y) - 0.35));

  // ── size: the grid, the atlas, the layout ──
  function resize() {
    const r = plate.getBoundingClientRect();
    if (r.width < 40 || r.height < 40) return false;
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    fs = clamp(r.width / 104 / 0.6, 7.5, 12.5);
    cw = fs * 0.6;
    ch = Math.round(fs * 1.2 * 10) / 10;
    cols = Math.floor(r.width / cw);
    rows = Math.floor(r.height / ch);
    W = cols * cw;
    H = rows * ch;
    ox = (r.width - W) / 2;
    oy = (r.height - H) / 2;
    G = new Uint8Array(cols * rows);
    C = new Uint8Array(cols * rows);
    A = new Uint8Array(cols * rows);

    aw = Math.ceil(cw * dpr) + 4;
    ah = Math.ceil(ch * dpr) + 4;
    atlas = document.createElement("canvas");
    atlas.width = aw * GLYPHS.length;
    atlas.height = ah * COLS.length * LV;
    const a = atlas.getContext("2d");
    a.font = `500 ${(fs * dpr).toFixed(2)}px "JetBrains Mono Variable", ui-monospace, monospace`;
    a.textAlign = "center";
    a.textBaseline = "middle";
    COLS.forEach((col, k) => {
      a.fillStyle = col;
      for (let l = 1; l <= LV; l++) {
        a.globalAlpha = Math.pow(l / LV, 1.15);
        for (let g = 1; g < GLYPHS.length; g++) a.fillText(GLYPHS[g], g * aw + aw / 2, (k * LV + l - 1) * ah + ah / 2 + 0.5);
      }
    });
    layout();
    return true;
  }

  function layout() {
    const row = (y) => Math.floor(y / ch);
    const hz = H * 0.47;
    const meadow = H * 0.6;
    // the Old Station: a slate roof, a chimney, a mast with a vane and the cups of an anemometer
    const sw = Math.max(9, Math.round(cols * 0.135));
    const wallH = Math.max(2, Math.round(rows * 0.062));
    const roofH = Math.max(2, Math.round(rows * 0.058));
    const c0 = Math.max(5, Math.round(cols * 0.105));
    const base = row(H * 0.575);
    const eaves = base - wallH;
    const ridge = eaves - roofH;
    const chimC = c0 + sw - 4;
    const mastC = c0 + Math.max(2, Math.round(sw * 0.22));
    const st = { c0, w: sw, wallH, roofH, base, eaves, ridge, chimC, mastC, mastTop: ridge - Math.max(3, Math.round(rows * 0.075)) };
    // the slates, each with the force that takes it
    roof = [];
    for (let k = 0; k < roofH; k++) {
      const r = ridge + 1 + k;
      const left = c0 - 1 + (roofH - 1 - k);
      const right = c0 + sw - (roofH - 1 - k);
      for (let c = left + 1; c < right; c++) {
        if (c === chimC || c === chimC + 1 || c === chimC + 2) if (k === 0) continue;
        const i = r * 997 + c * 13;
        roof.push({ c, r, k, th: 8.55 + 2.8 * rnd(i), g: (c + k) % 2 ? GI["="] : GI["-"], gone: false });
      }
    }
    // the track from the Old Station's door, down through the hay
    const door = (c0 + sw * 0.62) * cw;
    const track = (y) => {
      const t = clamp((y - base * ch) / (H - base * ch));
      return { x: lerp(door, W * 0.42, Math.pow(t, 1.25)), w: lerp(cw * 0.6, cw * 6.5, Math.pow(t, 1.4)) };
    };
    const pond = { c0: Math.round(cols * 0.3), c1: Math.round(cols * 0.47), r0: row(H * 0.585), n: rows > 34 ? 3 : 2 };
    const pole = { x: Math.round(cols * 0.6) * cw + cw * 0.5, base: H * 0.715, top: H * 0.215, rows: rows > 30 ? 3 : 2, len: cw * Math.max(7, Math.round(cols * 0.085)) };
    const tree = { x: W * 0.765, base: H * 0.655, h: H * 0.255, rx: Math.max(cw * 7, W * 0.09), ry: Math.max(ch * 3.4, H * 0.115) };
    const youY = H * 0.875;
    const you = { x: track(youY).x - cw * 0.5, base: youY };
    L = { hz, meadow, st, track, pond, pole, tree, you, smokeX: (chimC + 1) * cw + cw * 0.5, smokeY: (ridge - 2) * ch };

    // the hay: blades on rows from the far edge of the meadow to below the foot (the nearest stand taller than the
    // frame). Far off it is a stipple; near to, long strokes with room between them, as a pen would put them.
    blades = [];
    let n = 0;
    const r0 = row(meadow);
    for (let r = r0; r < rows + 5; r++) {
      const y = (r + 0.85) * ch;
      const depth = clamp((y - meadow) / (H + ch * 5 - meadow));
      if (depth > 0.4 && (r - r0) % 2) continue;
      const step = lerp(5, 3.1, Math.pow(depth, 0.8));
      let x = rnd(r * 31) * step * cw;
      while (x < W + cw) {
        n++;
        const tr = track(y);
        const inPond = r >= pond.r0 - 1 && r < pond.r0 + pond.n + 1 && x > (pond.c0 - 2) * cw && x < (pond.c1 + 2) * cw;
        const clump = 0.5 + 0.5 * Math.sin(x * 0.011 + r * 0.35) * Math.sin(x * 0.0047 + 1.3 + r * 0.1);
        if (Math.abs(x - tr.x) > tr.w * (0.75 + 0.5 * rnd(n * 7)) && !inPond && rnd(n * 29 + 8) < 0.4 + 0.75 * clump) {
          const k = rnd(n * 3 + 1);
          blades.push({
            x,
            y,
            h: ch * lerp(0.6, 5.6, Math.pow(depth, 1.15)) * (0.45 + 0.85 * rnd(n * 5 + 2)),
            depth,
            ph: rnd(n * 11) * TAU,
            rest: (rnd(n * 23 + 6) - 0.42) * 1.05,
            stiff: 0.7 + 0.55 * rnd(n * 13 + 4),
            seed: rnd(n * 17 + 5) < 0.24,
            col: k < 0.22 ? GRASS : depth < 0.3 ? MUTED : depth < 0.6 || k > 0.62 ? SOFT : INK,
            a: depth < 0.3 ? 0.45 + depth : 0.55 + 0.4 * depth,
          });
        }
        x += step * cw * (0.5 + rnd(n * 19 + 3));
      }
    }
    blades.sort((p, q) => p.y - q.y);
    // seed in the air: it hangs at calm, and goes with anything more
    seeds = Array.from({ length: Math.round(10 + cols * 0.12) }, (_, i) => ({
      x: rnd(i * 41 + 1) * W,
      y: H * (0.32 + 0.42 * rnd(i * 41 + 2)),
      vx: 0,
      vy: 0,
      ph: rnd(i * 41 + 3) * TAU,
      g: rnd(i * 41 + 4) < 0.5 ? GI["."] : GI["'"],
    }));
    parts = [];
    smoke = [];
    streaks = [];
  }

  // ── one step of the world ──
  function step(dt, f) {
    time += dt;
    const kn = knots(f);
    V = W * 0.3 * Math.pow(kn / 70, 0.62);
    GA = ss(0.6, 3, f) * (0.4 + 0.3 * ss(5, 10, f));
    gx += dt * (0.05 + (V / W) * 2.1);
    sx += dt * V * 1.7;
    cloudX += dt * V * 0.3;
    streakStep(dt, f);
    gustNow = gustAt(L.st.c0 * cw, L.st.ridge * ch);
    cups += dt * Math.min(26, 0.4 + kn * 0.75 * (0.85 + 0.3 * gustNow));

    // the vane: no torque under force 1.5 (a light air does not move a vane); then it swings into the wind and hunts
    if (f > 1.5) {
      const want = Math.PI + Math.sin(time * 1.3) * 0.22 * (1 - 0.5 * ss(4, 10, f)) + (gustNow - 0.4) * 0.3;
      const d = Math.atan2(Math.sin(want - vane.a), Math.cos(want - vane.a));
      vane.w += (d * (2 + 22 * ss(1.5, 6, f)) - vane.w * 2.2) * dt;
    } else vane.w -= vane.w * 3 * dt;
    vane.a += vane.w * dt;

    // smoke from the chimney: it rises at calm, drifts, is laid flat and torn
    acc.smoke += dt * 9;
    while (acc.smoke >= 1) {
      acc.smoke -= 1;
      smoke.push({ x: L.smokeX + (Math.random() - 0.5) * cw * 0.6, y: L.smokeY, vx: 0, vy: -ch * 1.2, age: 0, life: lerp(7.5, 1.4, ss(0, 9, f)) * (0.8 + 0.4 * Math.random()), ph: Math.random() * TAU });
    }
    const rise = ch * 1.55 * (1 - 0.75 * ss(1, 6, f));
    for (let i = smoke.length; i--; ) {
      const p = smoke[i];
      p.age += dt;
      if (p.age > p.life || p.x > W + 20) {
        smoke.splice(i, 1);
        continue;
      }
      const u = windAt(p.x, p.y) * (0.75 + 0.35 * Math.min(1, p.age));
      const wob = Math.sin(p.age * 1.8 + p.ph) * cw * (0.9 + p.age * 0.6) * (1 - 0.6 * ss(1, 4, f));
      p.vx = damp(p.vx, u + wob, 2.2, dt);
      p.vy = damp(p.vy, -rise + Math.cos(p.age * 1.3 + p.ph) * ch * 0.25 * ss(3, 8, f), 1.6, dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    // seed
    for (const s of seeds) {
      const u = windAt(s.x, s.y);
      s.vx = damp(s.vx, u * 0.9 + Math.sin(time * 0.6 + s.ph) * cw * 0.45, 1.6, dt);
      s.vy = damp(s.vy, Math.sin(time * 0.8 + s.ph * 2) * ch * 0.18 - ss(2, 8, f) * Math.sin(time * 2.1 + s.ph) * ch * 1.2, 1.4, dt);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.x > W + cw * 2 || s.y < -ch || s.y > H) {
        s.x = -cw * (1 + 4 * Math.random());
        s.y = H * (0.3 + 0.45 * Math.random());
      }
      if (s.x < -cw * 8) s.x = W + cw;
    }

    // what the wind carries
    const T = L.tree;
    const thin = 1 - 0.65 * ss(10, 12, f);
    spawn("leaf", (5 * ss(2.4, 5, f) + 12 * ss(5, 9, f)) * thin, dt, () => ({ x: T.x + (Math.random() - 0.2) * T.rx * 1.4, y: T.base - T.h + (Math.random() - 0.5) * T.ry * 1.6 }));
    spawn("twig", 4 * ss(7.6, 8.6, f) * thin, dt, () => ({ x: T.x + (Math.random() - 0.2) * T.rx * 1.2, y: T.base - T.h + (Math.random() - 0.5) * T.ry * 1.2 }));
    spawn("dust", 14 * ss(3.4, 4.6, f) + 22 * ss(6, 10, f), dt, () => {
      const y = L.meadow + Math.random() * (H - L.meadow) * 0.9;
      const tr = L.track(y);
      return Math.random() < 0.6 ? { x: tr.x + (Math.random() - 0.5) * tr.w * 2, y: y - ch * 0.5 } : { x: -cw, y };
    });
    spawn("paper", 0.32 * ss(3.6, 4.6, f) + 0.5 * ss(5, 8, f), dt, () => ({ x: -cw * 2, y: L.meadow + (H - L.meadow) * (0.15 + 0.6 * Math.random()) }));
    const P = L.pond;
    spawn("spray", 12 * ss(7.4, 10, f), dt, () => ({ x: (P.c0 + Math.random() * (P.c1 - P.c0)) * cw, y: P.r0 * ch }));
    // slates, as the force passes each one's; and the chimney pot at 9 and a half
    for (const s of roof) {
      const gone = f > s.th;
      if (gone && !s.gone && f > lastF) add("slate", (s.c + 0.5) * cw, (s.r + 0.5) * ch);
      s.gone = gone;
    }
    if (f > 9.4 && lastF <= 9.4) add("pot", (L.st.chimC + 1.5) * cw, (L.st.ridge - 1.5) * ch);
    if (f > 7.8 && lastF <= 7.8) add("brolly", L.you.x - cw, L.you.base - ch * 4.5);
    lastF = f;

    for (let i = parts.length; i--; ) {
      const p = parts[i];
      const K = KIND[p.k];
      p.age += dt;
      if (p.age > p.life || p.x > W + cw * 3 || p.y > H + ch * 2 || p.y < -ch * 4) {
        parts.splice(i, 1);
        continue;
      }
      const u = windAt(p.x, p.y) * K.follow;
      p.vx = damp(p.vx, u, K.drag, dt);
      p.vy += (K.grav + Math.sin(p.age * 4.1 + p.ph) * K.flut) * dt;
      p.vy = damp(p.vy, 0, K.drag * 0.35, dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    if (parts.length > 600) parts.splice(0, parts.length - 600);
  }

  function spawn(k, rate, dt, where) {
    acc[k] += rate * dt * (W / 860);
    while (acc[k] >= 1) {
      acc[k] -= 1;
      const p = where();
      add(k, p.x, p.y);
    }
  }
  function add(k, x, y) {
    const K = KIND[k];
    parts.push({ k, x, y, vx: V * 0.3, vy: K.lift * (0.5 + Math.random()) * ch, age: 0, life: K.life * (0.7 + 0.6 * Math.random()), ph: Math.random() * TAU });
  }

  // ── draw the world into the grid, back to front ──
  function draw(f) {
    G.fill(0);
    A.fill(0);
    const t = time;
    const kn = knots(f);
    const s = kn / 70;
    const white = ss(10.9, 12, f);

    streakDraw(t, f);
    clouds(t, f);
    ridge();
    wire(t, f);
    station(t, f);
    for (const p of smoke) {
      const q = p.age / p.life;
      const sp = Math.hypot(p.vx, p.vy);
      const flat = Math.abs(p.vx) > Math.abs(p.vy) * 1.4;
      let g;
      if (q > 0.72) g = q > 0.88 ? GI["."] : GI["'"];
      else if (flat) g = sp > ch * 4 && f > 5 ? GI["-"] : GI["~"];
      else g = Math.sin(p.age * 1.8 + p.ph) > 0 ? GI[")"] : GI["("];
      at(p.x, p.y, g, q < 0.3 ? SOFT : MUTED, (1 - q) * 0.85);
    }
    pond(t, f);

    // the meadow, with the things standing in it put in at their depth
    const T = L.tree, P = L.pole, Y = L.you;
    const props = [
      [T.base, () => tree(t, f)],
      [P.base, () => flag(t, f)],
    ].sort((a, b) => a[0] - b[0]);
    let pi = 0;
    track();
    const steady = 1.45 * Math.pow(s, 0.7);
    const swayA = 0.03 + 0.11 * ss(0.5, 7, f) - 0.07 * ss(8.5, 11, f);
    const swayW = 1.2 + 2.6 * s;
    const gl = 0.55 + 0.25 * ss(4, 9, f);
    const flat = ss(9.5, 12, f);
    const pt = pointerAt();
    for (const b of blades) {
      while (pi < props.length && props[pi][0] < b.y) props[pi++][1]();
      const g = gustAt(b.x, b.y);
      let lean = b.rest * (1 - ss(0.5, 4, f)) + steady * b.stiff * (1 + gl * GA * (g - 0.3) * 1.6) + swayA * Math.sin(t * swayW + b.ph + b.x * 0.012);
      if (pt) {
        const dx = b.x - pt.x;
        const dy = b.y - b.h * 0.5 - pt.y;
        const d2 = (dx * dx + dy * dy * 1.5) / (pt.r * pt.r);
        if (d2 < 1) lean += Math.sign(dx) * 1.1 * (1 - d2) * (1 - d2);
      }
      lean = clamp(lean, -1.45, 1.5 + 0.06 * flat);
      blade(b, lean, f);
    }
    while (pi < props.length) props[pi++][1]();
    you(t, f);

    // the air: seed, leaves, dust, paper, twigs, slates
    for (const q of seeds) at(q.x, q.y, q.g, Math.abs(q.vx) > cw * 6 ? MUTED : SOFT, 0.75);
    for (const p of parts) {
      const K = KIND[p.k];
      const g = K.g[Math.floor(p.age * K.spin + p.ph * 3) % K.g.length];
      at(p.x, p.y, GI[g], K.col, K.a * (1 - ss(0.75, 1, p.age / p.life)));
    }

    // force 12: the page goes white with driving spray
    if (white > 0) {
      const keep = 1 - 0.86 * white;
      for (let i = 0; i < A.length; i++) if (A[i]) A[i] = Math.max(0, Math.round(A[i] * keep));
      streakDraw(t, f);
    }
  }

  function blade(b, lean, f) {
    const n = Math.max(2, Math.ceil(b.h / (ch * 0.42)));
    const dl = b.h / n;
    let x = b.x;
    let y = b.y;
    let lc = -9, lr = -9;
    for (let k = 1; k <= n; k++) {
      const u = k / n;
      const a = lean * Math.pow(u, 0.8);
      const dx = Math.sin(a) * dl;
      const dy = -Math.cos(a) * dl;
      x += dx;
      y += dy;
      const c = Math.floor(x / cw);
      const r = Math.floor(y / ch);
      if (c === lc && r === lr) continue;
      lc = c;
      lr = r;
      let g;
      if (k === n && b.seed) g = a < 0.35 ? GI[";"] : a < 1.05 ? GI[","] : GI["~"];
      else {
        g = dirG(dx / cw, dy / ch, y / ch - r);
        if (g === GI["\u00af"]) g = GI["-"];
      }
      put(c, r, g, k === n && b.seed ? GRASS : b.col, b.a * (k === n ? 0.8 : 1));
    }
  }

  function track() {
    // a worn track: the odd stone and rut, no hay
    const r0 = L.st.base + 1;
    for (let r = r0; r < rows; r++) {
      const y = (r + 0.5) * ch;
      const tr = L.track(y);
      const c0 = Math.floor((tr.x - tr.w * 0.8) / cw);
      const c1 = Math.floor((tr.x + tr.w * 0.8) / cw);
      for (let c = c0; c <= c1; c++) {
        const k = rnd(r * 211 + c * 7);
        if (k < 0.26) put(c, r, k < 0.1 ? GI[":"] : GI["."], FAINT, 0.55 + k);
      }
    }
  }

  // the wind made visible: single strokes that blow in from the west, each its own length and speed, rising a
  // little as they go (the page's wind is right and slightly up). From force 11 they are the spray that whites the page.
  let streaks = [];
  function streakStep(dt, f) {
    const white = ss(10.9, 12, f);
    const want = Math.round(ss(2.6, 9.5, f) * cols * 0.3 + white * cols * 1.5);
    for (let i = streaks.length; i < want; i++) streaks.push(newStreak({}, white));
    let live = 0;
    for (let i = streaks.length; i--; ) {
      const k = streaks[i];
      k.age += dt;
      if (!k.die && live >= want) k.die = k.age;
      if (!k.die) live++;
      k.x += (V * k.sp + cw * 3) * dt;
      k.y -= (V * k.sp * 0.11 + ch * 0.05) * dt;
      if (k.x - k.len * cw > W || k.y < -ch || (k.die && k.age - k.die > 0.5)) {
        if (k.die) streaks.splice(i, 1);
        else newStreak(k, white, true);
      }
    }
  }
  function newStreak(k, white, edge) {
    const sky = white < 0.3;
    k.y = (sky ? 0.04 + 0.86 * Math.random() * Math.random() ** 0.3 * (L.meadow / H) : Math.random()) * H;
    k.len = Math.round(3 + Math.random() * (sky ? 11 : 18));
    k.x = edge ? -Math.random() * W * 0.15 : Math.random() * (W + k.len * cw);
    k.sp = 1.1 + Math.random() * 1.1;
    k.a = 0.2 + Math.random() * 0.4;
    k.age = 0;
    k.die = 0;
    k.ph = Math.random() * 100;
    return k;
  }
  function streakDraw(t, f) {
    const curl = ss(4.5, 9, f);
    const white = ss(10.9, 12, f);
    for (const k of streaks) {
      const fade = Math.min(1, k.age / 0.4) * (k.die ? Math.max(0, 1 - (k.age - k.die) / 0.5) : 1);
      const a = k.a * fade * (1 + 0.5 * white);
      if (a < 0.07) continue;
      const r = Math.floor(k.y / ch);
      for (let i = 0; i < k.len; i++) {
        const c = Math.floor(k.x / cw) - i;
        const u = i / k.len;
        let g = GI["-"];
        if (i === 0 && f > 8.5 && k.sp > 1.7) g = GI["="];
        else if (curl > 0 && Math.sin(k.ph + i * 0.9 + t * 3) > 1 - 0.35 * curl) g = GI["~"];
        put(c, r, g, a > 0.45 ? MUTED : FAINT, a * Math.pow(1 - u, 0.6));
      }
    }
  }

  // clouds: each a few puffs on a flat base, drawn as an outline (the interior is paper), stretched and torn by the wind
  const CLOUDS = [
    { u: 0.2, v: 0.15, s: 1, puffs: [[-0.9, 0.1, 0.55], [-0.35, -0.25, 0.7], [0.3, -0.1, 0.6], [0.85, 0.15, 0.45]] },
    { u: 0.62, v: 0.08, s: 0.8, puffs: [[-0.7, 0.15, 0.5], [-0.1, -0.2, 0.65], [0.55, 0.05, 0.55]] },
    { u: 1.02, v: 0.25, s: 0.6, puffs: [[-0.5, 0.1, 0.55], [0.2, -0.15, 0.6], [0.75, 0.15, 0.4]] },
  ];
  function clouds(t, f) {
    const stretch = 1 + 1.3 * ss(3, 11, f);
    const torn = ss(5, 10, f);
    const span = W * 1.6;
    CLOUDS.forEach((cl, j) => {
      const unit = Math.max(cw * 6, W * 0.07) * cl.s;
      const cx = ((((cl.u * W + cloudX * (0.8 + 0.25 * j)) % span) + span) % span) - W * 0.3;
      const cy = cl.v * H;
      const ux = unit * stretch;
      const uy = unit * 0.55 * (1 - 0.3 * torn);
      const inside = (c, r) => {
        const x = (c + 0.5) * cw - cx;
        const y = (r + 0.5) * ch - cy;
        if (y > uy * 0.45) return false; // the flat base
        for (const [px, py, pr] of cl.puffs) {
          const dx = (x - px * ux) / (pr * ux);
          const dy = (y - py * uy * 1.6) / (pr * uy * 1.6);
          if (dx * dx + dy * dy < 1) return true;
        }
        return false;
      };
      const c0 = Math.floor((cx - ux * 2) / cw), c1 = Math.ceil((cx + ux * 2) / cw);
      const r0 = Math.floor((cy - uy * 3) / ch), r1 = Math.ceil((cy + uy) / ch);
      const sc = Math.floor(cx / cw);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          if (c < 0 || c >= cols || !inside(c, r)) continue;
          const up = inside(c, r - 1), dn = inside(c, r + 1), lf = inside(c - 1, r), rt = inside(c + 1, r);
          if (up && dn && lf && rt) continue;
          const key = (c - sc) * 31 + r * 7 + j * 1013;
          if (torn > 0 && rnd(key + Math.floor(t * 1.5)) < 0.35 * torn) continue;
          let g;
          if (!dn) g = GI["_"];
          else if (!up && !lf) g = GI["."];
          else if (!up && !rt) g = GI["."];
          else if (!up) g = torn > 0.3 ? GI["~"] : GI["-"];
          else if (!lf) g = GI["("];
          else g = GI[")"];
          put(c, r, g, MUTED, 0.6 - 0.15 * torn);
        }
      }
    });
  }

  function ridge() {
    // the moor beyond, two lines of it, the far one fainter
    for (let c = 0; c < cols; c++) {
      const x = c * cw;
      const y1 = L.hz + Math.sin(x * 0.006 + 1.2) * ch * 0.9 + Math.sin(x * 0.017) * ch * 0.35 - ch * 0.4;
      const y0 = L.hz + Math.sin((x + cw) * 0.006 + 1.2) * ch * 0.9 + Math.sin((x + cw) * 0.017) * ch * 0.35 - ch * 0.4;
      const r = Math.floor(y1 / ch);
      put(c, r, dirG(1, (y0 - y1) / ch, y1 / ch - r), MUTED, 0.55);
      const z = L.hz - ch * 1.6 + Math.sin(x * 0.009 + 3) * ch * 0.8;
      if (c % 2 === 0) put(c, Math.floor(z / ch), GI["."], FAINT, 0.6);
    }
  }

  function wire(t, f) {
    // the telegraph wire, from a pole at the edge of the frame into the Old Station's gable: it shivers, and from
    // force 6 it sings
    const S = L.st;
    const pc = 1;
    const top = S.eaves - 1;
    for (let r = top + 1; r <= S.base; r++) put(pc, r, GI["|"], MUTED, 0.8);
    put(pc, top, GI["T"], MUTED, 0.85);
    const x0 = (pc + 0.7) * cw, y0 = (top + 0.25) * ch;
    const x1 = (S.c0 - 1.2) * cw, y1 = (S.eaves + 0.35) * ch;
    const amp = ch * (0.06 + 0.55 * ss(5.5, 9, f));
    const n = Math.max(8, Math.ceil((x1 - x0) / cw) * 2);
    let px = x0, py = y0;
    for (let k = 1; k <= n; k++) {
      const u = k / n;
      const sag = Math.sin(u * Math.PI) * ch * 0.75;
      const shake = Math.sin(u * Math.PI) * amp * Math.sin(t * (9 + f) + u * 5);
      const x = lerp(x0, x1, u);
      const y = lerp(y0, y1, u) + sag + shake;
      line(px, py, x, y, MUTED, 0.75);
      px = x;
      py = y;
    }
  }

  function station(t, f) {
    const S = L.st;
    const { c0, w, base, eaves, ridge, chimC, mastC } = S;
    // the walls, a door and two windows
    for (let r = eaves + 1; r <= base; r++) {
      put(c0, r, GI["|"], INK, 0.9);
      put(c0 + w - 1, r, GI["|"], INK, 0.9);
    }
    for (let c = c0 + 1; c < c0 + w - 1; c++) put(c, base, GI["_"], INK, 0.85);
    const winR = eaves + 1 + Math.floor((S.wallH - 1) / 2);
    const wins = [c0 + 2, c0 + w - 4];
    for (const c of wins) {
      put(c, winR, GI["["], SOFT, 0.85);
      put(c + 1, winR, GI["]"], SOFT, 0.85);
    }
    const dc = Math.round(c0 + w * 0.55);
    put(dc, base, GI["|"], SOFT, 0.8);
    put(dc + 1, base, GI["|"], SOFT, 0.8);
    // the roof: its slates go one by one from force 9
    for (let k = 0; k < S.roofH; k++) {
      const r = ridge + 1 + k;
      const left = c0 - 1 + (S.roofH - 1 - k);
      const right = c0 + w - (S.roofH - 1 - k);
      put(left, r, GI["/"], INK, 0.95);
      put(right, r, GI["\\"], INK, 0.95);
    }
    for (let c = c0 + S.roofH - 1; c <= c0 + w - S.roofH; c++) put(c, ridge, GI["_"], INK, 0.9);
    for (const s of roof) if (!s.gone) put(s.c, s.r, s.g, SOFT, 0.7);
    // the chimney, and its pot (gone at 9 and a half)
    for (let r = ridge - 1; r <= ridge + 1; r++) {
      put(chimC, r, GI["|"], INK, 0.9);
      put(chimC + 2, r, GI["|"], INK, 0.9);
      put(chimC + 1, r, GI["#"], SOFT, 0.5);
    }
    if (f <= 9.4) put(chimC + 1, ridge - 2, GI["n"], INK, 0.95);
    // the mast: the anemometer's cups spin with the wind; the vane under them points into it
    for (let r = S.mastTop + 1; r <= ridge; r++) put(mastC, r, GI["|"], SOFT, 0.85);
    const cx = Math.round(Math.cos(cups) * 2);
    put(mastC, S.mastTop, GI["+"], INK, 0.9);
    put(mastC + cx, S.mastTop, GI["o"], INK, 0.95);
    put(mastC - cx, S.mastTop, GI["o"], INK, 0.95);
    const vr = S.mastTop + 1;
    const vx = Math.cos(vane.a);
    const reach = Math.round(Math.abs(vx) * 2.4);
    if (reach === 0) put(mastC, vr, GI["+"], INK, 0.95);
    else {
      const dir = Math.sign(vx);
      for (let k = 1; k < reach; k++) {
        put(mastC + dir * k, vr, GI["-"], INK, 0.9);
        put(mastC - dir * k, vr, GI["-"], INK, 0.9);
      }
      put(mastC + dir * reach, vr, dir > 0 ? GI[">"] : GI["<"], RUST, 1);
      put(mastC - dir * reach, vr, GI["="], INK, 0.9);
      put(mastC, vr, GI["+"], INK, 0.95);
    }
  }

  function pond(t, f) {
    // the pond in the top corner of the field: a mirror at calm, ripples, then crests from 5, then white
    const P = L.pond;
    const rip = ss(0.7, 3, f);
    const crest = ss(4.3, 5.6, f);
    const wild = ss(9, 12, f);
    for (let j = 0; j < P.n; j++) {
      const r = P.r0 + j;
      const half = (P.c1 - P.c0) / 2;
      const mid = (P.c0 + P.c1) / 2;
      const span = half * Math.sqrt(Math.max(0, 1 - Math.pow((j - (P.n - 1) / 2) / (P.n / 2 + 0.35), 2)));
      for (let c = Math.round(mid - span); c <= Math.round(mid + span); c++) {
        const edge = Math.abs(c - mid) > span - 1;
        const ph = c * 0.62 - t * (0.8 + 5.5 * (knots(f) / 70)) + j * 1.7;
        const w = Math.sin(ph) * 0.6 + Math.sin(ph * 1.7 + 2) * 0.4;
        let g, a = 0.6;
        if (edge) g = j === 0 ? GI["."] : j === P.n - 1 ? (c < mid ? GI["`"] : GI["'"]) : c < mid ? GI["("] : GI[")"];
        else if (crest > 0 && w > 0.92 - 0.45 * crest - 0.4 * wild) {
          g = wild > 0.5 && rnd(c * 7 + j + Math.floor(t * 6)) < wild ? GI["="] : GI["^"];
          a = 0.85;
        } else if (rip > 0 && w > 0.75 - 1.1 * rip) g = GI["~"];
        else g = (c + j * 2) % 3 === 0 ? GI["-"] : 0;
        if (g) put(c, r, g, edge ? SOFT : MUTED, edge ? 0.8 : a);
      }
    }
  }

  function tree(t, f) {
    // the hawthorn: shaped by the wind all its life (it leans east); sways, then moves whole, then is uprooted
    const T = L.tree;
    const s = knots(f) / 70;
    const g = gustNow;
    let up = ss(9.35, 10.25, f) * 0.72 + ss(10.6, 11.7, f) * 0.3;
    const swing = (0.006 + 0.022 * ss(4.5, 6.5, f) + 0.05 * ss(6.5, 7.6, f)) * (1 - 0.6 * clamp(up));
    const sway = 0.05 + 0.05 * ss(1, 8, f) + 0.06 * ss(3, 9, f) * g + swing * Math.sin(t * (1.1 + 0.9 * s)) + up;
    const cs = Math.cos(sway), sn = Math.sin(sway);
    const P = (lx, ly) => [T.x + lx * cs + ly * sn, T.base - ly * cs + lx * sn];
    const crownSway = T.rx * ((0.02 + 0.06 * ss(4.5, 6.5, f) + 0.08 * ss(5.5, 7, f)) * Math.sin(t * (1.7 + 1.4 * s) + 0.8) + 0.12 * ss(2, 9, f) * g);
    // trunk: crooked, two strokes thick near the foot
    const h = T.h;
    const trunk = [[0, 0], [0.04 * h, 0.3 * h], [0.0, 0.55 * h], [0.1 * h, 0.82 * h]];
    for (let k = 1; k < trunk.length; k++) {
      const [ax, ay] = P(trunk[k - 1][0], trunk[k - 1][1]);
      const [bx, by] = P(trunk[k][0], trunk[k][1]);
      line(ax, ay, bx, by, INK, 0.95);
      if (k < 3) line(ax + cw, ay, bx + cw, by, INK, 0.85);
    }
    // the root plate, when it lifts
    if (up > 0.05) {
      up = clamp(up);
      for (let k = -3; k <= 3; k++) {
        const [rx, ry] = P(k * cw * 0.9, -ch * 0.35 * (1 - Math.abs(k) / 4));
        at(rx, ry, k < 0 ? GI["\\"] : k > 0 ? GI["/"] : GI["v"], SOFT, 0.9 * up);
      }
      at(T.x - cw, T.base + ch * 0.2, GI["_"], MUTED, up);
      at(T.x, T.base + ch * 0.2, GI["_"], MUTED, up);
    }
    // branches into the crown (they show as the crown thins)
    const BR = [[-0.55, 1.05], [-0.1, 1.22], [0.55, 1.12], [0.95, 0.95], [0.3, 0.9]];
    const [bx0, by0] = P(0.1 * h, 0.8 * h);
    for (const [u, v] of BR) {
      const tip = P(u * T.rx + crownSway * v, v * h);
      line(bx0, by0, tip[0], tip[1], SOFT, 0.8);
    }
    // the crown: dense, lit from the low sun on the left, rustling from force 2, thinning from 7
    const ccx = 0.18 * T.rx, ccy = h;
    const [cx, cy] = P(ccx, ccy);
    const R = Math.max(T.rx, T.ry) * 1.5;
    const flick = ss(1.4, 3, f);
    const rate = 2 + 11 * s;
    const loss = 0.62 * ss(7.2, 11.5, f);
    const ramp = ".:*%&@";
    for (let r = Math.floor((cy - R) / ch); r <= Math.ceil((cy + R) / ch); r++) {
      for (let c = Math.floor((cx - R) / cw); c <= Math.ceil((cx + R) / cw); c++) {
        const X = c * cw + cw / 2 - T.x;
        const Y = T.base - (r * ch + ch / 2);
        // back into the tree's own frame
        let lx = X * cs - Y * sn;
        let ly = X * sn + Y * cs;
        lx -= crownSway * clamp((ly - 0.7 * h) / (0.5 * h), 0, 1.3);
        let u = (lx - ccx) / T.rx;
        const v = (ly - ccy) / T.ry;
        u = u < 0 ? u * 1.35 : u * 0.92;
        const vv = v > 0 ? v * 1.12 : v * 1.4;
        const rr = Math.sqrt(u * u + vv * vv);
        const ang = Math.atan2(vv, u);
        const edge = 1 + 0.12 * Math.sin(ang * 5 + 0.7) + 0.07 * Math.sin(ang * 9 + 2.1);
        if (rr > edge) continue;
        const key = Math.round(lx / cw) * 131 + Math.round(ly / ch) * 7;
        if (rnd(key * 3 + 1) < loss) continue;
        if (rnd(key + 9) < 0.08) continue; // gaps: light through the crown
        const d = 1 - rr / edge;
        let dark = clamp(0.2 + 0.85 * d + 0.28 * u + 0.15 * (rnd(key) - 0.5));
        if (flick > 0) dark += (rnd(key * 5 + Math.floor(t * rate + rnd(key) * 7)) - 0.5) * 0.5 * flick;
        const gi = clamp(Math.round(clamp(dark) * (ramp.length - 1)), 0, ramp.length - 1);
        const col = rnd(key + 5) < 0.15 ? GRASS : dark > 0.6 ? INK : SOFT;
        put(c, r, GI[ramp[gi]], col, 0.55 + 0.45 * d);
      }
    }
  }

  function flag(t, f) {
    // the flag on its pole by the track: it hangs at calm, stirs, lifts and holds out at 3, cracks from 6, frays at 9
    const P = L.pole;
    line(P.x, P.base, P.x, P.top, SOFT, 0.9);
    at(P.x, P.top - ch * 0.8, GI["o"], INK, 0.95);
    const g = gustNow;
    const droop = (1.5 * Math.pow(1 - ss(0.5, 6, f), 1.3) + 0.04) * (1 - 0.3 * g * ss(1, 4, f));
    const amp = 0.05 + 0.3 * ss(0.5, 3.5, f) + 0.2 * ss(5.5, 8, f);
    const om = 2 + 1.6 * f;
    const kk = 1.2 + 0.2 * f;
    const crack = ss(5.5, 7, f);
    const fray = ss(8.8, 11.5, f);
    for (let v = 0; v < P.rows; v++) {
      let x = P.x + cw * 0.5;
      let y = P.top + v * ch;
      const len = P.len * (1 - fray * (0.2 + 0.45 * rnd(v * 13 + 1)));
      const n = Math.ceil(len / (cw * 0.5));
      const dl = len / n;
      let lc = -9, lr = -9;
      for (let k = 1; k <= n; k++) {
        const u = k / n;
        let w = Math.sin(u * kk * TAU - t * om + v * 0.55);
        if (crack > 0) w = Math.sign(w) * Math.pow(Math.abs(w), 1 - 0.5 * crack);
        const a = droop * ss(0, 0.12, u) + amp * w * (0.25 + 0.75 * u);
        const dx = Math.cos(a) * dl;
        const dy = Math.sin(a) * dl;
        x += dx;
        y += dy;
        const c = Math.floor(x / cw);
        const r = Math.floor(y / ch);
        if (c === lc && r === lr) continue;
        lc = c;
        lr = r;
        if (fray > 0 && u > 0.55 && rnd(v * 97 + k * 13 + Math.floor(t * 9)) < fray * 0.5) continue;
        let gl;
        if (Math.abs(a) > 1.1) gl = w > 0 ? GI[")"] : GI["("];
        else if (Math.abs(a) < 0.5 && Math.abs(w) > 0.55 && f > 2.5) gl = GI["~"];
        else gl = dirG(dx / cw, dy / ch, y / ch - r);
        put(c, r, gl, RUST, 0.95);
      }
    }
  }

  function you(t, f) {
    // you, on the track: hair in the wind from 2, an umbrella at 6 (inside out at 7, gone at 7.8), leaning into it
    // from 7, and indoors by 9
    const Y = L.you;
    const a = 1 - ss(8.4, 8.9, f);
    if (a <= 0) return;
    const c = Math.floor(Y.x / cw);
    const r = Math.floor(Y.base / ch);
    // a clearing in the hay where you stand
    for (let rr = r - 4; rr <= r; rr++) for (let cc = c - 2; cc <= c + 2; cc++) if (cc >= 0 && rr >= 0 && cc < cols && rr < rows) A[rr * cols + cc] = 0;
    const P = (dc, dr, s, col = INK, k = 1) => {
      for (let i = 0; i < s.length; i++) if (s[i] !== " ") put(c + dc + i, r + dr, GI[s[i]], col, a * k);
    };
    const walk = Math.floor(t * (1.2 + f * 0.25)) % 2;
    if (f < 6.9) {
      P(0, -2, "o");
      if (f > 1.5) P(1, -2, Math.floor(t * (3 + f)) % 2 ? "~" : "-", SOFT);
      P(-1, -1, "/|\\");
      P(-1, 0, "/ \\");
      if (f > 5.4) {
        // the umbrella, held into the wind, and fighting it
        const wob = Math.floor(t * 5) % 3;
        P(-1, -4, wob === 0 ? "/^\\" : wob === 1 ? "-^\\" : "/^-", INK);
        P(0, -3, wob === 2 ? "\\" : "|", SOFT);
      }
    } else {
      // leaning into it, walking and getting nowhere
      P(-1, -2, "o");
      P(0, -1, "\\");
      P(-1, 0, walk ? "/ \\" : " |\\");
      if (f < 7.8) {
        P(-2, -4, "\\v/", INK);
        P(-1, -3, "\\", SOFT);
      }
    }
  }

  // the pointer parts the hay, as on the cover
  let rect = null;
  let rectAt = 0;
  function pointerAt() {
    if (!fine || !pointer.active || performance.now() - pointer.t > 2500) return null;
    const now = performance.now();
    if (!rect || now - rectAt > 120) {
      rect = plate.getBoundingClientRect();
      rectAt = now;
    }
    const x = pointer.x - rect.left - ox;
    const y = pointer.y - rect.top - oy;
    if (x < -40 || y < -40 || x > W + 40 || y > H + 40) return null;
    return { x, y, r: Math.max(48, cw * 9) };
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cwD = cw * dpr;
    const chD = ch * dpr;
    const oxD = ox * dpr + (cwD - aw) / 2;
    const oyD = oy * dpr + (chD - ah) / 2;
    for (let r = 0; r < rows; r++) {
      const y = Math.round(oyD + r * chD);
      const o = r * cols;
      for (let c = 0; c < cols; c++) {
        const a = A[o + c];
        if (!a) continue;
        ctx.drawImage(atlas, G[o + c] * aw, (C[o + c] * LV + a - 1) * ah, aw, ah, Math.round(oxD + c * cwD), y, aw, ah);
      }
    }
  }

  // ── start once the type is in; follow the plate's size ──
  const fonts = document.fonts?.load ? Promise.race([document.fonts.load('500 12px "JetBrains Mono Variable"'), new Promise((r) => setTimeout(r, 1800))]) : Promise.resolve();
  let lastSize = "";
  const ready = fonts.then(() => {
    ok = resize();
    lastSize = `${plate.clientWidth}x${plate.clientHeight}`;
    if (window.ResizeObserver) {
      let raf = 0;
      new ResizeObserver(() => {
        if (matchMedia("print").matches) return; // the plate prints as its still: the canvas keeps its size
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          const size = `${plate.clientWidth}x${plate.clientHeight}`;
          if (size === lastSize) return;
          lastSize = size;
          ok = resize();
          primed = false;
          if (ok && calm) api.still(lastStill);
        });
      }).observe(plate);
    }
  });
  let lastStill = COVER;
  let primed = false;

  const api = {
    ready,
    frame(dt, f) {
      if (!ok) return;
      if (!primed) {
        primed = true;
        lastF = f;
        for (const s of roof) s.gone = f > s.th;
        for (let i = 0; i < 120; i++) step(1 / 30, f);
      }
      step(dt, f);
      draw(f);
      render();
    },
    // a still frame: the world run on for a few seconds at this force, then drawn once
    still(f) {
      if (!ok) return;
      lastStill = f;
      parts = [];
      smoke = [];
      lastF = f;
      for (const s of roof) s.gone = f > s.th;
      for (let i = 0; i < 150; i++) step(1 / 30, f);
      draw(f);
      render();
    },
    gust: () => gustNow,
    gauge: () => {
      const kn = knots(lastF);
      return kn < 0.05 ? 0 : Math.max(0.1, kn * (0.93 + 0.3 * gustNow) + Math.sin(time * 3.7) * 0.2);
    },
  };
  return api;
}

// what the wind carries: glyphs it tumbles through, ink, how readily it goes with the wind, how it falls
const KIND = {
  leaf: { g: ",'`~,.", col: GRASS, a: 0.95, follow: 0.95, drag: 1.8, grav: 8, flut: 90, lift: -0.6, spin: 7, life: 5 },
  twig: { g: "/-\\|", col: SOFT, a: 0.95, follow: 0.9, drag: 1.2, grav: 30, flut: 60, lift: -1, spin: 9, life: 4 },
  dust: { g: ".:'.", col: MUTED, a: 0.6, follow: 1.05, drag: 3, grav: -10, flut: 40, lift: -0.5, spin: 3, life: 2.2 },
  paper: { g: "[=]|-", col: SOFT, a: 0.9, follow: 0.85, drag: 1.1, grav: 2, flut: 140, lift: -1.4, spin: 5, life: 9 },
  spray: { g: "'.`-", col: MUTED, a: 0.6, follow: 1.1, drag: 3.5, grav: -6, flut: 30, lift: -1.2, spin: 4, life: 1.4 },
  slate: { g: "=-#=", col: INK, a: 1, follow: 0.85, drag: 0.8, grav: 34, flut: 50, lift: -3, spin: 9, life: 6 },
  pot: { g: "n[u]", col: INK, a: 1, follow: 0.7, drag: 0.7, grav: 40, flut: 30, lift: -3, spin: 7, life: 6 },
  brolly: { g: "^>v<", col: INK, a: 1, follow: 0.95, drag: 1, grav: -16, flut: 80, lift: -2, spin: 6, life: 7 },
};

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// The wind, heard: pink noise through a band that rises with the force, and from force 6 a narrow band of it for the
// wire's note; nothing at all in a calm. Only while the page's Sound is on and the figure is on screen; it fades in
// and out, and comes back at the force the figure is at now, not the one it was at when it went. The sound is made
// ready (silent) when the Sound switch is pressed, wherever the reader is, so the wind is there when the figure comes
// up the page by wheel or trackpad, with no further click.
function windSound(el) {
  let ac = null;
  let master, bed, band, low, wire, wireBand;
  let visible = false;
  let level = 0; // the force last asked for
  let gust = 0.5;
  const AC = window.AudioContext || window.webkitAudioContext;
  const db = (v) => Math.pow(10, v / 20);

  const build = () => {
    if (ac || !AC) return !!ac;
    try {
      ac = new AC();
    } catch {
      return false;
    }
    const len = ac.sampleRate * 3;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    // pink noise (Paul Kellet's filter)
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    band = ac.createBiquadFilter();
    band.type = "bandpass";
    band.Q.value = 0.9;
    low = ac.createBiquadFilter();
    low.type = "lowpass";
    bed = ac.createGain();
    bed.gain.value = 0;
    wireBand = ac.createBiquadFilter();
    wireBand.type = "bandpass";
    wireBand.Q.value = 34;
    wireBand.frequency.value = 1100;
    wire = ac.createGain();
    wire.gain.value = 0;
    master = ac.createGain();
    master.gain.value = 0;
    src.connect(band).connect(low).connect(bed).connect(master);
    src.connect(wireBand).connect(wire).connect(master);
    master.connect(ac.destination);
    src.start();
    return true;
  };

  // the levels for the force and gust last asked for: eased toward them as the wind changes, or set at once when the
  // sound comes back (a context that was put away keeps whatever it last had)
  const levels = (now) => {
    const f = level;
    const g = gust;
    const s = knots(f) / 70;
    const t = ac.currentTime;
    const to = (param, v, tc) => {
      if (now) {
        param.cancelScheduledValues(t);
        param.setValueAtTime(v, t);
      } else param.setTargetAtTime(v, t, tc);
    };
    // silent in a calm; from about -50 dBFS in a light air to about -22 at hurricane force, breathing with the gusts
    to(bed.gain, ss(0.05, 1, f) * db(-50 + 28 * Math.pow(s, 0.55)) * (0.7 + 0.6 * g), 0.15);
    to(band.frequency, 160 + 900 * Math.pow(s, 0.8) + 260 * g, 0.2);
    to(low.frequency, 520 + 3600 * s, 0.2);
    to(wire.gain, ss(5.5, 9, f) * db(-40 + 8 * ss(7, 11, f)) * (0.5 + 0.7 * g), 0.3);
    to(wireBand.frequency, 920 + 520 * s + 60 * Math.sin(t * 0.7), 0.4);
  };

  const apply = () => {
    if (!ac) return;
    const on = sound.on && visible;
    const now = ac.currentTime;
    if (on) levels(true);
    if (on && ac.state === "suspended") ac.resume().catch(() => {});
    master.gain.setTargetAtTime(on ? 1 : 0, now, on ? 0.6 : 0.25);
    if (!on) {
      clearTimeout(apply.t);
      apply.t = setTimeout(() => {
        if (!(sound.on && visible) && ac.state === "running") ac.suspend().catch(() => {});
      }, 1500);
    }
  };

  // a sound may only start after a gesture: the switch itself (it builds the graph, silent, at once), or, when the
  // switch was left on from earlier in this tab, any touch or key since the page loaded
  const may = () => !!navigator.userActivation?.hasBeenActive;
  on("sound", (v) => {
    if (v) build();
    apply();
  });
  const gesture = () => {
    if (sound.on && build()) apply();
  };
  for (const type of ["pointerdown", "keydown"]) addEventListener(type, gesture, { passive: true });
  onScreen(el, (v) => {
    visible = v;
    if (v && sound.on && may()) build();
    apply();
  }, "0px");

  return {
    set(f, g) {
      level = f;
      gust = g;
      if (!ac || !sound.on || !visible || ac.state !== "running") return;
      levels(false);
    },
  };
}

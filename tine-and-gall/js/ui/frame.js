// The bench around the tray: rulers (a 70 cm tray at its real scale), crop marks, the tray outline, the readout strip
// and the plate caption. It measures the tray and publishes it to the store (and so to the bath).
import { gsap } from "gsap";
import { store } from "../core/store.js";
import { scramble } from "../core/motion.js";
import { PLATES, PIGMENTS, pad, pigsLabel, scheduledDrops, qs, qsa, env, ROMAN } from "../core/util.js";

const SVG = "http://www.w3.org/2000/svg";

export function initFrame({ bath }) {
  const st = store.state;
  const trayBox = qs(".frame__tray");
  const rulerTop = qs(".ruler--top");
  const rulerLeft = qs(".ruler--left");
  const outline = qs(".frame__outline");
  const rect = qs(".frame__rect");
  const ro = Object.fromEntries(qsa("[data-ro]").map((el) => [el.dataset.ro, el]));
  const cap = Object.fromEntries(qsa("[data-cap]").map((el) => [el.dataset.cap, el]));
  const ticks = { top: [], left: [], labels: [] };

  function measure() {
    const r = trayBox.getBoundingClientRect();
    store.setTray({ x: r.left, y: r.top, w: r.width, h: r.height });
    outline.setAttribute("viewBox", `0 0 ${r.width} ${r.height}`);
    rect.setAttribute("width", Math.max(1, r.width - 1));
    rect.setAttribute("height", Math.max(1, r.height - 1));
    drawRulers(r);
  }

  // 1 cm ticks, a long one every 5 cm, labels every 10 cm (every 20 cm on phones)
  function drawRulers(r) {
    const cm = r.width / 70;
    const rim = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--rim")) || 20;
    const every = env.phone ? 20 : 10;
    ticks.top = [];
    ticks.left = [];
    ticks.labels = [];
    const build = (svg, n, horizontal) => {
      svg.textContent = "";
      const w = horizontal ? r.width : rim;
      const h = horizontal ? rim : r.height;
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
      svg.setAttribute("width", w);
      svg.setAttribute("height", h);
      for (let i = 0; i <= n; i++) {
        const p = Math.round(i * cm) + 0.5;
        const len = i % 10 === 0 ? Math.min(9, rim * 0.45) : i % 5 === 0 ? Math.min(6, rim * 0.3) : Math.min(3, rim * 0.18);
        const l = document.createElementNS(SVG, "line");
        if (horizontal) {
          l.setAttribute("x1", p);
          l.setAttribute("x2", p);
          l.setAttribute("y1", rim);
          l.setAttribute("y2", rim - len);
        } else {
          l.setAttribute("y1", p);
          l.setAttribute("y2", p);
          l.setAttribute("x1", rim);
          l.setAttribute("x2", rim - len);
        }
        l.setAttribute("class", i % 10 === 0 ? "tick tick--10" : i % 5 === 0 ? "tick tick--5" : "tick");
        svg.appendChild(l);
        (horizontal ? ticks.top : ticks.left).push(l);
        if (i % every === 0 && i > 0 && i < n) {
          const t = document.createElementNS(SVG, "text");
          if (horizontal) {
            t.setAttribute("x", p + 3);
            t.setAttribute("y", rim - 6);
          } else {
            t.setAttribute("x", 2);
            t.setAttribute("y", p + 11);
          }
          t.textContent = String(i);
          svg.appendChild(t);
          ticks.labels.push(t);
        }
      }
    };
    build(rulerTop, 70, true);
    build(rulerLeft, Math.floor(r.height / cm), false);
  }

  measure();
  addEventListener("resize", () => requestAnimationFrame(measure));

  // ── readouts ──
  // the bath was made at 23:40 last night
  const made = new Date();
  made.setHours(23, 40, 0, 0);
  if (made > new Date()) made.setDate(made.getDate() - 1);
  let size = 19.4;
  let lastSec = -1;
  let colonOn = true;
  const colons = qsa("i", ro.age);
  let drops = -1;
  let stylus = "";
  let plateLabel = "";
  let userDrops = 0;
  let userPlate = 0;
  store.on("drop", () => {
    if (userPlate !== st.plate) {
      userPlate = st.plate;
      userDrops = 0;
    }
    userDrops++;
  });
  store.on("section", () => {
    userDrops = 0;
    userPlate = st.plate;
  });
  const setAge = (now) => {
    const s = Math.floor((now - made) / 1000);
    const h = Math.floor(s / 3600) % 100;
    const m = Math.floor(s / 60) % 60;
    const ss = s % 60;
    const parts = ro.age.childNodes;
    // "hh<i>:</i>mm<i>:</i>ss": rewrite the text nodes only, so the blinking colons keep their state
    if (parts.length >= 5) {
      parts[0].textContent = pad(h);
      parts[2].textContent = pad(m);
      parts[4].textContent = pad(ss);
    }
  };
  // live drops on the current plate: the engine's count if it gives one, else the recipe's schedule; plus yours
  const liveDrops = () => {
    const s = bath.stats;
    if (s && Number.isFinite(s.drops) && !bath.isNull) return s.drops;
    const T = st.T[st.plate] ?? 0;
    return scheduledDrops(st.plate, T) + (userPlate === st.plate ? userDrops : 0);
  };
  store.on("frame", ({ time }) => {
    const now = Date.now();
    const sec = Math.floor(now / 1000);
    if (sec !== lastSec) {
      lastSec = sec;
      setAge(now);
      if (sec % 4 === 0) {
        size = Math.min(19.5, Math.max(19.3, size + (Math.random() - 0.5) * 0.06));
        ro.size.textContent = size.toFixed(1);
      }
    }
    // the colon blinks at 0.49 s
    const on = Math.floor(time / 0.49) % 2 === 0 || st.calm;
    if (on !== colonOn) {
      colonOn = on;
      colons.forEach((c) => c.classList.toggle("is-off", !on));
    }
    const d = liveDrops();
    if (d !== drops) {
      drops = d;
      ro.drops.textContent = pad(d, 4);
    }
    const sm = ((st.stylusM || 0) + (st.rakeM || 0)).toFixed(2);
    if (sm !== stylus) {
      stylus = sm;
      ro.stylus.textContent = sm;
    }
  });

  // ── the caption and the plate readout roll at each section change ──
  const captionFor = (plate) => {
    const p = PLATES[plate];
    if (!p) return null;
    const num = plate === 7 ? "VII" : ROMAN[plate];
    const name = plate === 3 ? "Gelgit → Nonpareil" : p.name;
    return {
      a: `Pl. ${num} — ${name} · ${p.kind}`,
      // the finale reads the docket's colours, in throwing order (order.js keeps st.finalePigs)
      b: `Pigments ${pigsLabel(plate === 7 && st.finalePigs?.length ? st.finalePigs : p.pigs)}`,
      // a stone or a floating plate has no comb: say so in words (a dash beside a middle dot reads as a glitch)
      c: `Comb ${p.comb === "—" ? "none" : p.comb} · drops ${pad(Math.max(liveDrops(), 0), 3)}`,
      plate: `Pl. ${num} ${p.short || p.name}`,
    };
  };
  // the finale's ground is the docket's first colour (the slate itself on a clear-size base, Pl. 0 and I): milky
  // glassine only over a light one
  function finaleLight() {
    const base = String(st.finaleBase ?? "");
    if (base === "0" || base === "1") return false;
    const hex = PIGMENTS[(st.finalePigs?.[0] ?? 0) - 1]?.hex;
    if (!hex || base === "yours") return !!PLATES[7].light;
    const lin = (i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(1) + 0.7152 * lin(3) + 0.0722 * lin(5) > 0.45;
  }
  let override = null;
  function setCaption(plate, roll = true) {
    const c = override || captionFor(plate);
    if (!c) return;
    // over a bone-ground plate the caption turns to milky glassine with ink type, like the cards on the water
    qs(".caption").classList.toggle("is-milky", plate === 7 ? finaleLight() : !!PLATES[plate]?.light);
    for (const k of ["a", "b", "c"]) {
      if (cap[k].textContent === c[k]) continue;
      if (roll && !st.calm) scramble(cap[k], c[k], { duration: 0.7 });
      else cap[k].textContent = c[k];
    }
    if (c.plate && c.plate !== plateLabel) {
      plateLabel = c.plate;
      if (roll && !st.calm) scramble(ro.plate, c.plate, { duration: 0.7 });
      else ro.plate.textContent = c.plate;
    }
  }
  store.on("section", ({ plate }) => setCaption(plate));
  store.on("finale", () => st.plate === 7 && setCaption(7));

  // the caption is a label on the water: when a sheet comes over its corner it moves to the other corner, and when
  // both are covered it waits under a clip until one is free (type never sits on type)
  const capEl = qs(".caption");
  let capSide = "left";
  let capWant = "left";
  let capFrames = 0;
  let capBox = { w: 0, h: 0, docked: false };
  // on a phone of 400 px and under the caption sits on the bench's lip under the tray (98-phone): no sheet ever comes
  // over it there, so it stays put (but for the night, when the label is put away as everywhere else)
  const sizeCap = () => {
    const r = capEl.getBoundingClientRect();
    const t = st.tray;
    capBox = { w: capEl.offsetWidth, h: capEl.offsetHeight, docked: !!r.height && r.top >= t.y + t.h - 1 };
  };
  sizeCap();
  store.on("resize", sizeCap);
  store.on("measure", sizeCap);
  // the colophon card is glassine, not a sheet on the water, but the label must not sit on its type either
  const night = qs(".night__card");
  const hits = (o, x, y, w, h) => o.x < x + w + 12 && o.x + o.w > x - 12 && o.y < y + h + 12 && o.y + o.h > y - 12;
  const blocked = (x, y, w, h) => {
    if (store.onScreen.some((o) => o.lay > 0.02 && hits(o, x, y, w, h))) return true;
    if (!night || st.section < store.sections.length - 2) return false;
    const r = night.getBoundingClientRect();
    return r.top < st.vh && hits({ x: r.left, y: r.top, w: r.width, h: r.height }, x, y, w, h);
  };
  store.on("frame", () => {
    if (!capBox.w) return;
    const t = st.tray;
    const inset = env.phone ? 8 : 16;
    const y = t.y + t.h - inset - capBox.h;
    const left = capBox.docked || !blocked(t.x + inset, y, capBox.w, capBox.h);
    const right = !env.phone && !blocked(t.x + t.w - inset - capBox.w, y, capBox.w, capBox.h);
    // after hours the colophon card has the tray: the label is put away
    const want = st.sectionId === "night" ? "none" : left ? "left" : right ? "right" : "none";
    capFrames = want === capWant ? capFrames + 1 : 0;
    capWant = want;
    // a few frames of agreement first, so a sheet edge brushing the corner does not make it flicker
    if (want === capSide || capFrames < 6) return;
    const from = capSide;
    capSide = want;
    gsap.killTweensOf(capEl);
    const show = () => {
      if (capSide === "none") return;
      capEl.classList.toggle("is-right", capSide === "right");
      if (st.calm) gsap.set(capEl, { clipPath: "none", visibility: "visible" });
      else gsap.fromTo(capEl, { clipPath: "inset(0 100% 0 0)", visibility: "visible" }, { clipPath: "inset(0 0% 0 0)", duration: 0.45, ease: "expo.out" });
    };
    if (from === "none" || st.calm) {
      if (capSide === "none") gsap.set(capEl, { visibility: "hidden" });
      else show();
    } else {
      gsap.to(capEl, {
        clipPath: "inset(0 0 0 100%)",
        duration: 0.25,
        ease: "power2.in",
        onComplete: () => (capSide === "none" ? gsap.set(capEl, { visibility: "hidden" }) : show()),
      });
    }
  });
  // the drops line keeps counting between section changes
  setInterval(() => {
    if (override) return;
    const c = captionFor(st.plate);
    if (c && cap.c.textContent !== c.c && !gsap.isTweening(cap.c)) cap.c.textContent = c.c;
  }, 500);
  setCaption(st.plate, false);

  return {
    measure,
    ticks,
    setCaption,
    // the isolate and the finale borrow the caption for a while
    captionOverride(c) {
      override = c;
      setCaption(st.plate);
    },
    readouts: ro,
    caption: cap,
    outline: rect,
  };
}

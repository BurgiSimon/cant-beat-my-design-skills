// The drying line: a hairline catenary between two hooks with seven pins (I-VI and YOURS). Each plate you pass hangs
// its dry, mirrored proof on its pin with a swing (numerals only without the bath). Hover swings a sheet and shows a
// glassine tooltip; click jumps there. A % counter rides the line with the page.
import { gsap } from "gsap";
import { store } from "../core/store.js";
import { hoverTl, countTo } from "../core/motion.js";
import { PLATES, ROMAN, hhmm, qs, qsa, env, scheduledDrops, arrive, cropInto, deckle } from "../core/util.js";

// proofs pulled so far, shared with the order form's plate cards
export const proofs = new Map(); // plate -> { canvas, at, drops }

export function initDryline({ bath, scroll }) {
  const st = store.state;
  const root = qs(".dryline");
  const svg = qs(".dryline__svg");
  const line = qs(".dryline__line");
  const hookL = qs(".dryline__hook--l");
  const hookR = qs(".dryline__hook--r");
  const count = qs(".dryline__count");
  const pct = qs(".dryline__pct");
  const tip = qs(".dryline__tip");
  const pins = qsa(".pin", root).map((el, i) => ({
    el,
    i,
    plate: el.dataset.plate === "yours" ? "yours" : +el.dataset.plate,
    a: qs(".pin__a", el),
    sheet: qs(".pin__sheet", el),
    num: qs(".pin__num", el),
    hung: false,
    x: 0,
    y: 0,
    // each sheet hangs a degree or two off true, as a sheet held by one clip does (fixed per pin, never random per visit)
    tilt: [-2.2, 1.6, -1.2, 2.4, -1.7, 1.3, -2.6][i % 7],
    paper: null,
  }));
  const geo = { w: 0, h: 0, x0: 0, x1: 0, y0: 11, sag: 5 };
  // the line takes the weight: it sags a little more with every sheet hung on it (up to ~5 px more at mid-span)
  const sagFor = () => {
    const n = pins.filter((p) => p.hung).length;
    return env.phone ? 3 + 0.4 * n : 5 + 0.75 * n;
  };
  const queue = [];
  let lastPct = -1;
  // each plate's drop count as the readout last showed it while that plate was on the water (its proof's tooltip)
  const seenDrops = new Map();

  // a catenary between the hooks: y = y0 + sag * (cosh(k(2u-1)) - cosh k) / (1 - cosh k)
  const K = 1.3;
  const ch = Math.cosh(K);
  const yAt = (x) => {
    const u = (x - geo.x0) / (geo.x1 - geo.x0);
    return geo.y0 + (geo.sag * (Math.cosh(K * (2 * u - 1)) - ch)) / (1 - ch);
  };
  function layout() {
    const r = root.getBoundingClientRect();
    geo.w = r.width;
    geo.h = r.height;
    // on a phone the seven pins spread over the whole line (each tap target as wide as the gap between them)
    geo.x0 = env.phone ? 6 : 12;
    geo.x1 = r.width - geo.x0;
    geo.y0 = env.phone ? 12 : 11;
    svg.setAttribute("viewBox", `0 0 ${r.width} ${r.height}`);
    let d = `M${geo.x0} ${geo.y0}`;
    for (let x = geo.x0 + 4; x <= geo.x1; x += 4) d += ` L${x.toFixed(1)} ${yAt(x).toFixed(2)}`;
    line.setAttribute("d", d);
    hookL.setAttribute("d", `M${geo.x0 - 4} 2 V${geo.y0 - 3} Q${geo.x0 - 4} ${geo.y0 + 1} ${geo.x0} ${geo.y0}`);
    hookR.setAttribute("d", `M${geo.x1 + 4} 2 V${geo.y0 - 3} Q${geo.x1 + 4} ${geo.y0 + 1} ${geo.x1} ${geo.y0}`);
    // (on a phone only the pins showing share the line: YOURS takes its slot when it is hung)
    const shown = env.phone ? pins.filter((p) => !p.el.hidden) : pins;
    const n = shown.length;
    root.style.setProperty("--pin-gap", `${((geo.x1 - geo.x0) / (env.phone ? n : n + 1)).toFixed(1)}px`);
    pins.forEach((p) => {
      const i = Math.max(0, shown.indexOf(p));
      p.x = geo.x0 + (env.phone ? (i + 0.5) / n : (i + 1) / (n + 1)) * (geo.x1 - geo.x0);
      p.y = yAt(p.x);
      p.el.style.transform = `translate(${p.x.toFixed(1)}px, ${(p.y - 3).toFixed(1)}px)`;
    });
  }
  geo.sag = sagFor();
  layout();
  // the line is laid out again whenever its own box changes, not only the window: BATH NNNN BOOKED appearing in the
  // header narrows its column (a tablet), and the pins and the % counter must not run over the label
  const relayout = () => requestAnimationFrame(() => {
    geo.sag = sagFor();
    layout();
  });
  if ("ResizeObserver" in window) {
    let seen = "";
    new ResizeObserver(([e]) => {
      const r = e.contentRect, k = `${Math.round(r.width)}x${Math.round(r.height)}`;
      if (k === seen) return;
      seen = k;
      relayout();
    }).observe(root);
  } else addEventListener("resize", relayout);
  let sagTw = null;
  function settleSag() {
    const to = sagFor();
    if (Math.abs(to - geo.sag) < 0.05) return;
    sagTw?.kill();
    if (st.calm) {
      geo.sag = to;
      return layout();
    }
    // the line dips as a sheet's weight arrives and comes to rest without a bounce
    sagTw = gsap.to(geo, { sag: to, duration: 1.1, ease: "expo.out", onUpdate: layout });
  }
  // the counter rides between the hooks, kept clear of them: it stops half its own width plus a gap short of each
  const ride = () => { const h = Math.max(countW, 18) / 2 + 10; return { a: geo.x0 + h, b: geo.x1 - h }; };
  let countW = 0;
  let countO = 1;

  // the riding % counter follows the page's progress along the line
  store.on("frame", () => {
    const d = bath.stats?.drops;
    if (!bath.isNull && Number.isFinite(d) && st.a === st.plate && st.P === 0) seenDrops.set(st.plate, d);
    const { a, b } = ride();
    const x = a + st.progress * (b - a);
    count.style.transform = `translate(${x.toFixed(1)}px, ${(yAt(x) - 3).toFixed(1)}px) translate(-50%, -100%)`;
    const p = Math.round(st.progress * 100);
    if (p !== lastPct && !root.classList.contains("is-counting")) {
      lastPct = p;
      pct.textContent = p;
      countW = 0;
    }
    // it fades as it rides past a pin (it would sit on the peg otherwise) and comes back on the far side
    if (!countW) countW = count.offsetWidth || 18;
    let o = 1;
    for (const q of pins) {
      if (q.el.hidden) continue;
      const gap = Math.abs(q.x - x) - countW / 2;
      o = Math.min(o, Math.max(0, Math.min(1, (gap - 3) / 7)));
    }
    o = Math.round(o * 20) / 20;
    if (o !== countO) {
      countO = o;
      count.style.opacity = o;
    }
    // proofs are read back only when the page is at rest: never during a glide or fast scroll, nor while the finale
    // is being thrown (st.captureHold, set by the order form: a capture then can starve the throw of its frames)
    if (queue.length && !st.jump && !st.gliding && Math.abs((scroll.lenis?.velocity) || 0) < 8 && !capturing && performance.now() >= (st.captureHold || 0)) nextCapture();
  });

  // hover: the sheet swings, the numeral rolls, a glassine tooltip says what hangs there
  pins.forEach((p) => {
    const swing = hoverTl(p.a, (tl) => {
      tl.fromTo(p.sheet, { rotation: 0 }, { keyframes: { rotation: [0, 5, -3, 1.5, 0] }, duration: 1.2 }, 0);
      tl.fromTo(p.num, { yPercent: 0 }, { yPercent: -18, duration: 0.3 }, 0);
      tl.to(p.num, { yPercent: 0, duration: 0.5 }, 0.3);
    });
    const show = () => {
      tip.textContent = tipText(p);
      tip.style.left = `${p.x}px`;
      tip.classList.add("is-on");
    };
    const hide = () => tip.classList.remove("is-on");
    p.a.addEventListener("pointerenter", show);
    p.a.addEventListener("pointerleave", hide);
    p.a.addEventListener("focus", show);
    p.a.addEventListener("blur", hide);
    p.swing = swing;
  });
  const nDrops = (n) => `${n} ${n === 1 ? "drop" : "drops"}`;
  function tipText(p) {
    if (p.plate === "yours") {
      const y = proofs.get("yours");
      return y ? `Yours · pulled ${y.at} · ${nDrops(y.drops)}` : "Yours · hold the water to pull a sheet";
    }
    const plate = PLATES[p.plate];
    const pr = proofs.get(p.plate);
    const name = `Pl. ${ROMAN[p.plate]} ${plate.short || plate.name}`;
    // "pulled" only for a sheet pulled on the way down; a proof made for the order form is just the plate
    if (pr) return pr.live ? `${name} · pulled ${pr.at} · ${nDrops(pr.drops)}` : `${name} · ${nDrops(pr.drops)}`;
    return p.hung ? `${name} · drying` : `${name} · not yet pulled`;
  }

  // a proof drops onto its pin with a swing
  function hang(plate, { capture = true, swing = true } = {}) {
    const p = pins.find((q) => q.plate === plate);
    if (!p) return;
    if (!p.hung) {
      p.hung = true;
      paperFor(p);
      p.el.classList.add("is-hung", "is-tagged");
      if (swing && !st.calm) {
        gsap.fromTo(p.sheet, { yPercent: -60, clipPath: "inset(0 0 100% 0)" }, { yPercent: 0, clipPath: "inset(0 0 0% 0)", duration: 0.7, ease: "expo.out", clearProps: "clipPath" });
        gsap.fromTo(p.sheet, { rotation: 0 }, { keyframes: { rotation: [0, 5, -3, 1.5, 0] }, duration: 1.2, ease: "none" });
      }
      settleSag();
      store.emit("pin", { plate });
    }
    if (capture && plate !== "yours" && !proofs.has(plate) && !bath.isNull && !queue.includes(plate)) queue.push(plate);
  }
  let capturing = false;
  async function nextCapture() {
    const plate = queue.shift();
    if (plate == null) return;
    capturing = true;
    try {
      const T = PLATES[plate].tEnd;
      const c = await bath.capture({ plate, T, dry: true, mirrored: true, width: 320, height: 240, withUser: false });
      if (c) setProof(plate, c, { drops: seenDrops.get(plate) ?? scheduledDrops(plate, T) });
    } finally {
      capturing = false;
    }
  }
  // a hung sheet is a leaf (cream card, or the proof itself) with a torn edge, tilted on its clip, in a soft shadow
  function paperFor(p) {
    if (p.paper) return p.paper;
    p.paper = document.createElement("span");
    p.paper.className = "pin__paper";
    p.paper.style.setProperty("--tilt", `${p.tilt}deg`);
    const leaf = document.createElement("span");
    leaf.className = "pin__leaf";
    deckle(leaf, 5 + p.i * 13, { n: 8, amp: 0.9 });
    p.paper.append(leaf);
    p.sheet.prepend(p.paper);
    return p.paper;
  }
  function thumbInto(p, canvas) {
    const paper = paperFor(p);
    let c = qs("canvas", paper);
    if (!c) {
      c = document.createElement("canvas");
      c.className = "pin__thumb";
      deckle(c, 5 + p.i * 13, { n: 8, amp: 0.9 });
      paper.append(c);
    }
    const dpr = Math.min(2, devicePixelRatio || 1);
    c.width = Math.round(30 * dpr);
    c.height = Math.round(22 * dpr);
    cropInto(canvas, c, 0.5);
    p.el.classList.add("has-thumb");
  }
  function setProof(plate, canvas, { drops = 0, live = true } = {}) {
    proofs.set(plate, { canvas, at: hhmm(), drops, live });
    const p = pins.find((q) => q.plate === plate);
    if (!p) return;
    thumbInto(p, canvas);
    store.emit("proof", { plate, canvas });
  }

  // passing a plate (going forward, at P = 0.5) hangs it; a jump hangs every plate before the destination
  store.on("section", ({ fromPlate, plate, dir, jump }) => {
    if (jump) return populateTo(plate);
    if (dir > 0 && fromPlate >= 1 && fromPlate <= 6) hang(fromPlate);
  });
  // any jump (a pin, a link, a hash, a restore) hangs every plate before its destination once it lands
  store.on("landed", ({ plate }) => populateTo(plate));
  // pins hung before the engine arrived (a deep link, a fast first scroll) get their proofs now
  store.on("bath:live", () => pins.forEach((p) => p.hung && typeof p.plate === "number" && hang(p.plate, { swing: false })));
  function populateTo(plate) {
    for (let k = 1; k < Math.min(plate, 7); k++) hang(k, { swing: false });
    if (plate >= 7) for (let k = 1; k <= 6; k++) hang(k, { swing: false });
  }

  // clicking a pin jumps there: Lenis 1.2 s, and the bath cuts to that plate behind a single lift
  pins.forEach((p) => {
    p.a.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const id = p.plate === "yours" ? "order" : PLATES[p.plate].sec;
      const s = store.sections.find((q) => q.id === id);
      const pp = s && id !== "order" ? (0.4 * st.vh) / s.h : 0;
      // on arrival the chapter's heading takes focus (the next Tab goes into the chapter) and the URL names it
      store.goto(id, pp, { glide: true }).then(() => arrive(document.getElementById(id)));
    });
  });

  return {
    root,
    pins,
    geo,
    yAt,
    layout,
    hang,
    populateTo,
    setProof,
    proofs,
    // YOURS: the sheet you pulled hangs on the seventh pin, under a red pin
    hangYours(canvas, { drops = 0 } = {}) {
      const p = pins.find((q) => q.plate === "yours");
      p.el.hidden = false;
      layout();
      proofs.set("yours", { canvas, at: hhmm(), drops });
      hang("yours", { capture: false });
      if (canvas) thumbInto(p, canvas);
      store.emit("proof", { plate: "yours", canvas });
    },
    // the intro's counter lands here and becomes the riding counter
    countEl: count,
    pctEl: pct,
    setCounting(v) {
      root.classList.toggle("is-counting", v);
    },
    countTo(v) {
      countTo(pct, v, { duration: 0.6 });
    },
  };
}

// The drying line: a hairline catenary between two hooks with seven pins (I-VI and YOURS). Each plate you pass hangs
// its dry, mirrored proof on its pin with a swing (numerals only without the bath). Hover swings a sheet and shows a
// glassine tooltip; click jumps there. A % counter rides the line with the page.
import { gsap } from "gsap";
import { store } from "../core/store.js";
import { hoverTl, countTo } from "../core/motion.js";
import { PLATES, ROMAN, hhmm, qs, qsa, env, scheduledDrops } from "../core/util.js";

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
  }));
  const geo = { w: 0, h: 0, x0: 0, x1: 0, y0: 13, sag: 8 };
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
    geo.x0 = 12;
    geo.x1 = r.width - 12;
    geo.y0 = env.phone ? 12 : 17;
    geo.sag = env.phone ? 4 : 7;
    svg.setAttribute("viewBox", `0 0 ${r.width} ${r.height}`);
    let d = `M${geo.x0} ${geo.y0}`;
    for (let x = geo.x0 + 4; x <= geo.x1; x += 4) d += ` L${x.toFixed(1)} ${yAt(x).toFixed(2)}`;
    line.setAttribute("d", d);
    hookL.setAttribute("d", `M${geo.x0 - 4} 2 V${geo.y0 - 3} Q${geo.x0 - 4} ${geo.y0 + 1} ${geo.x0} ${geo.y0}`);
    hookR.setAttribute("d", `M${geo.x1 + 4} 2 V${geo.y0 - 3} Q${geo.x1 + 4} ${geo.y0 + 1} ${geo.x1} ${geo.y0}`);
    pins.forEach((p, i) => {
      p.x = geo.x0 + ((i + 1) / (pins.length + 1)) * (geo.x1 - geo.x0);
      p.y = yAt(p.x);
      p.el.style.transform = `translate(${p.x.toFixed(1)}px, ${(p.y - 3).toFixed(1)}px)`;
    });
  }
  layout();
  addEventListener("resize", () => requestAnimationFrame(layout));

  // the riding % counter follows the page's progress along the line
  store.on("frame", () => {
    const d = bath.stats?.drops;
    if (!bath.isNull && Number.isFinite(d) && st.a === st.plate && st.P === 0) seenDrops.set(st.plate, d);
    const x = geo.x0 + st.progress * (geo.x1 - geo.x0);
    count.style.transform = `translate(${x.toFixed(1)}px, ${(yAt(x) - 3).toFixed(1)}px) translate(-50%, -100%)`;
    const p = Math.round(st.progress * 100);
    if (p !== lastPct && !root.classList.contains("is-counting")) {
      lastPct = p;
      pct.textContent = p;
    }
    // proofs are read back only when the page is at rest: never during a glide or fast scroll
    if (queue.length && !st.jump && !st.gliding && Math.abs((scroll.lenis?.velocity) || 0) < 8 && !capturing) nextCapture();
  });

  // hover: the sheet swings, the numeral rolls, a glassine tooltip says what hangs there
  pins.forEach((p) => {
    const swing = hoverTl(p.a, (tl) => {
      tl.to(p.sheet, { keyframes: { rotation: [0, 5, -3, 1.5, 0] }, duration: 1.2 }, 0);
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
  function tipText(p) {
    if (p.plate === "yours") {
      const y = proofs.get("yours");
      return y ? `Yours · pulled ${y.at} · ${y.drops} drops` : "Yours · hold the water to pull a sheet";
    }
    const plate = PLATES[p.plate];
    const pr = proofs.get(p.plate);
    const name = `Pl. ${ROMAN[p.plate]} ${plate.short || plate.name}`;
    return pr ? `${name} · pulled ${pr.at} · ${pr.drops} drops` : p.hung ? `${name} · drying` : `${name} · not yet pulled`;
  }

  // a proof drops onto its pin with a swing
  function hang(plate, { capture = true, swing = true } = {}) {
    const p = pins.find((q) => q.plate === plate);
    if (!p) return;
    if (!p.hung) {
      p.hung = true;
      p.el.classList.add("is-hung", "is-tagged");
      if (swing && !st.calm) {
        gsap.fromTo(p.sheet, { yPercent: -60, clipPath: "inset(0 0 100% 0)" }, { yPercent: 0, clipPath: "inset(0 0 0% 0)", duration: 0.7, ease: "expo.out" });
        gsap.fromTo(p.sheet, { rotation: 0 }, { keyframes: { rotation: [0, 5, -3, 1.5, 0] }, duration: 1.2, ease: "none" });
      }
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
  function setProof(plate, canvas, { drops = 0 } = {}) {
    proofs.set(plate, { canvas, at: hhmm(), drops });
    const p = pins.find((q) => q.plate === plate);
    if (!p) return;
    let c = qs("canvas", p.sheet);
    if (!c) {
      c = document.createElement("canvas");
      c.className = "pin__thumb";
      p.sheet.prepend(c);
    }
    const dpr = Math.min(2, devicePixelRatio || 1);
    c.width = Math.round(34 * dpr);
    c.height = Math.round(26 * dpr);
    const g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(canvas, 0, 0, c.width, c.height);
    p.el.classList.add("has-thumb");
    store.emit("proof", { plate, canvas });
  }

  // passing a plate (going forward, at P = 0.5) hangs it; a jump hangs every plate before the destination
  store.on("section", ({ fromPlate, plate, dir, jump }) => {
    if (jump) return populateTo(plate);
    if (dir > 0 && fromPlate >= 1 && fromPlate <= 6) hang(fromPlate);
  });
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
      store.goto(id, pp, { glide: true });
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
      if (canvas) {
        let c = qs("canvas", p.sheet);
        if (!c) {
          c = document.createElement("canvas");
          c.className = "pin__thumb";
          p.sheet.prepend(c);
        }
        c.width = 68;
        c.height = 52;
        c.getContext("2d").drawImage(canvas, 0, 0, 68, 52);
        p.el.classList.add("has-thumb");
      }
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

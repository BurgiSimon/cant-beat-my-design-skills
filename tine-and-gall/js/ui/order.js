// The finale: "Order a bath". The form configures a recipe that the bath behind it throws live (plate → skim and
// re-throw in 2.4 s, pigments → recolour in 0.4 s, scale → re-throw); the docket re-scrambles each line that changes.
// "Pull the proof" validates (native constraints, our own words), then pulls: the proof hangs mid-viewport and the
// docket is stamped. Without the bath the same success is set in type.
import { gsap } from "gsap";
import { Flip } from "gsap/Flip.js";
import { store } from "../core/store.js";
import { scramble, countTo, hoverTl } from "../core/motion.js";
import { PIGMENTS, PLATES, ROMAN, hash4, longDate, pullDay, qs, qsa, store_, wait, raf2, clamp, scheduledDrops, cropInto, deckle } from "../core/util.js";
import { proofs } from "./dryline.js";
import { finaleRoles } from "./recipes.js";

gsap.registerPlugin(Flip);

// prices agree with the specimen index: each plate's price "from" is a sheet of laid paper, heavier papers add to it
const PLATE_PRICE = { 0: 18, 1: 22, 2: 18, 3: 24, 4: 34, 5: 26, 6: 28, yours: 30 };
const PAPER = {
  laid: { name: "Laid 90 g/m²", add: 0 },
  wove: { name: "Wove 120 g/m²", add: 4 },
  cotton: { name: "Cotton 180 g/m²", add: 11 },
};
const USE = { endpapers: "Endpapers", covers: "Covers", edges: "Book edges", wrapping: "Wrapping", framing: "Framing" };
const SCALE = { fine: { name: "Fine", k: 0.75 }, medium: { name: "Medium", k: 1 }, bold: { name: "Bold", k: 1.35 } };
const EDGE_PRICE = 12;
// the finale's throw on the wall clock (ms), and how long the page's captures wait after one: the throw and the bath's
// last look at it
const THROW_MS = 2400;
const CAPTURE_HOLD = 4600;
const MSG = {
  pigmentsFew: "Pick at least three colours; the bath needs a ground, a vein and a stone.",
  pigmentsMany: "Five colours is the most one bath will hold.",
  qtyLow: "Six sheets is the smallest run we pull.",
  qtyHigh: "For more than 500 sheets, write to us first.",
  qtyNaN: "How many sheets? A number, please.",
  name: "We need a name for the docket.",
  emailMissing: "We need an address to send the proof to.",
  emailBad: "That address will not reach anyone. Check it?",
  consent: "Tick this, so we may send the proof.",
};

export function initOrder({ bath, pull, dryline }) {
  const html = document.documentElement;
  const st = store.state;
  const form = qs(".order__form");
  if (!form) return {};
  const docket = qs(".docket");
  const D = Object.fromEntries(qsa("[data-d]", docket).filter((el) => !el.closest(".done")).map((el) => [el.dataset.d, el]));
  const doneEl = qs(".done", docket);
  const stamp = qs(".stamp", docket);
  const listEl = qs(".throwlist__list", form);
  const hiddenOrder = qs('input[name="order-of-throwing"]', form);
  const qtyIn = qs("#qty");
  const notes = qs("#o-notes");
  const notesLeft = qs("[data-notes-left]");
  const btn = qs(".pullbtn", form);
  const proofEl = qs(".proof");
  const announce = qs("#announce");
  form.noValidate = true; // our own messages, in the house voice
  // the button dips like the header's CTA: indigo rises under the label
  hoverTl(btn, (t) => t.fromTo(btn, { "--dip": "101%" }, { "--dip": "0%", duration: 0.6 }, 0));

  // ── state ──
  let order = (hiddenOrder.value || "").split(/\s+/).filter(Boolean); // pigment numbers "05", in throwing order
  qsa(".chip__in", form).forEach((c) => {
    if (c.checked && !order.includes(c.value)) order.push(c.value);
    if (!c.checked) order = order.filter((v) => v !== c.value);
  });
  let lastBase = null;
  let thrown = false;
  // the engine has drawn its first frame ('bath:live'). It is attached a little before that, and a deep link to #order
  // or #night lands in between: a finale set on an engine that has not drawn yet never takes (an empty bone tray), so
  // the first throw waits for it
  let engineLive = false;
  let pulled = false;
  let previewOn = false;
  let bookedNo = null; // the booked bath's one identity: docket, header, store and the download's file name

  const val = (name) => qs(`input[name="${name}"]:checked`, form)?.value;
  const choice = () => {
    const plate = val("plate") ?? "2";
    const paper = val("paper") || "laid";
    const use = val("use") || "endpapers";
    const scale = val("scale") || "medium";
    const qty = parseInt(qtyIn.value, 10);
    return { plate, paper, use, scale, qty, pigs: order.slice() };
  };
  const pig = (no) => PIGMENTS[+no - 1];
  const plateName = (p) => (p === "yours" ? "Yours" : `Pl. ${ROMAN[+p]} ${PLATES[+p].short || PLATES[+p].name}`);
  const unit = (c) => (c.use === "edges" ? EDGE_PRICE : (PLATE_PRICE[c.plate] ?? 18) + PAPER[c.paper].add);
  const total = (c) => (Number.isFinite(c.qty) ? clamp(c.qty, 0, 500) : 0) * unit(c);
  const bathNo = (c) => hash4(JSON.stringify([c.plate, c.pigs, c.scale, c.paper, c.use, c.qty, bath.userOps.length, new Date().toDateString()]));

  // what each colour becomes, by the base plate (the bath throws the first colour as the ground and the rest in
  // turn): the throwing list and the docket's prediction read from the same table, so they never disagree
  const KIND = { 0: "stone", 1: "rings", 2: "stone", 3: "comb", 4: "hand", 5: "wave", 6: "peacock", yours: "yours" };
  // Which chosen pigments each layer of the print takes: the engine's own rule (plates.js finaleRoles, loaded with the
  // page's recipes), so the docket says what the proof shows. Until it is in (or without it), the first colour is the
  // ground, the last the last layer and the ones between take the middle layers in turn.
  let roles = (n, m) => Array.from({ length: m }, (_, L) => [L === 0 ? 0 : L === m - 1 ? n - 1 : Math.min(n - 1, L)]);
  finaleRoles().then((f) => {
    if (!f) return;
    roles = f;
    docketUpdate();
  });
  // Pl. IV's layers in the order they are first thrown: the ground, a sprinkle, a second sprinkle pulled into the
  // stems and leaves, the outer rings of the hatips and tulips, and their hearts (their middle ring is the ground's)
  const HAND = ["the ground", "the sprinkle", "the stems", "the petals", "the hearts"];
  const handLayers = (n) => roles(n, HAND.length);
  function roleFor(i, n, plate = choice().plate, no = order[i]) {
    const kind = KIND[plate] || "stone";
    if (kind === "hand") {
      const names = handLayers(n).flatMap((g, L) => (g.includes(i) ? [HAND[L]] : []));
      return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0] || "the sprinkle";
    }
    if (kind === "stone") {
      if (i === 0) return "the veins";
      if (i === n - 1) return "the largest stones";
      // bone thrown in the middle opens small pale eyes (Plate II's own spirit drops)
      return no === "01" ? "small pale eyes" : "the middle stones";
    }
    if (i === 0) return "the ground";
    if (kind === "rings") return i === 1 ? "the second ring" : "a ring between";
    if (kind === "comb") return "combed threads";
    if (kind === "wave") return "a band of the wave";
    if (kind === "peacock") return i === n - 1 ? "the eyes" : "combed threads";
    return "your drops";
  }
  const named = (no) => `${pig(no).no} ${pig(no).short}`;
  const list = (nos) => (nos.length < 2 ? nos.map(named).join("") : `${nos.slice(0, -1).map(named).join(", ")} and ${named(nos[nos.length - 1])}`);
  function predict(c) {
    if (c.pigs.length < 2) return "Choose three to five colours and the docket will say how they will read.";
    const [first, ...rest] = c.pigs;
    const last = c.pigs[c.pigs.length - 1];
    const kind = KIND[c.plate] || "stone";
    let s;
    if (kind === "stone") s = `${named(first)} will read as hairline veins under ${named(last)} stones`;
    else if (kind === "rings") s = `${named(first)} and ${named(rest[0])} float as rings, breathed into wood grain by the stylus`;
    else if (kind === "comb") s = `${named(first)} becomes the ground; the comb draws ${list(rest)} into fine nonpareil threads`;
    else if (kind === "hand") {
      const g = handLayers(c.pigs.length).map((ix) => [...new Set(ix)].map((k) => c.pigs[k]));
      const spr = [...new Set([...g[1], ...g[2]])].filter((no) => no !== first);
      const one = spr.length === 1;
      s = `${named(first)} becomes the ground; `;
      if (spr.length) s += `${list(spr)} ${one ? "sprinkles it and draws" : "sprinkle it and draw"} the stems; `;
      // with few colours the petals and the hearts share one: say so once, not "07 Ochre around hearts of 07 Ochre"
      const same = g[3].length === g[4].length && g[3].every((no) => g[4].includes(no));
      s += same ? `the hatips and tulips open in solid ${list(g[3])}` : `the hatips and tulips open in ${list(g[3])} around hearts of ${list(g[4])}`;
    }
    else if (kind === "wave") s = `${named(first)} becomes the ground; ${list(rest)} fold into the long shot-silk bands of a Spanish wave`;
    else if (kind === "peacock") s = `${named(first)} becomes the ground; raked both ways, ${list(rest.slice(0, -1))} curl into eyes with ${named(last)} at their hearts`;
    else s = `your own sheet is thrown again in ${c.pigs.join(" · ")}, your drops last`;
    if (c.use === "edges") s += "; squeezed into a fore-edge, the stones become a scatter of seed";
    else if (c.scale === "fine") s += "; at this scale the stones stay small enough for a pocket book";
    else if (c.scale === "bold") s += "; at this scale a single stone can fill a hand";
    else s += "; the first sheets of a run differ by a drop or two";
    return `${s}.`;
  }

  // ── the docket: each line re-scrambles only when its value changes ──
  function line(key, text) {
    const el = D[key];
    if (!el || el.textContent === text) return;
    if (st.calm || key === "predict") el.textContent = text;
    else scramble(el, text, { duration: 0.6 });
  }
  let lastTotal = null;
  function docketUpdate() {
    // a booked bath is fixed: its number, total and file name stay what the stamp says until "Start another bath"
    if (bookedNo) return;
    const c = choice();
    line("no", String(bathNo(c)));
    line("plate", plateName(c.plate));
    line("pigments", c.pigs.length ? c.pigs.join(" · ") : "—");
    line("scale", SCALE[c.scale].name);
    line("paper", PAPER[c.paper].name);
    line("use", USE[c.use]);
    line("qty", Number.isFinite(c.qty) ? `${c.qty} ${c.use === "edges" ? "book blocks" : "sheets"}` : "—");
    const t = total(c);
    if (t !== lastTotal) {
      lastTotal = t;
      countTo(D.total, t, { duration: 0.7 });
    }
    line("day", longDate(pullDay()));
    line("predict", predict(c));
    hiddenOrder.value = c.pigs.join(" ");
    // the plate readout on the water follows the docket
    const pigs = c.pigs.map(Number);
    if (String(pigs) !== String(st.finalePigs) || c.plate !== st.finaleBase) {
      st.finalePigs = pigs;
      st.finaleBase = c.plate;
      store.emit("finale", { pigs, base: c.plate });
    }
    qsa(".qty__preset", form).forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.qty === c.qty)));
    qs("#qty-unit").textContent = c.use === "edges" ? "book blocks" : "sheets";
  }

  // ── the throwing order: numbered, with up/down buttons; reordering is a Flip ──
  function renderList(flip = false) {
    const state = flip && !st.calm ? Flip.getState(qsa(".throw-item", listEl)) : null;
    const byNo = new Map(qsa(".throw-item", listEl).map((li) => [li.dataset.no, li]));
    const n = order.length;
    order.forEach((no, i) => {
      let li = byNo.get(no);
      const p = pig(no);
      if (!li) {
        li = document.createElement("li");
        li.className = "throw-item";
        li.dataset.no = no;
        li.dataset.flipId = no;
        // the throw's place is read as "Throw 2:", so it never runs into the pigment's own number
        li.innerHTML = `<span class="throw-item__i" aria-hidden="true"></span><span class="sr-only throw-item__sr"></span><span class="throw-item__c" style="--c:${p.hex}" aria-hidden="true"></span><span class="throw-item__name"><span class="t-mono throw-item__no">${p.no}</span> ${p.name} <span class="throw-item__role"></span></span><span class="throw-item__btns"><button class="throw-item__btn" type="button" data-move="-1" aria-label="Throw ${p.name} earlier">↑</button><button class="throw-item__btn" type="button" data-move="1" aria-label="Throw ${p.name} later">↓</button></span>`;
      }
      byNo.delete(no);
      li.querySelector(".throw-item__i").textContent = String(i + 1).padStart(2, "0");
      li.querySelector(".throw-item__sr").textContent = `Throw ${i + 1}:`;
      li.querySelector(".throw-item__role").textContent = `becomes ${roleFor(i, n, undefined, no)}`;
      li.querySelector('[data-move="-1"]').disabled = i === 0;
      li.querySelector('[data-move="1"]').disabled = i === n - 1;
      listEl.append(li);
    });
    byNo.forEach((li) => li.remove());
    // each chip shows its place in the order
    qsa(".chip", form).forEach((chip) => {
      const v = qs(".chip__in", chip).value;
      let o = qs(".chip__ord", chip);
      const i = order.indexOf(v);
      if (i < 0) return o?.remove();
      if (!o) {
        o = document.createElement("span");
        o.className = "chip__ord";
        o.setAttribute("aria-hidden", "true");
        chip.append(o);
      }
      o.textContent = String(i + 1);
    });
    if (state) Flip.from(state, { duration: 0.5, ease: "expo.out", targets: qsa(".throw-item", listEl) });
  }
  listEl?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-move]");
    if (!b) return;
    const no = b.closest(".throw-item").dataset.no;
    const i = order.indexOf(no);
    const j = i + +b.dataset.move;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    renderList(true);
    // keep focus on the moved colour's button (or its sibling at the ends)
    const li = listEl.querySelector(`[data-no="${no}"]`);
    const keep = li.querySelector(`[data-move="${b.dataset.move}"]`);
    (keep.disabled ? li.querySelector(`[data-move="${-b.dataset.move}"]`) : keep).focus();
    changed("pigments");
  });

  // ── the bath behind the form ──
  const housePigs = (c) => c.pigs.map((no) => +no - 1);
  // the open water between the form and the docket (CSS px), where the base plate composes its motifs; none when the
  // two are stacked (phones, tablets), where the engine keeps its own portrait layout
  function safeBand() {
    const f = form.getBoundingClientRect();
    const d = docket.getBoundingClientRect();
    const t = st.tray;
    const w = d.left - f.right;
    if (!f.width || !d.width || w < 48 || d.left < f.right) return null;
    return { x: Math.round(f.right), y: t.y, w: Math.round(w), h: t.h, night: nightCard() };
  }
  // the night card where it will stand once the footer is on screen (the footer ends the page, so its foot is the
  // viewport's): the booked bath sinks under it, and the engine keeps the motifs off its top edge
  function nightCard() {
    const nc = document.querySelector(".night__card"), ns = nc && nc.closest(".sec");
    if (!ns) return null;
    const a = nc.getBoundingClientRect(), b = ns.getBoundingClientRect();
    return a.width ? { x: Math.round(a.left), y: Math.round(innerHeight - (b.bottom - a.top)), w: Math.round(a.width) } : null;
  }
  function finaleArgs(c = choice()) {
    return { base: c.plate === "yours" ? 9 : +c.plate, pigments: housePigs(c), scale: SCALE[c.scale].k, safe: safeBand() };
  }
  function throwBath(reason) {
    // (not yet live: 'bath:live' throws the bath as the form stands then)
    if (bath.isNull || !engineLive) return;
    const c = choice();
    const base = c.plate === "yours" ? 9 : +c.plate;
    if (reason === "pigments" && thrown) {
      recolour(housePigs(c), 0.4);
      return;
    }
    const seq = ++throwSeq;
    // (the captures are held from now: the throw waits for a frame, and the skim before it runs 0.6 s)
    st.captureHold = Math.max(st.captureHold || 0, performance.now() + CAPTURE_HOLD);
    // a new plate skims the bath first; the first throw needs no skim
    if (thrown && base !== lastBase) bath.runFront("skim", { duration: 0.6 }).then(() => seq === throwSeq && cast(seq, 0));
    else cast(seq, 0);
    lastBase = base;
    thrown = true;
  }
  // The bath draws a wall-clock throw only while it runs (2.4 s), and starts its clock at the time of the last frame it
  // drew. A deep link lands while a slow GPU is still compiling the bath's passes and the page stands still for
  // seconds: thrown then, the throw would be over before the next frame and the tray stay bare. So the throw is made
  // just after a frame (a ticker callback added now runs after the page's own, which draws the bath), the page's
  // captures wait it out (st.captureHold: the thumbnails and the drying line's proofs, which a deep link asks for at
  // the same moment), and a throw that still went by unseen is thrown again (three throws at most).
  // seq: the latest throwBath; an older one still in its skim, waiting for its frame or watched, gives way to it.
  // A recolour lerps the bath's palette (0.4 s), and the bath draws the new colours only while the lerp runs: on a
  // slow GPU (a frame a second) the lerp ends between two frames and the stones keep their old colours (a fifth
  // colour chosen, the largest stones stay Prussian). So once it has ended, the same colours are asked for again, a
  // lerp to where they already are, for two of the page's frame intervals: one frame at least draws them as chosen.
  let tint = 0;
  function recolour(pigs, sec) {
    const seq = ++tint;
    bath.setPalette(7, pigs, sec);
    const t0 = performance.now();
    let n = 0;
    const off = store.on("frame", () => {
      if (seq !== tint) return off();
      const dt = performance.now() - t0;
      if (dt <= sec * 1000) return void n++;
      off();
      const hold = Math.min(3, Math.max(0.05, (2.5 * dt) / (n + 1) / 1000));
      // (after this frame's bath has drawn, so the lerp has landed and is asked to stay where it is)
      gsap.ticker.add(() => seq === tint && !bath.isNull && bath.setPalette(7, housePigs(choice()), hold), true);
    });
  }
  let throwSeq = 0;
  function cast(seq, tries) {
    gsap.ticker.add(() => {
      if (seq !== throwSeq || bath.isNull || pulled) return;
      tint++; // (a recolour still settling gives way: the throw sets the colours itself)
      st.captureHold = Math.max(st.captureHold || 0, performance.now() + CAPTURE_HOLD);
      const c = choice();
      bath.setFinale(finaleArgs(c));
      bath.setPalette(7, housePigs(c), 0);
      const t0 = performance.now();
      let seen = 0;
      const off = store.on("frame", () => {
        if (seq !== throwSeq || pulled) return off();
        if (performance.now() - t0 <= THROW_MS) return void seen++;
        off();
        if (seen < 2 && tries < 2 && st.plate === 7 && !bath.isNull && !html.classList.contains("no-gl")) cast(seq, tries + 1);
      });
    }, true);
  }

  function changed(what) {
    clearErr(what);
    docketUpdate();
    if (st.plate === 7 && (what === "plate" || what === "pigments" || what === "scale")) throwBath(what);
  }

  // ── inputs ──
  form.addEventListener("change", (e) => {
    const t = e.target;
    if (t.name === "pigment") {
      if (t.checked) {
        if (order.length >= 5) {
          t.checked = false;
          err("pigments", MSG.pigmentsMany);
          return;
        }
        order.push(t.value);
      } else order = order.filter((v) => v !== t.value);
      renderList(true);
      return changed("pigments");
    }
    if (t.name === "preview") return preview(t.checked);
    if (t.name === "plate") renderList(false); // the roles follow the base plate
    if (["plate", "scale", "paper", "use"].includes(t.name)) return changed(t.name);
    if (t.name === "consent") clearErr("consent");
  });
  qtyIn.addEventListener("input", () => changed("qty"));
  qsa(".qty__preset", form).forEach((b) =>
    b.addEventListener("click", () => {
      qtyIn.value = b.dataset.qty;
      changed("qty");
    }),
  );
  qsa(".qty__btn", form).forEach((b) =>
    b.addEventListener("click", () => {
      const v = parseInt(qtyIn.value, 10);
      qtyIn.value = String(clamp((Number.isFinite(v) ? v : 12) + +b.dataset.step, 6, 500));
      changed("qty");
    }),
  );
  notes?.addEventListener("input", () => (notesLeft.textContent = String(280 - notes.value.length)));
  qsa(".you__in", form).forEach((i) => i.addEventListener("input", () => clearErr(i.name)));

  // "Preview the print": the bath alone shows its dry finish (the page keeps its skin)
  function preview(on) {
    previewOn = on;
    if (st.plate === 7) bath.setSkin(on ? 0 : st.skin);
  }
  store.on("section", ({ plate }) => {
    if (plate === 7) {
      if (!thrown) throwBath("plate");
      if (previewOn) bath.setSkin(0);
      fillThumbs();
    } else if (previewOn) bath.setSkin(st.skin);
  });

  // ── thumbnails: the drying line's proofs, and captures for any plate not yet passed ──
  function drawThumb(plate, canvas) {
    const box = qs(`.pcard__thumb[data-thumb="${plate}"]`, form);
    if (!box || !canvas) return;
    let c = qs("canvas", box);
    if (!c) {
      c = document.createElement("canvas");
      c.setAttribute("aria-hidden", "true");
      box.prepend(c);
    }
    const r = box.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    c.width = Math.max(1, Math.round((r.width || 96) * dpr));
    c.height = Math.max(1, Math.round((r.height || 72) * dpr));
    cropInto(canvas, c, 0.56);
    box.classList.add("has-proof");
  }
  store.on("proof", ({ plate, canvas }) => drawThumb(plate, canvas));
  // arrived on the finale before the engine did (or before its first frame): throw the bath and fill the thumbnails
  // now. (After a lost context comes back the bath is already thrown and keeps its recipe: nothing is thrown again.)
  store.on("bath:live", () => {
    engineLive = true;
    if (st.plate !== 7) return;
    if (!thrown) throwBath("plate");
    if (previewOn) bath.setSkin(0);
    fillThumbs();
  });
  let filling = false;
  // a finale throw in flight holds the captures (see throwBath); then two frames, so the bath draws before one starts
  async function holdOff() {
    do {
      while (performance.now() < (st.captureHold || 0)) await wait(Math.max(50, st.captureHold - performance.now()));
      await raf2();
    } while (performance.now() < (st.captureHold || 0)); // (thrown again meanwhile)
  }
  async function fillThumbs() {
    if (filling || bath.isNull) return;
    filling = true;
    for (let p = 0; p <= 6; p++) {
      const have = proofs.get(p);
      if (have) {
        drawThumb(p, have.canvas);
        continue;
      }
      await holdOff();
      // (the drying line may have pulled this proof while the throw was held: its thumbnail is drawn from the event)
      if (proofs.get(p)) {
        drawThumb(p, proofs.get(p).canvas);
        continue;
      }
      const c = await bath.capture({ plate: p, T: PLATES[p].tEnd, dry: true, mirrored: true, width: 320, height: 240, withUser: false });
      if (!c) break; // the engine cannot capture yet: the CSS thumbnails stay
      if (p === 0) drawThumb(0, c);
      // a proof made for the form, not pulled on the way down: its tooltip gives the plate's own drop count
      else dryline.setProof(p, c, { drops: scheduledDrops(p, PLATES[p].tEnd), live: false });
      await wait(60);
    }
    filling = false;
  }

  // ── validation ──
  const errEl = (name) => qs(`#err-${name}`, form);
  function err(name, msg) {
    const e = errEl(name);
    if (e) e.textContent = msg;
    const input = name === "pigments" ? null : name === "qty" ? qtyIn : qs(`[name="${name}"]`, form);
    input?.setAttribute("aria-invalid", "true");
  }
  function clearErr(name) {
    const e = errEl(name);
    if (e && e.textContent) e.textContent = "";
    const input = name === "qty" ? qtyIn : qs(`[name="${name}"]`, form);
    input?.removeAttribute("aria-invalid");
  }
  function validate() {
    const bad = [];
    const c = choice();
    if (order.length < 3) bad.push(["pigments", MSG.pigmentsFew, qs(".chip__in", form)]);
    if (!Number.isFinite(c.qty)) bad.push(["qty", MSG.qtyNaN, qtyIn]);
    else if (c.qty < 6) bad.push(["qty", MSG.qtyLow, qtyIn]);
    else if (c.qty > 500) bad.push(["qty", MSG.qtyHigh, qtyIn]);
    const name = qs("#o-name");
    if (!name.value.trim()) bad.push(["name", MSG.name, name]);
    const email = qs("#o-email");
    if (!email.value.trim()) bad.push(["email", MSG.emailMissing, email]);
    else if (email.validity.typeMismatch || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) bad.push(["email", MSG.emailBad, email]);
    const consent = qs('[name="consent"]', form);
    if (!consent.checked) bad.push(["consent", MSG.consent, consent]);
    ["pigments", "qty", "name", "email", "consent"].forEach(clearErr);
    bad.forEach(([n, m]) => err(n, m));
    if (bad.length) {
      // one polite summary; each message is tied to its field and read when the field takes focus
      const words = ["", "One thing", "Two things", "Three things", "Four things", "Five things"];
      say(`${words[bad.length] || `${bad.length} things`} to fix before the proof can be pulled.`);
      bad[0][2]?.focus();
    }
    return !bad.length;
  }

  // ── success ──
  const fieldsets = qsa("fieldset", form);
  const btnLabel = qs(".pullbtn__label", btn);
  const small = qs(".order__small", form);
  const SMALL = small?.textContent || "";
  const doneSheet = qs(".done__sheet", doneEl);
  const doneProof = qs(".done__proof", doneEl);
  let proofHung = false;
  // a booked form stays legible (dimmed) but is no longer editable, so nothing can change under the stamp
  function lock(on) {
    fieldsets.forEach((f) => (f.disabled = on));
    form.classList.toggle("is-booked", on);
    docket.classList.toggle("is-booked", on);
    if (btnLabel) btnLabel.textContent = on ? "Pulled" : "Pull the proof";
    if (small) small.textContent = on ? "Booked · start another bath to change it" : SMALL;
  }
  // a front, a capture: whichever comes first of its answer, the bath going away, or a patient timeout
  const settle = (p, ms) => {
    let off = null;
    return Promise.race([p, new Promise((r) => (off = store.on("nogl", () => r(null)))), wait(ms).then(() => null)]).finally(() => off?.());
  };
  const isLive = () => !bath.isNull && !html.classList.contains("no-gl");
  // the docket and the form sit side by side (desktop) or one under the other (phones, tablets)
  const stacked = () => docket.getBoundingClientRect().left < form.getBoundingClientRect().right - 10;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (pulled || !validate()) return;
    pulled = true;
    btn.disabled = true;
    const c = choice();
    const no = bathNo(c);
    const day = longDate(pullDay());
    bookedNo = no;
    qsa('[data-d="no"]', doneEl).forEach((el) => (el.textContent = String(no)));
    qsa('[data-d="day"]', doneEl).forEach((el) => (el.textContent = day));
    qsa('[data-d="email"]', doneEl).forEach((el) => (el.textContent = qs("#o-email").value.trim()));
    D.no.textContent = String(no);
    lock(true);
    let live = isLive();
    // the confirmation leads the docket (still clipped shut); the stamp gets its own corner at the foot
    qs('[data-act="download"]', doneEl).hidden = !live;
    doneProof.hidden = true;
    doneEl.hidden = false;
    if (!st.calm) gsap.set(doneEl, { clipPath: "inset(0 0 100% 0)" });
    store.measure(); // the docket's paper on the water grows with it
    // at the foot of the form the sticky docket could ride up past the rim: ease up to keep its head in view
    const over = st.tray.y + 24 - docket.getBoundingClientRect().top;
    if (over > 1 && !stacked()) await store.nudge(-over);
    // the cards as they stand now (the docket has grown) set the gap the print composes its flowers in: re-lay the
    // same bath into it before the pull (a no-op when the gap has not moved)
    if (thrown && isLive()) bath.setFinale({ ...finaleArgs(), recompose: true });

    if (live) {
      // a Pull from the button: the page turns to the print in its wake (or, already dry, a proof is laid)
      const r = btn.getBoundingClientRect();
      const at = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      if (st.skin > 0.5) {
        store.emit("pull", { at, proof: true });
        pull.turn("print", pull.peel(at), st.calm ? 0 : 0.55);
        await settle(bath.runFront("pull", at), 2600);
        if (isLive()) {
          bath.setSkin(0);
          st.skin = 0;
          store.emit("skin", 0);
        }
      } else await settle(bath.runFront("proof", at), 2600);
      live = isLive();
      const proof = live ? await settle(bath.capture({ plate: 7, dry: true, mirrored: true, width: 960, height: 720, withUser: false }), 5000) : null;
      live = isLive();
      if (proof && live) hangProof(proof);
      // no gall after the pull: the bath is now a dry print, and a clearing would shove the flowers composed for
      // the gap between the cards out of it (and open a blank moon behind the docket)
    }
    // the bath may have gone away mid-pull: the success is then set in type alone
    qs('[data-act="download"]', doneEl).hidden = !live;
    // the stamp, the copy and the booked label
    docket.classList.add("is-pulled");
    if (!st.calm) gsap.fromTo(stamp, { scale: 1.4, rotation: -6, transformOrigin: "50% 50%" }, { scale: 1, rotation: -6, duration: 0.35, ease: "expo.out" });
    else gsap.set(stamp, { rotation: -6 });
    if (!st.calm) gsap.fromTo(doneEl, { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", duration: 0.8, ease: "expo.out" });
    else gsap.set(doneEl, { clearProps: "clipPath" });
    store.measure();
    // written only now that the success is on the page, so a later visit never reports a bath that was not shown
    store_.set("localStorage", "tg:order", JSON.stringify({ no, day, plate: c.plate, pigments: c.pigs, at: Date.now() }));
    say(`Pulled. Bath number ${no} is booked for ${day}. The proof goes to ${qs("#o-email").value.trim()}.`);
    store.emit("booked", { no, day });
    // every viewport: the confirmation is brought into view before focus goes to it
    await revealDone();
    qs('[data-act="again"]', doneEl).focus({ preventScroll: true });
  });

  function say(text) {
    if (announce) announce.textContent = text;
  }

  // phones and tablets: the docket follows the form, so the page glides until the confirmation sits under the rim.
  // In view means the whole of it down to "Start another bath", where focus goes next (the proof alone on screen is
  // not enough); a confirmation taller than the tray shows its copy and buttons, the proof riding up under the rim
  async function revealDone() {
    const r = doneEl.getBoundingClientRect();
    const a = qs('[data-act="again"]', doneEl).getBoundingClientRect();
    const top = st.tray.y + 12;
    const bottom = st.tray.y + st.tray.h - 12;
    if (r.top >= top && a.bottom <= bottom) return;
    let d = r.top - (st.tray.y + 20);
    if (a.bottom - d > bottom - 4) d = a.bottom - (bottom - 4);
    await store.nudge(d, { duration: st.calm ? 0 : 0.9 });
  }

  // desktop: the proof hangs from the drying line over the (booked, dimmed) form, never over the docket
  function placeProof() {
    const f = form.getBoundingClientRect();
    const d = docket.getBoundingClientRect();
    const lr = dryline.root.getBoundingClientRect();
    const g = dryline.geo;
    const t = st.tray;
    const w = Math.round(Math.max(240, Math.min(480, innerWidth * 0.36, d.left - 56 - (t.x + 24))));
    let cx = f.left + f.width / 2;
    cx = clamp(cx, lr.left + g.x0 + 40, lr.left + g.x1 - 40); // it hangs from the line, so it sits under it
    cx = Math.min(cx, d.left - 28 - w / 2);
    cx = Math.max(cx, t.x + 20 + w / 2);
    const top = t.y + 26;
    const lineY = lr.top + dryline.yAt(cx - lr.left);
    proofEl.style.left = `${Math.round(cx)}px`;
    proofEl.style.width = `${w}px`;
    proofEl.style.setProperty("--string", `${Math.max(12, Math.round(top - lineY))}px`);
  }

  function hangProof(canvas) {
    proofHung = true;
    if (stacked()) {
      // stacked: the proof is laid inside the confirmation, above the copy, rather than over anything
      doneSheet.replaceChildren(canvas);
      deckle(doneSheet, 11);
      doneProof.hidden = false;
      store.measure();
      if (!st.calm) gsap.fromTo(doneProof, { yPercent: -18, rotation: 0 }, { yPercent: 0, keyframes: { rotation: [0, 2.6, -1.6, 1.4] }, duration: 1.2, ease: "expo.out" });
      else gsap.set(doneProof, { rotation: 1.4 });
      return;
    }
    const sheet = qs(".proof__sheet", proofEl);
    sheet.replaceChildren(canvas);
    deckle(sheet, 7);
    placeProof();
    proofEl.hidden = false;
    gsap.set(proofEl, { xPercent: -50 });
    // it swings on its pin and comes to rest a little off true (1.4°), as a sheet hung by one corner of the clip does
    if (st.calm) return gsap.set(proofEl, { rotation: 1.4 });
    gsap.fromTo(proofEl, { yPercent: -120 }, { yPercent: 0, duration: 0.9, ease: "expo.out" });
    gsap.fromTo(proofEl, { rotation: 0 }, { keyframes: { rotation: [0, 4, -2.4, 2, 1.4] }, duration: 1.6, ease: "none", delay: 0.2 });
  }
  function liftProof() {
    if (proofEl.hidden) return;
    if (st.calm) return void (proofEl.hidden = true);
    gsap.to(proofEl, { yPercent: -130, duration: 0.6, ease: "expo.in", onComplete: () => (proofEl.hidden = true) });
  }
  // the proof belongs to the finale: it leaves the line once the visitor is elsewhere (the night shares plate 7, so
  // this goes by the section, not the plate) and comes back with them
  store.on("section", () => {
    const here = st.sectionId === "order" && proofHung && !stacked();
    if (!here && !proofEl.hidden) proofEl.hidden = true;
    else if (here && proofEl.hidden) {
      placeProof();
      gsap.set(proofEl, { yPercent: 0 });
      proofEl.hidden = false;
    }
  });
  store.on("resize", () => {
    if (!proofEl.hidden) placeProof();
    // a new layout moves the gap between the cards: the same bath is recomposed in place (the engine keeps its clock)
    if (thrown && !bath.isNull) bath.setFinale({ ...finaleArgs(), recompose: true });
  });
  // Escape takes the proof off the line (the docket keeps the booking)
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !proofEl.hidden) {
      proofHung = false;
      liftProof();
    }
  });

  doneEl.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "download") {
      b.disabled = true;
      const big = await settle(bath.capture({ plate: 7, dry: true, mirrored: true, width: 2048, height: 1536, withUser: false }), 8000);
      b.disabled = false;
      if (!big) return;
      big.toBlob((blob) => {
        if (!blob) return;
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `tine-and-gall-bath-${bookedNo ?? D.no.textContent}.png`;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }, "image/png");
    } else if (b.dataset.act === "again") {
      // a fresh bath: the docket is unstamped, the print re-wet, the form unlocked and back at the top
      pulled = false;
      bookedNo = null;
      proofHung = false;
      lock(false);
      btn.disabled = false;
      doneEl.hidden = true;
      doneProof.hidden = true;
      proofEl.hidden = true;
      docket.classList.remove("is-pulled");
      store.measure();
      if (st.skin < 0.5 && isLive()) {
        const r = b.getBoundingClientRect();
        pull.commit({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
      }
      thrown = false;
      throwBath("plate");
      docketUpdate();
      store.goto("order", 0, { glide: true });
      qs(".pcard__in:checked", form)?.focus({ preventScroll: true });
    }
  });

  // the selected plate is framed in rubric (drawn round the thumbnail), not only named in italic
  qsa(".pcard__thumb", form).forEach((t) => {
    if (qs(".pcard__frame", t)) return;
    const f = document.createElement("span");
    f.className = "pcard__frame";
    f.setAttribute("aria-hidden", "true");
    t.append(f);
  });

  renderList(false);
  docketUpdate();
  return {
    form,
    docket,
    choice,
    validate,
    get order() {
      return order.slice();
    },
  };
}

// The finale: "Order a bath". The form configures a recipe that the bath behind it throws live (plate → skim and
// re-throw in 2.4 s, pigments → recolour in 0.4 s, scale → re-throw); the docket re-scrambles each line that changes.
// "Pull the proof" validates (native constraints, our own words), then pulls: the proof hangs mid-viewport, gall clears
// the size behind the docket and the docket is stamped. Without the bath the same success is set in type.
import { gsap } from "gsap";
import { Flip } from "gsap/Flip.js";
import { store } from "../core/store.js";
import { scramble, countTo, hoverTl } from "../core/motion.js";
import { PIGMENTS, PLATES, ROMAN, hash4, longDate, pullDay, qs, qsa, store_, wait, clamp } from "../core/util.js";
import { proofs } from "./dryline.js";

gsap.registerPlugin(Flip);

const PAPER = {
  laid: { name: "Laid 90 g/m²", price: 18 },
  wove: { name: "Wove 120 g/m²", price: 22 },
  cotton: { name: "Cotton 180 g/m²", price: 29 },
};
const USE = { endpapers: "Endpapers", covers: "Covers", edges: "Book edges", wrapping: "Wrapping", framing: "Framing" };
const SCALE = { fine: { name: "Fine", k: 0.75 }, medium: { name: "Medium", k: 1 }, bold: { name: "Bold", k: 1.35 } };
const EDGE_PRICE = 12;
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
  let pulled = false;
  let previewOn = false;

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
  const total = (c) => (Number.isFinite(c.qty) ? clamp(c.qty, 0, 500) : 0) * (c.use === "edges" ? EDGE_PRICE : PAPER[c.paper].price);
  const bathNo = (c) => hash4(JSON.stringify([c.plate, c.pigs, c.scale, c.paper, c.use, c.qty, bath.userOps.length, new Date().toDateString()]));

  // the prediction, from the recipe: the first colour thrown survives as veins, the last makes the largest stones
  function predict(c) {
    if (c.pigs.length < 2) return "Choose three to five colours and the docket will say how they will read.";
    const a = pig(c.pigs[0]);
    const z = pig(c.pigs[c.pigs.length - 1]);
    let s = `${a.no} ${a.short} will read as hairline veins under ${z.no} ${z.short} stones`;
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
    if (String(pigs) !== String(st.finalePigs)) {
      st.finalePigs = pigs;
      store.emit("finale", { pigs });
    }
    qsa(".qty__preset", form).forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.qty === c.qty)));
    qs("#qty-unit").textContent = c.use === "edges" ? "book blocks" : "sheets";
  }

  // ── the throwing order: numbered, with up/down buttons; reordering is a Flip ──
  const roleFor = (i, n) => (i === 0 ? "the veins" : i === n - 1 ? "the largest stones" : "the middle stones");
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
        li.innerHTML = `<span class="throw-item__i"></span><span class="throw-item__c" style="--c:${p.hex}" aria-hidden="true"></span><span class="throw-item__name"><span class="t-mono throw-item__no">${p.no}</span> ${p.name} <span class="throw-item__role"></span></span><span class="throw-item__btns"><button class="throw-item__btn" type="button" data-move="-1" aria-label="Throw ${p.name} earlier">↑</button><button class="throw-item__btn" type="button" data-move="1" aria-label="Throw ${p.name} later">↓</button></span>`;
      }
      byNo.delete(no);
      li.querySelector(".throw-item__i").textContent = String(i + 1).padStart(2, "0");
      li.querySelector(".throw-item__role").textContent = `becomes ${roleFor(i, n)}`;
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
  function throwBath(reason) {
    if (bath.isNull) return;
    const c = choice();
    const base = c.plate === "yours" ? 9 : +c.plate;
    const scale = SCALE[c.scale].k;
    if (reason === "pigments" && thrown) {
      bath.setPalette(7, housePigs(c), 0.4);
      return;
    }
    const go = () => {
      bath.setFinale({ base, pigments: housePigs(c), scale });
      bath.setPalette(7, housePigs(c), 0);
    };
    // a new plate skims the bath first; the first throw needs no skim
    if (thrown && base !== lastBase) bath.runFront("skim", { duration: 0.6 }).then(go);
    else go();
    lastBase = base;
    thrown = true;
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
    const g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(canvas, 0, 0, c.width, c.height);
    box.classList.add("has-proof");
  }
  store.on("proof", ({ plate, canvas }) => drawThumb(plate, canvas));
  // arrived on the finale before the engine did: throw the bath and fill the thumbnails now
  store.on("bath:live", () => {
    if (st.plate !== 7) return;
    if (!thrown) throwBath("plate");
    if (previewOn) bath.setSkin(0);
    fillThumbs();
  });
  let filling = false;
  async function fillThumbs() {
    if (filling || bath.isNull) return;
    filling = true;
    for (let p = 0; p <= 6; p++) {
      const have = proofs.get(p);
      if (have) {
        drawThumb(p, have.canvas);
        continue;
      }
      const c = await bath.capture({ plate: p, T: PLATES[p].tEnd, dry: true, mirrored: true, width: 320, height: 240, withUser: false });
      if (!c) break; // the engine cannot capture yet: the CSS thumbnails stay
      if (p === 0) drawThumb(0, c);
      else dryline.setProof(p, c, { drops: 0 });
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
    if (bad.length) bad[0][2]?.focus();
    return !bad.length;
  }

  // ── success ──
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (pulled || !validate()) return;
    pulled = true;
    btn.disabled = true;
    const c = choice();
    const no = bathNo(c);
    const day = longDate(pullDay());
    const live = !bath.isNull && !html.classList.contains("no-gl");
    qsa('[data-d="no"]', doneEl).forEach((el) => (el.textContent = String(no)));
    qsa('[data-d="day"]', doneEl).forEach((el) => (el.textContent = day));
    D.no.textContent = String(no);
    store_.set("localStorage", "tg:order", JSON.stringify({ no, day, plate: c.plate, pigments: c.pigs, at: Date.now() }));
    // the done copy (still clipped shut) makes the docket taller: at the foot of the form the sticky docket would grow
    // upwards past the rim and take the stamp with it, so the page first eases up to keep the docket's head in view
    qs('[data-act="download"]', doneEl).hidden = !live;
    doneEl.hidden = false;
    if (!st.calm) gsap.set(doneEl, { clipPath: "inset(0 0 100% 0)" });
    store.measure(); // the docket's paper on the water grows with it
    const over = st.tray.y + 24 - docket.getBoundingClientRect().top;
    if (over > 1) await store.nudge(-over);

    if (live) {
      // a Pull from the button: the page turns to the print in its wake (or, already dry, a proof is laid)
      const r = btn.getBoundingClientRect();
      const at = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      if (st.skin > 0.5) {
        pull.turn("print", pull.peel(at), st.calm ? 0 : 0.55);
        await bath.runFront("pull", at);
        bath.setSkin(0);
        st.skin = 0;
        store.emit("skin", 0);
      } else await bath.runFront("proof", at);
      const proof = await bath.capture({ plate: 7, dry: true, mirrored: true, width: 960, height: 720, withUser: false });
      if (proof) hangProof(proof);
      const d = docket.getBoundingClientRect();
      const t = st.tray;
      const cx = d.left + d.width / 2;
      // the print is the bath mirrored: the gall goes where its clearing will show, behind the docket
      bath.runFront("gall", { x: st.skin < 0.5 ? 2 * t.x + t.w - cx : cx, y: d.top + d.height / 2 });
    }
    // the stamp, the copy and the booked label
    docket.classList.add("is-pulled");
    if (!st.calm) gsap.fromTo(stamp, { scale: 1.4, rotation: -6, transformOrigin: "50% 50%" }, { scale: 1, rotation: -6, duration: 0.35, ease: "expo.out" });
    else gsap.set(stamp, { rotation: -6 });
    if (!st.calm) gsap.fromTo(doneEl, { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", duration: 0.8, ease: "expo.out" });
    if (announce) announce.textContent = `Pulled. Bath number ${no} is booked for ${day}.`;
    store.emit("booked", { no, day });
    qs('[data-act="again"]', doneEl).focus({ preventScroll: true });
  });

  function hangProof(canvas) {
    const sheet = qs(".proof__sheet", proofEl);
    sheet.replaceChildren(canvas);
    proofEl.hidden = false;
    if (st.calm) return;
    gsap.fromTo(proofEl, { yPercent: -120 }, { yPercent: 0, duration: 0.9, ease: "expo.out" });
    gsap.fromTo(proofEl, { rotation: 0 }, { keyframes: { rotation: [0, 4, -2.4, 1.2, 0] }, duration: 1.6, ease: "none", delay: 0.2 });
  }
  // the proof leaves the line once the visitor scrolls away from the finale
  store.on("section", ({ plate }) => {
    if (plate !== 7 && !proofEl.hidden) proofEl.hidden = true;
  });

  doneEl.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "download") {
      b.disabled = true;
      const big = await bath.capture({ plate: 7, dry: true, mirrored: true, width: 2048, height: 1536, withUser: false });
      b.disabled = false;
      if (!big) return;
      big.toBlob((blob) => {
        if (!blob) return;
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `tine-and-gall-bath-${D.no.textContent}.png`;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }, "image/png");
    } else if (b.dataset.act === "again") {
      // a fresh bath: the docket is unstamped, the print re-wet, the form back at the top
      pulled = false;
      btn.disabled = false;
      doneEl.hidden = true;
      proofEl.hidden = true;
      store.measure();
      docket.classList.remove("is-pulled");
      if (st.skin < 0.5 && !bath.isNull) {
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

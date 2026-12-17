// The finale: "Order a bath". The form configures a recipe that the bath behind it throws live (plate → skim and
// re-throw in 2.4 s, pigments → recolour in 0.4 s, scale → re-throw); the docket re-scrambles each line that changes.
// "Pull the proof" validates (native constraints, our own words), then pulls: the proof hangs mid-viewport and the
// docket is stamped. Without the bath the same success is set in type.
import { gsap } from "gsap";
import { Flip } from "gsap/Flip.js";
import { store } from "../core/store.js";
import { scramble, countTo, hoverTl } from "../core/motion.js";
import { PIGMENTS, PLATES, ROMAN, hash4, longDate, pullDay, qs, qsa, store_, wait, raf2, clamp, scheduledDrops, cropInto, frameMotifs, frameWhole, deckle } from "../core/util.js";
import { proofs } from "./dryline.js";
import { finaleDealer } from "./recipes.js";
import { bookedLine } from "./night.js";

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
  // the form has no action (it never leaves the page). Its button is disabled in the markup, so that without this
  // script neither a click nor Enter in a field sends it anywhere; here it is enabled
  btn.disabled = false;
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

  // What each colour becomes, by the base plate. The bath deals the chosen colours over the base recipe's own colour
  // slots (plates.js buildFinale; recipes.js finaleDealer reads the same deal from the recipe it throws), and PARTS says
  // what each slot draws on the print (plates.js BUILD), so the throwing list and the docket's prediction say what the
  // proof shows, for any three to five colours on any plate. In reading order, each part and the slots that draw it:
  const KIND = { 0: "stone", 1: "rings", 2: "stone", 3: "comb", 4: "hand", 5: "wave", 6: "peacock", yours: "yours" };
  const PARTS = {
    // the cover stone: the first colour's shower is pressed into the veins, then the middle and the largest stones
    0: [["the veins", [1]], ["the middle stones", [3]], ["the largest stones", [2]]],
    // suminagashi: rings round three centres on clear size, the first thrown (the outermost) and every other, then
    // the rings between them
    1: [["every other ring", [0]], ["the rings between", [1]]],
    // Turkish stone: its ground is covered whole by the first colour's shower, so it takes the veins' colour
    2: [["the veins", [0, 1]], ["the middle stones", [2]], ["the largest stones", [3]]],
    3: [["the ground", [0]], ["combed threads", [1, 2, 3]]],
    // hatip and lale: two sprinkles of specks, the second also pulled into the stems and leaves; the outer rings of
    // the hatips and tulips (the petals) and their inner rings (the hearts; the middle ring is the ground's); the first
    // sprinkle's colour is the dot in each hatip's heart. (A third entry, [slot, "before" | "after"], keeps only the
    // drops thrown before or after that slot's first: the specks are thrown before the first hatip opens, the stems
    // and the dots after; on a small budget the stems and the dots, the smallest drops, may be cut, and then the
    // docket does not promise them.)
    4: [["the ground", [0]], ["the specks", [4, 1], [3, "before"]], ["the stems", [1], [3, "after"]], ["the petals", [3]], ["the hearts", [2]], ["the heart dots", [4], [3, "after"]]],
    5: [["the ground", [0]], ["a band of the wave", [3, 1, 2]]],
    6: [["the ground", [0]], ["stripes curled into eyes", [1, 2, 3, 4]]],
  };
  // what the motifs are called, for the scale and the fore-edge
  const MOTIF = { 0: "stones", 1: "rings", 2: "stones", 3: "arches", 4: "flowers", 5: "bands", 6: "eyes", yours: "drops" };
  // the deal, once the plates module is in (finaleDealer); until then (or without it) the same rule on the recipes'
  // slots as they stand in SPEC 5.9: the first colour is the ground, the last the last layer, the ones between take
  // the middle layers in turn
  let dealer = null;
  finaleDealer().then((d) => {
    if (!d) return;
    dealer = d;
    renderList(false);
    docketUpdate();
  });
  function localDeal(base, house) {
    const slots = { 0: [1, 3, 2], 1: [0, 1], 2: [0, 1, 2, 3], 3: [0, 1, 2, 3], 4: [0, 4, 1, 3, 2], 5: [0, 3, 1, 2], 6: [0, 1, 2, 3, 4] }[base] || [0];
    const stone = base === 0 || base === 2;
    const ix = house.map((_, i) => i).filter((i) => !(stone && house[i] === 0 && i > 0 && i < house.length - 1));
    const hidden = base === 2 ? 1 : 0; // (Pl. II's ground takes the veins' colour)
    const m = slots.length - hidden, n = ix.length;
    const role = (L) => ix[L === 0 ? 0 : L === m - 1 ? n - 1 : Math.min(n - 1, L)];
    return { bySlot: new Map(slots.map((s, j) => [s, [role(Math.max(0, j - hidden))]])), eyes: house.map((_, i) => i).filter((i) => !ix.includes(i)) };
  }
  // → { has(part) → [pigment numbers "05"], eyes: [numbers] } for a plate and its colours in throwing order
  function dealFor(plate, pigs) {
    const base = +plate;
    const house = pigs.map((no) => +no - 1);
    const t = st.tray;
    const f = form.getBoundingClientRect();
    const d = docket.getBoundingClientRect();
    // (the band between the cards the bath composes in, as the engine is given it: none when they are stacked)
    const band = f.width && d.width && d.left - f.right >= 48 ? [(f.right - t.x) / t.h, (d.left - t.x) / t.h] : null;
    const k = SCALE[val("scale") || "medium"].k;
    const deal = (dealer && dealer(base, house, { aspect: t.w / t.h, px: t.h, tier: bath.stats?.tier, safe: band, scale: k })) || localDeal(base, house);
    const parts = new Map();
    // (whether a slot throws any drop before or after another slot's first, when the deal knows its throws)
    const thrown = (slot, [ref, when] = []) => {
      const ts = deal.throws?.get(slot), r = deal.throws?.get(ref);
      if (ref == null || !deal.throws) return true;
      if (!ts || !r) return false;
      const t0 = Math.min(...r);
      return ts.some((t) => (when === "before" ? t < t0 : t > t0));
    };
    for (const [name, slots, at] of PARTS[base] || []) {
      const nos = [];
      for (const slot of slots) if (thrown(slot, at)) for (const i of deal.bySlot.get(slot) || []) if (pigs[i] && !nos.includes(pigs[i])) nos.push(pigs[i]);
      parts.set(name, nos);
    }
    return { has: (name) => parts.get(name) || [], names: [...parts.keys()], eyes: deal.eyes.map((i) => pigs[i]) };
  }
  function roleFor(i, n, plate = choice().plate, no = order[i]) {
    if (plate === "yours") return i === 0 ? "the ground" : "your drops";
    const deal = dealFor(plate, order);
    if (deal.eyes.includes(no)) return "small pale eyes"; // (a stone's spirit drops: Bone thrown between the others)
    const names = deal.names.filter((name) => deal.has(name).includes(no));
    return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0] || "the ground";
  }
  const named = (no) => `${pig(no).no} ${pig(no).short}`;
  const list = (nos) => (nos.length < 2 ? nos.map(named).join("") : `${nos.slice(0, -1).map(named).join(", ")} and ${named(nos[nos.length - 1])}`);
  // a verb for one colour or several: v(nos, "sprinkles", "sprinkle")
  const v = (nos, one, many) => (nos.length > 1 ? many : one);
  const same = (a, b) => a.length === b.length && a.every((no) => b.includes(no));
  function predict(c) {
    if (c.pigs.length < 2) return "Choose three to five colours and the docket will say how they will read.";
    let s;
    if (c.plate === "yours") s = `your own sheet is thrown again in ${c.pigs.join(" · ")}, your drops last`;
    else {
      const d = dealFor(c.plate, c.pigs);
      const ground = d.has("the ground");
      const rest = c.pigs.filter((no) => !ground.includes(no) && !d.eyes.includes(no));
      const kind = KIND[c.plate];
      if (kind === "stone") {
        const veins = d.has("the veins");
        const largest = d.has("the largest stones");
        // (with one colour between them taken by the eyes, the middle stones are thrown in the veins' colour)
        const small = same(d.has("the middle stones"), veins) ? " and the smaller stones" : "";
        // the middle stones in a colour of their own cover most of the sheet, so they are named too, in the words the
        // throwing list gives them ("Rose madder: the middle stones")
        const middle = small ? [] : d.has("the middle stones").filter((no) => !veins.includes(no) && !largest.includes(no) && !d.eyes.includes(no));
        s = `${list(veins)} will read as hairline veins${small} under ${list(largest)} stones`;
        const plus = [];
        if (middle.length) plus.push(`${list(middle)} in the middle stones`);
        if (d.eyes.length) plus.push(`small pale eyes of ${list(d.eyes)}`);
        if (plus.length) s += `, with ${plus.join(" and ")}`;
      } else if (kind === "rings") {
        const all = c.pigs.filter((no) => d.has("every other ring").includes(no) || d.has("the rings between").includes(no));
        s = `${list(all)} ${v(all, "floats", "float")} as rings on clear size, and the stylus breathes them into wood grain`;
      } else if (kind === "comb") s = `${list(ground)} becomes the ground; the comb draws ${list(rest)} into fine nonpareil threads`;
      else if (kind === "hand") {
        // the specks only where they differ from the ground; the stems and the hearts' dots by the colours that draw them
        const spr = d.has("the specks").filter((no) => !ground.includes(no));
        const stems = d.has("the stems");
        const dots = d.has("the heart dots");
        const petals = d.has("the petals");
        const hearts = d.has("the hearts");
        s = `${list(ground)} becomes the ground; `;
        // what the small drops do, each colour named once: "02 Rose sprinkles it and draws the stems"
        const acts = [];
        if (spr.length) acts.push([spr, "sprinkles it", "sprinkle it"]);
        if (stems.length) acts.push([stems, "draws the stems", "draw the stems"]);
        if (dots.length && !same(dots, hearts)) acts.push([dots, "dots the hatips' hearts", "dot the hatips' hearts"]);
        const groups = [];
        for (const a of acts) {
          const g = groups.find((x) => same(x.nos, a[0]));
          if (g) g.verbs.push(v(a[0], a[1], a[2]));
          else groups.push({ nos: a[0], verbs: [v(a[0], a[1], a[2])] });
        }
        const and = (xs, sep = ", ") => (xs.length > 1 ? `${xs.slice(0, -1).join(sep)} and ${xs[xs.length - 1]}` : xs[0]);
        const said = groups.map((g) => `${list(g.nos)} ${and(g.verbs)}`);
        if (said.length) s += `${said.length > 1 && groups.some((g) => g.verbs.length > 1) ? `${said.slice(0, -1).join(", ")}, and ${said[said.length - 1]}` : and(said)}; `;
        // (were the petals and the hearts ever dealt one colour, say so once, not "07 Ochre around hearts of 07 Ochre")
        s += same(petals, hearts) ? `the hatips and tulips open in rings of ${list(petals)}` : `the hatips and tulips open in ${list(petals)} around hearts of ${list(hearts)}`;
      } else if (kind === "wave") s = `${list(ground)} becomes the ground; ${list(rest)} ${v(rest, "folds", "fold")} into the long shot-silk bands of a Spanish wave`;
      else s = `${list(ground)} becomes the ground; raked both ways, combed fine and swayed, ${list(rest)} ${v(rest, "curls", "curl")} into rows of eyes`;
    }
    const kind = KIND[c.plate] || "stone";
    const many = MOTIF[c.plate] || "stones";
    if (c.use === "edges") s += `; squeezed into a fore-edge, ${kind === "stone" ? "the stones become a scatter of seed" : kind === "hand" ? "the flowers become flecks of colour" : `the ${many} read as fine stripes`}`;
    else if (c.scale === "fine") s += `; at this scale the ${many} stay small enough for a pocket book`;
    else if (c.scale === "bold") s += `; at this scale ${kind === "stone" ? "a single stone can fill a hand" : kind === "hand" ? "a single flower can fill a hand" : `the ${many} come out a third larger`}`;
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
  // the open water between the form and the docket (CSS px), where the base plate composes its motifs; no band when
  // the two are stacked (phones, tablets), where the engine keeps its own portrait layout. The night card goes with it
  // either way: stacked, as safe.night alone (no x, y, w, h: an engine that composes no band ignores it, one that
  // knows the card keeps its portrait motifs clear of the card's edges too)
  function safeBand() {
    const f = form.getBoundingClientRect();
    const d = docket.getBoundingClientRect();
    const t = st.tray;
    const w = d.left - f.right;
    if (!f.width || !d.width) return null;
    if (w < 48 || d.left < f.right) {
      const night = nightCard();
      return night ? { night } : null;
    }
    return { x: Math.round(f.right), y: t.y, w: Math.round(w), h: t.h, night: nightCard() };
  }
  // the night card where it will stand once the footer is on screen (the footer ends the page, so its foot is the
  // viewport's): the booked bath sinks under it, and the engine keeps every motif either clear of its edges or under
  // it. h: its height (its foot is y + h). rise: how much higher its top may stand at night, because booking this bath
  // puts it in the card's line ("Bath No. 1217 is covered with the others tonight; ..."), which may wrap to more lines
  // than the line has now, and the card grows upwards from its foot (the line is measured on a hidden twin of it)
  function nightCard() {
    const nc = document.querySelector(".night__card"), ns = nc && nc.closest(".sec");
    if (!ns) return null;
    const a = nc.getBoundingClientRect(), b = ns.getBoundingClientRect();
    if (!a.width) return null;
    const out = { x: Math.round(a.left), y: Math.round(innerHeight - (b.bottom - a.top)), w: Math.round(a.width), h: Math.round(a.height), rise: 0 };
    const line = nc.querySelector("[data-yours-line]");
    if (line && line.offsetWidth) {
      const now = line.textContent.trim();
      // (the baths booked so far: the numbers before "is covered", not the pull day's year after it)
      const nos = /^Baths? No\./.test(now) ? now.split(/ (?:is|are) covered/)[0].match(/\d{4}/g) || [] : [];
      const no = String(bookedNo ?? bathNo(choice()));
      if (!nos.includes(no)) nos.push(no);
      const twin = line.cloneNode(false);
      twin.removeAttribute("data-yours-line");
      twin.setAttribute("aria-hidden", "true");
      twin.textContent = bookedLine(nos, longDate(pullDay()));
      Object.assign(twin.style, { position: "absolute", visibility: "hidden", pointerEvents: "none", left: "0", top: "0", width: `${line.getBoundingClientRect().width}px`, margin: "0" });
      line.parentNode.appendChild(twin);
      out.rise = Math.max(0, Math.round(twin.getBoundingClientRect().height - line.getBoundingClientRect().height));
      twin.remove();
    }
    return out;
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
  function thumbCanvas(box) {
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
    return c;
  }
  function drawThumb(plate, canvas) {
    const box = qs(`.pcard__thumb[data-thumb="${plate}"]`, form);
    if (!box || !canvas) return;
    // (a figured plate on a narrow tray is framed on its flowers instead, once the finale is reached: frameThumb)
    if (framedHere(plate)) {
      if (st.plate === 7) frameThumb(+plate, box, canvas);
      return;
    }
    cropInto(canvas, thumbCanvas(box), 0.56);
    box.classList.add("has-proof");
  }
  // Pl. IV is figured, not an all-over pattern: the heart of its proof falls between the flowers (on a narrow tray), or
  // on bare paper with a hatip's rim and a leaf at its edges (on a wide one, where its flowers stand round the cards),
  // and a thumbnail cropped from it cut a hatip and a tulip's crown in half, or read as an empty chip. So its
  // thumbnail is framed on whole flowers instead, on any tray: the print is captured whole and frameMotifs finds the
  // window, in the card's shape and at about the other cards' scale, that holds whole flowers with a margin of ground
  // round them.
  const FRAMED = new Set([4]);
  const framedHere = (plate) => FRAMED.has(+plate);
  const frames = new Map(); // plate → { key: the tray it was framed on, job }
  function frameThumb(plate, box, proof = null) {
    const t = st.tray;
    const key = `${Math.round(t.w)}x${Math.round(t.h)}`;
    const had = frames.get(plate);
    if (had && had.key === key) return had.job; // framed (or being framed) for this tray already
    const fallback = () => {
      frames.delete(plate);
      if (proof) {
        cropInto(proof, thumbCanvas(box), 0.56);
        box.classList.add("has-proof");
      }
    };
    const job = (async () => {
      await holdOff();
      const k = Math.min(2, devicePixelRatio || 1, 1600 / Math.max(t.w, t.h));
      const opts = { plate, T: PLATES[plate].tEnd, dry: true, mirrored: true, width: Math.round(t.w * k), height: Math.round(t.h * k), withUser: false };
      const whole = await Promise.resolve().then(() => bath.capture(opts)).catch(() => null);
      if (!whole) return fallback();
      const gw = 120, gh = Math.max(1, Math.round((gw * t.h) / t.w));
      const g = document.createElement("canvas");
      g.width = gw;
      g.height = gh;
      const gx = g.getContext("2d", { willReadFrequently: true });
      gx.drawImage(whole, 0, 0, gw, gh);
      const r = box.getBoundingClientRect();
      // (grid px per CSS px: the window from 1.1 to 2.6 times the card, as the other crops are about 1.4; failing
      // that, as wide as the print)
      const s = gw / t.w;
      const img = r.width > 0 && r.height > 0 ? gx.getImageData(0, 0, gw, gh) : null;
      const b = img && (frameMotifs(img, r.width / r.height, r.width * 1.1 * s, r.width * 2.6 * s) || frameMotifs(img, r.width / r.height, r.width * 1.1 * s, gw));
      if (!b) return fallback();
      const c = thumbCanvas(box);
      const q = whole.width / gw;
      const cg = c.getContext("2d");
      cg.imageSmoothingEnabled = true;
      cg.imageSmoothingQuality = "high";
      cg.drawImage(whole, b.x * q, b.y * q, b.w * q, b.h * q, 0, 0, c.width, c.height);
      box.classList.add("has-proof");
    })();
    frames.set(plate, { key, job });
    return job;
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
        await frames.get(p)?.job; // (a framed thumbnail makes its own capture: one capture at a time)
        continue;
      }
      await holdOff();
      // (the drying line may have pulled this proof while the throw was held: its thumbnail is drawn from the event)
      if (proofs.get(p)) {
        drawThumb(p, proofs.get(p).canvas);
        await frames.get(p)?.job;
        continue;
      }
      const c = await bath.capture({ plate: p, T: PLATES[p].tEnd, dry: true, mirrored: true, width: 320, height: 240, withUser: false });
      if (!c) break; // the engine cannot capture yet: the CSS thumbnails stay
      if (p === 0) drawThumb(0, c);
      // a proof made for the form, not pulled on the way down: its tooltip gives the plate's own drop count
      else dryline.setProof(p, c, { drops: scheduledDrops(p, PLATES[p].tEnd), live: false });
      await frames.get(p)?.job;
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
      const proof = live ? await settle(proofCapture(c), 8000) : null;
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

  // The proof (960 × 720): the print as a 4:3 sheet. On a tall tray (a phone, a tablet upright: the cards stacked and
  // the proof laid in the confirmation) that sheet was the print's whole width and its middle, which on a figured
  // plate (Pl. IV) cut a hatip at its side and a tulip at its foot. So there the print is captured whole, frameWhole
  // finds the 4:3 window, from about half its width to all of it, that holds the most whole flower (a tulip and a
  // hatip where they fit) and cuts none, with water round them, and only that window is captured for the proof.
  // Anywhere else, or with no such window, the sheet is the middle as before.
  async function proofCapture(c) {
    const opts = { plate: 7, dry: true, mirrored: true, width: 960, height: 720, withUser: false };
    const t = st.tray;
    if (!stacked() || c.plate === "yours" || !FRAMED.has(+c.plate) || t.w / t.h >= 4 / 3) return bath.capture(opts);
    const k = Math.min(1, 800 / Math.max(t.w, t.h));
    const whole = await bath.capture({ ...opts, width: Math.round(t.w * k), height: Math.round(t.h * k) });
    if (!whole || !isLive()) return whole && bath.capture(opts);
    // (a finer grid than a thumbnail's: the flowers of a phone's print stand a few px from its edges and each other)
    const gw = 200, gh = Math.max(1, Math.round((gw * t.h) / t.w));
    const g = document.createElement("canvas");
    g.width = gw;
    g.height = gh;
    const gx = g.getContext("2d", { willReadFrequently: true });
    gx.drawImage(whole, 0, 0, gw, gh);
    const b = frameWhole(gx.getImageData(0, 0, gw, gh), 4 / 3, gw * 0.5, gw);
    if (!b) return bath.capture(opts);
    const s = t.w / gw;
    const w = Math.min(t.w, b.w * s), h = (w * 3) / 4;
    const x = clamp(b.x * s, 0, t.w - w), y = clamp(b.y * s, 0, t.h - h);
    return bath.capture({ ...opts, region: { x: t.x + x, y: t.y + y, w, h } });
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
      // back to the plate, where a new bath starts: focus goes to the chosen plate now, and the glide ends with its
      // card in view under the rim
      const radio = qs(".pcard__in:checked", form);
      store.goto("order", againP(radio?.closest(".pcard")), { glide: true });
      radio?.focus({ preventScroll: true });
    }
  });
  // Where "Start another bath" glides to (the order's progress): its top, if the chosen card shows there (desktops, where
  // the form's head and its plates share the screen). On a phone the form's head fills the screen at the top and the
  // cards lie below it, so the glide goes on until the plate field shows from its legend down to the chosen card; or,
  // if the field is taller than the tray, until the card sits at the tray's foot.
  function againP(card) {
    const sec = store.sections.find((q) => q.id === "order");
    if (!sec || !card) return 0;
    const top = st.tray.y + 16;
    const bottom = st.tray.y + st.tray.h - 16;
    const r = card.getBoundingClientRect();
    const cardBottom = r.bottom + scrollY;
    let y = sec.top;
    if (cardBottom - y > bottom) {
      y = qs(".field--plate", form).getBoundingClientRect().top + scrollY - top;
      if (cardBottom - y > bottom) y = cardBottom - bottom;
    }
    return clamp((y - sec.top) / Math.max(1, sec.h), 0, 1);
  }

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

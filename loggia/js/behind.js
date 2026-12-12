// Conservation — behind the planes. One painting on the conservator's bench at a time, on a white lab wall.
//   the bench      five tabs (roving tabindex, arrows, Home/End): choosing one strikes the work on the bench and hangs
//                  the next (d.change); the numbers roll, the rulers re-measure, the section redraws at once
//   lift           a range: the front plane turns up about its top edge (pose.hinge "top") on a critically damped
//                  spring, so it has weight but never bounces; a mouse can also lift it by dragging up the painting
//                  ("Lift"). Upright planes go to 40°. Ground (the hill, the pines) recedes, and turns edge-on to your
//                  eye in ten or fifteen degrees: Teodor stops it short of that (behind-section.js works out where), so
//                  nobody sees a plane from underneath. Each work remembers its own angle; a work just hung is lifted
//                  by the conservator, slowly, as far as he allows (the first one once you are there to see it)
//   show the cut   a switch (on): behind-hook.js hatches every part of every plane that the planes in front hide, draws
//                  the front plane's cut edge and its hinge, all in ultramarine. Only on a work that hangs: the marks
//                  are put away while the stagehands strike and hang, and come back on the new work
//   the numbers    Teodor's hidden shares from SCENES, as rolling figures with a hatched bar; a section from the side
//                  where the front plane turns as it lifts
//   twice          the Threshold's stair plane slides out from behind the painting to stand beside it (CSS), 99.9% rolls
//   calm           changes cut (instant), one frame per change; the lift and the switch still work
//   no WebGL2      the still of whichever work is on the bench; the numbers still hold
import { $, $$, calm, fine, clamp, onScreen, once, loopWhileVisible, addStage, glLife } from "./core.js";
import { Diorama, supported } from "./diorama.js";
import { SCENES, ORDER } from "./scenes.js";
import { HOOK, covers, NONE } from "./behind-hook.js";
import { Odometer } from "./behind-odo.js";
import { Section, edgeOn, edgeV, faceLight } from "./behind-section.js";

const DEG = Math.PI / 180;
const FIRST = "arch";
const SPRING = 7; // the lift's spring under a hand (1/s): critically damped, settles in about half a second
const SHOWING = 3.4; // and when the conservator lifts it to show you: slower, about a second and a half
const DROP = 10; // and lowered before the stagehands strike it
const SHADE = 0.46; // how deep the shade under a board lifted as far as it goes
const INK = [10 / 255, 47 / 255, 180 / 255]; // the conservator's ultramarine (--klein, the room's accent)
const WASH = [247 / 255, 247 / 255, 244 / 255]; // the lab's wall
const BOARD = [0.79, 0.76, 0.7]; // unpainted board
const BASE = "assets/scenes/";
const WORDS = ["none", "one", "two", "three", "four", "five"];

// what the room says about each work's front plane. covers: the share of the frame it covers, measured the way Teodor
// measured the hillside (40.5%) and the branch (12.6%): its alpha over the whole frame, at the large size
const WORKS = {
  arch: {
    front: "the hillside",
    covers: 40.5,
    alt: "The Threshold: a white marble staircase climbs a hill of poppies and cornflowers to a stone arch beside a cypress, under a deep blue sky with a thin moon.",
    desc: "The Threshold, in four planes: the sky and moon, the arch and cypress, a stair, and the hillside in front. The hillside carries its own painted stairs, so the stair plane behind it is 99.9% hidden; lift the hillside on its hinge and a second staircase stands behind it.",
  },
  valley: {
    front: "the branch",
    covers: 12.6,
    alt: "Noon: a river winds through a green valley towards blue mountains under tall summer clouds, with pines in the middle distance and a leafy branch across the front.",
    desc: "Noon, in four planes: the sky and ridges, the valley floor, the pines, and a branch in front. Lift the branch and the pines run on behind where it hung; under the pines the valley floor goes on too, 30.1% of it never seen.",
  },
  astronaut: {
    front: "the lookout",
    covers: 2.6,
    alt: "Above: an astronaut in an orange suit stands on a small rock floating over a sea of clouds, a huge cratered, ringed planet hanging in a teal sky.",
    desc: "Above, in four planes: the sky, the planet, the cloud sea, and the lookout on his rock in front. Lift him and the cloud sea goes on underneath; nearly half of the sky, 47.7%, is behind the planet and the clouds.",
  },
  fuji: {
    front: "the pines",
    plural: true,
    covers: 16.4,
    alt: "Winter Print: snow-capped Mount Fuji rises from snowfields under a sky of seigaiha, rows of overlapping wave-scales in indigo. A flock of cranes crosses the sky, and snowy pines lean in from the right.",
    desc: "Winter Print, in four planes: the seigaiha sky, Fuji and its snowfields, the cranes, and the pines in front. Lift the pines and the snowfields run on behind them; 14.7% of Fuji’s plane is never seen. The cranes glide, so the sky behind them is seen in its turn and is not marked.",
  },
  figure: {
    front: "the figure",
    covers: 22.0,
    alt: "The Reach: a gaunt, chalk-pale figure in a black cloak reaches out to the right, against a dark wall crossed by a shaft of light from high on the left.",
    desc: "The Reach, in two planes: a wall, and the figure in front of it. Lift him and the wall goes on behind his cloak: 22.0% of it is never seen.",
  },
};

// how far Teodor lets each front plane be lifted (degrees, in halves): the brief's 40 (the pines 30), and never past
// 82% of the angle at which some part of it turns edge-on to your eye. The conservator's own lift goes all the way.
const LIMIT = Object.fromEntries(ORDER.map((id) => [id, Math.min(id === "fuji" ? 30 : 40, Math.floor(edgeOn(SCENES[id]) * 0.82 * 2) / 2)]));

const cap1 = (s) => s[0].toUpperCase() + s.slice(1);
const fmt = (v) => `${+v.toFixed(1)}`; // 8.5, 12, 40
const verb = (W, one, many) => (W.plural ? many : one);
// where a plane hangs, for the section's text: depths to the hundredth, as Teodor gives them (the Threshold's stair
// comes down to 0.45, the hillside to 0.5), and "it" only once the picture plane has been named
const far = (z) => `${+Math.abs(z).toFixed(2)}`;
const side = (z) => (z < 0 ? "behind" : "in front of");
function hangs(P) {
  if (P.z != null) return P.z ? `hangs ${far(P.z)} ${side(P.z)} the picture plane` : "hangs on the picture plane";
  const { zTop: a, zBottom: b } = P;
  if (!a && !b) return "hangs on the picture plane";
  if (a && b && (a < 0) === (b < 0)) return `runs from ${far(a)} to ${far(b)} ${side(a)} the picture plane`;
  const from = a ? `${far(a)} ${side(a)} the picture plane` : "the picture plane";
  return `runs from ${from} to ${b ? `${far(b)} ${side(b)} it` : "it"}`;
}

export default function init(root) {
  const stage = $("[data-behind-stage]", root);
  if (!stage) return;
  const tablist = $("[data-behind-tabs]", root);
  const tabs = $$('[role="tab"]', tablist);
  const panel = $("#behind-work", root);
  const still = $("[data-behind-still]", root);
  const desc = $("[data-behind-desc]", root);
  const secText = $("[data-behind-section-text]", root);
  const range = $("[data-behind-lift]", root);
  const cutBtn = $("[data-behind-cut]", root);
  const live = $("[data-behind-live]", root);
  const read = Object.fromEntries($$("[data-behind-read]", root).map((el) => [el.dataset.behindRead, el]));
  const rows = $$("[data-behind-rows] tr", root);
  const legendWork = $(".behind__legend-work", root); // shown only without scripts, kept true all the same
  const names = rows.map((tr) => $("[data-behind-name]", tr));
  const figs = rows.map((tr) => new Odometer($("[data-behind-n]", tr), { digits: 2, decimals: 1, suffix: "%" }));
  const section = new Section($("[data-behind-section]", root));

  const state = {
    id: FIRST,
    cut: cutBtn.getAttribute("aria-checked") === "true",
    cutA: 0, // the marks, eased 0..1
  };
  // each work's front plane remembers its own angle (degrees): the conservator's, until a visitor's hand sets it.
  // The first work waits at rest for you to arrive (calm: already lifted).
  const want = Object.fromEntries(ORDER.map((id) => [id, id === FIRST && !calm ? 0 : LIMIT[id]]));
  const byHand = {}; // id → true once a visitor has lifted it (a quicker, lighter spring)
  const ang = {}; // id → the front plane's live angle (degrees)
  const vel = {}; // id → its angular speed (degrees/s)
  // the hook's uniforms: the Diorama reads this object at every draw, so it is changed in place
  const U = { uCov: NONE, uCut: 0, uHatch: 110, uAngle: 0, uShade: 1, uShadow: 0, uEdge: 1, uSpan: [0, 1], uInk: INK, uWash: WASH, uBoard: BOARD };
  const C = new Map(); // id → its covers, once built for this Diorama's tier
  let bound = null; // whose covers are bound
  let stageH = stage.clientHeight || 400;

  let d = null; // the Diorama, while the room is near
  let still2d = false; // no WebGL2: the stills
  const L = { building: null, stop: null, off: null };

  // ── the bench: choose a work ──
  let hangT = 0;
  function choose(id, { soon = false } = {}) {
    if (!SCENES[id]) return;
    if (id !== state.id) {
      state.id = id;
      paint(id);
      live.textContent = `${SCENES[id].title} is on the bench: ${WORDS[SCENES[id].layers.length]} planes.`;
    }
    clearTimeout(hangT);
    // arrowing along the tabs: the lamps follow the keys at once, the stagehands wait until you stop
    if (soon && !calm) hangT = setTimeout(() => hang(id), 240);
    else hang(id);
  }
  tablist.addEventListener("click", (e) => {
    const t = e.target.closest('[role="tab"]');
    if (t) choose(t.dataset.work);
  });
  tablist.addEventListener("keydown", (e) => {
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const j = step ? (i + step + tabs.length) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
    if (j < 0) return;
    e.preventDefault();
    tabs[j].focus();
    choose(tabs[j].dataset.work, { soon: true });
  });
  // a hand on its way to a tab: have that work's planes ready in this context
  for (const t of tabs) t.addEventListener("pointerenter", () => d?.load(t.dataset.work).catch(() => {}), { passive: true });

  // the still under the canvas: the painting whenever the canvas is not (no WebGL2, a lost context, far away).
  // Changed only then: while the canvas is live, a 2048 still nobody can see would be fetched for nothing
  function hangStill(id) {
    const sc = SCENES[id];
    if (still.dataset.work === id) return;
    still.dataset.work = id;
    still.srcset = `${BASE}${id}-still-s.webp 1280w, ${BASE}${id}-still-l.webp ${sc.frame[0]}w`;
    still.src = `${BASE}${id}-still-l.webp`;
    still.width = sc.frame[0];
    still.height = sc.frame[1];
    still.alt = WORKS[id].alt;
  }
  still.dataset.work = FIRST;

  // everything that names the work on the bench, at once
  function paint(id) {
    const sc = SCENES[id];
    const W = WORKS[id];
    const n = sc.layers.length;
    for (const t of tabs) {
      const on = t.dataset.work === id;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
    }
    panel.setAttribute("aria-labelledby", `behind-tab-${id}`);
    if (legendWork) legendWork.textContent = `: ${sc.title}`;
    if (!stage.classList.contains("is-live")) hangStill(id);
    read.size.textContent = `${sc.frame[0]} × ${sc.frame[1]} px`;
    read.count.textContent = `${n} planes`;
    read.front.textContent = still2d ? "Lifting needs WebGL2, which this browser does not offer." : `${cap1(W.front)}, hinged at ${verb(W, "its", "their")} top edge`;
    read.cap.hidden = LIMIT[id] >= 40;
    read.cap.textContent = `Teodor allows ${W.front} ${fmt(LIMIT[id])}°: any further and you would see ${W.plural ? "them" : "it"} from underneath.`;
    read.caption.textContent = `${sc.title} · back to front`;
    read.covers.textContent = `In front, ${W.front} ${verb(W, "covers", "cover")} ${W.covers.toFixed(1)}% of the frame.`;
    rows.forEach((tr, z) => {
      const P = sc.layers[z];
      tr.hidden = !P;
      if (!P) return;
      tr.classList.toggle("is-front", z === n - 1);
      tr.classList.toggle("is-zero", !P.hidden);
      tr.style.setProperty("--share", (P.hidden / 100).toFixed(3));
      tr.style.setProperty("--d", `${(z * 0.06).toFixed(2)}s`);
      names[z].textContent = P.label;
      figs[z].set(P.hidden, { delay: z * 0.06 });
    });
    rulers(sc);
    section.show(id);
    showWant();
    describe();
  }

  // the rulers measure the painting in its own pixels: a tick every 64, a longer one every 256
  const ticksX = $('[data-behind-ticks="x"]', root);
  const ticksY = $('[data-behind-ticks="y"]', root);
  const figX = $$("[data-behind-x]", root);
  const figY = $("[data-behind-y]", root);
  function rulers(sc) {
    const [W, H] = sc.frame;
    let dx = "", dy = "";
    for (let p = 0; p <= W; p += 64) dx += `M${p} 0v${p % 256 ? 4 : 8}`;
    for (let p = 0; p <= H; p += 64) dy += `M8 ${p}h${p % 256 ? -4 : -8}`;
    ticksX.setAttribute("d", `${dx}M${W} 0v8`);
    ticksY.setAttribute("d", `${dy}M8 ${H}h-8`);
    ticksX.ownerSVGElement.setAttribute("viewBox", `0 0 ${W} 8`);
    ticksY.ownerSVGElement.setAttribute("viewBox", `0 0 8 ${H}`);
    figX.forEach((el) => (el.textContent = String(Math.round((W * +el.dataset.behindX) / 4))));
    figY.textContent = String(H);
  }

  // ── lift the front plane ──
  const wanted = (id = state.id) => Math.min(want[id], LIMIT[id]);
  const stepOf = (id = state.id) => (LIMIT[id] < 20 ? 0.5 : 1);
  // a hand's drag is continuous; the figures (and the words) go by the range's steps
  const shown = () => Math.round(wanted() / stepOf()) * stepOf();
  function showWant() {
    const c = LIMIT[state.id];
    const step = stepOf();
    const v = shown();
    range.max = String(c);
    range.step = String(step);
    range.value = String(v);
    range.style.setProperty("--fill", `${((v / c) * 100).toFixed(2)}%`);
    read.deg.textContent = `${fmt(v)}°`;
    range.setAttribute("aria-valuetext", v ? `${fmt(v)} degrees of ${fmt(c)}` : "0 degrees, hanging as painted");
  }
  function setWant(v, { hand = false } = {}) {
    if (hand) byHand[state.id] = true;
    want[state.id] = v;
    showWant();
    describe();
    if (calm) settle();
  }
  range.addEventListener("input", () => setWant(+range.value, { hand: true }));

  // a mouse can take the front plane's free edge and lift it: drag up the painting (half its height lifts it as far
  // as Teodor allows)
  if (fine) {
    stage.dataset.cursor = "Lift";
    stage.classList.add("is-draggable");
    let drag = null;
    stage.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch" || e.button !== 0 || !d) return;
      drag = { id: e.pointerId, y: e.clientY, from: wanted() };
      stage.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });
    stage.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const c = LIMIT[state.id];
      setWant(clamp(drag.from + ((drag.y - e.clientY) / (stageH * 0.5)) * c, 0, c), { hand: true });
    });
    const end = (e) => drag && e.pointerId === drag.id && (drag = null);
    stage.addEventListener("pointerup", end);
    stage.addEventListener("pointercancel", end);
  }

  // ── show the cut ──
  cutBtn.addEventListener("click", () => {
    state.cut = !state.cut;
    cutBtn.setAttribute("aria-checked", String(state.cut));
    describe();
    if (calm) settle();
  });

  // ── the text equivalents of the painting and of the section, kept to what they show now ──
  let descT = 0;
  function describe() {
    clearTimeout(descT);
    descT = setTimeout(() => {
      const id = state.id;
      const W = WORKS[id];
      const sc = SCENES[id];
      const deg = shown();
      const lift = still2d ? "" : deg ? ` ${cap1(W.front)} ${verb(W, "is", "are")} lifted ${fmt(deg)} degrees on ${verb(W, "its", "their")} hinge.` : ` ${cap1(W.front)} ${verb(W, "hangs", "hang")} as painted.`;
      const cut = !still2d && state.cut ? " The cut is shown: paint hidden by the planes in front is hatched in ultramarine, and the front plane’s cut edge and hinge are drawn." : "";
      desc.textContent = W.desc + lift + cut;
      const planes = sc.layers.map((P, z) => `plane ${z} (${P.label}) ${hangs(P)}`);
      const turned = deg && !still2d ? `, turned up ${fmt(deg)} degrees about its top edge` : "";
      secText.textContent = `Seen from the side, in painting-heights, your eye 5 in front of the picture plane: ${planes.join("; ")}${turned}.`;
    }, 250);
  }

  // ── a frame ──
  // the front plane of every work: the one on the bench (and settled) at the angle asked for, every other at rest
  function turn(dt) {
    for (const id of ORDER) {
      const on = id === d.scene && !d.busy;
      const to = on ? wanted(id) : 0;
      let a = ang[id] ?? 0;
      let v = vel[id] ?? 0;
      if (a === to && !v) continue;
      if (dt > 0) {
        const h = Math.min(dt, 0.05);
        const k = !on ? DROP : byHand[id] ? SPRING : SHOWING;
        v += (k * k * (to - a) - 2 * k * v) * h;
        a += v * h;
        if (Math.abs(a - to) < 0.01 && Math.abs(v) < 0.05) (a = to), (v = 0);
      } else (a = to), (v = 0);
      ang[id] = a;
      vel[id] = v;
      const P = d.pose(SCENES[id].layers.length - 1, id);
      P.hinge = "top";
      P.angle = a * DEG;
    }
  }
  // a work's covers are bound only while nothing of the last work's is on show, so its marks never land on another's
  function bind(force = false) {
    const c = C.get(d.scene);
    if (bound === d.scene || !c) return;
    if (!force && (state.cutA > 0.002 || U.uShadow > 0.002)) return;
    U.uCov = c.cov;
    U.uSpan = c.span;
    bound = d.scene;
  }
  function uniforms(dt) {
    // the work whose front plane is off its mark: the one on the bench, or one lowered as it is struck
    let lid = d.scene;
    for (const id of ORDER) if ((ang[id] ?? 0) > (ang[lid] ?? 0)) lid = id;
    const a = (ang[lid] ?? 0) * DEG;
    const sc = SCENES[lid];
    U.uAngle = a;
    U.uShade = a ? 1 + (faceLight(sc, a) - 1) * 0.4 : 1;
    U.uEdge = a ? edgeV(sc, a) : 1;
    const shade = !d.busy && bound === lid ? SHADE * clamp((ang[lid] ?? 0) / LIMIT[lid]) : 0;
    const marks = state.cut && !d.busy && bound === d.scene ? 1 : 0;
    if (dt > 0) {
      const k = 1 - Math.exp(-9 * dt);
      U.uShadow += (shade - U.uShadow) * k;
      state.cutA += (marks - state.cutA) * k;
      if (Math.abs(shade - U.uShadow) < 0.002) U.uShadow = shade;
      if (Math.abs(marks - state.cutA) < 0.002) state.cutA = marks;
    } else {
      U.uShadow = shade;
      state.cutA = marks;
    }
    U.uCut = state.cutA;
    bind();
  }
  function frame(t, dt) {
    if (!d) return;
    turn(dt);
    uniforms(dt);
    d.render(t, dt);
    section.lift((ang[state.id] ?? 0) * DEG);
    if (!d.lost && !stage.classList.contains("is-live") && d.loaded(d.scene)) stage.classList.add("is-live");
  }
  // calm: jump to the state and draw once
  let pending = 0;
  function settle() {
    if (!d) return section.lift(wanted() * DEG);
    if (pending) return;
    pending = requestAnimationFrame(() => {
      pending = 0;
      if (!d) return;
      bind(true);
      turn(0);
      uniforms(0);
      d.render(performance.now() / 1000, 0);
      section.lift((ang[state.id] ?? 0) * DEG);
      if (!d.lost) stage.classList.add("is-live");
    });
  }

  // a work's covers: built once from its planes (behind-hook.js), bound at the next quiet frame
  function cover(id) {
    if (!d || C.has(id)) return;
    const dd = d;
    covers(id, { tier: d.tier, base: BASE })
      .then((c) => {
        if (d !== dd) return;
        C.set(id, c);
        if (calm) settle();
      })
      .catch(() => {});
  }

  // ── strike and hang ──
  function hang(id) {
    if (!d) return; // built later, with whatever is chosen by then
    cover(id);
    if (d.scene === id && !d.busy) return;
    const done = () => {
      // free the planes of works no longer on the bench (their images stay cached; coming back is quick)
      if (!d || state.id !== id || d.scene !== id) return;
      for (const o of ORDER) if (o !== id) d.unload(o);
      if (calm) settle();
    };
    d.change(id, { instant: calm }).then(done, () => {});
    if (calm) settle();
  }

  // ── the Diorama: made within ~1.5 screens, let go beyond ~2.5 (at most three contexts on the page) ──
  async function build() {
    if (d || L.building || still2d) return;
    if (!supported()) return toStill();
    const token = (L.building = {});
    const canvas = $(".stage__canvas", stage);
    try {
      const dd = new Diorama(canvas, { base: BASE, dpr: 1.5, transparent: true, overscan: 1, fit: "cover", hook: HOOK, uniforms: U });
      const id = state.id;
      await dd.show(id);
      if (L.building !== token) return void dd.destroy(); // walked away while it loaded
      d = dd;
      C.clear();
      bound = null;
      U.uCov = NONE;
      hatch();
      canvas.addEventListener("webglcontextlost", () => {
        stage.classList.remove("is-live");
        hangStill(state.id);
      });
      // under calm nothing redraws by itself: once the planes are back in the new context, draw the one frame again,
      // so the painting agrees with the lift and the switch under it (the covers are canvases of the room's own: the
      // engine uploads them afresh at that draw). Otherwise the next frame finds the planes in and goes live by itself
      canvas.addEventListener("webglcontextrestored", () => {
        if (!calm || d !== dd) return;
        dd.load(dd.scene).then(() => d === dd && settle(), () => {});
      });
      L.off = addStage(d, { hold: false, label: false });
      cover(id);
      if (d.scene !== state.id) hang(state.id); // chosen while it loaded
      if (calm) settle();
      else {
        frame(performance.now() / 1000, 0.016);
        L.stop = loopWhileVisible(stage, frame);
      }
    } catch (err) {
      if (L.building === token) toStill();
    } finally {
      if (L.building === token) L.building = null;
    }
  }
  function teardown() {
    L.building = null;
    if (!d) return;
    L.stop?.();
    L.off?.();
    L.stop = L.off = null;
    d.destroy();
    d = null;
    for (const k of Object.keys(ang)) ang[k] = vel[k] = 0;
    stage.classList.remove("is-live");
    hangStill(state.id);
    // a canvas whose context was let go can't have another: hang a fresh one for next time
    const old = $(".stage__canvas", stage);
    const fresh = document.createElement("canvas");
    fresh.className = old.className;
    fresh.setAttribute("aria-hidden", "true");
    old.replaceWith(fresh);
  }
  function toStill() {
    still2d = true;
    root.classList.add("behind--still");
    range.disabled = true;
    cutBtn.disabled = true;
    stage.classList.remove("is-draggable");
    delete stage.dataset.cursor;
    hangStill(state.id);
    paint(state.id);
  }
  // the hatch is laid at about one line every 5 px of screen, a little closer on a small painting
  function hatch() {
    const gap = clamp(stageH / 110, 3.6, 5.2);
    U.uHatch = stageH / gap;
  }
  glLife(root, build, teardown); // core: three live paintings at most
  if (window.ResizeObserver) {
    new ResizeObserver(([e]) => {
      stageH = e.contentRect.height || stageH;
      hatch();
      d?.resize();
      if (calm) settle();
    }).observe(stage);
  }

  // ── the first time you come in, the conservator lifts the front plane to show you ──
  if (!calm) {
    once(
      stage,
      () =>
        setTimeout(() => {
          if (!byHand[FIRST] && !want[FIRST]) {
            want[FIRST] = LIMIT[FIRST];
            if (state.id === FIRST) setWant(LIMIT[FIRST]);
          }
        }, 600),
      "0px 0px -30% 0px",
    );
  }

  twice(root);
  paint(state.id);
}

// ── the headline: the stair plane slides out from behind the painting to stand beside it; 99.9% rolls up ──
function twice(root) {
  const fig = $("[data-behind-twice-stage]", root);
  const btn = $("[data-behind-pull]", root);
  const label = $("[data-behind-pull-text]", root);
  const note = $("[data-behind-twice-desc]", root);
  const said = $("[data-behind-twice-live]", root);
  const where = $("[data-behind-twice-where]", root);
  const bigEl = $("[data-behind-big]", root);
  if (!fig || !bigEl) return;
  const big = new Odometer(bigEl, { digits: 2, decimals: 1, suffix: "%" });
  const OUT = "The Threshold as it hangs, its marble stairs painted on the hill. Beside it, pulled out from behind the hill, the stair plane on its own: the same staircase a second time, hatched in ultramarine.";
  const IN = "The Threshold as it hangs, its marble stairs painted on the hill. The stair plane is back in its place behind the hill, out of sight.";
  const pull = (out, { say = false } = {}) => {
    fig.classList.toggle("is-out", out);
    label.textContent = out ? "Put it back" : "Pull it out";
    if (note) note.textContent = out ? OUT : IN;
    if (!say) return; // the figure's own cue (as it comes into view) leaves the wall text as written
    if (where) where.textContent = out ? "Here it is, pulled out." : "It is back behind the hill.";
    if (said) said.textContent = out ? "The stair plane is pulled out beside the painting." : "The stair plane is back behind the hill.";
  };
  btn.hidden = false;
  btn.addEventListener("click", () => pull(!fig.classList.contains("is-out"), { say: true }));
  if (calm) return;
  // the plane slides out only when it is pulled: turned across the phone's breakpoint (the figure goes from side by
  // side to stacked), it is simply where it now lies, never carried across the screen to get there
  const phone = matchMedia("(max-width: 699px)");
  phone.addEventListener?.("change", () => {
    fig.classList.add("is-instant");
    requestAnimationFrame(() => requestAnimationFrame(() => fig.classList.remove("is-instant")));
  });
  // the figure rolls up from nothing the moment it comes into view (from just before, so its first sight is already
  // moving): it may be read at once, at the foot of the screen, and must never be found standing at a figure that is
  // not Teodor's. The stair plane waits in its place behind the hill until you are there to see it come out (on a
  // phone the figure is a screen below its number, so each keeps its own cue)
  pull(false);
  big.set(0, { instant: true });
  once(bigEl, () => big.set(99.9), "48px 0px");
  once(fig, () => pull(true), "0px 0px -28% 0px");
}

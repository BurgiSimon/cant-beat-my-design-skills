// Tine & Gall · the bath lab (SPEC 5.12; private). Mounts the engine full-screen without the site.
//
//   ?plate=3&T=0.8        a plate at T (T=rest: its finished state; T=mid: mid-scrub)
//   ?dry=1                the print (dry, mirrored)
//   ?from=2&to=3&P=0.3    a plate change at transition progress P
//   ?front=pour|pull|skim|rewet|label&f=0.5   a front pinned at progress f (0..1 of its whole run); fx, fy: press point
//                         as tray fractions (pull, rewet)
//   ?grid=1               thumbnails of every plate at rest, 16:10 and 9:19.5
//   ?heat=1               round-trip error heatmap of the comb-tip and stroke inverses at T (and the worst over all T)
//   ?q=high|medium|low    tier;  ?calm=1;  ?clock=4.1 (the intro clock, cover only);  ?win=x,y window parallax
//   ?ladder=1..3          walk the FPS ladder down to that level first (slow frames fed to the monitor)
//   ?shoot=1              deterministic clock, no controls; window.__lab.done resolves when the state is drawn
//   ?scene=...            a scripted exercise of the part-2 API (stylus, drops, sheets, rows, isolate, night, loupe,
//                         gall, proof, finale, yours, capture, lost...): see tools/lab-scenes.js
// Keys (live): left/right plate, up/down T, space play T, d dry, h heat, g grid, p pull, r re-wet, s skim, o pour.
import { createBath } from "../js/bath/engine.js";
import { buildPlate, budgetFor, PLATES } from "../js/bath/plates.js";
import { OP, activation, roundTripError, needsIteration, HOUSE } from "../js/bath/ops.js";
import { runScene } from "./lab-scenes.js";

const Q = new URLSearchParams(location.search);
const num = (k, d) => (Q.has(k) && Q.get(k) !== "" && !isNaN(+Q.get(k)) ? +Q.get(k) : d);
const shoot = Q.get("shoot") === "1";
if (shoot) document.documentElement.classList.add("shoot");

const MID = [1.0, 0.42, 0.6, 0.42, 0.63, 0.6, 0.72];
const restT = (id) => (id === 0 ? 1.7 : PLATES[id].H - 1.1);
const pickT = (id, v) => (v === "rest" || v == null ? restT(id) : v === "mid" ? MID[id] : +v);

const canvas = document.getElementById("bath");
const heat = document.getElementById("heat");
const cap = document.getElementById("cap");
const hudPlate = document.getElementById("hud-plate");
const hudT = document.getElementById("hud-t");
const hudTv = document.getElementById("hud-t-val");

const bath = createBath(canvas, { tier: Q.get("q") || "high", calm: Q.get("calm") === "1", monitor: Q.has("ladder") });
window.__lab = { bath };

function trayRect(W, H) {
  return W <= 720 ? { x: 10, y: 48, w: W - 20, h: H - 48 - 10 } : { x: 20, y: 56, w: W - 40, h: H - 56 - 28 };
}
let tray = trayRect(innerWidth, innerHeight);
bath.setTray(tray);

const state = {
  plate: Math.round(num("plate", 0)),
  T: 0,
  dry: Q.get("dry") === "1",
  heat: Q.get("heat") === "1",
  playing: false,
};
state.T = pickT(state.plate, Q.get("T"));
if (state.dry) bath.setSkin(0);
if (Q.has("clock")) bath.setIntro({ clock: num("clock", 4.9) });
if (Q.has("win")) { const [x, y] = Q.get("win").split(",").map(Number); bath.pointer({ x: (x / 0.08 + 0.5) * innerWidth, y: (y / 0.08 + 0.5) * innerHeight }); }

let clock = 10;
const tick = (dt = 1 / 60) => { clock += dt; bath.frame(clock, dt); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const microtasks = () => new Promise((r) => setTimeout(r, 0));

function pushScroll() {
  if (Q.has("from")) {
    const a = num("from", 2), b = num("to", 3), P = num("P", 0.5);
    const lift = smooth(0.54, 0.92, P);
    // reduced motion shows each plate at its final T (SPEC 4); otherwise the incoming plate blooms as it is uncovered
    if (Q.get("calm") === "1") bath.setScroll({ a, Ta: restT(a), b, Tb: restT(b), P });
    else bath.setScroll({ a, Ta: restT(a) + 0.1 + P, b, Tb: -0.35 * (1 - lift), P });
  } else {
    bath.setScroll({ a: state.plate, Ta: state.T, b: null, Tb: 0, P: 0 });
  }
}
function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

// ── captions ──────────────────────────────────────────────────────────────────────────────────────────────────
function recipe(id) { const tier = Q.get("q") || "high"; return buildPlate(id, tray.w / tray.h, { budget: budgetFor(tier), tier, px: tray.h }); }
function caption(extra = "") {
  const id = Q.has("from") ? `${num("from", 2)} → ${num("to", 3)}` : state.plate;
  const r = recipe(Q.has("from") ? num("to", 3) : state.plate);
  const P = PLATES[Q.has("from") ? num("to", 3) : state.plate];
  const pigs = r.palette.map((h) => HOUSE[h]?.no).join("/");
  const w = Math.round(tray.w), h = Math.round(tray.h);
  const parts = [
    `PL. ${id} · ${P.pattern}`,
    Q.has("from") ? `P ${num("P", 0.5).toFixed(2)}` : `T ${state.T.toFixed(3)}`,
    `${r.stats.ops} OPS · ${r.stats.drops} DROPS`,
    `PIGMENTS ${pigs}${r.ground === 15 ? " ON SIZE" : ""}`,
    `TRAY ${w}×${h} · ${(w / h).toFixed(2)}`,
    state.dry ? "PRINT" : "BATH",
  ];
  if (bath.stats.level) parts.push(`LADDER LEVEL ${bath.stats.level}`);
  if (extra) parts.push(extra);
  cap.innerHTML = parts.map((s, i) => `<span${/FAIL/.test(s) ? ' class="fail"' : ""}>${s}</span>`).join("");
  hudPlate.textContent = `Pl. ${id}`;
  hudT.value = state.T;
  hudTv.textContent = state.T.toFixed(3);
}

// ── round-trip heatmap (CPU, the same algorithm as the GLSL walk) ──────────────────────────────────────────────
function inFlight(ops, T) { return ops.filter((op) => needsIteration(op) && !op.clock && (() => { const a = activation(op, T, 0); return a > 0 && a < 1; })()); }
function worstError(r, T, step) {
  let worst = 0;
  const A = tray.w / tray.h;
  for (const op of inFlight(r.ops, T)) {
    const a = activation(op, T, 0);
    for (let y = 0; y <= 1; y += step) for (let x = 0; x <= A; x += step) worst = Math.max(worst, roundTripError(op, a, x, y));
  }
  return worst * tray.h;
}
function drawHeat() {
  if (!state.heat) { heat.style.display = "none"; return ""; }
  const r = recipe(state.plate);
  const cell = 3;
  const gw = Math.ceil(tray.w / cell), gh = Math.ceil(tray.h / cell);
  heat.width = gw; heat.height = gh;
  Object.assign(heat.style, { display: "block", left: `${tray.x}px`, top: `${tray.y}px`, width: `${tray.w}px`, height: `${tray.h}px` });
  const ctx = heat.getContext("2d");
  const img = ctx.createImageData(gw, gh);
  const ops = inFlight(r.ops, state.T);
  let now = 0;
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      const x = ((i + 0.5) * cell) / tray.h, y = ((j + 0.5) * cell) / tray.h;
      let e = 0;
      for (const op of ops) e = Math.max(e, roundTripError(op, activation(op, state.T, 0), x, y));
      const px = e * tray.h;
      now = Math.max(now, px);
      // log ramp: 1e-4 px black, 0.01 px indigo, 0.25 px (the reject line) red, beyond: white
      const k = Math.min(1, Math.max(0, (Math.log10(Math.max(px, 1e-5)) + 4) / 3.4));
      const o = (j * gw + i) * 4;
      img.data[o] = 255 * Math.min(1, k * 1.6);
      img.data[o + 1] = 255 * Math.max(0, k * 2.2 - 1.3);
      img.data[o + 2] = 255 * Math.max(0, Math.sin(k * Math.PI) * 0.8);
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  let worst = 0;
  for (let T = r.tMin; T <= r.tEnd; T += 0.02) worst = Math.max(worst, worstError(r, T, 0.012));
  const pass = worst <= 0.25;
  return `ROUND-TRIP ${ops.length ? now.toExponential(1) + " PX AT T" : "NO TIP IN FLIGHT AT T"} · WORST ${worst.toExponential(1)} PX OVER ALL T · ${pass ? "PASS" : "FAIL"} (≤ 0.25 PX)`;
}

// ── fronts pinned at a progress ───────────────────────────────────────────────────────────────────────────────
async function pinFront(kind, f) {
  const fx = num("fx", 0.38), fy = num("fy", 0.55);
  const x = tray.x + tray.w * fx, y = tray.y + tray.h * fy;
  if (kind === "pour") {
    bath.setIntro({ pour: 0, outline: 1 });
    pushScroll(); tick();
    bath.runFront("pour", { duration: 1 });
    tick(0); tick(f * 1);
  } else if (kind === "skim") {
    pushScroll(); tick();
    bath.runFront("skim", { duration: 0.6 });
    tick(0); tick(f * 0.6);
  } else if (kind === "label") {
    pushScroll(); tick();
    const w = Math.min(560, tray.w * 0.5), h = Math.min(380, tray.h * 0.6);
    bath.runFront("label", { x: tray.x + (tray.w - w) / 2, y: tray.y + (tray.h - h) / 2, w, h, duration: 0.6 });
    tick(0); tick(f * 0.6);
  } else if (kind === "pull") {
    pushScroll(); tick();
    const total = 0.55 + 0.7, at = f * total;
    bath.runFront("pull", { x, y });
    tick(0);
    if (at <= 0.55) tick(at);
    else { tick(0.55); await microtasks(); tick(0); tick(at - 0.55); }
  } else if (kind === "rewet") {
    bath.setSkin(0); state.dry = true;
    pushScroll(); tick();
    bath.runFront("rewet", { x, y });
    tick(0); tick(f * 0.9);
  }
}

// ── the thumbnail grid ────────────────────────────────────────────────────────────────────────────────────────
async function grid() {
  document.getElementById("grid").style.display = "block";
  const rows = document.getElementById("grid-rows");
  const W = innerWidth, H = innerHeight;
  const sets = [
    { name: "16:10 · landscape tray", rect: trayRect(1440, 900), thumbH: 150 },
    { name: "9:19.5 · portrait tray (phones)", rect: (() => { const h = H - 80, w = Math.round(h * 0.477); return { x: Math.round((W - w) / 2), y: 40, w, h }; })(), thumbH: 300 },
  ];
  for (const set of sets) {
    // the landscape set is drawn at its true aspect, scaled into the viewport, centred (the mirror needs it centred)
    let r = set.rect;
    if (r.w > W - 40 || r.h > H - 80) { const k = Math.min((W - 40) / r.w, (H - 80) / r.h); r = { w: Math.round(r.w * k), h: Math.round(r.h * k) }; r.x = Math.round((W - r.w) / 2); r.y = 40; }
    bath.setTray(r);
    await wait(260);
    const h2 = document.createElement("h2"); h2.textContent = set.name; rows.appendChild(h2);
    const row = document.createElement("div"); row.className = "row"; rows.appendChild(row);
    for (let id = 0; id < 7; id++) {
      bath.setScroll({ a: id, Ta: restT(id), b: null, P: 0, snap: true });
      tick(); tick();
      const c = document.createElement("canvas");
      const th = set.thumbH, tw = Math.round(th * r.w / r.h);
      c.width = tw * devicePixelRatio; c.height = th * devicePixelRatio;
      c.style.width = `${tw}px`; c.style.height = `${th}px`;
      const k = canvas.width / innerWidth;
      c.getContext("2d").drawImage(canvas, r.x * k, r.y * k, r.w * k, r.h * k, 0, 0, c.width, c.height);
      const fig = document.createElement("figure");
      fig.appendChild(c);
      const fc = document.createElement("figcaption");
      fc.innerHTML = `PL. ${id} · <i>${PLATES[id].name}</i>`;
      fig.appendChild(fc);
      row.appendChild(fig);
    }
  }
}

// ── run ───────────────────────────────────────────────────────────────────────────────────────────────────────
async function still() {
  pushScroll();
  tick();
  await bath.ready.catch((e) => { cap.textContent = String(e); });
  // the ladder steps after 3 s under 45 fps: feed it 20 fps frames until it reaches the level asked for
  for (let i = 0; i < 400 && bath.stats.level < num("ladder", 0); i++) tick(1 / 20);
  if (Q.get("grid") === "1") { await grid(); return; }
  if (Q.has("scene")) { caption(await runScene(Q.get("scene"), lab)); return; }
  if (Q.has("front")) await pinFront(Q.get("front"), num("f", 0.5));
  else {
    pushScroll();
    for (let i = 0; i < Math.max(1, num("frames", 2)); i++) tick();
  }
  caption(drawHeat());
}
const lab = { bath, tick, num, Q, pushScroll, state, tray: () => tray };

async function live() {
  pushScroll();
  tick();
  await bath.ready.catch((e) => { cap.textContent = String(e); });
  if (Q.get("grid") === "1") { await grid(); return; }
  if (Q.has("scene")) caption(await runScene(Q.get("scene"), lab));
  else if (Q.has("front")) await pinFront(Q.get("front"), num("f", 0.5));
  if (!Q.has("scene")) caption(drawHeat());
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (state.playing) {
      state.T += dt * 0.25;
      if (state.T > restT(state.plate) + 0.1) state.T = -0.35;
      caption();
    }
    if (!Q.has("from") && !Q.has("front") && !Q.has("scene")) pushScroll();
    clock = now / 1000;
    bath.frame(clock, dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

addEventListener("keydown", (e) => {
  const k = e.key;
  if (k === "ArrowRight" || k === "ArrowLeft") { state.plate = (state.plate + (k === "ArrowRight" ? 1 : 6)) % 7; state.T = restT(state.plate); }
  else if (k === "ArrowUp") state.T += e.shiftKey ? 0.2 : 0.02;
  else if (k === "ArrowDown") state.T -= e.shiftKey ? 0.2 : 0.02;
  else if (k === " ") state.playing = !state.playing;
  else if (k === "d") { state.dry = !state.dry; bath.setSkin(state.dry ? 0 : 1); }
  else if (k === "h") state.heat = !state.heat;
  else if (k === "g") { location.search = "?grid=1"; return; }
  else if (k === "p") { bath.runFront("pull", { x: tray.x + tray.w * 0.38, y: tray.y + tray.h * 0.55 }).then(() => { state.dry = true; }); }
  else if (k === "r") { bath.runFront("rewet", { x: tray.x + tray.w * 0.6, y: tray.y + tray.h * 0.4 }).then(() => { state.dry = false; }); }
  else if (k === "s") bath.runFront("skim");
  else if (k === "o") { bath.setIntro({ pour: 0 }); bath.runFront("pour"); }
  else return;
  e.preventDefault();
  caption(drawHeat());
});
hudT.addEventListener("input", () => { state.T = +hudT.value; caption(drawHeat()); });
addEventListener("resize", () => { bath.resize(); tray = trayRect(innerWidth, innerHeight); bath.setTray(tray); });
addEventListener("pointermove", (e) => bath.pointer({ x: e.clientX, y: e.clientY, down: e.buttons > 0, inside: true, t: e.timeStamp / 1000 }));

window.__lab.done = shoot ? still() : live();

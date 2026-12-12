// Loggia — Room III — Winter Print (fuji), guide 104, cue Order: pull the print.
//
// A sheet of washi hangs on the wall with its kentō marks. The four blocks are printed onto it in order, back to
// front, each only where the blocks after it will not cover (print-press.js). The cursor is a baren: press and rub,
// and the block's ink comes up through its grain; at 85% the printer's last firm passes finish it. The paper is lifted
// for the next block and laid back down a few px off its marks, and nudged into its kentō in three steps (the
// registration flicker). "Pull this block" rubs it in one go. After the fourth, the seal; then the impression lifts
// off and the painting underneath it is live (a Diorama framed exactly as the print), its cranes fly off by their
// route, and come back with the snow once the visitor has kept still for 8 s.
//   no JS:   the sheet is the finished print (the still), the blocks listed in their order with what each carries
//   calm:    the same, with the four progressive proofs drawn into the list (again if they grow); nothing moves
//   no WebGL2: the print stays a print (it is already the painting, exactly)
import { $, $$, calm, fine, clamp, damp, onScreen, loopWhileVisible, addStage, tilt, pointer, glLife } from "./core.js";
import { Diorama, supported, pickTier, preload, routeOf } from "./diorama.js";
import { SCENES } from "./scenes.js";
import { Press, BLOCKS, ID, OVER, small, covers } from "./print-press.js";
import { canvas, paintWashi, paintWood } from "./print-paper.js";
import * as sfx from "./print-sound.js";

const SC = SCENES[ID];
const NAMES = SC.layers.map((L) => L.label); // Seigaiha sky · Fuji · Cranes · Pines
const DONE_AT = 0.8; // how much of a block must have printed before the printer finishes it (the rest fills in)
const BITE = 0.4; // how much ink one touch of the baren draws up, before the grain decides
const FULL = 0.5; // the pressure at which a part of the block counts as printed: one firm pass does it
const TAKE = 0.42; // s: the last firm passes
// CSS px, whole: where the paper first lands off its marks for each block (it is nudged home a third at a time)
const REG = [[6, -4], [-5, 4], [4, 5], [-6, -3]];
const STEP = 120; // ms: each of the three nudges into the kentō
const SHEET = [241, 233, 215]; // the washi, a little warmer than the wall
// the most the live painting turns with the pointer (look, -1..1): what the overscan (OVER) leaves room for at its
// nearest plane's corners, with the shell's swing on top; checked at all four corners
const LOOK = [0.4, 0.3];
// the scene's clock while the impression lifts off: held, so nothing in the painting stirs (its shader life is off
// until the cranes come back). Any value does: the cranes' own drift at it is measured and taken out (settle())
const HELD = 209.44;
const FADE = 1.4; // s: the impression lifting off (the only fade)
const STILL = 8; // s of stillness before the cranes come back
const KEPT = "loggia:print:impressions";

export default function init(root) {
  const el = {
    sheet: $(".print__sheet", root),
    stage: $(".print__stage", root),
    still: $(".print__still", root),
    paper: $(".print__paper", root),
    tooth: $(".print__tooth", root),
    ghost: $(".print__ghost:not(.print__ghost--press)", root),
    ghostPress: $(".print__ghost--press", root),
    ink: $(".print__ink", root),
    pencil: $(".print__pencil", root),
    blocks: $$(".print__block", root),
    thumbs: $$(".print__thumb", root),
    states: $$(".print__block-state", root),
    status: $(".print__status", root),
    meter: $(".print__meter i", root),
    pull: $(".print__pull", root),
    pullLabel: $(".print__pull-label", root),
    how: $(".print__how", root),
  };
  if (!el.sheet || !el.stage) return;
  washi(el);
  hush(root, el);
  if (calm) return proofs(root, el);
  press(root, el);
}

// ── the sheet: painted washi, again whenever its size changes; and its tooth, laid over whatever is printed on it ──
function washi(el) {
  let last = "";
  let timer = 0;
  const paint = () => {
    const r = el.sheet.getBoundingClientRect();
    const s = el.stage.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const key = `${Math.round(r.width)}x${Math.round(r.height)}@${dpr}`;
    if (key === last || r.width < 2) return;
    last = key;
    const o = { seed: 104, unit: dpr };
    paintWashi(el.paper, r.width * dpr, r.height * dpr, { ...o, color: SHEET });
    // ink lies in the paper, not on it: the same sheet again in neutral grey (its formation, fibres and flecks, and
    // nothing else), of which the part under the image is kept and blended over the print and the live painting
    // alike, so the hand-over between them stays exact
    if (el.tooth) {
      const g = paintWashi(canvas(1, 1), r.width * dpr, r.height * dpr, { ...o, color: [128, 128, 128] });
      el.tooth.width = Math.round(s.width * dpr);
      el.tooth.height = Math.round(s.height * dpr);
      const x = el.tooth.getContext("2d");
      x.drawImage(g, (s.left - r.left) * dpr, (s.top - r.top) * dpr, s.width * dpr, s.height * dpr, 0, 0, el.tooth.width, el.tooth.height);
    }
    el.sheet.classList.add("has-paper");
  };
  new ResizeObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(paint, last ? 180 : 0);
  }).observe(el.sheet);
}

// ── the status speaks only while the room is in view: what it comes to say before then (the blocks inked a screen
// away, the proofs under calm) is there to be read once the visitor is here, not announced from rooms away ──
function hush(root, el) {
  el.status.setAttribute("aria-live", "off");
  onScreen(root, (on) => el.status.setAttribute("aria-live", on ? "polite" : "off"), "0px");
}

// the planes, once the room is near (shared with every other Diorama on the page: decoded once)
function planes(tier) {
  return preload([ID], { tier });
}

// ── the list's small canvases: the blocks as cut (kind "block") or the proofs after each (kind "proof"), painted again
// whenever the layout would show them larger than they were painted ──
function thumbs(el, imgs, kind) {
  let painted = 0;
  let timer = 0;
  const paint = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const css = el.thumbs[0]?.getBoundingClientRect().width || 0;
    if (css < 2) return;
    const w = Math.max(kind === "proof" ? 160 : 120, Math.round(css * dpr));
    if (w <= painted * 1.08) return;
    painted = w;
    const h = Math.round((w * SC.frame[1]) / SC.frame[0]);
    for (const [k, c] of el.thumbs.entries()) {
      if (kind === "proof") {
        c.width = w;
        c.height = h;
        const x = c.getContext("2d");
        x.fillStyle = `rgb(${SHEET.join(",")})`;
        x.fillRect(0, 0, w, h);
        x.drawImage(small(imgs, k, w, h, "proof"), 0, 0);
        continue;
      }
      // the block as cut: pale cherry, the carved-away ground a shade lower, the printing face inked, in reverse
      paintWood(c, w, h, 3 + k * 5);
      const x = c.getContext("2d");
      x.save();
      x.translate(w, 0);
      x.scale(-1, 1);
      // the relief stands proud of the cleared ground: a hairline of shadow along its edges
      x.shadowColor = "rgba(58, 38, 18, 0.45)";
      x.shadowBlur = 1.5 * dpr;
      x.shadowOffsetX = -0.6 * dpr;
      x.shadowOffsetY = 0.8 * dpr;
      x.drawImage(small(imgs, k, w, h, "ink"), 0, 0);
      x.restore();
    }
  };
  paint();
  new ResizeObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(paint, 200);
  }).observe(el.thumbs[0]);
}

// ── calm: the finished print on the sheet, and the four proofs pulled after each block ──
function proofs(root, el) {
  root.classList.add("is-proofs");
  el.status.textContent = "Four proofs, pulled after each block, back to front. The last block printed is the nearest.";
  const off = onScreen(
    root,
    (near) => {
      if (!near) return;
      off();
      planes(pickTier())
        .then((imgs) => {
          root.classList.add("has-proofs"); // the proofs' canvases take their place first, then are measured
          thumbs(el, imgs, "proof");
        })
        .catch(() => {});
    },
    "150% 0px",
  );
}

// ── the press ──
function press(root, el) {
  root.classList.add("is-press");
  el.pull.hidden = false;
  // the sheet starts blank, so the still is only wanted if the blocks never come: not fetched until then, and
  // silent (the figcaption is the text equivalent of the sheet while it is printed)
  const kept = el.still ? { src: el.still.getAttribute("src"), srcset: el.still.getAttribute("srcset"), alt: el.still.alt } : null;
  if (el.still) {
    el.still.removeAttribute("srcset");
    el.still.removeAttribute("src");
    el.still.alt = "";
  }
  const HOW = fine
    ? "Press and rub the sheet to print the block on the bench, or pull it in one go."
    : "Rub the sheet with a finger to print the block on the bench, or pull it in one go.";
  el.how.textContent = HOW;
  setPull(el, "Pull this block", true);
  states(el, -1);

  const tier = pickTier();
  const [FW, FH] = SC.frame;
  const W = tier === "l" ? FW : Math.round((FW * 1280) / 2048);
  const H = tier === "l" ? FH : Math.round((FH * 1280) / 2048);

  let pr = null; // the Press, once the planes are in
  let phase = "wait"; // wait → land → bench (→ pull) → take → land … → seal → live (or "done" without WebGL)
  let at = 0; // ms: when the phase began
  let landAt = 0; // ms: when the paper was first seen off its marks (the first frame after it was laid down)
  let landStep = -1;
  let impressions = 0;
  try {
    impressions = +localStorage.getItem(KEPT) || 0;
  } catch {}

  // ── the baren ──
  const rub = { down: false, id: -1, pts: [], last: null, rect: null, quiet: 0, speed: 0 };
  let covDirty = false;
  let covAt = 0;
  let pull = null; // { route, r, p, dur, last }
  let take = 0;

  // ── the live painting ──
  let d = null;
  let cv = null;
  let ready = false;
  let glFailed = !supported();
  let unstage = null;
  let lt = 0; // s since the impression began to lift off
  let still = 0; // ms: since when the visitor has kept still (for the cranes; wall time, so a slow frame rate never stretches it)
  let seen = { t: 0, y: 0 }; // the pointer's last move and the scroll, as last seen
  let cranes = "rest"; // rest → away → gone → back → settle → home (and the picture has its life)
  let cranesAt = 0;
  let detailFrom = 0;
  let fix = [0, 0]; // the cranes' pose that holds them on their marks while the clock is held
  const hover = { on: false, x: 0, y: 0 };
  const routeOut = routeOf(SC.layers[2]); // the cranes leave by their route (they track out to the right)
  const [cx, , cw] = SC.layers[2].box;
  const routeIn = -(cx + cw) - 0.2; // and come back from the other wing, having gone round

  function phaseTo(p) {
    phase = p;
    at = performance.now();
  }

  // ── loading: the planes and the cover masks, then the press makes ready in idle moments ──
  let loading = null;
  function warm() {
    if (!loading) {
      // the room is near: the blocks are inked now (until then the status keeps the room's own sentence)
      say(el, "Inking the blocks.");
      loading = Promise.all([planes(tier), covers()])
        .then(([imgs, masks]) => {
          pr = new Press(imgs, el.ink, { W, H, masks });
          thumbs(el, imgs, "block");
          return pr.prepare().then(() => {
            root.classList.add("is-inked");
            land(0);
          });
        })
        .catch(() => {
          // the blocks never came: the sheet shows the print as it is
          root.classList.remove("is-press");
          el.pull.hidden = true;
          el.how.textContent = "";
          if (kept) {
            if (kept.srcset) el.still.setAttribute("srcset", kept.srcset);
            el.still.src = kept.src;
            el.still.alt = kept.alt;
          }
          say(el, "The blocks could not be inked here: the sheet shows the finished print.");
        });
    }
    makeLive();
  }
  glLife(root, warm, dropLive); // core: three live paintings at most

  // ── the Diorama: made when the room is near, so it is ready the moment the print is ──
  function makeLive() {
    if (d || glFailed) return;
    cv = document.createElement("canvas");
    cv.className = "stage__canvas print__live";
    cv.setAttribute("aria-hidden", "true");
    el.tooth ? el.stage.insertBefore(cv, el.tooth) : el.stage.append(cv);
    try {
      d = new Diorama(cv, { base: "assets/scenes/", dpr: 1.5, overscan: OVER, fit: "contain", tier });
    } catch {
      cv.remove();
      cv = null;
      glFailed = true;
      return;
    }
    // no life until the cranes come back: the live picture starts as still as the print it replaces
    d.detail = 0;
    ready = false;
    const mine = d;
    d.show(ID)
      .then(() => {
        if (d !== mine) return;
        ready = true;
        // a first frame while it is still hidden, so the shaders are compiled and the planes are on the GPU before
        // the lift needs them (the lift's first frame is then as quick as any other)
        d.render(HELD, 0);
        if (phase === "live") showLive(true);
      })
      .catch(() => {
        if (d === mine) dropLive(), (glFailed = true);
      });
    cv.addEventListener("webglcontextlost", () => el.stage.classList.remove("is-live"));
    cv.addEventListener("webglcontextrestored", () => phase === "live" && showLive(true));
  }
  function dropLive() {
    if (!d) return;
    unstage?.();
    unstage = null;
    d.destroy();
    cv.remove();
    d = cv = null;
    ready = false;
    el.stage.classList.remove("is-live");
  }
  new ResizeObserver(() => d?.resize()).observe(el.stage);

  // ── the blocks ──
  function rubbable(on) {
    el.sheet.classList.toggle("is-rubbable", on);
    if (on) el.stage.setAttribute("data-cursor", "Rub");
    else el.stage.removeAttribute("data-cursor");
  }
  // the paper is laid on block k a few px off its marks: from the next frame it is nudged home (tick)
  function land(k) {
    if (pr.k !== k) pr.bench(k);
    pr.ghost(el.ghost);
    pr.ghost(el.ghostPress, el.ghost);
    states(el, k);
    say(el, `Block ${k + 1} of ${BLOCKS} · ${NAMES[k]}`);
    setPull(el, "Pull this block", true);
    meter(el, 0, true);
    covDirty = false;
    landAt = 0;
    landStep = 0;
    reg(root, REG[k]);
    root.classList.add("is-landing");
    rubbable(true);
    phaseTo("land");
  }
  function finish() {
    phaseTo("take");
    take = 0;
    pull = null;
    el.sheet.classList.toggle("is-pressing", rub.down);
    setPull(el, "Pull this block", true);
  }
  function printed() {
    pr.commit();
    const k = pr.k;
    if (k < BLOCKS) return land(k);
    states(el, BLOCKS);
    meter(el, 1);
    seal();
  }
  function seal() {
    impressions++;
    try {
      localStorage.setItem(KEPT, String(impressions));
    } catch {}
    el.pencil.textContent = `Impression ${impressions}`;
    el.sheet.classList.add("is-sealed");
    rubbable(false);
    sfx.knock(true);
    if (!fine) navigator.vibrate?.(12);
    say(el, `Four blocks, in register, and sealed. Impression ${impressions}.`);
    phaseTo("seal");
  }
  function lift() {
    if (glFailed) {
      phaseTo("done");
      el.how.textContent = "The impression is finished. Print it again to pull another.";
      return setPull(el, "Print it again", false);
    }
    if (!d) makeLive();
    if (!ready) return; // waits in "seal" until the Diorama is in
    lt = 0;
    still = performance.now();
    cranes = "rest";
    phaseTo("live");
    showLive(false);
    setPull(el, "Print it again", false);
    el.how.textContent = fine
      ? "Move across the print: its blocks part in the order they were printed."
      : tilt.on
        ? "Tilt the phone: the blocks part in the order they were printed."
        : "";
  }
  // the first frame drawn exactly as the print, then the impression lifts off it (or, coming back, it is simply there)
  function showLive(now) {
    if (!d || !ready) return;
    d.set({ look: [0, 0], push: 0, explode: 0, light: [0.5, 0.5, 0], wind: 0 }, true);
    if (!unstage) d.set({ swing: 0 }); // not the shell's yet: it swings the planes once the stage is registered below
    if (cranes === "home" || cranes === "settle") d.detail = 1; // made again after they came back: alive at once
    if (cranes === "rest") settle(); // draws the first frame as it measures
    else pose(), d.render(clock(), 0);
    pose();
    el.stage.classList.toggle("is-cut", now);
    el.stage.classList.add("is-live");
    if (!unstage) unstage = addStage(d, { hold: true, label: true });
  }
  // the cranes glide on the scene's clock (diorama.js drifts their plane a little, by itself); at the held clock they
  // would sit a fraction of a px off where the print has them. At rest every plane lands on the sky's point of the same
  // frame uv, so the difference between the two projections is that drift: hold the cranes against it
  function settle() {
    const P = d.pose(2);
    P.x = P.y = P.roll = 0;
    d.detail = 0;
    d.render(HELD, 0);
    const [bx, by, bw, bh] = SC.layers[2].box;
    const a = d.project(2, bx + bw / 2, by + bh / 2);
    const b = d.project(0, bx + bw / 2, by + bh / 2);
    const r = cv.getBoundingClientRect();
    fix = a && b && r.width > 0 ? [-(a.x - b.x) / (r.width * OVER), -(a.y - b.y) / (r.height * OVER)] : [0, 0];
  }
  function again() {
    unstage?.();
    unstage = null;
    el.stage.classList.add("is-cut");
    el.stage.classList.remove("is-live");
    el.sheet.classList.remove("is-sealed");
    el.pencil.textContent = "";
    el.how.textContent = HOW;
    cranes = "rest";
    lt = 0;
    if (d) pose();
    pr.reset();
    land(0);
  }

  // the scene's clock: held while the impression lifts off, then running
  function clock() {
    return HELD + Math.max(0, lt - FADE);
  }
  // the cranes' pose and the picture's life, from where the live painting has got to
  function pose() {
    const P = d.pose(2);
    const s = lt - cranesAt;
    P.pivot = [0.5, 0];
    if (cranes === "rest") {
      // just lifted: exactly the print, nothing stirring
      [P.x, P.y] = fix;
      P.roll = 0;
      d.detail = 0;
    } else if (cranes === "away") {
      // up and off along their route, gathering speed like a flock taking to the air
      const p = clamp(s / 3.2);
      P.x = fix[0] * (1 - p) + routeOut.x * p * p * p * (3 - 2 * p);
      P.y = fix[1] * (1 - p) - 0.05 * Math.sin((p * Math.PI) / 2);
      P.roll = 0;
      if (p >= 1) {
        cranes = "gone";
        cranesAt = lt;
        still = performance.now();
        say(el, "The cranes have flown. Keep still, and they come back.");
      }
    } else if (cranes === "gone") {
      P.x = routeOut.x;
      P.y = -0.05;
    } else if (cranes === "back") {
      // in from the other wing, gliding down onto their marks; the snow begins as they come
      const p = clamp(s / 5.5);
      const e = 1 - Math.pow(1 - p, 3);
      P.x = routeIn * (1 - e);
      P.y = -0.04 * (1 - e);
      P.roll = 0;
      const q = clamp(s / 4.5);
      d.detail = detailFrom + (1 - detailFrom) * q * q * (3 - 2 * q);
      if (p >= 1) (cranes = "settle"), (cranesAt = lt);
    } else if (cranes === "settle") {
      // a last small swing on their lines, as flown pieces do
      P.x = P.y = 0;
      P.roll = 0.006 * Math.exp(-s * 3.2) * Math.sin(s * 7.5);
      if (s > 2.5) (P.roll = 0), (cranes = "home");
    } else {
      P.x = P.y = P.roll = 0;
    }
  }

  // ── input: the baren, on the image (the sheet's margins scroll the page as any wall does) ──
  const local = (e) => {
    const r = rub.rect;
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
  };
  const bench = () => pr && (phase === "land" || phase === "bench" || phase === "pull" || phase === "take");
  el.stage.addEventListener("pointerdown", (e) => {
    if (!bench()) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    try {
      el.stage.setPointerCapture(e.pointerId);
    } catch {}
    rub.down = true;
    rub.id = e.pointerId;
    rub.rect = el.stage.getBoundingClientRect();
    rub.pts.length = 0;
    rub.last = null;
    rub.pts.push({ p: local(e), t: e.timeStamp, f: e.pointerType === "pen" ? 0.4 + (e.pressure || 0.5) : 1 });
    el.sheet.classList.add("is-pressing");
  });
  el.stage.addEventListener("pointermove", (e) => {
    if (!rub.down || e.pointerId !== rub.id) return;
    const f = e.pointerType === "pen" ? 0.4 + (e.pressure || 0.5) : 1;
    for (const c of e.getCoalescedEvents?.() ?? [e]) rub.pts.push({ p: local(c), t: c.timeStamp, f });
  });
  const up = (e) => {
    if (e.pointerId !== rub.id) return;
    rub.down = false;
    rub.id = -1;
    if (phase !== "pull") el.sheet.classList.remove("is-pressing");
    sfx.rub(0);
  };
  el.stage.addEventListener("pointerup", up);
  el.stage.addEventListener("pointercancel", up);
  el.stage.addEventListener("lostpointercapture", up);
  // a drag of the canvas or a long-press menu would steal the rub
  el.stage.addEventListener("dragstart", (e) => e.preventDefault());
  el.stage.addEventListener("contextmenu", (e) => rub.down && e.preventDefault());
  // the live painting: where the visitor looks from
  el.sheet.addEventListener("pointermove", (e) => {
    if (phase !== "live") return;
    const r = el.stage.getBoundingClientRect();
    hover.on = e.pointerType === "mouse" || e.pointerType === "pen";
    hover.x = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
    hover.y = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
  });
  el.sheet.addEventListener("pointerleave", () => (hover.on = false));

  el.pull.addEventListener("click", () => {
    if (el.pull.getAttribute("aria-disabled") === "true") return;
    if (phase === "bench" && pr) {
      const r = radius() * 1.5;
      const route = pr.route(r);
      // about a second for the sky, less for a small block; long enough to see the baren go over it
      pull = { route, r, p: 0, dur: clamp(route.length / (W * 11), 0.55, 1.25), last: null };
      phaseTo("pull");
      el.sheet.classList.add("is-pressing");
      setPull(el, "Pull this block", true);
    } else if (phase === "live" || phase === "done") again();
  });

  // the baren's radius in plate px: a pad about the width of a palm on the sheet, never smaller than a fingertip
  function radius() {
    const w = rub.rect?.width || el.stage.clientWidth || 800;
    const css = clamp(w * (fine ? 0.045 : 0.065), 22, 56);
    return (css * W) / w;
  }

  // lay stamps along a stretch of the baren's path (plate px), every third of its radius
  function along(a, b, r, bite) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (r * 0.33)));
    for (let i = 1; i <= n; i++) pr.stamp(a[0] + (dx * i) / n, a[1] + (dy * i) / n, r, bite);
  }
  // where the baren is, for its show-through (the block under it seen through the thin sheet)
  function baren(p) {
    el.sheet.style.setProperty("--bx", `${((p[0] / W) * 100).toFixed(2)}%`);
    el.sheet.style.setProperty("--by", `${((p[1] / H) * 100).toFixed(2)}%`);
  }

  // ── the one loop: the press while it prints, the painting once it is live ──
  function tick(t, dt) {
    const now = performance.now();
    const since = now - at;
    if (!pr) return;

    if (phase === "land") {
      // three nudges into the kentō, STEP ms apart, counted from the first frame the paper was seen off its marks;
      // one step a frame at most, so a slow frame never swallows one
      if (!landAt) landAt = now;
      const step = Math.min(3, landStep + 1, Math.floor((now - landAt) / STEP));
      if (step !== landStep) {
        landStep = step;
        reg(root, REG[pr.k].map((v) => Math.round((v * (3 - step)) / 3)));
      }
      if (step >= 3) {
        root.classList.remove("is-landing");
        sfx.knock(false);
        phaseTo("bench");
        setPull(el, "Pull this block", false);
        rub.last = null;
      }
    }

    // rubbing (any phase: points are dropped unless a block is on the bench)
    if (rub.pts.length) {
      const r = radius();
      let moved = 0;
      for (const q of rub.pts) {
        if (rub.last && phase === "bench") {
          moved += Math.hypot(q.p[0] - rub.last.p[0], q.p[1] - rub.last.p[1]);
          along(rub.last.p, q.p, r, BITE * q.f);
        }
        rub.last = q;
      }
      rub.pts.length = 0;
      rub.speed = damp(rub.speed, clamp((moved / Math.max(dt, 0.008) / W) * 1.2), 14, dt);
      rub.quiet = moved > 0 ? 0 : rub.quiet;
      if (moved > 0) covDirty = true;
    } else rub.speed = damp(rub.speed, 0, 10, dt);
    if (rub.down && phase === "bench" && rub.last) {
      // a baren held still still presses a little ink up
      rub.quiet += dt;
      if (rub.quiet > 0.06) {
        pr.stamp(rub.last.p[0], rub.last.p[1], radius(), 0.08 * rub.last.f);
        rub.quiet = 0;
        covDirty = true;
      }
    }
    if (rub.down) {
      sfx.rub(rub.speed);
      if (rub.last) baren(rub.last.p);
    }

    // pulling in one go: the baren rubs over the whole block along its route, and is seen to
    if (phase === "pull" && pull) {
      pull.p = Math.min(1, pull.p + dt / pull.dur);
      const q = pull.route.at(pull.p);
      if (pull.last) along(pull.last, q, pull.r, 0.5);
      pull.last = q;
      baren(q);
      covDirty = true;
      if (pull.p >= 1) finish();
    }

    // the last firm passes: whatever the baren missed fills in, then the block is printed
    if (phase === "take") {
      take += dt;
      if (take >= TAKE) printed();
      else pr.fill(1 - Math.exp(-dt * 7));
    }

    pr.flush();

    // how much of the block has printed (a few times a second, only when something pressed)
    if (covDirty && (phase === "bench" || phase === "pull") && now - covAt > 90) {
      covAt = now;
      covDirty = false;
      const c = pr.coverage(FULL);
      meter(el, c / DONE_AT);
      el.states[pr.k].textContent = `On the bench · ${Math.min(99, Math.round((c / DONE_AT) * 100))}%`;
      if (c >= DONE_AT && phase === "bench") finish();
    }

    // the lift draws its own first frame: nothing more to draw in this one
    if (phase === "seal" && since > 900) return lift();

    if (phase === "live" && d && ready) {
      lt += dt;
      if (cranes === "rest" && lt > FADE + 0.9) (cranes = "away"), (cranesAt = lt);
      // the visitor keeps still: no pointer moved anywhere, and the page has not moved
      if (pointer.t !== seen.t || scrollY !== seen.y) (seen = { t: pointer.t, y: scrollY }), (still = now);
      if (cranes === "gone" && now - still >= STILL * 1000) {
        cranes = "back";
        cranesAt = lt;
        detailFrom = d.detail;
        say(el, "The cranes are back, and the snow has started.");
      }
      pose();
      // once lifted, the painting is a window: it answers where you look from, inside what the overscan allows
      const live = lt > FADE;
      let look = [0, 0];
      if (live && fine && hover.on) look = [hover.x * LOOK[0], hover.y * LOOK[1]];
      else if (live && tilt.on) look = [clamp(tilt.x, -1, 1) * LOOK[0], clamp(tilt.y, -1, 1) * LOOK[1]];
      d.set({ look });
      d.render(clock(), dt);
    }
  }
  loopWhileVisible(el.sheet, tick, "80px 0px");
}

// ── small DOM helpers ──
function say(el, text) {
  if (el.status.textContent !== text) el.status.textContent = text;
}
function setPull(el, label, busy) {
  if (el.pullLabel.textContent !== label) el.pullLabel.textContent = label;
  el.pull.setAttribute("aria-disabled", busy ? "true" : "false");
}
function meter(el, v, now = false) {
  // a new block starts its meter at nothing at once (it never runs backwards)
  el.meter.style.transition = now ? "none" : "";
  el.meter.style.transform = `scaleX(${clamp(v).toFixed(3)})`;
}
// which block is on the bench (k), which are printed (< k), which wait
function states(el, k) {
  el.blocks.forEach((li, i) => {
    li.classList.toggle("is-done", i < k);
    li.classList.toggle("is-current", i === k);
    el.states[i].textContent = i < k ? "Printed" : i === k ? "On the bench" : "Waiting";
  });
}
// the paper, (x, y) CSS px off its marks: the whole sheet moves (paper, what is printed on it, its seal), while the
// kentō and the block under the paper (its show-through) stay where they are cut
function reg(root, [x, y]) {
  root.style.setProperty("--reg-x", `${x}px`);
  root.style.setProperty("--reg-y", `${y}px`);
}

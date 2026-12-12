// Loggia — Introduction: the scenery dock. The five works stand in a row as stacks of their planes, each plane an
// <img> on its own sheet at the depth Teodor measured (CSS 3D; no WebGL here, so it costs no context). From the front
// each stack is its painting; the scroll turns the dock to a three-quarter view and the planes stand apart, which is
// the whole show in one move: every painting here is flat sheets hung one behind another.
//   wide (≥ 1000 px):  pinned for 120vh mid-screen while the scroll turns it (a beat flat, then held turned), the camera
//                      walking in a little as it turns. Pointing at a stack, or focusing it, draws it out of the rack
//                      toward you and turns it (even while the dock is still flat); each plane's name and the share of
//                      it nobody sees from the front (SCENES) rise from its sheet on a hairline, into wall the CSS keeps
//                      clear for them under the head. Escape hangs it back in place. Pressing walks in.
//   narrower:          a row you swipe along (or step through), already turned; tap a stack to walk in
//   calm, no JS:       the dock rests turned (CSS); under calm a stack still answers the pointer, without motion
// All the 3D is CSS, driven by two numbers: --hang-turn on the list, --hang-fan on each stack; each sheet's depth and
// lean are in the HTML (--z, --lean, generated from SCENES). The names are pinned to the sheets here with the same
// matrices the CSS builds, read from its own angles and the sheets' own numbers, so nothing is measured per frame.
import { $, $$, calm, gsap, ScrollTrigger, loop, damp, clamp, smooth, countUp, once } from "./core.js";
import { SCENES } from "./scenes.js";

const WIDE = "(min-width: 1000px)";
const PIN = "+=120%";
const TURNING = [0.1, 0.84]; // the part of the pin over which the dock turns: a beat flat before it, held after
const FACE = 0.06; // below this the dock is face on: the sheets' cut edges are not drawn
const FAN_RATE = 6.5; // how fast a stack comes out of the rack and goes back (1/s)
// (the wall kept clear for the names under the head, --hang-names in 25-hang.css, is reckoned from these two; both are
// at the default type size, and grow with the names when the visitor has asked for larger type: G.em)
const ROW = 22; // px between the lines of names
const CLEAR = 22; // px from the highest sheet to the lowest name
const APART = 18; // px at least between two hairlines
const ANCHOR = 0.9; // where on its sheet's top edge a name is pinned, from the left (moved along the edge to keep APART)
const FLIP_FROM = 3; // stacks from here on (the right of the row) put their names to the left of the hairlines

// the camera's ease (--ease-camera, cubic-bezier(.65, 0, .35, 1))
const easeCamera = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const rad = (deg) => (deg * Math.PI) / 180;
const prop = (cs, name) => parseFloat(cs.getPropertyValue(name)) || 0;
// Teodor's numbers as he gave them: one decimal, but nothing is "0.0%" never seen
const share = (hidden) => (hidden ? `${hidden.toFixed(1)}%` : "0%");

export default function init(root) {
  const ol = $(".hang__stacks", root);
  const layer = $(".hang__tags", root);
  const dock = $("[data-hang-dock]", root);
  const deg = $("[data-hang-deg]", root);
  if (!ol || !layer || !dock) return;
  const stacks = $$(".hang__stack", root)
    .map((a, i) => stackOf(a, i, layer))
    .filter(Boolean);
  if (!stacks.length) return;

  const wide = matchMedia(WIDE);
  // the geometry the CSS builds: its angles and depths (read from 25-hang.css), the eye, each stack's frame
  const G = { P: 0, ox: 0, oy: 0, dx: 0, dy: 0, ry: 0, rx: 0, depth: 0, fry: 0, frx: 0, fdepth: 0, pull: 0, lift: 0, rise: 0, aisle: 0, push: 0, shift: 0, ryDeg: 0, names: false, em: 1 };
  let turn = 1; // 0 flat … 1 the three-quarter view
  const shown = { turn: NaN, deg: NaN };
  let stopFan = null;

  function measure() {
    const cs = getComputedStyle(root);
    // the names are set in rem: the visitor's type size, against the 16 px they were drawn at
    G.em = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
    G.ryDeg = prop(cs, "--hang-ry");
    G.ry = rad(G.ryDeg);
    G.rx = rad(prop(cs, "--hang-rx"));
    G.depth = prop(cs, "--hang-depth");
    G.fry = rad(prop(cs, "--hang-fan-ry"));
    G.frx = rad(prop(cs, "--hang-fan-rx"));
    G.fdepth = prop(cs, "--hang-fan-depth");
    G.pull = prop(cs, "--hang-pull");
    G.lift = prop(cs, "--hang-lift");
    G.rise = prop(cs, "--hang-rise");
    G.aisle = prop(cs, "--hang-aisle");
    G.shift = prop(cs, "--hang-shift");
    // (the push is a wide-screen value: the root's computed one is the one in force)
    G.push = prop(cs, "--hang-push");
    // every stack has its own eye, the same distance in front of its own middle (read from the first)
    const es = getComputedStyle(stacks[0].li);
    G.P = parseFloat(es.perspective) || 0;
    [G.ox, G.oy] = es.perspectiveOrigin.split(" ").map((v) => parseFloat(v) || 0);
    // the stacks' frames, in the list's own box (its links are never transformed, only the frames inside them)
    const box = ol.getBoundingClientRect();
    const rack = layer.getBoundingClientRect();
    G.dx = box.left - rack.left;
    G.dy = box.top - rack.top;
    for (const s of stacks) {
      const r = s.a.getBoundingClientRect();
      s.box = { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.width / s.aspect };
    }
    // the names only where the stacks stand in one row; a stack is drawn out only there too (a scroller clips it)
    G.names = wide.matches;
    if (!G.names) {
      for (const s of stacks) {
        s.hover = s.focus = false;
        aim(s);
      }
    }
    shown.deg = NaN;
  }

  // where a point (u, v of the painting's frame) on sheet k of a stack lands, in the names' layer: the CSS's
  // transforms, multiplied out by hand, about the frame's centre
  //   frame:  translate3d(shift + aisle, -(rise + lift), push + pull) rotateX(ax) rotateY(ay)
  //   sheet:  translateZ(z) and its lean (z grows by lean × the distance down from its top edge)
  //   item:   perspective P from its eye (ox, oy), in front of the stack's middle
  function project(s, k, u, v) {
    const f = s.fan;
    const T = Math.max(turn, f); // a stack drawn out turns at least to three-quarters (--hang-t)
    const sp = G.depth * (T + f * G.fdepth);
    const b = s.box;
    const p = s.panes[k];
    const ay = T * G.ry + f * G.fry;
    const ax = T * G.rx + f * G.frx;
    const z = p.z * sp * b.w + k * 0.5 + (v - p.by) * b.h * p.lean * sp;
    const X = (u - 0.5) * b.w;
    const Y = (v - 0.5) * b.h;
    const x1 = X * Math.cos(ay) + z * Math.sin(ay);
    const z1 = -X * Math.sin(ay) + z * Math.cos(ay);
    const y2 = Y * Math.cos(ax) - z1 * Math.sin(ax);
    const z2 = Y * Math.sin(ax) + z1 * Math.cos(ax) + (turn * G.push + f * G.pull) * b.w;
    const x = b.x + b.w / 2 + x1 + (T * G.shift + f * (2 - s.i) * G.aisle) * b.w;
    const y = b.y + b.h / 2 + y2 - (T * G.rise + f * G.lift) * b.w;
    const ex = b.x + G.ox;
    const ey = b.y + G.oy;
    const q = G.P > 0 ? G.P / Math.max(1, G.P - z2) : 1;
    return [ex + (x - ex) * q + G.dx, ey + (y - ey) * q + G.dy];
  }
  // a point on sheet k's top edge, `a` of the way along it
  const onTop = (s, k, a) => {
    const p = s.panes[k];
    return project(s, k, p.bx + p.bw * a, p.by);
  };
  // move a name's pin along its sheet's top edge until its hairline is at x (as near as the edge allows)
  function slide(s, t, x) {
    let lo = 0.06;
    let hi = 0.97;
    const rising = onTop(s, t.k, hi)[0] > onTop(s, t.k, lo)[0];
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      if (onTop(s, t.k, mid)[0] < x === rising) lo = mid;
      else hi = mid;
    }
    t.at = onTop(s, t.k, (lo + hi) / 2);
  }

  // each plane's name hangs from the top edge of its own sheet, on a hairline; the lines step up so no name crosses
  // another's hairline (the nearest the names' side is lowest), at least APART, and rise as the stack fans
  function placeNames(s, front) {
    const on = G.names && s.fan > 0.004 && (!front || front === s);
    if (s.set.hidden === on) s.set.hidden = !on;
    if (!on) return;
    const e = smooth(clamp((s.fan - 0.1) / 0.9));
    const fade = s.to ? e : e * e; // going back, they clear quickly
    const flip = s.i >= FLIP_FROM;
    for (const t of s.tags) t.at = onTop(s, t.k, ANCHOR);
    // left to right; then keep the hairlines apart, moving the pins along their edges (rightward first, then back)
    const order = [...s.tags].sort((m, n) => m.at[0] - n.at[0]);
    for (let i = 1; i < order.length; i++) {
      if (order[i].at[0] < order[i - 1].at[0] + APART) slide(s, order[i], order[i - 1].at[0] + APART);
    }
    for (let i = order.length - 2; i >= 0; i--) {
      if (order[i].at[0] > order[i + 1].at[0] - APART) slide(s, order[i], order[i + 1].at[0] - APART);
    }
    // the names stand clear of the stack's highest corner
    let top = Infinity;
    s.panes.forEach((_, k) => (top = Math.min(top, onTop(s, k, 0)[1], onTop(s, k, 1)[1])));
    top -= CLEAR * G.em;
    const last = order.length - 1;
    order.forEach((t, i) => {
      const [x, y] = t.at;
      const row = flip ? i : last - i; // rows up from the lowest: the name that reaches across the others' lines is highest
      const len = Math.max(0, y - (top - row * ROW * G.em)) * e;
      t.el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
      t.el.style.opacity = fade.toFixed(3);
      t.line.style.transform = `scaleY(${(len / 100).toFixed(4)})`;
      t.text.style.transform = `translateY(${(-len).toFixed(1)}px)`;
    });
  }

  function apply() {
    if (turn !== shown.turn) {
      shown.turn = turn;
      ol.style.setProperty("--hang-turn", turn.toFixed(4));
      root.classList.toggle("is-flat", turn < 0.5);
      root.classList.toggle("is-face", turn < FACE);
    }
    const d = Math.round(Math.abs(turn * G.ryDeg));
    if (deg && d !== shown.deg) {
      shown.deg = d;
      deg.textContent = d;
    }
    // the stack the pointer (or the focus) is on: in front of all, and the only one named
    const front = stacks.find((s) => s.to === 1) || null;
    for (const s of stacks) {
      if (s.fan !== s.shown) {
        s.shown = s.fan;
        s.a.style.setProperty("--hang-fan", s.fan.toFixed(4));
        s.li.classList.toggle("is-out", s.fan > 0);
      }
      s.li.classList.toggle("is-front", s === front);
      placeNames(s, front);
    }
  }

  // ── a stack drawn out of the rack: by the pointer (not a finger: that is a tap, and it goes), or by the keyboard.
  // Escape hangs it back where it stands, without moving the pointer or the focus; it stays in the rack until it is
  // pointed at or focused afresh ──
  function aim(s) {
    s.to = G.names && !s.hush && (s.hover || s.focus) ? 1 : 0;
    if (s.fan === s.to) return apply();
    if (calm) {
      s.fan = s.to; // answers at once, without moving
      apply();
    } else if (!stopFan) stopFan = loop(fanTick);
  }
  function fanTick(t, dt) {
    let moving = false;
    for (const s of stacks) {
      if (s.fan === s.to) continue;
      s.fan = damp(s.fan, s.to, FAN_RATE, dt);
      if (Math.abs(s.fan - s.to) < 0.001) s.fan = s.to;
      else moving = true;
    }
    apply();
    if (!moving) {
      stopFan();
      stopFan = null;
    }
  }
  for (const s of stacks) {
    s.a.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "touch") return;
      s.hover = true;
      s.hush = false;
      aim(s);
    });
    s.a.addEventListener("pointerleave", () => {
      s.hover = false;
      aim(s);
    });
    s.a.addEventListener("focus", () => {
      s.focus = s.a.matches(":focus-visible");
      s.hush = false;
      aim(s);
    });
    s.a.addEventListener("blur", () => {
      s.focus = false;
      aim(s);
    });
  }
  // (on the document: a stack the pointer is on need not have the focus)
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    for (const s of stacks) {
      if (!s.to) continue;
      s.hush = true;
      aim(s);
    }
  });

  // ── the turn: scrubbed by the scroll while the dock is pinned (wide screens, not calm); otherwise it rests turned ──
  // pinned in the middle of the screen below the header (so nothing waits empty above it on the way in); a screen too
  // short for that pins it under the header
  const pinAt = () => {
    const head = parseFloat(getComputedStyle(root).getPropertyValue("--header-h")) || 0;
    return dock.offsetHeight + head > innerHeight ? `top top+=${head}` : `center center+=${head / 2}`;
  };
  if (!calm && gsap && ScrollTrigger) {
    gsap.matchMedia().add(WIDE, () => {
      const run = { p: 0 };
      turn = 0;
      gsap.to(run, {
        p: 1,
        ease: "none",
        scrollTrigger: { trigger: dock, start: pinAt, end: PIN, pin: true, scrub: 0.8, invalidateOnRefresh: true, onRefresh: () => (measure(), apply()) },
        onUpdate: () => {
          turn = easeCamera(clamp((run.p - TURNING[0]) / (TURNING[1] - TURNING[0])));
          apply();
        },
      });
      apply();
      return () => {
        turn = 1;
        apply();
      };
    });
  }

  measure();
  apply();
  const ro = new ResizeObserver(() => {
    measure();
    apply();
  });
  ro.observe(layer);
  wide.addEventListener?.("change", () => {
    measure();
    apply();
  });

  row(root, ol, stacks);
  figures(root);
}

// a stack: its link, its sheets (their boxes, depths and leans, as the HTML gives them to the CSS) and the names of its
// planes (made here from SCENES, laid over the dock)
function stackOf(a, i, layer) {
  const sc = SCENES[a.dataset.scene];
  const sheets = $$(".hang__pane", a);
  if (!sc || sheets.length !== sc.layers.length) return null;
  const [w, h] = sc.frame;
  const num = (el, name) => parseFloat(el.style.getPropertyValue(name)) || 0;
  const panes = sheets.map((el) => ({ z: num(el, "--z"), lean: num(el, "--lean"), bx: num(el, "--bx"), by: num(el, "--by"), bw: num(el, "--bw") }));
  const set = document.createElement("div");
  set.className = `hang__tagset${i >= FLIP_FROM ? " hang__tagset--flip" : ""}`;
  set.hidden = true;
  const tags = sc.layers.map((L, k) => {
    const el = document.createElement("div");
    el.className = "hang__tag";
    const line = document.createElement("i");
    line.className = "hang__tag-line";
    const dot = document.createElement("i");
    dot.className = "hang__tag-dot";
    const text = document.createElement("span");
    text.className = "hang__tag-text";
    const name = document.createElement("span");
    name.className = "hang__tag-name";
    name.textContent = L.label;
    const pct = document.createElement("span");
    pct.className = "hang__tag-pct";
    const fig = document.createElement("b");
    fig.textContent = share(L.hidden);
    pct.append("· ", fig, " never seen");
    text.append(name, pct);
    el.append(line, dot, text);
    set.append(el);
    return { el, line, text, k, at: [0, 0] };
  });
  layer.append(set);
  return { a, li: a.closest(".hang__item") || a, i, n: sc.layers.length, aspect: w / h, panes, fan: 0, to: 0, shown: -1, hover: false, focus: false, hush: false, box: { x: 0, y: 0, w: 1, h: 1 }, set, tags };
}

// ── narrower screens: the row's place (n / 5) and a step either way, for a mouse that can't scroll it sideways ──
function row(root, ol, stacks) {
  const nav = $(".hang__nav", root);
  const at = $("[data-hang-at]", root);
  if (!nav || !at || !("IntersectionObserver" in window)) return;
  const items = stacks.map((s) => s.li);
  const steps = $$("[data-hang-step]", nav);
  let current = 0;
  const show = (i) => {
    current = i;
    at.textContent = i + 1;
    for (const b of steps) {
      const end = +b.dataset.hangStep < 0 ? i === 0 : i === items.length - 1;
      b.setAttribute("aria-disabled", end ? "true" : "false");
    }
  };
  // the stack most in view along the row is the one you are at
  const seen = new Map();
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) seen.set(e.target, e.intersectionRatio);
      let best = current;
      let most = -1;
      items.forEach((li, i) => {
        const r = seen.get(li) ?? 0;
        if (r > most + 0.02) [best, most] = [i, r];
      });
      if (best !== current) show(best);
    },
    { root: ol, threshold: [0, 0.25, 0.5, 0.75, 1] },
  );
  items.forEach((li) => io.observe(li));
  for (const b of steps) {
    b.addEventListener("click", () => {
      const i = clamp(current + +b.dataset.hangStep, 0, items.length - 1);
      const pad = parseFloat(getComputedStyle(ol).scrollPaddingLeft) || 0;
      ol.scrollTo({ left: items[i].offsetLeft - pad, behavior: calm ? "auto" : "smooth" });
      show(i);
    });
  }
  show(0);
  nav.hidden = false;
}

// the show in three figures, rolling up as they come into view (the final values are already in the page)
function figures(root) {
  if (calm || !gsap) return;
  for (const el of $$("[data-count]", root)) {
    const to = parseFloat(el.dataset.count);
    const decimals = +el.dataset.decimals || 0;
    if (!Number.isFinite(to)) continue;
    el.textContent = (0).toFixed(decimals);
    once(el, () => setTimeout(() => countUp(el, to, { decimals, duration: 1.8 }), 160));
  }
}

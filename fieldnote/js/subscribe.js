// Subscribe (p. 176): the last page of the issue.
//   The issue in the hand: CSS 3D, 240 × 300 mm and 176 pages thick. It leans toward the pointer on a spring, light
//   runs across its cover as it moves, the low sun (left) shades each face as it turns away, and it can be dragged
//   round: it carries on a little, then settles on its front, its spine or its back. Three buttons do the same.
//   The offers: a UK / rest-of-the-world switch rolls every price to its new total, digit by digit.
//   The shelf: all fourteen issues, drawn in CSS; drag it (with a little glide) or scroll it; arrow keys walk it.
//   The order slip: one native <dialog> for every button. No backend and no payment: a design study.
// Under reduced motion (calm): a still front, views switch at once, nothing rolls or glides.
// In print: the front, flat (CSS), and nothing here measures the page again for the printer's width.
import { $, $$, calm, fine, loop, loopWhileVisible, damp, clamp, pointer, scramble, stopScroll, resumeScroll, isOut, whenOut } from "./core.js";

export default function init(root) {
  if (!root) return;
  const state = { region: "uk" };
  whenOut(() => released(root));
  photos(root);
  issue(root);
  prices(root, state);
  shelf(root);
  checkout(root, state);
}

// ── the strings set here are typeset as tools/assemble.mjs typesets the page (with U+00A0): a number never ends a
// line without its unit or its month, nor "Issue", "p." or a month without its number, and "240 × 300" holds ──
const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
const TIES = [
  [new RegExp(`(\\d) (mm|cm|m|km|gsm|days|${MONTHS})(?![\\w])`, "g"), "$1\u00a0$2"],
  [new RegExp(`\\b(${MONTHS}) (\\d{4})\\b`, "g"), "$1\u00a0$2"],
  [/\b(Fig\.|p\.|No\.|Issue|Issues) (?=\d)/g, "$1\u00a0"],
  [/ × /g, "\u00a0×\u00a0"],
];
const tie = (text) => TIES.reduce((t, [re, to]) => t.replace(re, to), String(text));

// ── Issue 14 is out at 09:00 in London on the solstice (core.js: the moment the letter counts down to, the page's one
// countdown): from then on the page sells it rather than pre-sells it; a page left open over that minute changes then ──
function released(root) {
  const set = (sel, html) => $$(sel, root).forEach((el) => (el.innerHTML = tie(html)));
  set("[data-out-lede]", "Issue 14 left the Old Station on the winter solstice");
  set("[data-when]", "Out now, posted from the Old Station");
  set('[data-offer="issue"] .subscribe__offer-dek', "<i>Weather</i>, on its own: 176 pages.");
  set('[data-offer="issue"] .subscribe__offer-meta', "In stock, posted now");
  // every "Pre-order" (the offer, and No. 14 on the shelf) becomes "Order"
  for (const b of $$('[data-order="issue"]', root)) {
    $$(".roll > span", b).forEach((el) => (el.textContent = "Order"));
    if (b.hasAttribute("aria-label")) b.setAttribute("aria-label", "Order Issue 14, Weather");
  }
  const st = $('.subscribe__bi[data-n="14"] .subscribe__bi-st', root);
  if (st) st.textContent = "Out now";
  OFFERS.issue.kind = "Out now";
  OFFERS.issue.dek = "<i>Weather</i>, on its own: 176 pages, in the next post.";
  OFFERS.year.dek = tie("Four issues from Issue 14, which goes in the next post; then 20 March, 21 June and 23 September.");
}

// ── the photographs of the cover: the cover's own colours wait underneath (CSS), and the picture settles in over them ──
function photos(root) {
  for (const img of $$(".subscribe__cv-photo", root)) {
    if (img.complete && img.naturalWidth) continue;
    img.classList.add("is-waiting");
    const done = () => img.classList.remove("is-waiting");
    img.addEventListener("load", done, { once: true });
    img.addEventListener("error", done, { once: true });
  }
}

// ── Fig. 1: the issue ──
const RAD = Math.PI / 180;
// each view rests a little turned, as a thing on a table is seen: the front toward the light, so its pages show
const VIEWS = { front: -14, spine: 78, back: 166 };
const CAPTIONS = {
  front: tie("Issue 14, <i>Weather</i>, from the front: 240 × 300 mm, the cover photographed in a hay meadow above the Old Station."),
  spine: tie("The spine: <i>Fieldnote · 14 · Weather · Winter 2026</i>, on about 11 mm of sewn pages."),
  back: tie("The back page, p. 176: <i>Last light</i>, the field after the photograph, and the barcode. £16."),
};
// the second strip of tape at the figure's corner: which side of it you are looking at
const TAPES = { front: tie("The front · 240 × 300 mm"), spine: tie("The spine · 11 mm"), back: tie("The back · p. 176") };
// the low sun, from the left, a little above and in front (unit vector, CSS axes: y down, z toward you)
const LIGHT = (() => {
  const v = [-0.56, -0.34, 0.76];
  const l = Math.hypot(...v);
  return v.map((c) => c / l);
})();
const NORMALS = { front: [0, 0, 1], back: [0, 0, -1], spine: [-1, 0, 0], fore: [1, 0, 0], head: [0, -1, 0], foot: [0, 1, 0] };
const wrap = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

function issue(root) {
  const stage = $("[data-stage]", root);
  const book = $("[data-book]", root);
  if (!stage || !book) return;
  const faces = $$("[data-face]", book).map((el) => ({ el, n: NORMALS[el.dataset.face] }));
  const shadow = $("[data-shadow]", root);
  const contact = $("[data-contact]", root);
  const cap = $("[data-cap]", root);
  const tape = $("[data-tape]", root);
  const hint = $("[data-hint]", root);
  const buttons = $$("[data-view]", root);
  const s = { a: 0, v: 0, target: 0, rx: 0, vrx: 0, ry: 0, vry: 0, view: "front", drag: null };

  // nearest resting angle (front, spine or back, any number of turns round) to an angle
  const nearest = (a, only) => {
    let best = 0;
    let dist = Infinity;
    const base = Math.round(a / 360) * 360;
    for (const k of [-360, 0, 360])
      for (const [name, v] of Object.entries(VIEWS)) {
        if (only && name !== only) continue;
        const c = base + k + v;
        if (Math.abs(c - a) < dist) {
          dist = Math.abs(c - a);
          best = c;
        }
      }
    return best;
  };
  const nameOf = (a) => {
    const w = ((a % 360) + 360) % 360;
    return Object.keys(VIEWS).find((k) => Math.abs((((VIEWS[k] % 360) + 360) % 360) - w) < 1) || "front";
  };
  const announce = (view) => {
    if (view === s.view) return;
    s.view = view;
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === view)));
    if (cap) cap.innerHTML = CAPTIONS[view];
    if (tape) tape.textContent = TAPES[view];
  };

  // draw one frame of the book from the state
  const render = () => {
    const yaw = s.a + s.ry;
    const pitch = s.rx;
    book.style.transform = `rotateX(${pitch.toFixed(3)}deg) rotateY(${yaw.toFixed(3)}deg)`;
    const cy = Math.cos(yaw * RAD);
    const sy = Math.sin(yaw * RAD);
    const cp = Math.cos(pitch * RAD);
    const sp = Math.sin(pitch * RAD);
    for (const f of faces) {
      const [nx, ny, nz] = f.n;
      const x1 = cy * nx + sy * nz;
      const z1 = -sy * nx + cy * nz;
      const y2 = cp * ny - sp * z1;
      const z2 = sp * ny + cp * z1;
      if (z2 < -0.05) continue; // facing away: not seen, nothing to shade
      const lit = Math.max(0, x1 * LIGHT[0] + y2 * LIGHT[1] + z2 * LIGHT[2]);
      f.el.style.setProperty("--s", clamp((0.8 - lit) * 0.72, 0, 0.62).toFixed(3));
    }
    // the sheen: where on the visible cover the light falls, and how much, from the turn and its speed
    const w = wrap(yaw);
    const facing = Math.abs(w) <= 90 ? w : wrap(w - 180);
    book.style.setProperty("--sx", clamp(0.455 - facing / 210 - pitch / 160, 0.1, 0.8).toFixed(3));
    book.style.setProperty("--sa", clamp(0.22 + Math.abs(s.v) / 520 + Math.abs(s.vry) / 160 + Math.abs(pitch) / 50, 0, 0.9).toFixed(3));
    // the shadow on the floor: as wide as the book is from here, cast a little to the right (the sun is left)
    const across = Math.abs(cy) + Math.abs(sy) * 0.0458;
    const lift = 1 - Math.abs(pitch) / 40;
    if (shadow) {
      shadow.style.transform = `translateX(${(6 + sy * 10).toFixed(1)}%) scale(${(across * 0.92 + 0.12).toFixed(3)}, ${lift.toFixed(3)})`;
      shadow.style.opacity = (0.75 + 0.25 * lift).toFixed(3);
    }
    if (contact) {
      contact.style.transform = `scaleX(${across.toFixed(3)})`;
      contact.style.opacity = (0.4 + 0.6 * lift * lift).toFixed(3);
    }
  };

  const go = (view) => {
    s.target = nearest(s.a, view);
    if (calm) {
      s.a = s.target;
      s.rx = view === "spine" ? -3 : 3;
      render();
    }
    announce(view);
  };
  buttons.forEach((b) => b.addEventListener("click", () => go(b.dataset.view)));

  s.a = s.target = VIEWS.front;
  s.rx = 3;
  render();
  if (calm) return;

  // arrives a little more turned, as if just set down, and settles
  s.a = -40;
  s.rx = 8;
  render();

  // ── drag it round (mouse, pen or a finger moving sideways; up and down still scrolls the page) ──
  stage.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    s.drag = { id: e.pointerId, x: e.clientX, x0: e.clientX, t: performance.now(), moved: 0 };
    s.v = 0;
    try {
      stage.setPointerCapture(e.pointerId);
    } catch {}
  });
  stage.addEventListener("pointermove", (e) => {
    const d = s.drag;
    if (!d || d.id !== e.pointerId) return;
    const now = performance.now();
    const dx = e.clientX - d.x;
    const dt = Math.max(8, now - d.t) / 1000;
    d.x = e.clientX;
    d.t = now;
    d.moved += Math.abs(dx);
    if (d.moved > 4) stage.classList.add("is-dragging");
    const deg = dx * (300 / Math.max(320, stage.clientWidth));
    s.a += deg;
    s.v = damp(s.v, deg / dt, 14, dt);
  });
  const release = (e) => {
    const d = s.drag;
    if (!d || d.id !== e.pointerId) return;
    s.drag = null;
    stage.classList.remove("is-dragging");
    if (d.moved < 5 && e.type === "pointerup") {
      // a click turns it over
      go(s.view === "back" ? "front" : "back");
      return;
    }
    if (performance.now() - d.t > 90) s.v = 0; // held still before letting go: no throw
    s.target = nearest(s.a + s.v * 0.22);
    announce(nameOf(s.target));
    hint?.classList.add("is-gone");
  };
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);
  stage.addEventListener("lostpointercapture", (e) => s.drag && release(e));

  let rect = stage.getBoundingClientRect();
  const measure = () => (rect = stage.getBoundingClientRect());
  addEventListener("resize", measure, { passive: true });
  addEventListener("scroll", measure, { passive: true });

  loopWhileVisible(stage, (t, dt) => {
    // the turn: a spring toward where it was thrown (it overshoots a touch and settles, like something with weight)
    if (!s.drag) {
      const k = 34;
      const c = 8.6;
      s.v += (k * (s.target - s.a) - c * s.v) * dt;
      s.a += s.v * dt;
      if (Math.abs(s.target - s.a) < 0.01 && Math.abs(s.v) < 0.01) {
        s.a = s.target;
        s.v = 0;
      }
    }
    // the lean: toward the pointer while it is near; otherwise a draught moves it, slowly
    let tx = 0;
    let ty = 0;
    const near =
      fine &&
      pointer.active &&
      pointer.x > rect.left - rect.width * 0.25 &&
      pointer.x < rect.right + rect.width * 0.25 &&
      pointer.y > rect.top - 40 &&
      pointer.y < rect.bottom + 40;
    if (s.drag) {
      tx = 0;
      ty = 0;
    } else if (near) {
      tx = clamp((pointer.x - (rect.left + rect.width / 2)) / (rect.width / 2), -1.2, 1.2) * 15;
      ty = clamp((pointer.y - (rect.top + rect.height / 2)) / (rect.height / 2), -1.2, 1.2) * -9;
    } else {
      tx = Math.sin(t * 0.42) * 2.6 + Math.sin(t * 0.17 + 1) * 1.4;
      ty = 3 + Math.sin(t * 0.31 + 2) * 1.4;
    }
    const spine = Math.pow(Math.abs(Math.sin(s.a * RAD)), 3);
    ty += spine * -6; // from a little above at the spine, so the head shows its pages
    s.vry += (40 * (tx - s.ry) - 9 * s.vry) * dt;
    s.ry += s.vry * dt;
    s.vrx += (40 * (ty - s.rx) - 9 * s.vrx) * dt;
    s.rx += s.vrx * dt;
    if (s.drag) announce(nameOf(nearest(s.a)));
    render();
  });
}

// ── the region: UK or the rest of the world; each total rolls to its new figure ──
function prices(root, state) {
  const radios = $$('input[name="subscribe-region"]', root);
  const offers = $$("[data-offer]", root);
  const postage = $("[data-postage]", root);
  if (!radios.length) return;
  const set = (region, instant) => {
    state.region = region;
    offers.forEach((li, k) => {
      const value = String(li.dataset[region]);
      const cols = $$("[data-col]", li);
      const digits = value.padStart(cols.length, " ");
      cols.forEach((c, i) => {
        c.style.setProperty("--n", digits[i] === " " ? 0 : digits[i]);
        c.style.setProperty("--d", instant ? "0s" : `${(k * 0.06 + (cols.length - 1 - i) * 0.08).toFixed(2)}s`);
      });
      const text = $("[data-price-text]", li);
      if (text) text.textContent = `£${value}`;
      const per = $("[data-per]", li);
      if (per) {
        const t = per.dataset[region];
        if (instant || calm) per.textContent = t;
        else scramble(per, t, { duration: 0.7 });
      }
    });
    if (postage) postage.textContent = region === "uk" ? "Postage is free in the UK." : "Postage included: £3 an issue.";
  };
  radios.forEach((r) => r.addEventListener("change", () => r.checked && set(r.value)));
  const checked = radios.find((r) => r.checked);
  if (checked && checked.value !== "uk") set(checked.value, true); // a restored form remembers where it was going
}

// ── the shelf of back issues ──
function shelf(root) {
  const sc = $("[data-shelf]", root);
  const rail = $("[data-rail]", root);
  if (!sc || !rail) return;
  const cards = $$(".subscribe__bi-card", rail);
  const prev = $("[data-prev]", root);
  const next = $("[data-next]", root);
  const count = $("[data-shelf-count]", root);
  const track = $("[data-track]", root);
  const thumb = $("[data-thumb]", root);
  const N = cards.length;
  let cur = 0;

  const metrics = () => {
    const first = cards[0].parentElement;
    const second = cards[1]?.parentElement;
    const stride = second ? second.offsetLeft - first.offsetLeft : first.offsetWidth;
    const pad = first.offsetLeft;
    const max = sc.scrollWidth - sc.clientWidth;
    return { stride, pad, max, cw: first.offsetWidth };
  };

  // ── a glide of our own (smooth on every browser, and it does not fight the drag) ──
  let stopGlide = null;
  const halt = () => {
    stopGlide?.();
    stopGlide = null;
  };
  const glideTo = (left) => {
    halt();
    const { max } = metrics();
    const to = clamp(left, 0, max);
    if (calm) {
      sc.scrollLeft = to;
      return;
    }
    // on a touch screen the shelf snaps cover by cover, and a snap would pull each small step of our own glide back:
    // let the browser glide there, snapping as it lands
    if (getComputedStyle(sc).scrollSnapType.startsWith("x")) {
      sc.scrollTo({ left: to, behavior: "smooth" });
      return;
    }
    stopGlide = loop((t, dt) => {
      const x = damp(sc.scrollLeft, to, 7.5, dt);
      if (Math.abs(to - x) < 0.6) {
        sc.scrollLeft = to;
        halt();
      } else sc.scrollLeft = x;
    });
  };
  const ensureVisible = (i) => {
    const li = cards[i].parentElement;
    const { pad } = metrics();
    const left = li.offsetLeft - pad;
    const right = li.offsetLeft + li.offsetWidth - sc.clientWidth + pad;
    if (sc.scrollLeft > left) glideTo(left);
    else if (sc.scrollLeft < right) glideTo(right);
  };

  // ── roving focus: one tab stop for the shelf; arrows, Home and End walk it; Tab reaches a cover's button ──
  const setCurrent = (i, focus) => {
    cur = clamp(i, 0, N - 1);
    cards.forEach((c, j) => {
      c.tabIndex = j === cur ? 0 : -1;
      const b = $("button", c);
      if (b) b.tabIndex = j === cur ? 0 : -1;
    });
    if (focus) {
      cards[cur].focus({ preventScroll: true });
      ensureVisible(cur);
    }
  };
  setCurrent(0);
  rail.addEventListener("keydown", (e) => {
    const i = cards.indexOf(e.target.closest?.(".subscribe__bi-card"));
    if (i < 0) return;
    let j = null;
    if (e.key === "ArrowRight") j = i + 1;
    else if (e.key === "ArrowLeft") j = i - 1;
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = N - 1;
    if (j === null) return;
    e.preventDefault();
    setCurrent(j, true);
  });
  rail.addEventListener("focusin", (e) => {
    const i = cards.indexOf(e.target.closest?.(".subscribe__bi-card"));
    if (i < 0) return;
    if (i !== cur) setCurrent(i);
    // the browser would jump; glide instead
    requestAnimationFrame(() => ensureVisible(i));
  });

  // ── where you are: "Issues 3–7 of 14", the thumb on the track, the arrows ──
  let queued = false;
  const update = () => {
    queued = false;
    if (matchMedia("print").matches) return; // the printout is laid out before scripts hear of its width: leave it be
    const { stride, max, pad, cw } = metrics();
    const vis = clamp((sc.clientWidth - pad * 2 + (stride - cw)) / stride, 1, N);
    const p = max > 0 ? sc.scrollLeft / max : 0;
    const f0 = p * (N - vis);
    if (thumb) {
      thumb.style.setProperty("--l", `${((f0 / N) * 100).toFixed(2)}%`);
      thumb.style.setProperty("--w", `${((vis / N) * 100).toFixed(2)}%`);
    }
    const a = clamp(Math.round(f0) + 1, 1, N);
    const b = clamp(Math.round(f0 + vis), a, N);
    if (count) count.textContent = a === 1 && b === N ? `All ${N} issues` : tie(a === b ? `Issue ${a} of ${N}` : `Issues ${a}–${b} of ${N}`);
    if (prev) prev.disabled = sc.scrollLeft <= 2;
    if (next) next.disabled = sc.scrollLeft >= max - 2;
  };
  const queue = () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(update);
    }
  };
  sc.addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue, { passive: true });
  update();
  document.fonts?.ready.then(update);

  const page = (dir) => {
    const { stride, max } = metrics();
    const vis = Math.max(1, Math.floor((sc.clientWidth - metrics().pad) / stride) - 1);
    const at = Math.round(sc.scrollLeft / stride);
    glideTo(dir > 0 && sc.scrollLeft >= max - 2 ? max : (at + dir * vis) * stride);
  };
  prev?.addEventListener("click", () => page(-1));
  next?.addEventListener("click", () => page(1));

  // the track is a map of the shelf: a click on it goes there
  track?.addEventListener("click", (e) => {
    const r = track.getBoundingClientRect();
    const { max } = metrics();
    glideTo(clamp((e.clientX - r.left) / r.width, 0, 1) * max);
  });
  if (track) track.style.cursor = "pointer";

  // ── drag with a little glide after (a mouse; fingers scroll it natively, snapping cover by cover) ──
  if (!fine) return;
  let drag = null;
  let suppress = false;
  sc.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    halt();
    drag = { id: e.pointerId, x0: e.clientX, x: e.clientX, left: sc.scrollLeft, t: performance.now(), v: 0, on: false };
  });
  addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const now = performance.now();
    const dx = e.clientX - drag.x0;
    if (!drag.on && Math.abs(dx) > 5) {
      drag.on = true;
      sc.classList.add("is-dragging");
      try {
        sc.setPointerCapture(e.pointerId);
      } catch {}
    }
    if (!drag.on) return;
    const dt = Math.max(1, now - drag.t);
    drag.v = damp(drag.v, (e.clientX - drag.x) / dt, 0.02 * dt, 1); // px per ms, smoothed
    drag.x = e.clientX;
    drag.t = now;
    sc.scrollLeft = drag.left - dx;
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.on) return;
    sc.classList.remove("is-dragging");
    suppress = true;
    setTimeout(() => (suppress = false), 0);
    let v = performance.now() - d.t > 80 ? 0 : -d.v * 1000; // px per s, the way the shelf was thrown
    if (calm) return;
    halt();
    stopGlide = loop((t, dt) => {
      sc.scrollLeft += v * dt;
      v *= Math.exp(-3.6 * dt);
      if (Math.abs(v) < 60) {
        // come to rest with a cover at the start of the shelf
        const { stride } = metrics();
        stopGlide?.();
        stopGlide = null;
        glideTo(Math.round(sc.scrollLeft / stride) * stride);
      }
    });
  };
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
  sc.addEventListener("click", (e) => {
    if (suppress) {
      e.preventDefault();
      e.stopPropagation();
      suppress = false;
    }
  }, true);
  sc.addEventListener("dragstart", (e) => e.preventDefault());
  sc.addEventListener("wheel", () => halt(), { passive: true });
}

// ── the order slip ──
const UK = new Set(["united kingdom", "uk", "u.k.", "great britain", "britain", "gb", "england", "scotland", "wales", "northern ireland"]);
const NUM = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
const money = (v) => `£${Number.isInteger(Math.round(v * 100) / 100) ? Math.round(v) : v.toFixed(2)}`;
const OFFERS = {
  issue: { kind: "Pre-order", title: tie("Issue 14 alone"), dek: "<i>Weather</i>, on its own: 176 pages, posted on the solstice.", price: 16, issues: 1, bill: tie("Issue 14") },
  year: { kind: "A year · the editors’ choice", title: "A year", dek: tie("Four issues from Issue 14, posted on 21 December, 20 March, 21 June and 23 September."), price: 56, issues: 4, bill: "Four issues" },
  two: { kind: "Two years", title: "Two years", dek: tie("Eight issues from Issue 14, and the <i>Weather</i> cover as a 40 × 50 cm print."), price: 104, issues: 8, bill: "Eight issues and a print" },
  gift: { kind: "A gift", title: "Give a year", dek: "Four issues for someone else, with a card written by hand at the Old Station.", price: 56, issues: 4, bill: "Four issues and a card", gift: true },
};

function checkout(root, state) {
  const dlg = $("[data-dialog]", root);
  if (!dlg || typeof dlg.showModal !== "function") return;
  const form = $("[data-form]", dlg);
  const body = $(".subscribe__slip-body", dlg);
  const done = $("[data-done]", dlg);
  const errors = $("[data-errors]", dlg);
  const gift = $("[data-gift-only]", dlg);
  const backOnly = $("[data-back-only]", dlg);
  const sub = $("[data-subscriber]", dlg);
  const submit = $("[data-submit]", dlg);
  const busy = $("[data-busy]", dlg);
  const f = form.elements;
  const q = (sel) => $(sel, dlg);
  let order = null;
  let opener = null;
  let closing = false;
  let tried = false;
  let countryTouched = false;

  const isUK = () => {
    const c = f.country.value.trim().toLowerCase().replace(/^the\s+/, "");
    return c ? UK.has(c) : state.region === "uk";
  };
  const totals = () => {
    const off = order.back && sub.checked ? order.price * 0.15 : 0;
    const post = isUK() ? 0 : 3 * order.issues;
    return { off, post, total: order.price - off + post };
  };
  const update = () => {
    if (!order) return;
    const { off, post, total } = totals();
    q("[data-bill-price]").textContent = money(order.price);
    q("[data-bill-off]").hidden = !off;
    q("[data-bill-off-v]").textContent = `\u2212${money(off)}`; // a true minus
    q("[data-bill-post]").textContent = post ? `${money(post)} (${order.issues}\u00a0×\u00a0£3)` : "Free in the UK";
    q("[data-bill-total]").textContent = money(total);
    q("[data-submit-total]").textContent = money(total);
  };

  const specFor = (btn) => {
    const kind = btn.dataset.order;
    if (kind !== "back") return { id: kind, ...OFFERS[kind] };
    const li = btn.closest(".subscribe__bi");
    const n = +btn.dataset.issue;
    const made = $(".subscribe__made-t", li)?.textContent ?? "";
    return {
      id: `back-${n}`,
      back: true,
      n,
      word: li.dataset.word,
      kind: "Back issue",
      title: tie(`Issue ${n}: ${li.dataset.word}`),
      dek: tie(`${li.dataset.season}. ${made}`),
      price: 16,
      issues: 1,
      bill: tie(`Issue ${n}, ${li.dataset.word}`),
    };
  };
  const coverFor = (spec) => {
    const n = spec.back ? spec.n : 14;
    const cv = $(`.subscribe__bi[data-n="${n}"] .subscribe__cv`, root);
    for (const holder of [q("[data-sum-cover]"), q("[data-done-cover]")]) {
      if (!holder) continue;
      holder.replaceChildren();
      if (!cv) continue;
      const copy = cv.cloneNode(true);
      $$("img", copy).forEach((img) => (img.loading = "eager"));
      holder.append(copy);
    }
  };

  const showErrors = (list) => {
    errors.hidden = !list.length;
    if (!list.length) return (errors.textContent = "");
    errors.textContent = `${NUM[list.length] ?? list.length} thing${list.length > 1 ? "s" : ""} to put right before we can reserve it.`;
  };
  const setError = (name, msg) => {
    const input = f[name];
    const out = q(`[data-error-for="${name}"]`);
    if (!input || !out) return;
    out.textContent = msg || "";
    if (msg) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  };
  const check = (name) => {
    const v = (f[name]?.value || "").trim();
    switch (name) {
      case "to":
        return order?.gift && !v ? "Who is it for? A name for the card and the parcel." : "";
      case "name":
        return v ? "" : "Your name, please.";
      case "email":
        if (!v) return "An email, so you can hear when it leaves.";
        return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? "" : "That email doesn’t look quite right.";
      case "a1":
        return v ? "" : "The first line of the address.";
      case "town":
        return v ? "" : "The town, please.";
      case "code":
        if (!v) return "The postcode.";
        return isUK() && !/^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(v) ? "That doesn’t look like a UK postcode." : "";
      case "country":
        return v ? "" : "Which country is it going to?";
    }
    return "";
  };
  const FIELDS = ["to", "name", "email", "a1", "town", "code", "country"];
  const validate = () => {
    const bad = [];
    for (const name of FIELDS) {
      if (name === "to" && !order.gift) {
        setError(name, "");
        continue;
      }
      const msg = check(name);
      setError(name, msg);
      if (msg) bad.push(name);
    }
    return bad;
  };
  for (const name of FIELDS) {
    f[name]?.addEventListener("input", () => {
      if (f[name].getAttribute("aria-invalid") === "true") setError(name, check(name));
      if (tried) showErrors(FIELDS.filter((n) => f[n]?.getAttribute("aria-invalid") === "true"));
    });
    f[name]?.addEventListener("blur", () => tried && setError(name, check(name)));
  }
  f.country.addEventListener("input", () => {
    countryTouched = true;
    update();
    if (f.code.getAttribute("aria-invalid") === "true") setError("code", check("code"));
  });
  sub?.addEventListener("change", update);
  const cardCount = q("[data-card-count]");
  f.card?.addEventListener("input", () => {
    const left = 180 - f.card.value.length;
    cardCount.textContent = `${left} character${left === 1 ? "" : "s"} left`;
  });

  const reset = () => {
    form.reset();
    countryTouched = false;
    tried = false;
    for (const name of FIELDS) setError(name, "");
    showErrors([]);
    if (cardCount) cardCount.textContent = "180 characters left";
    body.hidden = false;
    done.hidden = true;
    submit.removeAttribute("aria-busy");
    busy.textContent = "";
  };

  const open = (btn) => {
    order = specFor(btn);
    opener = btn;
    if (!done.hidden) reset();
    q("[data-sum-kind]").textContent = order.kind;
    q("[data-sum-title]").textContent = order.title;
    q("[data-sum-dek]").innerHTML = order.dek;
    q("[data-bill-k]").textContent = order.bill;
    q("[data-submit-label]").textContent = order.gift ? "Reserve the gift" : order.back ? "Reserve this issue" : "Reserve it";
    q("[data-addr-legend]").textContent = order.gift ? "Where it goes (their address)" : "Where it goes";
    gift.hidden = gift.disabled = !order.gift;
    backOnly.hidden = !order.back;
    sub.disabled = !order.back;
    if (!order.back) sub.checked = false;
    if (!countryTouched) f.country.value = state.region === "uk" ? "United Kingdom" : "";
    coverFor(order);
    update();
    closing = false;
    dlg.classList.remove("is-closing");
    dlg.showModal();
    dlg.scrollTop = 0;
    stopScroll();
    const first = order.gift ? f.to : f.name;
    first.focus({ preventScroll: true });
    // on a short window (a phone on its side, a page zoomed to 200%) the first field can sit below the fold of the
    // slip: bring it, with its label, into view under the slip's sticky top
    const top = q(".subscribe__slip-top");
    const d = dlg.getBoundingClientRect();
    const head = top ? top.getBoundingClientRect().height : 0;
    const field = first.closest(".field") || first;
    const group = first.closest("fieldset");
    // its fieldset, with the legend, if that fits; else the field and its label
    const box = group && group.getBoundingClientRect().height < d.height - head - 32 ? group : field;
    const r = box.getBoundingClientRect();
    if (field.getBoundingClientRect().bottom > d.bottom - 12 || r.top < d.top + head) dlg.scrollTop += r.top - d.top - head - 16;
  };
  const finish = () => {
    closing = false;
    dlg.classList.remove("is-closing");
    if (dlg.open) dlg.close();
  };
  const close = () => {
    if (!dlg.open || closing) return;
    if (calm) return finish();
    closing = true;
    dlg.classList.add("is-closing");
    setTimeout(finish, 300);
  };
  dlg.addEventListener("cancel", (e) => {
    e.preventDefault();
    close();
  });
  dlg.addEventListener("close", () => {
    resumeScroll();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  });
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) close(); // the backdrop
    if (e.target.closest("[data-close]")) close();
  });

  root.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-order]");
    if (!btn || dlg.contains(btn)) return;
    open(btn);
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (submit.getAttribute("aria-busy") === "true") return;
    tried = true;
    const bad = validate();
    showErrors(bad);
    if (bad.length) {
      f[bad[0]].focus();
      return;
    }
    submit.setAttribute("aria-busy", "true");
    busy.textContent = "Writing it into the order book at the Old Station.";
    setTimeout(() => success(), calm ? 350 : 1500);
  });

  const success = () => {
    if (!dlg.open) return reset();
    const name = f.name.value.trim().split(/\s+/)[0];
    const to = f.to.value.trim();
    const email = f.email.value.trim();
    const ref = `FN-14-${String(Date.now()).slice(-5)}`;
    const out = isOut();
    const when = out ? "in the next post from the Old Station" : "on 21 December";
    let text = out ? "Your copy goes in the next post from the Old Station." : "Your copy leaves the Old Station on 21 December.";
    if (order.gift) text = `The card for ${to} will be written by hand at the Old Station, and it goes with Issue 14 ${when}.`;
    else if (order.issues > 1) text = `Your first copy goes ${when}; the next follows on the spring equinox, 20 March.`;
    else if (order.back) text = `Your copy of ${order.word} goes ${when}.`;
    q("[data-done-text]").textContent = tie(text);
    q("[data-done-ref]").textContent = ref;
    q("[data-done-note]").textContent = `Thank you, ${name}. Nothing has been taken, and nothing was sent: not even to ${email}.`;
    submit.removeAttribute("aria-busy");
    busy.textContent = "";
    body.hidden = true;
    done.hidden = false;
    dlg.scrollTop = 0;
    done.focus({ preventScroll: true });
  };
}

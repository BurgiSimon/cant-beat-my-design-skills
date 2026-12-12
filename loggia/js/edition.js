// Loggia — The edition: the planes in acrylic and oak. The shop's one object, in CSS 3D (85-edition.css builds it in
// the case's own centimetres; this file only turns it, lights it and changes what is in it):
//   turning   the case turns a little toward the pointer (fine pointers), with a drag (touch) or with a phone's tilt
//             where the shell already has it. As it turns, each oak face takes the spotlight by how squarely it faces
//             it, a reflection slides across the acrylic, and the dimensions drawn beside it follow the corners.
//   choosing  another work lifts the sheets out through the slots in the top, front first, a beat with the case empty,
//             then lowers the next set in, back first: the same strike-and-hang as the rooms, by hand. The words that
//             go with a work (label, caption, the form's heading) are in the page for all five and the CSS shows the
//             chosen one, so they answer at once, with or without this file.
//   reserving a <dialog> with a name and how many; it sends nothing and says so, before and after.
//   calm      the case rests turned and lit for that angle; a work changes with a cut; the form works.
// No WebGL: the edition costs the page no context.
import { $, $$, calm, fine, touch, clamp, damp, loop, loopWhileVisible, onScreen, tilt, stopScroll, resumeScroll } from "./core.js";
import { SCENES } from "./scenes.js";

// the case, in centimetres: as it is described on the wall
const CM = { w: 42, h: 24, d: 5.5 };
// how it rests (seen from a step to its right and a little above), and how far the visitor's eye moves either way
// (degrees). The pointer is the visitor: to the right, they step further round; up, they see more of the top.
const REST = { ry: -24, rx: -11 };
const TURN = { ry: 14, rx: 6 };
// the spotlight, above and in front of the case and a little to the right (world: x right, y down, z toward you)
const LIGHT = norm([0.35, -1, 0.8]);
// each face's outward normal in the case's own frame, and how much of the spot reaches it (the inside lies in the
// shadow of the case's own lip)
const FACES = {
  front: { n: [0, 0, 1], k: 1 },
  top: { n: [0, -1, 0], k: 1 },
  bottom: { n: [0, 1, 0], k: 1 },
  left: { n: [-1, 0, 0], k: 1 },
  right: { n: [1, 0, 0], k: 1 },
  "in-top": { n: [0, 1, 0], k: 0.55 },
  "in-bottom": { n: [0, -1, 0], k: 0.55 },
  "in-left": { n: [1, 0, 0], k: 0.7 },
  "in-right": { n: [-1, 0, 0], k: 0.7 },
};
// the strike-and-hang through the slots (seconds)
const LIFT = { stagger: 0.09, out: 0.62, bare: 0.2, inStagger: 0.13, in: 0.9 };
const PRICE = 240;
const MOST = 60; // an edition of sixty: nobody can reserve more than all of it
const WORDS = ["none", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function norm(v) {
  const l = Math.hypot(...v);
  return v.map((x) => x / l);
}
const rad = (d) => (d * Math.PI) / 180;
const easeIn = (t) => t * t * t;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const count = (n) => WORDS[n] ?? String(n);
/** A work as the shop names it. */
const nameOf = (id) => `${SCENES[id]?.title ?? SCENES.arch.title}, in acrylic`;

export default function init(root) {
  const space = $("[data-ed-space]", root);
  const view = $("[data-ed-view]", root);
  const box = $("[data-ed-case]", root);
  if (!space || !view || !box) return;
  // the slots in the top: how brightly the end of each slot's sheet catches the light (0: the slot is empty)
  const slots = { glow: [1, 1, 1, 1], redraw: () => {} };
  turning(root, space, view, box, slots);
  choosing(root, box, slots);
  reserving(root);
  const hint = $("[data-ed-hint]", root);
  if (hint && !calm) hint.textContent = fine ? "Point to turn it" : "Drag to turn it";
}

// ── turning: the case's angle, eased toward where the visitor wants it; the light and the drawing follow ──
function turning(root, space, view, box, slots) {
  const dims = dimensions($("[data-ed-dims]", space), space, box, slots);
  const now = { ry: REST.ry, rx: REST.rx };
  const goal = { ...now };
  const shown = { ry: NaN, rx: NaN };
  let drag = null;
  // where the object stands on the page, read when the pointer comes into the room and when the object changes size,
  // and carried along with the scroll by arithmetic: a pointermove never asks the page for its layout while the loop
  // is writing the faces' light
  let at = null;
  const measure = () => {
    const r = space.getBoundingClientRect();
    at = { x: r.left + r.width / 2 + scrollX, y: r.top + r.height / 2 + scrollY, hw: Math.max(1, root.clientWidth / 2), hh: Math.max(1, r.height / 2) };
  };

  function apply() {
    view.style.transform = `rotateX(${now.rx.toFixed(3)}deg)`;
    box.style.transform = `rotateY(${now.ry.toFixed(3)}deg)`;
    light(now.ry);
    // the reflection on the acrylic runs with the turn (−100 … 100)
    box.style.setProperty("--glint", ((now.ry - REST.ry) / TURN.ry * 100).toFixed(1));
    dims.draw(now);
    shown.ry = now.ry;
    shown.rx = now.rx;
  }
  // each face: how squarely it faces the spot, once the case has turned (the eye's pitch moves the eye, not the case)
  function light(ry) {
    const c = Math.cos(rad(ry)), s = Math.sin(rad(ry));
    const lit = {};
    for (const [name, { n, k }] of Object.entries(FACES)) {
      const w = [n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c];
      const d = Math.max(0, w[0] * LIGHT[0] + w[1] * LIGHT[1] + w[2] * LIGHT[2]) * k;
      lit[name] = clamp(0.92 - d * 1.15, 0.04, 0.92);
    }
    for (const [name, v] of Object.entries(lit)) box.style.setProperty(`--sh-${name}`, v.toFixed(3));
  }

  // where the visitor stands: the pointer across the room, from the object's middle
  root.addEventListener("pointerenter", measure);
  root.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || calm) return;
    if (!at) measure();
    const nx = clamp((e.clientX + scrollX - at.x) / at.hw, -1, 1);
    const ny = clamp((e.clientY + scrollY - at.y) / at.hh, -1, 1);
    goal.ry = REST.ry - nx * TURN.ry;
    goal.rx = REST.rx + ny * TURN.rx;
  });
  root.addEventListener("pointerleave", (e) => {
    if (e.pointerType !== "mouse") return;
    goal.ry = REST.ry;
    goal.rx = REST.rx;
  });
  // a finger turns it (sideways only: up and down still scrolls the page)
  space.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" || calm) return;
    if (!at) measure();
    drag = { id: e.pointerId, x: e.clientX, ry: goal.ry };
  });
  space.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const per = 34 / Math.max(240, at?.hw * 2 || 240); // a full width of drag turns it 34°
    goal.ry = clamp(drag.ry + (e.clientX - drag.x) * per, REST.ry - TURN.ry * 1.3, REST.ry + TURN.ry * 1.3);
  });
  const release = (e) => {
    if (drag && e.pointerId === drag.id) drag = null;
  };
  space.addEventListener("pointerup", release);
  space.addEventListener("pointercancel", release);

  const ro = new ResizeObserver(() => {
    at = null; // measured again at the next move
    dims.size();
    apply();
  });
  ro.observe(space);
  slots.redraw = () => dims.draw(now);

  if (calm) {
    // at rest, lit for the angle, drawn once (and again whenever the room changes size)
    apply();
    return;
  }
  loopWhileVisible(
    root,
    (t, dt) => {
      if (touch && tilt.on && !drag) {
        goal.ry = REST.ry - clamp(tilt.x, -1, 1) * TURN.ry;
        goal.rx = REST.rx - clamp(tilt.y, -1, 1) * TURN.rx;
      }
      now.ry = damp(now.ry, goal.ry, drag ? 12 : 4.5, dt);
      now.rx = damp(now.rx, goal.rx, 4.5, dt);
      if (Math.abs(now.ry - shown.ry) > 0.01 || Math.abs(now.rx - shown.rx) > 0.01) apply();
    },
    "0px",
  );
}

// ── the dimensions: drawn as an architect would, beside the edges they measure, following the corners as it turns ──
function dimensions(canvas, space, box, slots) {
  const ctx = canvas?.getContext("2d");
  const G = { w: 0, h: 0, dpr: 1, W: 0, H: 0, D: 0, cm: 1, P: 1, ox: 0, oy: 0, ink: "#a99e90", font: false, last: null };
  function size() {
    if (!ctx) return;
    // the canvas may reach past the object's space into the page's margins (85-edition.css); it is centred on it
    G.w = canvas.clientWidth;
    G.h = canvas.clientHeight;
    G.dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(G.w * G.dpr);
    canvas.height = Math.round(G.h * G.dpr);
    // the case's own lengths, as the CSS made them (offset sizes are untransformed)
    const top = $(".edition__face--top", box);
    const side = $(".edition__face--right", box);
    G.W = top?.offsetWidth ?? 0;
    G.D = top?.offsetHeight ?? 0;
    G.H = side?.offsetHeight ?? 0;
    // not laid out (hidden, or not yet sized): nothing can be projected, so nothing is drawn until it is
    if (!G.w || !G.h || !G.W || !G.H) {
      G.W = 0;
      return;
    }
    G.cm = G.W / CM.w;
    G.P = G.W * 3; // the perspective (85-edition.css: 3 case widths)
    G.ox = G.w / 2;
    G.oy = G.h / 2;
    G.ink = getComputedStyle(space).getPropertyValue("--muted").trim() || G.ink;
    if (!G.font) document.fonts?.load('500 11px "DM Mono"').then(() => ((G.font = true), draw(G.last)));
  }
  // a point of the case (px from its centre: x right, y down, z toward you) on the screen, as the CSS 3D puts it
  function project(p, a) {
    const cy = Math.cos(rad(a.ry)), sy = Math.sin(rad(a.ry));
    const cx = Math.cos(rad(a.rx)), sx = Math.sin(rad(a.rx));
    const x1 = p[0] * cy + p[2] * sy;
    const z1 = -p[0] * sy + p[2] * cy;
    const y2 = p[1] * cx - z1 * sx;
    const z2 = p[1] * sx + z1 * cx;
    const k = G.P / (G.P - z2);
    return [G.ox + x1 * k, G.oy + y2 * k];
  }
  const finite = (...pts) => pts.every((q) => Number.isFinite(q[0]) && Number.isFinite(q[1]));
  function line(a, b) {
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  }
  // a dimension between two corners, set off from the edge by `off` (a unit vector in case space) and labelled. The
  // figure sits in the line where the line is long enough to carry it; a short one (the depth) has it written just past
  // its far end, as an architect writes a small dimension, or over it. Either way it stays a few px inside the canvas.
  function dim(p, q, off, text, a, { vertical = false, alpha = 1 } = {}) {
    if (alpha <= 0.01) return;
    const at = (v, d) => [v[0] + off[0] * d, v[1] + off[1] * d, v[2] + off[2] * d];
    const gap = G.cm * 0.7, out = G.cm * 2.4, past = G.cm * 0.6;
    const A = project(at(p, out), a), B = project(at(q, out), a);
    if (!finite(A, B)) return;
    ctx.globalAlpha = alpha * 0.55;
    line(project(at(p, gap), a), project(at(p, out + past), a));
    line(project(at(q, gap), a), project(at(q, out + past), a));
    ctx.globalAlpha = alpha;
    line(A, B);
    // the architect's ticks: short slashes across each end
    for (const E of [A, B]) line([E[0] - 3.5, E[1] + 3.5], [E[0] + 3.5, E[1] - 3.5]);
    const tw = ctx.measureText(text).width + 12;
    const hw = vertical ? 8 : tw / 2, hh = vertical ? tw / 2 : 8;
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const inLine = L > tw + 10;
    const M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
    if (!inLine && L > 0.5) {
      // past the far end, along the line, clear of its tick; or, where the canvas ends first, over the line's middle on
      // the side it stands off to
      const ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L;
      const along = Math.abs(ux) * hw + Math.abs(uy) * hh + 7;
      const O = project(at(p, out + 10), a);
      const ol = Math.hypot(O[0] - A[0], O[1] - A[1]) || 1;
      const ox = (O[0] - A[0]) / ol, oy = (O[1] - A[1]) / ol;
      const across = Math.abs(ox) * hw + Math.abs(oy) * hh + 4;
      const tries = [[B[0] + ux * along, B[1] + uy * along], [M[0] + ox * across, M[1] + oy * across]];
      const fits = (c) => c[0] - hw >= 4 && c[0] + hw <= G.w - 4 && c[1] - hh >= 4 && c[1] + hh <= G.h - 4;
      [M[0], M[1]] = tries.find(fits) ?? tries[0];
    }
    M[0] = clamp(M[0], hw + 4, G.w - hw - 4);
    M[1] = clamp(M[1], hh + 4, G.h - hh - 4);
    ctx.save();
    ctx.translate(M[0], M[1]);
    if (vertical) ctx.rotate(-Math.PI / 2);
    if (inLine) {
      // the line steps aside for its figure
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillRect(-tw / 2, -7, tw, 14);
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.fillText(text, 0, 0.5);
    ctx.restore();
  }
  // how squarely the eye sees the plane a dimension is drawn in (0: edge on, where it would fold into a single line)
  function square(p, q, off, a) {
    const A = project(p, a), B = project(q, a), O = project([p[0] + off[0], p[1] + off[1], p[2] + off[2]], a);
    const e = [B[0] - A[0], B[1] - A[1]], o = [O[0] - A[0], O[1] - A[1]];
    const n = Math.hypot(...e) * Math.hypot(...o);
    return n > 1e-6 ? Math.abs(e[0] * o[1] - e[1] * o[0]) / n : 0;
  }
  function draw(a) {
    if (!ctx || !a) return;
    G.last = { ...a };
    if (!G.W) return;
    const { W, H, D } = G;
    ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
    ctx.clearRect(0, 0, G.w, G.h);
    ctx.strokeStyle = ctx.fillStyle = G.ink;
    ctx.lineWidth = 1;
    ctx.font = `500 11px "DM Mono", ui-monospace, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const x0 = -W / 2, x1 = W / 2, y0 = -H / 2, y1 = H / 2, zf = D / 2, zb = -D / 2;
    grooves(a, x0, x1, y0);
    ctx.strokeStyle = ctx.fillStyle = G.ink;
    // width over the top, height down the left
    dim([x0, y0, zf], [x1, y0, zf], [0, -1, 0], "42 cm", a);
    dim([x0, y0, zf], [x0, y1, zf], [-1, 0, 0], "24 cm", a, { vertical: true });
    // the depth runs back from the top corner of whichever side is turned to you, set straight up off that side's top
    // edge (so it carries on from the width's tick); it fades where that side is seen nearly edge on
    const right = a.ry < 0;
    const xs = right ? x1 : x0;
    const F = [xs, y0, zf], Bk = [xs, y0, zb], up = [0, -1, 0];
    const P = project(F, a), Q = project(Bk, a);
    const seen = clamp((Math.hypot(P[0] - Q[0], P[1] - Q[1]) - 8) / 14) * clamp((square(F, Bk, up, a) - 0.15) / 0.2);
    dim(F, Bk, up, "5.5 cm", a, { alpha: seen });
  }
  // the four slots in the top, 1.2 cm apart, each with the 3 mm end of its sheet in it, lit (the case's own
  // centimetres: slot k holds a sheet 0.75 + (3 − k) × 1.2 cm behind the face)
  function grooves(a, x0, x1, y0) {
    const t = G.cm * 1.5;
    ctx.lineWidth = 1;
    for (let k = 0; k < 4; k++) {
      const z = G.cm * (1.2 * k - 1.6);
      const A = project([x0 + t, y0, z], a), B = project([x1 - t, y0, z], a);
      if (!finite(A, B)) continue;
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = "rgb(12 8 5)";
      line(A, B);
      const g = slots.glow[k];
      if (g <= 0.01) continue;
      // the acrylic's end gathers the spot's light, brightest where the turn puts the reflection
      const at = clamp(0.5 + ((a.ry - REST.ry) / TURN.ry) * 0.3);
      const grad = ctx.createLinearGradient(A[0], A[1], B[0], B[1]);
      grad.addColorStop(0, "rgb(255 244 224 / 0.25)");
      grad.addColorStop(clamp(at - 0.3), "rgb(255 244 224 / 0.55)");
      grad.addColorStop(at, "rgb(255 250 240 / 0.95)");
      grad.addColorStop(clamp(at + 0.3), "rgb(255 244 224 / 0.55)");
      grad.addColorStop(1, "rgb(255 244 224 / 0.25)");
      ctx.globalAlpha = g;
      ctx.strokeStyle = grad;
      const o = 0.35; // a hair forward of the groove's shadow
      line([A[0], A[1] + o], [B[0], B[1] + o]);
    }
    ctx.globalAlpha = 1;
  }
  return { size, draw };
}

// ── choosing: a work is changed by drawing its sheets up out of the slots and lowering the next set in ──
function choosing(root, box, slots) {
  const sets = new Map($$(".edition__set", box).map((el) => [el.dataset.set, el]));
  const inputs = $$('input[name="edition-work"]', root);
  // what is in the case, and what the visitor last asked for: a quick run of choices does not queue them all
  let shown = inputs.find((i) => i.checked)?.value ?? "arch";
  let want = shown;
  let busy = false;
  // the chooser may have been changed before the scripts arrived (the CSS cut has already shown it)
  root.dataset.work = shown;
  for (const [id, el] of sets) el.classList.toggle("is-shown", id === shown);
  box.dataset.n = String(SCENES[shown].layers.length);
  fill(shown);

  // which slots hold a sheet: a work with fewer planes than slots uses the front ones
  function fill(id) {
    const n = SCENES[id].layers.length;
    slots.glow = [0, 1, 2, 3].map((k) => (k >= 4 - n ? 1 : 0));
    slots.redraw();
  }
  // the next set's sheets, fetched and decoded before they are hung (they were lazy and out of sight until now)
  function ready(el) {
    const imgs = $$("img", el);
    for (const img of imgs) img.loading = "eager";
    return Promise.race([Promise.all(imgs.map((img) => img.decode?.().catch(() => {}))), wait(2500)]);
  }
  // the words follow at once (the CSS shows the chosen work's: data-work names it for a browser without :has); the
  // sheets take their time, and whichever work is wanted when the case stands empty is the one that comes down
  function choose(id) {
    want = id;
    root.dataset.work = id;
    if (!busy) run();
  }
  async function run() {
    busy = true;
    while (want !== shown) {
      if (calm) {
        const to = want;
        await ready(sets.get(to));
        if (to !== want) continue; // asked for another while this one loaded
        cut(shown, to);
        shown = to;
        continue;
      }
      ready(sets.get(want)); // fetched while the others go up
      await liftOut(shown);
      let to;
      do {
        to = want;
        await Promise.all([ready(sets.get(to)), wait(LIFT.bare * 1000)]);
      } while (to !== want);
      await lowerIn(to);
      shown = to;
    }
    busy = false;
  }
  function cut(from, to) {
    sets.get(from)?.classList.toggle("is-shown", false);
    sets.get(to)?.classList.toggle("is-shown", true);
    box.dataset.n = String(SCENES[to].layers.length);
    fill(to);
  }
  function lift(sheets, from, to, dur, ease, stagger, order) {
    return new Promise((resolve) => {
      const t0 = performance.now();
      const n = sheets.length;
      const stop = loop(() => {
        const t = (performance.now() - t0) / 1000;
        let done = true;
        sheets.forEach((el, i) => {
          const k = clamp((t - order(i, n) * stagger) / dur);
          if (k < 1) done = false;
          const v = from + (to - from) * ease(k);
          el.style.setProperty("--lift", v.toFixed(4));
          // its slot goes dark as the sheet's end leaves it, and lights as the next one drops in
          slots.glow[4 - n + i] = 1 - clamp(v * 5);
        });
        slots.redraw();
        if (done) {
          stop();
          resolve();
        }
      });
    });
  }
  // out through the top, the front sheet first: slow off the mark, as anything drawn up by hand is
  async function liftOut(id) {
    const out = sets.get(id);
    const sheets = $$(".edition__sheet", out);
    out.classList.add("is-going");
    out.classList.toggle("is-shown", false);
    await lift(sheets, 0, 1, LIFT.out, easeIn, LIFT.stagger, (i, n) => n - 1 - i);
    out.classList.toggle("is-going", false);
    for (const el of sheets) el.style.setProperty("--lift", "");
  }
  // and down into its slots, the back sheet first, settling
  async function lowerIn(id) {
    const inn = sets.get(id);
    const sheets = $$(".edition__sheet", inn);
    for (const el of sheets) el.style.setProperty("--lift", "1");
    inn.classList.add("is-shown");
    box.dataset.n = String(SCENES[id].layers.length);
    await lift(sheets, 1, 0, LIFT.in, easeOut, LIFT.inStagger, (i) => i);
    for (const el of sheets) el.style.setProperty("--lift", "");
  }
  // on a phone the works are a row that swipes: the chosen one is brought wholly into it, with room to spare
  function reveal(input) {
    const list = input.closest(".edition__list");
    const label = input.closest("label");
    if (!list || !label || list.scrollWidth <= list.clientWidth + 1) return;
    const r = label.getBoundingClientRect(), b = list.getBoundingClientRect();
    const room = parseFloat(getComputedStyle(list).scrollPaddingInlineStart) || 20;
    const dx = r.left < b.left + room ? r.left - b.left - room : r.right > b.right - room ? r.right - b.right + room : 0;
    if (Math.abs(dx) > 1) list.scrollBy({ left: dx, behavior: calm ? "instant" : "smooth" });
  }
  for (const input of inputs)
    input.addEventListener("change", () => {
      if (!input.checked) return;
      choose(input.value);
      reveal(input);
    });
  // a set is fetched while the visitor's hand is on its name, so it is usually there before it is asked for
  for (const input of inputs) {
    const warm = () => sets.get(input.value) && $$("img", sets.get(input.value)).forEach((img) => (img.loading = "eager"));
    input.closest("label")?.addEventListener("pointerenter", warm, { once: true });
    input.addEventListener("focus", warm, { once: true });
  }
  // and the case's first set is hung before it is near (lazy images inside 3D transforms are found late)
  onScreen(root, (near) => near && ready(sets.get(shown)), "100% 0px");
}

// ── reserving: a name and how many. Nothing is sent: the page says so before the button and after it ──
function reserving(root) {
  const dlg = $("[data-ed-dialog]", root);
  const opener = $("[data-ed-reserve]", root);
  if (!dlg || !opener || typeof dlg.showModal !== "function") return;
  const form = $("[data-ed-form]", dlg);
  const done = $("[data-ed-done]", dlg);
  const name = $("[data-ed-name]", dlg);
  const qty = $("[data-ed-qty]", dlg);
  const error = $("[data-ed-error]", dlg);
  const steps = $$("[data-ed-step]", dlg);
  const out = {
    sum: $("[data-ed-sum]", dlg),
    total: $("[data-ed-total]", dlg),
    what: $("[data-ed-done-what]", dlg),
    doneTitle: $("[data-ed-done-title]", dlg),
  };
  const money = (n) => `£${n.toLocaleString("en-GB")}`;
  // the page without scripts answers with a popover; with them the answer takes the form's place in the dialog
  const plain = $("[data-ed-plain]", dlg);
  if (plain) plain.hidden = true;
  done.removeAttribute("popover");
  done.hidden = true;

  function amount() {
    return clamp(Math.round(Number(qty.value) || 1), 1, MOST);
  }
  function tally() {
    const n = amount();
    steps.forEach((b) => (b.disabled = (b.dataset.edStep === "-1" && n <= 1) || (b.dataset.edStep === "1" && n >= MOST)));
    out.sum.textContent = n === MOST ? `${n} × ${money(PRICE)}, the whole edition` : `${n} × ${money(PRICE)}`;
    out.total.textContent = money(n * PRICE);
  }
  // the heading, the number and the planes follow the chooser by themselves (85-edition.css)
  function open() {
    if (dlg.open) return;
    form.hidden = false;
    done.hidden = true;
    error.textContent = "";
    name.removeAttribute("aria-invalid");
    tally();
    dlg.showModal();
    stopScroll();
    name.focus({ preventScroll: true });
  }
  function close() {
    if (dlg.open) dlg.close();
  }
  dlg.addEventListener("close", () => {
    resumeScroll();
    opener.focus({ preventScroll: true });
  });
  // the buttons carry invoker commands for a page without scripts; with them, this file opens and closes the form
  opener.addEventListener("click", (e) => {
    e.preventDefault();
    open();
  });
  for (const b of $$("[data-ed-close]", dlg))
    b.addEventListener("click", (e) => {
      e.preventDefault();
      close();
    });
  // a press on the dimmed page outside the sheet puts it away, as closedby="any" does where the browser has it. Only
  // a press that starts and ends there: a drag that selects the name and is let go outside does not
  const outside = (e) => {
    if (e.target !== dlg) return false;
    const r = dlg.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let downOutside = false;
  dlg.addEventListener("pointerdown", (e) => (downOutside = outside(e)));
  dlg.addEventListener("click", (e) => {
    if (downOutside && outside(e)) close();
    downOutside = false;
  });

  for (const b of steps)
    b.addEventListener("click", () => {
      qty.value = String(clamp(amount() + Number(b.dataset.edStep), 1, MOST));
      tally();
    });
  qty.addEventListener("input", tally);
  qty.addEventListener("change", () => {
    qty.value = String(amount());
    tally();
  });
  name.addEventListener("input", () => {
    if (name.value.trim()) {
      error.textContent = "";
      name.removeAttribute("aria-invalid");
    }
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault(); // nothing goes anywhere; the dialog stays to say so
    const who = name.value.trim().replace(/\s+/g, " ");
    if (!who) {
      error.textContent = "A name, please. Any name will do.";
      name.setAttribute("aria-invalid", "true");
      name.focus();
      return;
    }
    const n = amount();
    out.what.textContent = `${cap(count(n))} of ${nameOf(root.dataset.work || "arch")}, in the name of ${who}${n === MOST ? ": the whole edition" : ""}.`;
    form.hidden = true;
    done.hidden = false;
    out.doneTitle.focus({ preventScroll: true });
  });
}

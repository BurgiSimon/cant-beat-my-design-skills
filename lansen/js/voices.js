// Voices: notes from the quiet hours.
//   · the dawn comes up as the section arrives (--dawn on the sky, scrubbed by the scroll)
//   · the notes are dealt onto the fog the first time the row is seen; a highlighter passes over each
//   · the row is a native scroll strip with snap points (touch swipes it natively); on fine pointers it also drags and
//     throws, with inertia that lands on a card and a rubber band at the ends
//   · prev/next buttons and the arrow keys step card by card; a timeline of the night shows how far you have read
//   · the cards lean with the row's speed, like paper in moving air, and tilt toward the pointer on hover
// Under reduced motion: no dawn, no dealing, no lean or tilt; the buttons and keys jump.
import { $, $$, calm, fine, ScrollTrigger, loop, loopWhileVisible, once, clamp, damp } from "./core.js";

export default function init(root) {
  const rail = $("[data-voices-rail]", root);
  const track = $("[data-voices-track]", root);
  const items = $$("[data-voices-item]", root);
  if (!rail || !track || !items.length) return;

  dawn(root);
  arrive(root, rail);
  const row = strip(root, rail, track, items);
  if (!calm) paper(root, rail, items, row);
}

// ── the sun comes up as the section arrives ──
function dawn(root) {
  const sky = $("[data-voices-sky]", root);
  if (calm || !ScrollTrigger || !sky) return;
  const set = (p) => sky.style.setProperty("--dawn", p.toFixed(3));
  ScrollTrigger.create({
    trigger: root,
    start: "top bottom",
    end: "top 8%",
    onUpdate: (st) => set(st.progress),
    onRefresh: (st) => set(st.progress),
    onToggle: (st) => sky.classList.toggle("is-rising", st.isActive),
  });
}

// ── the notes are dealt in, once ──
function arrive(root, rail) {
  if (calm) return;
  root.classList.add("is-armed");
  once(
    rail,
    () => {
      root.classList.add("is-in");
      // when the last card and its highlighter have landed, drop the choreography (the resting styles are the same)
      setTimeout(() => root.classList.remove("is-armed", "is-in"), 2600);
    },
    "0px 0px -18% 0px",
  );
}

// ── the strip: snap points, buttons, keys, the timeline, and (fine pointers) drag and throw ──
function strip(root, rail, track, items) {
  const prev = $("[data-voices-prev]", root);
  const next = $("[data-voices-next]", root);
  const fill = $("[data-voices-fill]", root);
  const cells = $$("[data-voices-cell]", root);
  const status = $("[data-voices-status]", root);
  const names = items.map((li) => $(".note__name", li)?.textContent.trim() ?? "");

  let starts = []; // each card's scroll position when it sits at the start edge
  let snaps = []; // where the row may rest
  let max = 0;
  let pad = 0;
  let firstC = 0;
  let lastC = 1;
  const measure = () => {
    max = Math.max(0, rail.scrollWidth - rail.clientWidth);
    pad = parseFloat(getComputedStyle(track).paddingLeft) || 0;
    const w = items[0].offsetWidth;
    starts = items.map((li) => li.offsetLeft - pad);
    // cards that cannot reach the start edge (the end of the row) do not snap: the row ends where the last card
    // meets the end edge, so there is never a short, odd last step
    const cut = max - w * 0.5;
    snaps = [];
    items.forEach((li, i) => {
      const keep = starts[i] < cut;
      li.style.scrollSnapAlign = keep ? "" : i === items.length - 1 ? "end" : "none";
      if (keep) snaps.push(Math.round(starts[i]));
    });
    if (!snaps.length || max - snaps[snaps.length - 1] > 1) snaps.push(Math.round(max));
    firstC = items[0].offsetLeft + w / 2;
    lastC = items[items.length - 1].offsetLeft + w / 2;
  };

  const disable = (btn, off) => {
    if (!btn) return;
    if (off) btn.setAttribute("aria-disabled", "true");
    else btn.removeAttribute("aria-disabled");
  };
  // the note you are on: the one at the start edge; at the end of the row, the last one (that step revealed it)
  const at = (x) => (x >= max - 2 ? items.length - 1 : Math.max(0, starts.findIndex((s) => s >= x - 4)));
  let current = -1;
  // how far into the night you have read: the timeline fills to the last card whose middle has come into view
  const ui = () => {
    const x = rail.scrollLeft;
    disable(prev, x <= 2);
    disable(next, x >= max - 2);
    const c = at(x);
    if (c !== current) {
      items[current]?.classList.remove("is-current");
      items[c]?.classList.add("is-current");
      current = c;
    }
    const q = clamp((x + rail.clientWidth - firstC) / Math.max(1, lastC - firstC));
    fill?.style.setProperty("--q", q.toFixed(4));
    const n = cells.length - 1;
    cells.forEach((c, i) => c.classList.toggle("is-on", i / n <= q + 0.002));
  };

  // the row's virtual position may run past its ends while dragged; that part is shown as a rubber band
  const g = { x: 0, v: 0, target: null, stop: null };
  let over = 0;
  const rubber = (o) => Math.sign(o) * 150 * (1 - 1 / (Math.abs(o) / 330 + 1));
  const render = (vx) => {
    const cl = clamp(vx, 0, max);
    rail.scrollLeft = cl;
    const o = vx - cl;
    if (o !== over || o) {
      over = o;
      track.style.transform = o ? `translate3d(${(-rubber(o)).toFixed(2)}px, 0, 0)` : "";
    }
  };
  const free = (on) => root.classList.toggle("is-free", on);
  const halt = () => {
    if (g.stop) g.stop();
    g.stop = null;
    g.target = null;
  };
  const settle = () => {
    halt();
    if (over) render(clamp(rail.scrollLeft, 0, max));
    free(false);
  };
  // a critically damped spring to the target: no overshoot, no hitch between the throw and the landing
  const glide = (target, from = rail.scrollLeft + over, v = null) => {
    g.target = clamp(target, 0, max);
    if (!g.stop) {
      g.x = from;
      g.v = v ?? 0;
    } else if (v != null) g.v = v;
    free(true);
    if (g.stop) return;
    const k = 64;
    const c = 2 * Math.sqrt(k);
    g.stop = loop((t, dt) => {
      for (let left = dt; left > 0; left -= 1 / 240) {
        const h = Math.min(left, 1 / 240);
        g.v += (-k * (g.x - g.target) - c * g.v) * h;
        g.x += g.v * h;
      }
      if (Math.abs(g.x - g.target) < 0.5 && Math.abs(g.v) < 6) {
        render(g.target);
        settle();
        return;
      }
      render(g.x);
    });
  };

  const go = (target) => {
    target = clamp(target, 0, max);
    if (calm) {
      halt();
      rail.scrollTo({ left: target, behavior: "auto" });
    } else glide(target);
  };
  const announce = (x) => {
    if (!status) return;
    const i = at(x);
    status.textContent = `Note ${i + 1} of ${items.length}, ${names[i]}`;
  };
  const step = (dir) => {
    const x = g.target ?? rail.scrollLeft;
    const t = dir > 0 ? (snaps.find((s) => s > x + 4) ?? max) : ([...snaps].reverse().find((s) => s < x - 4) ?? 0);
    go(t);
    announce(t);
  };
  prev?.addEventListener("click", () => prev.getAttribute("aria-disabled") !== "true" && step(-1));
  next?.addEventListener("click", () => next.getAttribute("aria-disabled") !== "true" && step(1));
  rail.addEventListener("keydown", (e) => {
    if (e.target !== rail || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key;
    if (k === "ArrowRight" || k === "ArrowLeft") step(k === "ArrowRight" ? 1 : -1);
    else if (k === "Home" || k === "End") {
      const t = k === "Home" ? 0 : max;
      go(t);
      announce(t);
    } else return;
    e.preventDefault();
  });

  // a wheel or a finger takes over from a glide
  rail.addEventListener(
    "wheel",
    (e) => {
      if (g.stop) settle();
      // a sideways swipe belongs to the row: keep the page's smooth scroll (Lenis) from taking it as a vertical one
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) e.lenisStopPropagation = true;
    },
    { passive: true },
  );
  rail.addEventListener("pointerdown", (e) => e.pointerType === "touch" && g.stop && settle(), { passive: true });

  // ── drag and throw (fine pointers) ──
  if (fine && !calm) {
    root.classList.add("can-drag");
    let d = null;
    let dragged = false;
    rail.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch" || e.button !== 0) return;
      const x0 = g.stop ? g.x : rail.scrollLeft + over;
      halt();
      d = { id: e.pointerId, sx: e.clientX, x0, x: x0, on: false, log: [[e.timeStamp, x0]] };
    });
    rail.addEventListener("pointermove", (e) => {
      if (!d || e.pointerId !== d.id) return;
      if (!d.on) {
        if (Math.abs(e.clientX - d.sx) < 5) return;
        d.on = true;
        d.sx = e.clientX;
        rail.setPointerCapture?.(e.pointerId);
        root.classList.add("is-dragging");
        free(true);
      }
      d.x = d.x0 - (e.clientX - d.sx);
      render(d.x);
      d.log.push([e.timeStamp, d.x]);
      while (d.log.length > 2 && e.timeStamp - d.log[0][0] > 90) d.log.shift();
    });
    const up = (e) => {
      if (!d || e.pointerId !== d.id) return;
      const was = d;
      d = null;
      root.classList.remove("is-dragging");
      const nearest = (p) => snaps.reduce((a, b) => (Math.abs(b - p) < Math.abs(a - p) ? b : a), snaps[0]);
      if (!was.on) {
        // a click that stopped a glide: finish the landing from here
        const n = nearest(was.x);
        if (Math.abs(n - was.x) > 1) glide(n, was.x, 0);
        else settle();
        return;
      }
      dragged = true;
      setTimeout(() => (dragged = false), 0);
      // speed over the last few moments of the drag (px/s); a pause before letting go means no throw
      const [t0, x0] = was.log[0];
      const [t1, x1] = was.log[was.log.length - 1];
      const idle = e.timeStamp - t1 > 70;
      const v = idle || t1 - t0 < 8 ? 0 : clamp(((x1 - x0) / (t1 - t0)) * 1000, -5200, 5200);
      // land on the snap nearest to where the throw would carry it; a clear flick always moves at least one card
      const proj = clamp(was.x + v * 0.26, 0, max);
      let target = nearest(proj);
      if (v > 320 && target <= was.x) target = snaps.find((s) => s > was.x) ?? max;
      if (v < -320 && target >= was.x) target = [...snaps].reverse().find((s) => s < was.x) ?? 0;
      glide(target, was.x, v);
    };
    rail.addEventListener("pointerup", up);
    rail.addEventListener("pointercancel", up);
    rail.addEventListener("lostpointercapture", (e) => d && up(e));
    rail.addEventListener("click", (e) => dragged && (e.preventDefault(), e.stopPropagation()), true);
    rail.addEventListener("dragstart", (e) => e.preventDefault());
  }

  measure();
  ui();
  root.classList.add("is-live");
  rail.addEventListener("scroll", ui, { passive: true });
  let raf = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      // keep the card that was at the start edge there (and the end of the row at the end)
      const x = rail.scrollLeft;
      const end = x > 2 && x >= max - 2;
      const i = Math.max(0, starts.findIndex((s) => s >= x - 4));
      halt();
      measure();
      rail.scrollLeft = end ? max : clamp(starts[i] ?? 0, 0, max);
      over = 0;
      track.style.transform = "";
      free(false);
      ui();
    });
  }).observe(rail);
  document.fonts?.ready.then(() => {
    measure();
    ui();
  });

  return {
    get over() {
      return over;
    },
    get dragging() {
      return root.classList.contains("is-dragging");
    },
  };
}

// ── paper: the cards lean with the row's speed and tilt toward the pointer ──
function paper(root, rail, items, row) {
  const notes = items.map((li) => $(".note", li));
  const st = notes.map(() => ({ rx: 0, ry: 0, tx: 0, ty: 0, lift: 0, tl: 0, moved: 0, out: "" }));
  if (fine) {
    notes.forEach((n, i) => {
      const s = st[i];
      n.addEventListener("pointerenter", (e) => {
        if (e.pointerType === "mouse" || e.pointerType === "pen") s.tl = 1;
      });
      n.addEventListener("pointermove", (e) => {
        if (e.pointerType === "touch") return;
        if (row.dragging) {
          s.tx = s.ty = 0;
          return;
        }
        const r = n.getBoundingClientRect();
        const nx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
        const ny = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
        s.ty = nx * 4.2; // rotateY
        s.tx = -ny * 3.4; // rotateX
        s.moved = performance.now();
      });
      n.addEventListener("pointerleave", () => {
        s.tl = 0;
        s.tx = s.ty = 0;
      });
    });
  }

  let lastX = rail.scrollLeft;
  let lastT = 0;
  let vel = 0;
  let lean = 0;
  loopWhileVisible(
    rail,
    (t, dt) => {
      const x = rail.scrollLeft + row.over;
      if (t - lastT > 0.2) lastX = x; // back on screen: start from the present
      lastT = t;
      const v = (x - lastX) / Math.max(dt, 1 / 240);
      lastX = x;
      vel = damp(vel, clamp(v, -6000, 6000), 14, dt);
      // the row moving left (x rising) leaves the tops of the cards a little behind: they lean right
      lean = damp(lean, clamp(vel / 2400, -1, 1), 6, dt);
      const held = row.dragging;
      const now = performance.now();
      for (let i = 0; i < notes.length; i++) {
        const s = st[i];
        const tl = held ? 0 : s.tl;
        // a pointer that rests on the card (you are reading it) lets the paper settle flat again
        const rest = held || now - s.moved > 700;
        s.lift = damp(s.lift, tl, 7, dt);
        s.rx = damp(s.rx, rest ? 0 : s.tx, rest ? 4 : 7, dt);
        s.ry = damp(s.ry, rest ? 0 : s.ty, rest ? 4 : 7, dt);
        const l = lean * (2.1 + (i % 3) * 0.35);
        // flat, the card gets no 3D transform at all (or only a whole-pixel lift): its text stays crisp
        const flat = Math.abs(s.rx) < 0.01 && Math.abs(s.ry) < 0.01 && Math.abs(l) < 0.01;
        const out =
          flat && s.lift < 0.002
            ? ""
            : flat && s.lift > 0.995
              ? "translateY(-9px)"
              : `perspective(1200px) translate3d(0, ${(-s.lift * 9).toFixed(2)}px, 0) rotateX(${s.rx.toFixed(2)}deg) ` +
                `rotateY(${s.ry.toFixed(2)}deg) rotate(${l.toFixed(2)}deg)`;
        if (out !== s.out) {
          s.out = out;
          notes[i].style.transform = out;
        }
      }
    },
    "80px 0px",
  );
}

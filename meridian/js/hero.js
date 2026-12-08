// The hero: the headline rises, a globe of meridians turns behind it (leaning toward the pointer), and the departures
// board clatters into life: every cell falls from blank to its value, then the board runs — the earliest departure
// starts boarding, ships, and the board rolls up to make room for the next one; a delay clears now and then. The
// board's clock is the visitor's own time. Scrolling away, the board tips back like a sign overhead. The board holds
// still while you read it (pointer over it, or focus on its table) and everything in it rests while it is off screen.
import { $, $$, calm, fine, gsap, ScrollTrigger, split, loopWhileVisible, onScreen, pointer, damp } from "./core.js";
import { Flap } from "./flap.js";

const COLS = [
  ["time", 5],
  ["dest", 16],
  ["line", 9],
  ["plat", 2],
  ["rem", 11],
];
const POOL = [
  ["11:45", "ONBOARDING FLOW", "GROWTH", "3"],
  ["12:10", "DATA EXPORT", "CORE", "4"],
  ["12:30", "ANDROID 2.4", "MOBILE", "2"],
  ["13:00", "PRICING PAGE", "STUDIO", "1"],
  ["13:25", "AUDIT LOG", "PLATFORM", "5"],
  ["14:00", "HELP CENTRE", "SUPPORT", "3"],
  ["14:20", "DESIGN TOKENS", "STUDIO", "2"],
  ["15:00", "Q2 PLANNING", "PRODUCT", "1"],
  ["15:40", "SEARCH V3", "CORE", "4"],
  ["16:15", "PARTNER API", "PLATFORM", "5"],
];
const REMARK = { ontime: "ON TIME", boarding: "BOARDING", shipped: "SHIPPED ✓" };

export default function init(root) {
  globe(root);
  const board = $("[data-board]", root);
  const tilt = $("[data-board-tilt]", root);
  const rowsEl = $$(".board__row", root);
  // the board's state, read from the page as written
  const rows = rowsEl.map((el) => ({
    el,
    status: el.dataset.status,
    values: COLS.map(([k]) => $(`.board__${k}`, el).textContent.trim()),
    flaps: null,
  }));
  for (const r of rows) r.flaps = COLS.map(([k, len], i) => new Flap($(`.board__${k}`, r.el), { length: len, align: k === "plat" ? "right" : "left" }));
  const clock = $("[data-clock]", root);
  const clockFlap = clock ? new Flap(clock, { length: 5 }) : null;
  clockFlap?.el.classList.add("board__hm");
  const sec = $("[data-clock-sec]", root);
  const now = () => {
    const d = new Date();
    return [`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`, String(d.getSeconds()).padStart(2, "0")];
  };
  // the columns the board has room for at this width (the others are in the table, off screen: they land at once)
  const shown = () => COLS.map(([k]) => ($(`.board__cols .board__${k}`, root)?.offsetWidth || 0) > 1);

  // ── the clock: kept while the board is on screen (under reduced motion too: it lands, but tells the truth) ──
  let lastHM = now()[0];
  let clockId = 0;
  const tickClock = () => {
    const [hm, s] = now();
    if (sec) sec.textContent = s;
    if (hm !== lastHM) clockFlap?.set(hm, { speed: 0.07 });
    lastHM = hm;
  };
  let visible = false;
  onScreen(
    board,
    (v) => {
      visible = v;
      clearInterval(clockId);
      if (v) {
        tickClock();
        clockId = setInterval(tickClock, 1000);
      }
    },
    "0px",
  );
  // the ticker and the boarding lamp rest (css) whenever their own part of the board is off screen
  for (const el of [...rowsEl, $(".board__foot", root)]) onScreen(el, (v) => el.classList.toggle("is-off", !v), "0px");

  const intro = () => {
    root.classList.add("is-in");
    $$("[data-hero-in]", root).forEach((el, i) => el.style.setProperty("--d", `${(0.25 + i * 0.09).toFixed(2)}s`));
    const title = $("[data-hero-title]", root);
    const s = split(title, "lines,words");
    if (s && gsap) {
      gsap.from(s.words, { yPercent: 115, rotate: 3, duration: 1.3, ease: "expo.out", stagger: 0.05, delay: 0.05, onComplete: () => s.revert() });
    }
  };

  if (calm) {
    root.classList.add("is-in");
    if (clockFlap) clockFlap.set(now()[0], { instant: true });
    if (sec) sec.textContent = now()[1];
    return;
  }

  // every cell starts blank and falls to its value as the board arrives
  for (const r of rows) r.flaps.forEach((f) => f.set("", { instant: true }));
  clockFlap?.set("", { instant: true });
  const start = () => {
    intro();
    setTimeout(() => {
      const vis = shown();
      rows.forEach((r, i) =>
        r.flaps.forEach((f, j) => f.set(r.values[j], { instant: !vis[j], delay: i * 0.12 + j * 0.06, stagger: 0.018, speed: 0.05 })),
      );
      lastHM = now()[0];
      clockFlap?.set(lastHM, { delay: 0.2 });
    }, 700);
  };
  if (document.fonts?.ready) document.fonts.ready.then(start);
  else start();

  // ── the board runs ──
  let pool = 0;
  let vis = COLS.map(() => true);
  const setRow = (r, values, status, opts = {}) => {
    r.values = values;
    r.status = status;
    r.el.dataset.status = status;
    return Promise.all(
      r.flaps.map((f, j) => f.set(values[j], { instant: !vis[j], delay: (opts.delay || 0) + j * 0.05, stagger: 0.02, speed: 0.05 })),
    );
  };
  let tick = 0;
  let busy = false;
  const step = async () => {
    // nothing moves while the board is off screen, or while someone is reading it
    if (!visible || busy || document.hidden || board.matches(":hover, :focus-within")) return;
    busy = true;
    tick++;
    vis = shown();
    const first = rows[0];
    if (first.status === "shipped") {
      // the board rolls up: every row takes the one below it, and a new departure joins at the foot
      const next = POOL[pool++ % POOL.length];
      const data = rows.map((r) => [r.values.slice(), r.status]);
      await Promise.all(
        rows.map((r, i) => {
          const [values, status] = i < rows.length - 1 ? data[i + 1] : [[...next, REMARK.ontime], "ontime"];
          return setRow(r, values, status, { delay: i * 0.08 });
        }),
      );
    } else {
      const r = rows.find((x) => x.status !== "shipped" && x.status !== "delayed") || first;
      const to = r.status === "ontime" ? "boarding" : "shipped";
      await setRow(r, [...r.values.slice(0, 4), REMARK[to]], to);
    }
    // and every few ticks a delay clears, a day at a time
    if (tick % 3 === 0) {
      const d = rows.find((x) => x.status === "delayed");
      if (d) {
        const days = parseInt(d.values[4].replace(/\D/g, ""), 10) || 1;
        if (days > 1) await setRow(d, [...d.values.slice(0, 4), `DELAYED ${days - 1}D`], "delayed");
        else await setRow(d, [...d.values.slice(0, 4), REMARK.ontime], "ontime");
      }
    }
    busy = false;
  };
  setTimeout(() => setInterval(step, 4200), 3600);

  // ── scrolling away, the board tips back overhead and the headline drifts up ──
  if (gsap && ScrollTrigger) {
    const stage = $("[data-hero-stage]", root);
    // the tilt turns a wrapper, never the board: the board's entrance is a css transition on its own transform, and
    // a tween on the same element would read that not-yet-arrived pose as its start and hold it there for good
    gsap.fromTo(
      tilt || board,
      { rotateX: 0, scale: 1 },
      {
        rotateX: 9,
        scale: 0.965,
        transformOrigin: "50% 0%",
        ease: "none",
        immediateRender: false,
        scrollTrigger: { trigger: stage, start: "top 45%", end: "bottom top", scrub: true },
      },
    );
    gsap.to($(".hero__inner", root), {
      yPercent: -10,
      opacity: 0.35,
      ease: "none",
      scrollTrigger: { trigger: root, start: "top top", end: "45% top", scrub: true },
    });
  }
}

// A globe of meridians and parallels, drawn in the engraving's ink, very faint, turning slowly; the pointer leans it.
function globe(root) {
  const c = $(".hero__globe", root);
  if (!c) return;
  const ctx = c.getContext("2d");
  if (!ctx) return;
  let w = 0;
  let dpr = 1;
  const resize = () => {
    const r = c.getBoundingClientRect();
    // faint hairlines at 6-16% ink: a store at 1.25x reads the same as one at 2x, with 40% of the pixels to fill
    dpr = Math.min(devicePixelRatio || 1, 1.25);
    w = r.width;
    c.width = Math.round(r.width * dpr);
    c.height = Math.round(r.height * dpr);
  };
  resize();
  const tilt0 = -0.38;
  let yaw = 0.6;
  let tilt = tilt0;
  let lean = 0;
  const draw = (t, dt) => {
    if (!w) return;
    const R = w * 0.46;
    const cx = w / 2;
    const cy = w / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, w);
    yaw += dt * 0.045;
    lean = damp(lean, fine && pointer.active ? pointer.nx * 0.25 : 0, 2, dt);
    tilt = damp(tilt, tilt0 + (fine && pointer.active ? pointer.ny * 0.12 : 0), 2, dt);
    const Y = yaw + lean;
    const ct = Math.cos(tilt);
    const stt = Math.sin(tilt);
    const project = (lat, lon) => {
      const x = Math.cos(lat) * Math.sin(lon + Y);
      const y = Math.sin(lat);
      const z = Math.cos(lat) * Math.cos(lon + Y);
      const y2 = y * ct - z * stt;
      const z2 = y * stt + z * ct;
      return [cx + x * R, cy - y2 * R, z2];
    };
    const line = (pts) => {
      // front and back drawn apart: the far side fainter
      for (const front of [false, true]) {
        ctx.beginPath();
        let pen = false;
        for (const [x, y, z] of pts) {
          if (z >= 0 === front) {
            if (!pen) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
            pen = true;
          } else pen = false;
        }
        ctx.strokeStyle = front ? "rgba(74,45,27,0.16)" : "rgba(74,45,27,0.06)";
        ctx.stroke();
      }
    };
    ctx.lineWidth = 0.9;
    const N = 72;
    for (let m = 0; m < 24; m++) {
      const lon = (m / 24) * Math.PI * 2;
      const pts = [];
      for (let i = 0; i <= N; i++) pts.push(project(-Math.PI / 2 + (i / N) * Math.PI, lon));
      line(pts);
    }
    for (let p = -5; p <= 5; p++) {
      const lat = (p / 6) * (Math.PI / 2);
      const pts = [];
      for (let i = 0; i <= N * 2; i++) pts.push(project(lat, (i / (N * 2)) * Math.PI * 2));
      line(pts);
    }
    // the prime meridian, a little stronger, with an engine's light running down it
    ctx.lineWidth = 1.3;
    const prime = [];
    for (let i = 0; i <= N; i++) prime.push(project(-Math.PI / 2 + (i / N) * Math.PI, 0));
    line(prime);
    const k = (t * 0.05) % 1;
    const [x, y, z] = project(Math.PI / 2 - k * Math.PI, 0);
    if (z > 0) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(194,65,43,0.55)";
      ctx.fill();
    }
    // the outline
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(74,45,27,0.14)";
    ctx.lineWidth = 1;
    ctx.stroke();
  };
  // resizing a canvas wipes it: draw it again at once, where it stands (under reduced motion nothing else would)
  new ResizeObserver(() => {
    resize();
    draw(calm ? 0 : performance.now() / 1000, 0);
  }).observe(c);
  if (calm) {
    c.classList.add("is-on");
    return;
  }
  requestAnimationFrame(() => c.classList.add("is-on"));
  loopWhileVisible(c, draw, "0px");
}

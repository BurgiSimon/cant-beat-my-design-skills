import { drawLandscape } from "./landscapes.js";
import { drawForeground } from "./foreground.js";

const clamp = n => Math.max(0, Math.min(1, n));
const tau = Math.PI * 2;

// The print is the far plane. Landmarks share its coordinates, foreground and
// airborne objects move at their own depths. The radio itself never moves.
export function createScene(art, surface, playNote) {
  const stage = art.querySelector(".frame");
  const camera = art.querySelector(".camera");
  const print = art.querySelector(".print");
  const canvas = art.querySelector(".weather");
  const ctx = canvas.getContext("2d");
  const view = { ctx, time: 0, dx: 0, dy: 0, waves: [], pointer: null };
  let running = false;
  let pointer = null;
  let key = -1;
  let last = 0;
  let frame = 0;
  let targetX = 0;
  let targetY = 0;

  function measure() {
    const bounds = art.getBoundingClientRect();
    camera.style.transform = "";
    const rect = print.getBoundingClientRect();
    const w = bounds.width, h = bounds.height;
    if (!w || !h) return;
    const box = stage.getBoundingClientRect();
    const zoom = box.width / w;
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(2500000 / (w * h)));
    if (running) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    // The wide layout extends only the valley to the left of the centre seam.
    const split = (rect.left - box.left + rect.width / 2) / zoom;
    const valley = parseFloat(getComputedStyle(print, "::before").width) || rect.width / (2 * zoom);
    const scale = rect.width / (1672 * zoom);
    Object.assign(view, {
      w, h, ratio, scale, unit: Math.min(w / 1050, h / 800, 1.6),
      x: x => split + (x - 836) * (x < 836 ? valley / 836 : scale) - view.dx,
      y: y => (rect.top - box.top) / zoom + y * scale - view.dy,
    });
    if (running) paint();
  }

  function paint() {
    const { w, h, ratio, dx, dy } = view;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    // Project the hand and its echoes into the frame throughout the slow zoom.
    const box = stage.getBoundingClientRect();
    camera.style.transform = `translate3d(${-dx}px,${-dy}px,0)`;
    const project = point => {
      point.x = (point.pageX - box.left - scrollX) * w / box.width;
      point.y = (point.pageY - box.top - scrollY) * h / box.height;
    };
    if (view.pointer) project(view.pointer);
    for (const wave of view.waves) project(wave);
    drawLandscape(view);
    drawForeground(view);
    for (const wave of view.waves) drawEcho(view, wave);
  }

  function advance(now) {
    frame = requestAnimationFrame(advance);
    const elapsed = now - last;
    // Give slow weather a film cadence, then follow a hand at display rate.
    const moving = Math.abs(view.dx - targetX) + Math.abs(view.dy - targetY) > .15;
    if (!moving && !view.waves.length && elapsed < 31) return;
    last = now;
    const dt = Math.min(elapsed / 1000, .06);
    view.time += dt;
    const ease = 1 - Math.exp(-dt * 4.8);
    view.dx += (targetX - view.dx) * ease;
    view.dy += (targetY - view.dy) * ease;
    while (view.waves.length && view.time - view.waves[0].time > 2.6) view.waves.shift();
    paint();
  }

  function schedule() {
    cancelAnimationFrame(frame);
    last = performance.now();
    if (running && !document.hidden) frame = requestAnimationFrame(advance);
  }
  function rest() {
    targetX = targetY = 0;
    view.pointer = null;
  }
  function release() {
    pointer = null;
    key = -1;
  }
  function strike(i, x = (i + .5) * view.w / 5, y = view.h * .57) {
    playNote(i);
    if (!running) return;
    view.waves.push({ pageX: x, pageY: y, time: view.time });
    if (view.waves.length > 8) view.waves.shift();
  }
  function point(e) {
    const x = e.pageX, y = e.pageY;
    if (running) {
      targetX = (2 * x - view.w) * .007;
      targetY = (2 * y - view.h) * .0055;
      view.pointer = { pageX: x, pageY: y };
    }
    if (pointer === e.pointerId) {
      const next = Math.min(4, Math.floor(clamp(x / view.w) * 5));
      if (key !== next) {
        key = next;
        strike(key, x, y);
      }
    }
  }
  surface.addEventListener("pointerdown", e => {
    if (e.button !== 0 || !e.isPrimary) return;
    pointer = e.pointerId;
    surface.setPointerCapture(pointer);
    point(e);
  });
  surface.addEventListener("lostpointercapture", release);
  surface.addEventListener("pointerleave", rest);
  surface.addEventListener("pointermove", point);
  window.addEventListener("blur", () => { release(); rest(); });
  document.addEventListener("visibilitychange", schedule);
  new ResizeObserver(measure).observe(art);
  window.addEventListener("resize", measure);

  return {
    strike,
    station(id) {
      view.id = id;
      view.waves.length = 0;
      release();
      measure();
    },
    motion(enabled) {
      running = enabled && Boolean(ctx);
      if (!running) {
        rest();
        view.waves.length = 0;
        camera.style.transform = "";
        view.dx = view.dy = 0;
        canvas.width = canvas.height = 1;
      } else measure();
      schedule();
    },
    // cloneNode copies the poster but leaves the canvas blank during an iris change.
    freeze(old) {
      if (running) old.querySelector(".weather").getContext("2d").drawImage(canvas, 0, 0);
    },
  };
}

// Two expanding wave fronts and a fine spray of light at the plucked position.
function drawEcho({ ctx, time, unit }, wave) {
  const age = time - wave.time;
  if (age > 1.85) return;
  ctx.save();
  ctx.translate(wave.x, wave.y);
  ctx.strokeStyle = ctx.fillStyle = "#fff8d9";
  for (const delay of [0, .22]) {
    const p = (age - delay) / 1.6;
    if (p <= 0 || p >= 1) continue;
    ctx.globalAlpha = .82 * (1 - p) ** 2;
    ctx.lineWidth = 1.5 - p;
    ctx.beginPath();
    ctx.arc(0, 0, (1 - (1 - p) ** 2) * (80 + 92 * unit), 0, tau);
    ctx.stroke();
  }
  for (let i = 1; i <= 18; i++) {
    const a = i * 2.4;
    const radius = (1 - Math.exp(-age * 3)) * (25 + 65 * unit) * (.74 + .33 * Math.cos(i * 17));
    ctx.globalAlpha = clamp(1 - age * (.65 + .12 * Math.sin(i)));
    ctx.beginPath();
    ctx.arc(radius * Math.sin(a), radius * Math.cos(a) - age * 12, i % 3 ? 1.3 : 2, 0, tau);
    ctx.fill();
  }
  ctx.restore();
}

// The footer's engraving, in motion: the viaduct builds itself course by course the first time it comes into view,
// then a train runs across it on a loop, chuffing steam from its chimney four times a turn of its drivers. The steam
// parts round the pointer; the scroll's speed hurries the train; a click on the engine pulls its whistle (a jet of
// white steam and, made in WebAudio, its sound). Under reduced motion the plate is printed once, train mid-crossing
// (reprinted only if its box changes), and there is no whistle to pull.
import { $, calm, fine, loopWhileVisible, once, clamp, damp, lenis, emit } from "./core.js";
import { drawViaduct, makeTrain, drawTrain, Steam, TRAIN } from "./engraving.js";

const DESIGN_H = 640; // the scene's height in u (at 1440 wide it is 640px)
const DECK = 351; // the parapet's top, in u from the scene's top
const BASE_SPEED = 116; // u per second: a scenic pace
const COURSE = 9.4;

export default function init(root) {
  const scene = $("[data-scene]", root);
  const canvas = $(".footer__canvas", root);
  if (!scene || !canvas) return;
  const plate = document.createElement("canvas"); // the viaduct, still
  plate.className = "footer__canvas footer__plate";
  plate.setAttribute("aria-hidden", "true");
  canvas.before(plate);
  const pctx = plate.getContext("2d");
  const ctx = canvas.getContext("2d");
  if (!pctx || !ctx) return;
  root.classList.add("is-armed");

  const st = {
    w: 0,
    h: 0,
    s: 1,
    dpr: 1,
    wu: 1440,
    cache: null,
    sprites: null,
    x: -TRAIN.length - 40, // the train's rear, in u (it rolls in from the left)
    speed: BASE_SPEED,
    turn: 0,
    chuff: 0,
    gap: 0,
    whistle: 0,
    built: calm ? 1 : 0, // 0..1 the intro's progress
    buildStart: -1,
    pointer: null,
    over: false,
  };
  const steam = new Steam(9);

  function size() {
    const r = scene.getBoundingClientRect();
    const w = Math.round(r.width);
    const h = Math.round(r.height);
    if (!w || !h) return false;
    if (w === st.w && h === st.h && st.cache) return false;
    st.w = w;
    st.h = h;
    st.s = h / DESIGN_H;
    st.dpr = Math.min(devicePixelRatio || 1, 2);
    st.wu = w / st.s;
    for (const c of [plate, canvas]) {
      c.width = Math.round(w * st.dpr);
      c.height = Math.round(h * st.dpr);
    }
    // the viaduct, once, into a bitmap
    const cache = document.createElement("canvas");
    cache.width = plate.width;
    cache.height = plate.height;
    const c = cache.getContext("2d");
    const k = st.s * st.dpr;
    c.setTransform(k, 0, 0, k, 0, 0);
    drawViaduct(c, st.wu, DESIGN_H + 2, DECK, { lw: 0.8 / k + 0.15 });
    st.cache = cache;
    st.sprites = makeTrain(k);
    paintPlate();
    return true;
  }

  // the plate: whole, or (during the intro) course by course from the foot up, stone by stone left to right
  function paintPlate(t = st.built) {
    pctx.setTransform(1, 0, 0, 1, 0, 0);
    pctx.clearRect(0, 0, plate.width, plate.height);
    if (!st.cache) return;
    if (t >= 1) {
      pctx.drawImage(st.cache, 0, 0);
      return;
    }
    const k = st.s * st.dpr;
    const rows = [];
    // the masonry's courses, bottom first, then the top band (parapet) as the last few rows
    for (let y = DESIGN_H; y > DECK + 56; y -= COURSE) rows.push([y - COURSE, y]);
    rows.push([DECK + 45.6, DECK + 56], [DECK + 32, DECK + 45.6], [DECK + 20, DECK + 32], [DECK - 1, DECK + 20]);
    const n = rows.length;
    const stone = 20;
    rows.forEach(([y0, y1], i) => {
      const start = (i / n) * 0.62;
      const p = clamp((t - start) / 0.38);
      if (p <= 0) return;
      const e = 1 - Math.pow(1 - p, 2.4);
      let xu = e * (st.wu + stone);
      if (p < 1) xu = Math.floor(xu / stone) * stone + ((i * 7) % stone); // stone by stone
      const sx = 0;
      const sy = Math.max(0, Math.floor(y0 * k));
      const sw = Math.min(st.cache.width, Math.ceil(xu * k));
      const sh = Math.min(st.cache.height - sy, Math.ceil((y1 - y0) * k) + 1);
      if (sw > 0 && sh > 0) pctx.drawImage(st.cache, sx, sy, sw, sh, sx, sy, sw, sh);
    });
  }

  const trainY = DECK; // the wheels run on the parapet's top
  function trainBox() {
    return { x0: st.x - 6, x1: st.x + TRAIN.length + 6, y0: trainY - TRAIN.height, y1: trainY + 2 };
  }

  function step(dt) {
    // the scroll hurries the train (and the page's own momentum carries it a moment)
    const v = Math.abs(lenis?.velocity || 0);
    const target = BASE_SPEED + Math.min(320, v * 9) + (st.whistle > 0 ? 18 : 0);
    if (st.gap > 0) {
      st.gap -= dt;
      if (st.gap <= 0) st.x = -TRAIN.length - 30;
    } else {
      st.speed = damp(st.speed, target, 2.2, dt);
      const dx = st.speed * dt;
      st.x += dx;
      st.turn += dx;
      // a chuff every half turn of the drivers
      const driver = TRAIN.wheels.find((w) => w.driver).r;
      st.chuff += dx;
      const every = (Math.PI * 2 * driver) / 2;
      while (st.chuff > every) {
        st.chuff -= every;
        const cx = st.x + TRAIN.chimney.x;
        // now and then a chuff is lost, which leaves the gaps between the clouds
        if (Math.random() < 0.14) continue;
        if (cx > -80 && cx < st.wu + 160)
          steam.emit(cx + (Math.random() - 0.5) * 3, trainY + TRAIN.chimney.y - 4, {
            vx: st.speed * 0.12,
            vy: -52 - Math.random() * 26,
            size: 0.7 + Math.random() * 0.6 + Math.min(0.4, (st.speed - BASE_SPEED) / 400),
          });
      }
      // and between the chuffs a steady draught: a dark column straight out of the chimney
      st.draft = (st.draft || 0) + dt;
      while (st.draft > 0.05) {
        st.draft -= 0.05;
        const cx = st.x + TRAIN.chimney.x;
        if (cx > -40 && cx < st.wu + 80)
          steam.emit(cx + (Math.random() - 0.5) * 2, trainY + TRAIN.chimney.y - 1, { vx: st.speed * 0.55, vy: -80 - Math.random() * 24, kind: "draft" });
      }
      if (st.x > st.wu + 60) st.gap = 2.6 + Math.random() * 2;
    }
    // the whistle: a thin white jet straight up while it sounds
    if (st.whistle > 0) {
      st.whistle -= dt;
      st._w = (st._w || 0) + dt;
      while (st._w > 0.045) {
        st._w -= 0.045;
        steam.emit(st.x + TRAIN.whistle.x, trainY + TRAIN.whistle.y, { vx: st.speed * 0.3 + (Math.random() - 0.5) * 20, vy: -150 - Math.random() * 40, kind: "whistle" });
      }
    }
    const push = st.pointer && st.pointer.active ? st.pointer : null;
    steam.update(dt, { wind: -12, push });
    if (push) {
      push.vx *= 0.8;
      push.vy *= 0.8;
    }
  }

  function draw() {
    const k = st.s * st.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const lw = 0.8 / k + 0.15;
    // the steam behind the train; it thins out before it reaches the links
    steam.draw(ctx, { lw, top: 30 });
    if (st.gap <= 0 && st.sprites) {
      const bob = Math.sin(st.turn * 0.09) * 0.35;
      drawTrain(ctx, st.sprites, st.x, trainY, st.turn, { lw, bob });
    }
  }

  // ── the whistle's voice, made on the spot: two pipes a minor third apart, breath, and a little bend ──
  let audio = null;
  function sound() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
      const a = audio;
      const t = a.currentTime;
      const out = a.createGain();
      out.gain.setValueAtTime(0, t);
      out.gain.linearRampToValueAtTime(0.11, t + 0.09);
      out.gain.setValueAtTime(0.11, t + 0.85);
      out.gain.exponentialRampToValueAtTime(0.0008, t + 1.4);
      const lp = a.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 2600;
      out.connect(lp).connect(a.destination);
      for (const [f, g] of [
        [523.25, 0.5],
        [622.25, 0.42],
        [784, 0.22],
      ]) {
        const o = a.createOscillator();
        o.type = "triangle";
        o.frequency.setValueAtTime(f * 0.94, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.16);
        o.frequency.exponentialRampToValueAtTime(f * 0.985, t + 1.35);
        const vib = a.createOscillator();
        const vg = a.createGain();
        vib.frequency.value = 5.2;
        vg.gain.value = f * 0.004;
        vib.connect(vg).connect(o.frequency);
        const og = a.createGain();
        og.gain.value = g;
        o.connect(og).connect(out);
        o.start(t);
        vib.start(t);
        o.stop(t + 1.45);
        vib.stop(t + 1.45);
      }
      // breath: filtered noise under the pipes
      const len = Math.floor(a.sampleRate * 1.45);
      const buf = a.createBuffer(1, len, a.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const n = a.createBufferSource();
      n.buffer = buf;
      const bp = a.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1800;
      bp.Q.value = 0.8;
      const ng = a.createGain();
      ng.gain.value = 0.32;
      n.connect(bp).connect(ng).connect(out);
      n.start(t);
    } catch {
      /* no sound, then: the steam still goes up */
    }
  }

  function whistle() {
    if (st.gap > 0) return; // no train on the bridge
    if (st.whistle > 0.4) return;
    st.whistle = 1.15;
    sound();
    emit("whistle");
  }

  // ── reduced motion: one print, the train mid-crossing as in the shot, its steam laid out behind it ──
  function still() {
    size();
    st.built = 1;
    paintPlate();
    // mid-span where it fits (as in the shot); on a narrow screen pulled back so the engine is still in view
    const end = Math.min(st.wu / 2 - 125, Math.max((st.wu - TRAIN.length) / 2, st.wu - TRAIN.length - 28));
    st.x = end - BASE_SPEED * 5.2;
    st.speed = BASE_SPEED;
    // a reprint (after a resize) replays the first print exactly: fresh steam, its generator and the drivers' phase
    Object.assign(steam, new Steam(9));
    st.turn = st.chuff = st.draft = 0;
    const real = Math.random;
    let seed = 42;
    Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 5.2 * 30; i++) step(1 / 30);
    Math.random = real;
    st.x = end;
    draw();
    root.classList.add("is-live", "is-in");
  }

  if (calm) {
    const go = () => still();
    if (document.fonts?.ready) document.fonts.ready.then(go);
    else go();
    // reprinted to its new box once the box has its new size (a window's resize event comes before the scene's
    // height has followed its width, which squashed the print); a rotation or a drag settles first
    if (window.ResizeObserver) {
      let t;
      new ResizeObserver(() => {
        clearTimeout(t);
        t = setTimeout(() => {
          const r = scene.getBoundingClientRect();
          if (st.cache && (Math.round(r.width) !== st.w || Math.round(r.height) !== st.h)) still();
        }, 80);
      }).observe(scene);
    } else addEventListener("resize", () => {
      st.w = 0;
      still();
    });
    // and nothing to pull: a still has no whistle, so neither a button nor the engine under the pointer offers one
    return;
  }

  // a real button for the whistle, for keyboards (it shows when focused)
  const button = document.createElement("button");
  button.type = "button";
  button.className = "footer__whistle";
  button.textContent = "Pull the whistle";
  scene.append(button);

  // ── pointer: the steam parts round it; over the engine it offers the whistle ──
  const toLocal = (e) => {
    const r = scene.getBoundingClientRect();
    return [(e.clientX - r.left) / st.s, (e.clientY - r.top) / st.s];
  };
  scene.addEventListener(
    "pointermove",
    (e) => {
      const [x, y] = toLocal(e);
      const p = st.pointer || (st.pointer = { x, y, vx: 0, vy: 0, active: true });
      p.vx = (x - p.x) * 12;
      p.vy = (y - p.y) * 12;
      p.x = x;
      p.y = y;
      p.active = true;
      const b = trainBox();
      const over = st.gap <= 0 && x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1;
      if (over !== st.over) {
        st.over = over;
        root.classList.toggle("is-over-train", over);
        emit("cursor", over ? "Pull the whistle" : null);
      }
    },
    { passive: true },
  );
  scene.addEventListener("pointerleave", () => {
    if (st.pointer) st.pointer.active = false;
    if (st.over) {
      st.over = false;
      root.classList.remove("is-over-train");
      emit("cursor", null);
    }
  });
  scene.addEventListener("click", (e) => {
    const [x, y] = toLocal(e);
    const b = trainBox();
    if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) whistle();
  });
  button.addEventListener("click", whistle);

  size();
  root.classList.add("is-live");
  // pre-roll a little steam so the very first frame isn't bare if the visitor arrives mid-run
  let started = false;
  const start = () => {
    if (!started) {
      started = true;
      st.buildStart = performance.now();
    }
    root.classList.add("is-in");
  };
  once(scene, start, "0px 0px -18% 0px");
  // a keyboard can reach the links before the scroll brings the scene up: focus in the footer starts the show too,
  // so a focused link is never invisible (and once shown, the type stays)
  root.addEventListener("focusin", start, { once: true });
  if (root.contains(document.activeElement)) start();
  // arriving straight at the bottom (a deep link, a restored position) is no reason to skip the show
  let ro;
  if (window.ResizeObserver) {
    let t;
    ro = new ResizeObserver(() => {
      clearTimeout(t);
      t = setTimeout(() => {
        if (size() && st.built < 1) paintPlate();
      }, 80);
    });
    ro.observe(scene);
  } else addEventListener("resize", () => size());

  loopWhileVisible(
    scene,
    (time, dt) => {
      if (!started) return;
      if (st.built < 1) {
        st.built = clamp((performance.now() - st.buildStart) / 2200);
        paintPlate();
      }
      // the train waits for the first courses to be laid before it rolls on
      if (st.built > 0.55 || st.built >= 1) step(dt);
      draw();
    },
    "160px 0px",
  );
}

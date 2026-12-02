// Features: six cards, six small living demos. The HTML and CSS rest complete without any of this; each part below
// only brings one card to life, only while it is on screen, and under reduced motion (calm) leaves it resting.
//   cards   a soft iris spotlight follows the pointer over each card, which tilts a hair (fine pointers)
//   inbox   late-night notes arrive every few seconds (the menu-bar ones are typed into the capture field first)
//   focus   River, Rain and Night meadow, generated live with WebAudio, with a pixel visualizer that breathes with them
//   letter  the day's noisy pings pop in, then fold into one calm evening letter
//   stats   a week drawn like a gentle hill, scrubbable with the pointer and the arrow keys
//   vault   an encrypted line that decrypts character by character as the lock opens
import { $, $$, calm, fine, gsap, loop, loopWhileVisible, onScreen, damp, clamp } from "./core.js";

export default function init(root) {
  for (const part of [cards, inbox, focus, letter, stats, vault]) {
    try {
      part(root);
    } catch (err) {
      console.error("[lansen] features:", part.name, err);
    }
  }
}

// ───────────────────────────── cards: spotlight + tilt ─────────────────────────────
function cards(root) {
  if (calm || !fine) return;
  for (const card of $$("[data-card]", root)) {
    const big = !!card.closest(".features__cell--inbox, .features__cell--launch");
    const max = big ? 1.1 : 1.9; // degrees
    let rect = null;
    let rx = null;
    let ry = null;
    if (gsap) {
      gsap.set(card, { transformPerspective: 1200, force3D: false });
      rx = gsap.quickTo(card, "rotationX", { duration: 0.9, ease: "power3.out" });
      ry = gsap.quickTo(card, "rotationY", { duration: 0.9, ease: "power3.out" });
    }
    const forget = () => (rect = null);
    card.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "touch") return;
      rect = card.getBoundingClientRect();
      card.classList.add("is-lit");
      addEventListener("scroll", forget, { passive: true });
    });
    card.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      rect ??= card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      card.style.setProperty("--sx", `${x.toFixed(1)}px`);
      card.style.setProperty("--sy", `${y.toFixed(1)}px`);
      rx?.(clamp(0.5 - y / rect.height, -0.5, 0.5) * max);
      ry?.(clamp(x / rect.width - 0.5, -0.5, 0.5) * max);
    });
    card.addEventListener("pointerleave", () => {
      card.classList.remove("is-lit");
      removeEventListener("scroll", forget);
      rect = null;
      rx?.(0);
      ry?.(0);
    });
  }
}

// ───────────────────────────── 1 · the idea inbox ─────────────────────────────
const ICON = {
  menu: '<rect x="2" y="2.5" width="12" height="11" rx="2" /><path d="M2 6h12" />',
  phone: '<rect x="4.5" y="1.75" width="7" height="12.5" rx="1.8" /><path d="M7.2 11.9h1.6" />',
  email: '<rect x="2" y="3.5" width="12" height="9" rx="1.8" /><path d="m2.6 4.6 5.4 4 5.4-4" />',
  voice: '<path d="M3 6.8v2.4M5.5 4.8v6.4M8 2.8v10.4M10.5 5.3v5.4M13 7v2" />',
};
const VIA = { menu: "Menu bar", phone: "Phone", email: "Email-in", voice: "Voice note" };
const NOTES = [
  ["menu", "Onboarding that starts with a blank page"],
  ["phone", "Photograph the river from the same rock every week"],
  ["voice", "A soft alarm that fades in with birdsong", "0:21"],
  ["email", "Fwd: notes from the woodworking fair"],
  ["menu", "Rename Settings to “Your corner”?"],
  ["phone", "Workshop idea: one bench in one weekend"],
  ["voice", "A newsletter that only arrives when it has something to say", "0:34"],
  ["menu", "Print the waitlist names on the launch poster"],
  ["email", "Fwd: a reader asking for a printable version"],
  ["phone", "A tea timer that also times the work"],
];
const clock = (m) => {
  const h = Math.floor(m / 60) % 24;
  return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

function inbox(root) {
  const el = $("[data-inbox]", root);
  if (!el || calm) return;
  const list = $("[data-list]", el);
  const field = $("[data-field]", el);
  const typed = $("[data-typed]", el);
  const count = $("[data-count]", el);
  let n = list.children.length;
  let i = 0;
  let minutes = 52; // 12:52 AM, the newest note in the HTML
  let wait = 1.4;
  let typing = null;
  const CHAR = 0.034;

  const arrive = ([src, text, len]) => {
    const step = 6 + ((i * 5) % 9);
    minutes = (minutes + step) % 1440;
    if (minutes > 255 && minutes < 1400) minutes = 1412; // after 4:15 AM the night starts over
    const li = document.createElement("li");
    li.className = "f-inbox__row is-new is-enter";
    li.innerHTML = `<span class="f-inbox__src"><svg viewBox="0 0 16 16">${ICON[src]}</svg></span><span class="f-inbox__body"><span class="f-inbox__text"></span><span class="f-inbox__via"></span></span><span class="f-inbox__time mono tnum"></span>`;
    $(".f-inbox__text", li).textContent = text;
    $(".f-inbox__via", li).textContent = len ? `${VIA[src]} · ${len}` : VIA[src];
    $(".f-inbox__time", li).textContent = clock(minutes);
    li.addEventListener("animationend", () => li.classList.remove("is-enter"), { once: true });
    list.firstElementChild?.classList.remove("is-new");
    list.prepend(li);
    // the list makes room: it starts a row higher and slides down (transform only)
    const h = li.offsetHeight;
    list.style.transition = "none";
    list.style.transform = `translate3d(0, ${-h}px, 0)`;
    void list.offsetHeight;
    list.style.transition = "transform 1s cubic-bezier(0.22, 1, 0.36, 1)";
    list.style.transform = "translate3d(0, 0, 0)";
    while (list.children.length > 12) list.lastElementChild.remove();
    count.textContent = `${++n} notes`;
  };

  loopWhileVisible(
    el,
    (t, dt) => {
      if (typing) {
        typing.t += dt;
        const k = Math.min(typing.text.length, Math.floor(typing.t / CHAR));
        if (k !== typing.k) {
          typing.k = k;
          typed.textContent = typing.text.slice(0, k);
        }
        if (typing.t > typing.text.length * CHAR + 0.5) {
          field.classList.remove("is-typing");
          typed.textContent = "";
          arrive(typing.note);
          typing = null;
          wait = 3.4;
        }
        return;
      }
      wait -= dt;
      if (wait > 0) return;
      const note = NOTES[i++ % NOTES.length];
      if (note[0] === "menu") {
        typing = { note, text: note[1], t: 0, k: -1 };
        field.classList.add("is-typing");
      } else {
        arrive(note);
        wait = 3.6;
      }
    },
    "0px",
  );
}

// ───────────────────────────── 2 · Focus fields (WebAudio) ─────────────────────────────
const LABEL = { river: "River", rain: "Rain", night: "Night meadow" };
const IDLE_NOTE = "Made in your browser as you listen. No recordings.";

function focus(root) {
  const el = $("[data-focus]", root);
  if (!el) return;
  const btns = $$("[data-scape]", el);
  const note = $("[data-focus-note]", el);
  const viz = visualizer($("[data-viz]", el));
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) {
    btns.forEach((b) => (b.disabled = true));
    note.textContent = "This browser can’t play them here. The app can.";
    return;
  }

  let seen = false; // is the visualizer itself on screen (the section may be while it is not)
  onScreen(el, (vis) => (seen = vis), "0px");
  // at rest: the resting contour, breathing while the card is on screen (still under calm); the play loop takes over
  // while a field sounds
  let playing = false;
  if (calm) viz.still(false);
  else loopWhileVisible(el, (t, dt) => !playing && viz.draw(null, dt, true));
  let ctx = null;
  let input = null; // where every soundscape plugs in (the analyser)
  let buffers = null;
  let current = null;
  let stopLoop = null;

  const ensure = () => {
    if (ctx) return;
    ctx = new AC();
    input = ctx.createAnalyser();
    input.fftSize = 1024;
    input.smoothingTimeConstant = 0.82;
    input.minDecibels = -96;
    input.maxDecibels = -26;
    const volume = ctx.createGain();
    volume.gain.value = 0.55; // gentle: it should sit under your thoughts
    const soft = ctx.createDynamicsCompressor();
    soft.threshold.value = -26;
    soft.knee.value = 18;
    soft.ratio.value = 3;
    input.connect(volume).connect(soft).connect(ctx.destination);
    buffers = makeBuffers(ctx);
  };

  const pressed = (name) => btns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.scape === name)));

  const fadeOut = (scape) => {
    const g = scape.out.gain;
    const now = ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + 0.9);
    setTimeout(scape.stop, 1100);
  };

  const tick = (t, dt) => {
    current?.schedule?.(ctx.currentTime);
    if (calm) {
      if (!current) stopper();
      return;
    }
    const settled = viz.draw(current ? input : null, dt, seen);
    if (!current && settled) stopper();
  };
  const stopper = () => {
    stopLoop?.();
    stopLoop = null;
    playing = false;
  };

  const play = (name) => {
    ensure();
    if (ctx.state === "suspended") ctx.resume();
    if (current) fadeOut(current);
    current = SOUNDSCAPES[name](ctx, input, buffers);
    const g = current.out.gain;
    const now = ctx.currentTime;
    g.setValueAtTime(0, now);
    g.linearRampToValueAtTime(current.level, now + 1.6);
    pressed(name);
    note.textContent = `${LABEL[name]}, playing softly. Press it again to stop.`;
    if (calm) viz.still(true);
    stopLoop ??= loop(tick);
    playing = true;
  };
  const stop = (quiet) => {
    if (!current) return;
    fadeOut(current);
    current = null;
    pressed(null);
    note.textContent = quiet ? IDLE_NOTE : "Stopped. The room is yours again.";
    if (calm) viz.still(false);
  };

  btns.forEach((b) =>
    b.addEventListener("click", () => {
      if (b.getAttribute("aria-pressed") === "true") stop();
      else play(b.dataset.scape);
    }),
  );
  // it stops when you leave the section; it pauses with the tab
  onScreen(root, (vis) => !vis && stop(true), "0px");
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else if (current) ctx.resume();
  });
}

/** Noise, generated once: 4 s of white, pink and brown, stereo, with ends that meet (no click at the loop). */
export function makeBuffers(ctx, seconds = 4) {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const fade = Math.floor(rate * 0.25);
  const make = (kind) => {
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const raw = new Float32Array(len + fade);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < raw.length; i++) {
        const w = Math.random() * 2 - 1;
        if (kind === "white") raw[i] = w * 0.5;
        else if (kind === "pink") {
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856;
          b4 = 0.55 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.016898;
          raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
          b6 = w * 0.115926;
        } else {
          last = (last + 0.02 * w) / 1.02;
          raw[i] = last * 3.5;
        }
      }
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = raw[i];
      // fold the tail into the head so the end runs straight into the start
      for (let i = 0; i < fade; i++) {
        const a = i / fade;
        d[i] = raw[i] * a + raw[len + i] * (1 - a);
      }
    }
    return buf;
  };
  return { white: make("white"), pink: make("pink"), brown: make("brown") };
}

const gainOf = (ctx, v) => {
  const g = ctx.createGain();
  g.gain.value = v;
  return g;
};
const filterOf = (ctx, type, freq, q = 0.7) => {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
};
const noiseOf = (ctx, buffer) => {
  const s = ctx.createBufferSource();
  s.buffer = buffer;
  s.loop = true;
  s.loopStart = 0;
  s.loopEnd = buffer.duration;
  return s;
};
/** a slow sine that moves an AudioParam by ±depth */
const lfoOf = (ctx, rate, depth, param) => {
  const o = ctx.createOscillator();
  o.frequency.value = rate;
  o.connect(gainOf(ctx, depth)).connect(param);
  return o;
};
const panOf = (ctx, v) => {
  if (!ctx.createStereoPanner) return gainOf(ctx, 1);
  const p = ctx.createStereoPanner();
  p.pan.value = v;
  return p;
};
const scape = (ctx, out, sources, level, schedule) => {
  const start = ctx.currentTime + 0.02;
  sources.forEach((s, i) => s.start(start, s.buffer ? (i * 1.37) % 3 : undefined));
  return {
    out,
    level,
    schedule,
    stop() {
      for (const s of sources) {
        try {
          s.stop();
        } catch {}
      }
      out.disconnect();
    },
  };
};

/** The three Focus fields. Each returns { out (its fader), level, schedule?(now, ahead), stop() }. */
export const SOUNDSCAPES = {
  // River: deep, low-passed brown noise that breathes, a moving band of babble over it, a little air on top
  river(ctx, dest, B) {
    const out = gainOf(ctx, 0);
    out.connect(dest);
    const body = noiseOf(ctx, B.brown);
    const lp = filterOf(ctx, "lowpass", 560, 0.4);
    body.connect(lp).connect(gainOf(ctx, 0.95)).connect(out);
    const babble = noiseOf(ctx, B.white);
    const bp = filterOf(ctx, "bandpass", 1050, 1.1);
    const swell = gainOf(ctx, 0.16);
    babble.connect(bp).connect(swell).connect(out);
    const air = noiseOf(ctx, B.pink);
    air.connect(filterOf(ctx, "highpass", 3200, 0.6)).connect(gainOf(ctx, 0.05)).connect(out);
    const lfos = [lfoOf(ctx, 0.061, 170, lp.frequency), lfoOf(ctx, 0.13, 420, bp.frequency), lfoOf(ctx, 0.23, 0.08, swell.gain)];
    return scape(ctx, out, [body, babble, air, ...lfos], 0.22);
  },

  // Rain: a band-limited hiss, a low patter, and drops: tiny noise ticks and now and then a rounder plink
  rain(ctx, dest, B) {
    const out = gainOf(ctx, 0);
    out.connect(dest);
    const hiss = noiseOf(ctx, B.pink);
    hiss.connect(filterOf(ctx, "highpass", 480, 0.5)).connect(filterOf(ctx, "lowpass", 7000, 0.5)).connect(gainOf(ctx, 0.62)).connect(out);
    const patter = noiseOf(ctx, B.brown);
    patter.connect(filterOf(ctx, "lowpass", 320, 0.5)).connect(gainOf(ctx, 0.28)).connect(out);
    const drops = gainOf(ctx, 1);
    drops.connect(out);
    let next = ctx.currentTime + 0.15;
    const tick = (at) => {
      const s = ctx.createBufferSource();
      s.buffer = B.white;
      const dur = 0.018 + Math.random() * 0.05;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.35 + Math.random() * 0.75, at + 0.0015);
      g.gain.exponentialRampToValueAtTime(0.0005, at + dur);
      s.connect(filterOf(ctx, "bandpass", 1500 + Math.random() * 5000, 1.2 + Math.random() * 3)).connect(g).connect(panOf(ctx, Math.random() * 1.6 - 0.8)).connect(drops);
      s.start(at, Math.random() * 3, dur + 0.01);
    };
    const plink = (at) => {
      const o = ctx.createOscillator();
      const f = 900 + Math.random() * 1300;
      o.frequency.setValueAtTime(f, at);
      o.frequency.exponentialRampToValueAtTime(f * 1.6, at + 0.03);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.045 + Math.random() * 0.04, at + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0004, at + 0.09);
      o.connect(g).connect(panOf(ctx, Math.random() * 1.4 - 0.7)).connect(drops);
      o.start(at);
      o.stop(at + 0.12);
    };
    const schedule = (now, ahead = 0.3) => {
      if (next < now) next = now + 0.02;
      while (next < now + ahead) {
        if (Math.random() < 0.09) plink(next);
        else tick(next);
        next += 0.02 + Math.random() * Math.random() * 0.22;
      }
    };
    return scape(ctx, out, [hiss, patter], 0.42, schedule);
  },

  // Night meadow: a soft, slow breeze and two crickets a little apart, each chirping in its own time
  night(ctx, dest, B) {
    const out = gainOf(ctx, 0);
    out.connect(dest);
    const air = noiseOf(ctx, B.pink);
    const lp = filterOf(ctx, "lowpass", 620, 0.4);
    const breeze = gainOf(ctx, 0.5);
    air.connect(lp).connect(breeze).connect(out);
    const lfos = [lfoOf(ctx, 0.047, 0.2, breeze.gain), lfoOf(ctx, 0.029, 240, lp.frequency)];
    const crickets = [
      { f: 4350, pan: -0.5, pulses: 3, gap: [0.75, 1.7], next: ctx.currentTime + 0.5, peak: 0.13 },
      { f: 4930, pan: 0.55, pulses: 4, gap: [1.5, 3.4], next: ctx.currentTime + 1.6, peak: 0.085 },
    ];
    const chirp = (c, at) => {
      const o = ctx.createOscillator();
      o.frequency.value = c.f * (0.992 + Math.random() * 0.016);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      for (let k = 0; k < c.pulses; k++) {
        const t0 = at + k * 0.044;
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(c.peak * (k ? 1 : 0.7), t0 + 0.005);
        g.gain.linearRampToValueAtTime(0, t0 + 0.019);
      }
      o.connect(g).connect(panOf(ctx, c.pan)).connect(out);
      o.start(at);
      o.stop(at + c.pulses * 0.044 + 0.05);
    };
    const schedule = (now, ahead = 0.3) => {
      for (const c of crickets) {
        if (c.next < now) c.next = now + 0.05;
        while (c.next < now + ahead) {
          chirp(c, c.next);
          c.next += c.gap[0] + Math.random() * (c.gap[1] - c.gap[0]);
        }
      }
    };
    return scape(ctx, out, [air, ...lfos], 0.38, schedule);
  },
};

/** A visualizer made of the logo's square pixels: a quiet line at rest that swells, mirrored, with the sound.
 *  The cells keep their size; a taller screen just gets more rows (always an odd number, so there is a middle). */
function visualizer(canvas) {
  const g = canvas.getContext("2d");
  const screen = canvas.parentElement;
  let ROWS = 9;
  let MID = 4;
  let w = 0;
  let h = 0;
  let dpr = 1;
  let cols = 0;
  let cell = 6;
  let pitch = 9;
  let x0 = 0;
  let y0 = 0;
  let levels = new Float32Array(0);
  let data = null;
  let still = null; // calm: a fixed shape instead of motion
  let clock = 0;
  // at rest the field still breathes: a low contour, slowly rolling, so the card never reads as an empty placeholder
  const rest = (c, t = clock) => {
    const mid = (cols - 1) / 2;
    const d = Math.abs(c - mid) / (mid || 1);
    return (0.14 + 0.06 * Math.sin(c * 0.42 - t * 0.7) + 0.04 * Math.sin(c * 0.17 + t * 0.41)) * (1 - d * d * 0.7);
  };

  const size = () => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    dpr = Math.min(2, devicePixelRatio || 1);
    w = r.width;
    h = r.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    pitch = clamp(Math.floor(Math.min(h, 90) / 9), 7, 10);
    cell = pitch - 3;
    ROWS = clamp(Math.floor((h + 3) / pitch), 5, 15);
    if (ROWS % 2 === 0) ROWS--;
    MID = (ROWS - 1) / 2;
    cols = Math.floor((w + 3) / pitch);
    x0 = Math.round((w - (cols * pitch - 3)) / 2);
    y0 = Math.round((h - (ROWS * pitch - 3)) / 2);
    const old = levels;
    levels = new Float32Array(cols);
    levels.set(old.subarray(0, Math.min(old.length, cols)));
    paint();
    screen?.classList.add("is-live"); // the canvas has drawn: the CSS stand-in steps aside
  };

  const paint = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    for (let c = 0; c < cols; c++) {
      const lv = still ? still(c) : levels[c];
      const reach = lv * MID; // rows lit above (and below) the middle
      for (let r = 0; r < ROWS; r++) {
        const d = Math.abs(r - MID);
        const q = d / (MID || 1); // 0 in the middle row, 1 at the top and bottom
        let a;
        if (d === 0) a = 0.22 + Math.min(1, lv * 4) * 0.68;
        else a = clamp(reach - d + 1) * (0.84 - q * 0.52);
        const x = x0 + c * pitch;
        const y = y0 + r * pitch;
        // lit cells in iris; the rest a faint grid that thins out toward the top and bottom
        g.fillStyle = a > 0.01 ? `rgba(95, 95, 228, ${a.toFixed(3)})` : `rgba(24, 28, 52, ${(0.035 * (1 - q * q * 0.6)).toFixed(4)})`;
        g.fillRect(x, y, cell, cell);
      }
    }
  };

  new ResizeObserver(size).observe(canvas);
  size();

  return {
    /** one frame: follow the analyser (or fall quiet). Returns true once everything rests at zero. */
    draw(analyser, dt, visible = true) {
      if (!cols) return true;
      clock += dt;
      if (!visible) {
        // off screen: no drawing while it plays; once the sound is gone, rest at the resting contour
        if (analyser) return false;
        for (let c = 0; c < cols; c++) levels[c] = rest(c);
        paint();
        return true;
      }
      let busy = false;
      if (analyser) {
        if (!data || data.length !== analyser.frequencyBinCount) data = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(data);
        const hz = analyser.context.sampleRate / analyser.fftSize;
        const mid = (cols - 1) / 2;
        for (let c = 0; c < cols; c++) {
          const d = Math.abs(c - mid) / (mid || 1); // low tones in the middle, high ones at the edges
          const f = 70 * Math.pow(9000 / 70, d);
          const bin = Math.min(data.length - 2, Math.max(1, Math.round(f / hz)));
          const v = (data[bin - 1] + data[bin] * 2 + data[bin + 1]) / (4 * 255);
          const target = clamp((v - 0.16) / 0.66) ** 1.2 * (1 - d * d * 0.55);
          levels[c] = damp(levels[c], target, target > levels[c] ? 16 : 5, dt);
          busy = true;
        }
      } else {
        // the sound has gone (or never came): settle back into the resting contour
        for (let c = 0; c < cols; c++) {
          const target = rest(c);
          levels[c] = damp(levels[c], target, 4, dt);
          if (Math.abs(levels[c] - target) > 0.004) busy = true;
        }
      }
      paint();
      return !busy;
    },
    /** calm: show a still shape for "playing", the resting contour (held still) for "stopped" */
    still(on) {
      still = on
        ? (c) => {
            const d = Math.abs(c - (cols - 1) / 2) / ((cols - 1) / 2 || 1);
            return 0.6 * (1 - d * d);
          }
        : (c) => rest(c, 0);
      paint();
    },
  };
}

// ───────────────────────────── 3 · the evening letter ─────────────────────────────
function letter(root) {
  const el = $("[data-letter]", root);
  if (!el || calm) return;
  const card = el.closest("[data-card]");
  let state = "armed";
  let timer = 0;
  el.classList.add("is-armed");

  const collapse = () => {
    if (state !== "noisy") return;
    clearTimeout(timer);
    state = "collapsed";
    el.classList.remove("is-noisy");
    el.classList.add("is-collapsed");
  };
  // well in view: the pings pop in one by one, then fold into the letter
  onScreen(
    el,
    (vis) => {
      if (!vis || state !== "armed") return;
      state = "noisy";
      el.classList.add("is-noisy");
      timer = setTimeout(collapse, fine ? 2600 : 2200);
    },
    "0px 0px -22% 0px",
  );
  // fully gone: set it up again for next time
  onScreen(
    el,
    (vis) => {
      if (vis || state === "armed") return;
      clearTimeout(timer);
      state = "armed";
      el.classList.remove("is-noisy", "is-collapsed");
    },
    "0px",
  );
  // hovering is a way of saying "enough"
  card?.addEventListener("pointerenter", () => {
    if (state === "noisy") timer = (clearTimeout(timer), setTimeout(collapse, 280));
  });
}

// ───────────────────────────── 5 · calm analytics ─────────────────────────────
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const VISITORS = [168, 196, 231, 258, 249, 214, 226];
// each day's point on the hill, in % of the plot (matches the paths in the HTML: viewBox 600 × 180)
const POINTS = [
  [8.333, 74.556],
  [22.217, 60.167],
  [36.117, 42.222],
  [50, 28.389],
  [63.883, 33],
  [77.783, 50.944],
  [91.667, 44.778],
];

function stats(root) {
  const el = $("[data-stats]", root);
  if (!el) return;
  const plot = $("[data-plot]", el);
  const day = $("[data-stats-day]", el);
  const val = $("[data-stats-val]", el);
  const ticks = $$(".f-stats__days li", el);
  let index = 6;
  // a slider only once there is a script to move it (without one, the summary above says it all)
  const attrs = {
    role: "slider",
    tabindex: "0",
    "aria-label": "Launch page visitors this week, by day",
    "aria-valuemin": "1",
    "aria-valuemax": "7",
    "aria-valuenow": "7",
    "aria-valuetext": `${DAYS[6]}, ${VISITORS[6]} visitors`,
  };
  for (const [k, v] of Object.entries(attrs)) plot.setAttribute(k, v);

  const select = (i) => {
    i = clamp(i, 0, 6);
    if (i === index) return;
    index = i;
    plot.style.setProperty("--x", POINTS[i][0]);
    plot.style.setProperty("--y", POINTS[i][1]);
    day.textContent = DAYS[i];
    val.textContent = VISITORS[i];
    ticks.forEach((t, k) => t.classList.toggle("is-on", k === i));
    plot.setAttribute("aria-valuenow", String(i + 1));
    plot.setAttribute("aria-valuetext", `${DAYS[i]}, ${VISITORS[i]} visitors`);
  };
  const fromPointer = (e) => {
    const r = plot.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 100;
    let best = 0;
    for (let k = 1; k < 7; k++) if (Math.abs(POINTS[k][0] - x) < Math.abs(POINTS[best][0] - x)) best = k;
    select(best);
  };
  plot.addEventListener("pointermove", fromPointer);
  plot.addEventListener("pointerdown", fromPointer);
  plot.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -3, PageUp: 3 }[e.key];
    if (step) select(index + step);
    else if (e.key === "Home") select(0);
    else if (e.key === "End") select(6);
    else return;
    e.preventDefault();
  });

  if (calm) return;
  // the week draws itself in, left to right, the first time it is well in view
  el.classList.add("is-armed");
  const off = onScreen(
    el,
    (vis) => {
      if (!vis) return;
      off();
      requestAnimationFrame(() => el.classList.add("is-drawn"));
    },
    "0px 0px -18% 0px",
  );
}

// ───────────────────────────── 6 · yours alone ─────────────────────────────
const GLYPHS = "#$%&*+<=>?@^~/\\|{}[]0123456789ABCDEFabcdef";
const glyph = () => GLYPHS[(Math.random() * GLYPHS.length) | 0];

function vault(root) {
  const el = $("[data-vault]", root);
  if (!el) return;
  const line = $("[data-cipher]", el);
  const lock = $("[data-lock]", el);
  const card = el.closest("[data-card]");
  const plain = line.textContent;
  const n = plain.length;
  // without a script it is only a picture of a lock (inert, and hidden for tools that don't know inert); now it works
  lock.inert = false;
  lock.removeAttribute("aria-hidden");

  if (calm) {
    // resting: decrypted; the lock still works, without the scramble
    lock.addEventListener("click", () => {
      const open = lock.getAttribute("aria-pressed") !== "true";
      lock.setAttribute("aria-pressed", String(open));
      el.classList.toggle("is-locked", !open);
      line.textContent = open ? plain : Array.from({ length: n }, glyph).join("");
    });
    return;
  }

  const shown = Array.from({ length: n }, glyph);
  const at = new Float32Array(n); // when each character turns (s after the change starts)
  let mode = "locked"; // locked → opening → open → closing → locked
  let t = 0;
  let drift = 0;
  let pending = 0; // seconds until it opens by itself (after coming into view)
  let closeTimer = 0;
  // resolved characters in ink, the ones still enciphered a shade lighter (runs of each, as spans)
  const esc = (c) => (c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === "&" ? "&amp;" : c);
  const paint = () => {
    let html = "";
    let run = null;
    for (let i = 0; i < n; i++) {
      const enc = shown[i] !== plain[i];
      if (enc !== run) {
        if (run !== null) html += "</span>";
        html += enc ? '<span class="is-enc">' : "<span>";
        run = enc;
      }
      html += esc(shown[i]);
    }
    line.innerHTML = html + "</span>";
  };

  const setLocked = (locked) => {
    el.classList.toggle("is-locked", locked);
    lock.setAttribute("aria-pressed", String(!locked));
  };
  const open = () => {
    clearTimeout(closeTimer);
    pending = 0;
    if (mode === "open" || mode === "opening") return;
    mode = "opening";
    t = 0;
    for (let i = 0; i < n; i++) at[i] = 0.22 + i * 0.036 + Math.random() * 0.06;
    setLocked(false);
  };
  const close = () => {
    if (mode === "locked" || mode === "closing") return;
    mode = "closing";
    t = 0;
    for (let i = 0; i < n; i++) at[i] = (n - 1 - i) * 0.014 + Math.random() * 0.03;
    setLocked(true);
  };
  const reset = () => {
    clearTimeout(closeTimer);
    mode = "locked";
    pending = 0;
    for (let i = 0; i < n; i++) shown[i] = glyph();
    paint();
    setLocked(true);
  };
  reset();

  loopWhileVisible(
    el,
    (_, dt) => {
      if (pending > 0 && (pending -= dt) <= 0) open();
      if (mode === "locked") {
        // a ciphertext that never quite sits still
        if ((drift -= dt) < 0) {
          drift = 0.32;
          shown[(Math.random() * n) | 0] = glyph();
          paint();
        }
        return;
      }
      if (mode === "open") return;
      t += dt;
      let done = true;
      const flicker = Math.floor(t / 0.055) !== Math.floor((t - dt) / 0.055);
      for (let i = 0; i < n; i++) {
        if (mode === "opening") {
          if (t >= at[i]) shown[i] = plain[i];
          else {
            done = false;
            if (flicker && t > at[i] - 0.5) shown[i] = glyph();
          }
        } else if (t >= at[i]) {
          if (shown[i] === plain[i] || flicker) shown[i] = glyph();
        } else done = false;
      }
      paint();
      if (done) mode = mode === "opening" ? "open" : "locked";
    },
    "0px",
  );

  // in view: it opens by itself after a breath; out of view: it locks again, ready for next time
  onScreen(el, (vis) => (vis ? mode === "locked" && (pending = 0.7) : reset()), "0px 0px -15% 0px");
  card.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && open());
  card.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "touch" || card.contains(document.activeElement)) return;
    clearTimeout(closeTimer);
    closeTimer = setTimeout(close, 900);
  });
  lock.addEventListener("focus", open);
  lock.addEventListener("click", () => (mode === "open" || mode === "opening" ? close() : open()));
}

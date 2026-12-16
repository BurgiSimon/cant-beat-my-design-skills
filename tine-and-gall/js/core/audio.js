// The bench's sound (SPEC 6.10, stretch). Off by default; the header's SOUND switches it and the choice is kept.
// Everything is synthesised with WebAudio, no files:
//   the room: a low tone of still water (brown noise under a breathing low-pass), darker at night, drier on a print;
//   a drop: a soft plink, each pigment its own note of one pentatonic scale (light pigments high, dark ones low);
//   the stylus and the comb: a dry hiss that follows their speed (a brush on paper once the bath is printed);
//   the Pull: a wet slap as the sheet goes down, then the long peel; the re-wet: size poured back, a drip or two;
//   a sheet laid (a card on the water, a plate's sheet): a paper whisper; a proof pinned: a click; a booking: the stamp;
//   the gall: a falling whistle over a fizz; the master's needle: a short scratch per pull.
// Every voice goes into one bus, one compressor and a master gain (the mix sits under -18 dBFS on average). The
// context is made only inside a user gesture, is suspended while the tab is hidden, and under reduced motion stays
// silent unless SOUND is switched on in that visit (calm has no stirring, so the hisses stay out of it).
import { store } from "./store.js";

// D major pentatonic, Bone to Lamp black by lightness: 01 D6, 07 B5, 06 A5, 02 F#5, 03 E5, 05 D5, 04 B4, 08 A4, 09 F#4
const NOTE = [1174.7, 740.0, 659.3, 493.9, 587.3, 880.0, 987.8, 440.0, 370.0];
const MASTER = 0.5;
const ROOM = 0.028;

export function createAudio({ calm = false } = {}) {
  const st = store.state;
  let ctx = null;
  let bus = null;
  let master = null;
  let meter = null;
  let white = null;
  let brown = null;
  let on = false;
  let room = null;
  let hiss = null;
  let rake = null;
  let meterBuf = null;
  let lastP = 0;
  let lastWhisper = 0;
  let lastPlink = 0;
  let px = null;
  let lastRake = 0;
  // what the tests read (window.__tg.audio): the graph, the voices played by kind, the running level
  const stats = { built: false, state: "none", played: {}, level: -Infinity, peak: -Infinity };
  const played = (k) => (stats.played[k] = (stats.played[k] || 0) + 1);

  // ── the graph ──
  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC({ latencyHint: "interactive" });
    } catch {
      return false;
    }
    bus = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -24;
    comp.knee.value = 18;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.006;
    comp.release.value = 0.3;
    master = ctx.createGain();
    master.gain.value = 0;
    meter = ctx.createAnalyser();
    meter.fftSize = 2048;
    meterBuf = new Float32Array(meter.fftSize);
    bus.connect(comp).connect(master).connect(ctx.destination);
    master.connect(meter);
    white = noiseBuffer(2, false);
    brown = noiseBuffer(4, true);
    ctx.onstatechange = () => (stats.state = ctx.state);
    stats.built = true;
    stats.state = ctx.state;
    return true;
  }
  function noiseBuffer(sec, isBrown) {
    const b = ctx.createBuffer(1, Math.round(ctx.sampleRate * sec), ctx.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    let peak = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      if (isBrown) {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last;
      } else d[i] = w;
      peak = Math.max(peak, Math.abs(d[i]));
    }
    if (isBrown) for (let i = 0; i < d.length; i++) d[i] /= peak || 1;
    // the loop's seam is faded so it never clicks
    const fade = Math.round(ctx.sampleRate * 0.02);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      d[d.length - 1 - i] = d[d.length - 1 - i] * k + d[i] * (1 - k);
    }
    return b;
  }

  // the browser lets a context start only inside a gesture: a remembered "on" waits for the first one
  const gestured = () => !navigator.userActivation || navigator.userActivation.hasBeenActive;
  function start() {
    if (!on || !gestured() || document.hidden) return;
    if (!ensure()) return;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(MASTER, ctx.currentTime, 0.12);
    if (!room) startRoom();
    if (!calm && !hiss) startHiss();
    if (!calm && !rake) startRake();
  }
  for (const type of ["pointerdown", "keydown", "touchend"]) addEventListener(type, () => on && start(), { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else if (on) start();
  });

  const now = () => ctx.currentTime;
  const live = () => on && !!ctx && ctx.state === "running";
  const g0 = (v = 0) => {
    const g = ctx.createGain();
    g.gain.value = v;
    return g;
  };
  const filter = (type, f, q = 0.7) => {
    const b = ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  };
  const noise = (buf = white, at = 0) => {
    const n = ctx.createBufferSource();
    n.buffer = buf;
    n.loop = true;
    n.start(at || now(), Math.random() * (buf.duration - 0.1));
    return n;
  };
  const osc = (type, f) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    return o;
  };
  // a percussive envelope: up in a, down (exponentially) in d
  function env(g, t, peak, a, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    return t + a + d;
  }
  // a one-shot: a started source through a chain into the bus, stopped when its envelope ends
  function shot(src, chain, end) {
    let n = src;
    for (const c of chain) n = n.connect(c);
    n.connect(bus);
    src.stop(end + 0.05);
  }
  // a slow wobble added to a parameter (never in step with the others)
  function lfo(f, depth, param) {
    const o = osc("sine", f);
    const g = g0(depth);
    o.connect(g).connect(param);
    o.start();
    return o;
  }

  // ── the continuous voices ──
  function startRoom() {
    const n = noise(brown);
    const lp = filter("lowpass", 340, 0.4);
    const g = g0(0);
    n.connect(lp).connect(g).connect(bus);
    // the water breathes: the low-pass and the level drift slowly (still under reduced motion)
    if (!calm) {
      lfo(0.083, 60, lp.frequency);
      lfo(0.051, ROOM * 0.18, g.gain);
    }
    room = { lp, g, night: -1, wet: -1 };
  }
  function startHiss() {
    // the stylus drawn through size: a dry band of noise whose level is the pointer's speed
    const n = noise();
    const hp = filter("highpass", 700, 0.5);
    const bp = filter("bandpass", 1800, 0.7);
    const g = g0(0);
    n.connect(hp).connect(bp).connect(g).connect(bus);
    hiss = { bp, g };
  }
  function startRake() {
    // a rake is many pins: the band is combed by a short feedback delay (about the pins' pitch, heard as a rasp)
    const n = noise();
    const bp = filter("bandpass", 1300, 1.3);
    const dl = ctx.createDelay(0.05);
    dl.delayTime.value = 0.0021;
    const fb = g0(0.55);
    const g = g0(0);
    n.connect(bp);
    bp.connect(dl).connect(fb).connect(dl);
    bp.connect(g);
    dl.connect(g);
    g.connect(bus);
    rake = { g };
  }

  // every frame: the room follows the skin and the night; the hisses follow their speeds; a plate's sheet whispers
  store.on("frame", ({ dt }) => {
    if (!live()) {
      px = null;
      return;
    }
    const t = now();
    const wet = st.skin > 0.5;
    if (room) {
      const night = Math.round(st.night * 20) / 20;
      if (night !== room.night || wet !== room.wet) {
        room.night = night;
        room.wet = wet;
        // at night the water darkens and quietens; a print is a covered bath, drier and further away
        room.lp.frequency.setTargetAtTime((wet ? 340 : 230) * (1 - 0.45 * night), t, 0.4);
        room.g.gain.setTargetAtTime(ROOM * (wet ? 1 : 0.45) * (1 - 0.4 * night), t, 0.5);
      }
    }
    const step = Math.max(dt || 0.016, 1 / 120);
    const p = st.pointer;
    const over = wet ? p.inside : p.inTray;
    let speed = 0;
    if (px && over) speed = ((Math.hypot(p.x - px.x, p.y - px.y) * 0.7) / Math.max(1, st.tray.w)) / step; // m/s at the tray's scale
    px = over ? { x: p.x, y: p.y } : null;
    if (hiss) {
      const pressed = wet && st.pointer.down;
      // a pressed drag stirs the size (lower, heavier); a print is brushed (higher, lighter)
      const f = !wet ? 3800 : pressed ? 1150 : 1800 + Math.min(900, speed * 500);
      hiss.bp.frequency.setTargetAtTime(f, t, 0.05);
      const k = !wet ? 0.1 : pressed ? 0.36 : 0.24;
      stats.hiss = Math.min(k, speed * k * 0.9);
      hiss.g.gain.setTargetAtTime(stats.hiss, t, 0.06);
    }
    if (rake) {
      const m = st.rakeM || 0;
      const v = Math.abs(m - lastRake) / step;
      lastRake = m;
      stats.rake = wet ? Math.min(0.3, v * 0.35) : 0;
      rake.g.gain.setTargetAtTime(stats.rake, t, 0.08);
    }
    // a plate's sheet: laid (whisper) and lifted (a short peel), either way through the boundary; never on a jump
    const P = st.P;
    if (!st.jump && !st.cut && !st.gliding && P !== lastP && t - lastWhisper > 0.35) {
      const crossed = (e) => (lastP < e && P >= e) || (lastP > e && P <= e && P > 0);
      if (crossed(0.1)) {
        lastWhisper = t;
        whisper(1);
      } else if (crossed(0.56)) {
        lastWhisper = t;
        peel(0, 0.45, 0.5);
      }
    }
    lastP = P;
    // the running level (mean square over about 8 s) and the peak, read off the master
    meter.getFloatTimeDomainData(meterBuf);
    let ms = 0;
    let pk = 0;
    for (let i = 0; i < meterBuf.length; i += 2) {
      ms += meterBuf[i] * meterBuf[i];
      pk = Math.max(pk, Math.abs(meterBuf[i]));
    }
    ms /= meterBuf.length / 2;
    const a = 1 - Math.exp(-step / 8);
    stats.ms = stats.ms == null ? ms : stats.ms + (ms - stats.ms) * a;
    stats.level = 10 * Math.log10(stats.ms + 1e-12);
    stats.peak = Math.max(stats.peak, 20 * Math.log10(pk + 1e-9));
  });

  // ── the one-shots ──
  // a drop: a sine that rises a little as the bubble rings (a plink), an octave's shimmer, a tiny click
  function plink(pigment = 3, size = 1, at = 0) {
    const t = Math.max(now(), at) + 0.004;
    // two plinks in one frame are one; either way round, since the hand's are scheduled ahead of a drop thrown now
    if (Math.abs(t - lastPlink) < 1 / 24) return;
    lastPlink = t;
    const f = (NOTE[pigment] ?? 587.3) * Math.pow(2, (Math.random() - 0.5) / 50);
    const amp = 0.11 * Math.min(1.3, Math.max(0.6, size));
    const o = osc("sine", f);
    o.frequency.setValueAtTime(f * 0.93, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
    const g = g0();
    o.start(t);
    shot(o, [g], env(g, t, amp, 0.004, 0.26));
    const o2 = osc("sine", f * 2.01);
    const g2 = g0();
    o2.start(t);
    shot(o2, [g2], env(g2, t, amp * 0.18, 0.003, 0.09));
    const n = noise(white, t);
    const g3 = g0();
    shot(n, [filter("bandpass", 3200, 1.6), g3], env(g3, t, amp * 0.25, 0.001, 0.012));
    played("plink");
  }
  // a sheet goes down on wet size: a low thump, a short wet burst, a suck of air under the paper
  function slap(k = 1) {
    const t = now() + 0.01;
    const o = osc("sine", 110);
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.16);
    const g = g0();
    o.start(t);
    shot(o, [g], env(g, t, 0.26 * k, 0.003, 0.2));
    const n = noise(white, t);
    const lp = filter("lowpass", 1400, 0.8);
    const gn = g0();
    shot(n, [lp, gn], env(gn, t, 0.14 * k, 0.002, 0.08));
    const s = noise(white, t + 0.02);
    const bp = filter("bandpass", 2000, 2.2);
    bp.frequency.setValueAtTime(2000, t + 0.02);
    bp.frequency.exponentialRampToValueAtTime(600, t + 0.12);
    const gs = g0();
    shot(s, [bp, gs], env(gs, t + 0.02, 0.08 * k, 0.01, 0.1));
    played("slap");
  }
  // the peel: a hush that opens as the sheet leaves, with the crackle of paper parting from the size
  function peel(delay = 0.55, dur = 0.7, k = 1) {
    const t0 = now() + delay;
    const n = noise(white, t0);
    const bp = filter("bandpass", 900, 0.9);
    bp.frequency.setValueAtTime(900, t0);
    bp.frequency.exponentialRampToValueAtTime(2600, t0 + dur);
    const g = g0();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.11 * k, t0 + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    shot(n, [bp, g], t0 + dur);
    let t = t0;
    let i = 0;
    while (t < t0 + dur && i++ < 60) {
      // denser in the middle of the peel, sparse at its ends
      const u = (t - t0) / dur;
      t += -Math.log(1 - Math.random()) / (20 + 90 * Math.sin(Math.PI * u));
      const c = noise(white, t);
      const hp = filter("bandpass", 2600 + Math.random() * 1800, 1.2);
      const gc = g0();
      shot(c, [hp, gc], env(gc, t, (0.08 + Math.random() * 0.12) * k, 0.001, 0.006 + Math.random() * 0.01));
    }
    played("peel");
  }
  // a paper whisper: air under a sheet as it is laid
  function whisper(k = 0.6) {
    const t = now() + 0.01;
    const n = noise(white, t);
    const hp = filter("highpass", 2200, 0.5);
    const bp = filter("bandpass", 5200, 0.6);
    bp.frequency.setValueAtTime(5200, t);
    bp.frequency.exponentialRampToValueAtTime(3000, t + 0.6);
    const g = g0();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12 * k, t + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
    shot(n, [hp, bp, g], t + 0.62);
    played("whisper");
  }
  // the re-wet: size poured back over the print, rising, and a drip or two off the jug
  function pour() {
    const t = now() + 0.01;
    const n = noise(brown, t);
    const lp = filter("lowpass", 260, 0.6);
    lp.frequency.setValueAtTime(260, t);
    lp.frequency.exponentialRampToValueAtTime(1500, t + 0.9);
    const g = g0();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.28);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    shot(n, [lp, g], t + 1.1);
    slap(0.45);
    plink(5, 0.6, t + 0.5);
    plink(0, 0.5, t + 0.82);
    played("pour");
  }
  // a proof pinned: brass on wood, a bright click over a small knock
  function pinClick() {
    const t = now() + 0.005;
    const n = noise(white, t);
    const g = g0();
    shot(n, [filter("bandpass", 4300, 3), g], env(g, t, 0.1, 0.001, 0.012));
    const o = osc("triangle", 1050);
    const go = g0();
    o.start(t);
    shot(o, [go], env(go, t, 0.07, 0.002, 0.05));
    played("pin");
  }
  // the PULLED stamp: rubber and ink pressed home on the docket
  function stamp() {
    const t = now() + 0.07;
    const o = osc("sine", 150);
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(52, t + 0.2);
    const g = g0();
    o.start(t);
    shot(o, [g], env(g, t, 0.3, 0.002, 0.28));
    const n = noise(white, t);
    const gn = g0();
    shot(n, [filter("lowpass", 520, 0.7), gn], env(gn, t, 0.22, 0.002, 0.09));
    const p = noise(white, t);
    const gp = g0();
    shot(p, [filter("bandpass", 1700, 1.4), gp], env(gp, t, 0.06, 0.001, 0.03));
    played("stamp");
  }
  // the gall: a whistle falling 1200 → 300 Hz with a 9 Hz tremolo, over the fizz of the size clearing
  function gall(dur = 1.4) {
    const t = now() + 0.01;
    const o = osc("sine", 1200);
    o.frequency.setValueAtTime(1200, t);
    o.frequency.exponentialRampToValueAtTime(300, t + 0.6);
    const g = g0();
    const trem = osc("sine", 9);
    const depth = g0(0.018);
    trem.connect(depth).connect(g.gain);
    trem.start(t);
    trem.stop(t + 0.75);
    o.start(t);
    shot(o, [g], env(g, t, 0.045, 0.03, 0.62));
    const n = noise(white, t);
    const gn = g0();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(0.05, t + 0.08);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    shot(n, [filter("highpass", 5200, 0.6), gn], t + dur);
    played("gall");
  }
  // the master's needle: a short scratch as each pull is drawn
  function needle(dur = 0.4, at = 0) {
    const t = Math.max(now(), at) + 0.01;
    const n = noise(white, t);
    const bp = filter("bandpass", 1500, 0.9);
    bp.frequency.setValueAtTime(1300, t);
    bp.frequency.linearRampToValueAtTime(1900, t + dur);
    const g = g0();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.13, t + Math.min(0.08, dur * 0.3));
    g.gain.setValueAtTime(0.13, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    shot(n, [bp, g], t + dur);
    played("needle");
  }

  // ── wired to the page's events ──
  const when = (fn) => (...a) => live() && fn(...a);
  store.on("drop", when((d) => plink((d?.pigment ?? 4) - 1, d?.size ?? 1)));
  store.on("charge", when((c) => c.committed && slap()));
  store.on("pull", when((p) => {
    // a Pull from the order's button has no hold before it: its sheet goes down here
    if (p?.proof) slap();
    peel();
  }));
  store.on("rewet", when(() => pour()));
  store.on("sheet:laid", when((c) => {
    if (st.jump || st.gliding || now() - lastWhisper < 0.3) return;
    lastWhisper = now();
    whisper(0.55);
  }));
  store.on("pin", when(() => pinClick()));
  store.on("booked", when(() => stamp()));
  store.on("gall", when((g) => gall(g?.duration)));
  store.on("needle", when((n) => needle(n?.duration, n?.at)));
  // the founder's hand: his drops and his needle's pulls, on the engine's script (seconds from now)
  store.on("hand", when((h) => {
    const t = now();
    for (const s of h?.steps || []) {
      if (s.kind === "drop") plink(s.pigment ?? 0, 0.8, t + s.at);
      else needle(s.dur, t + s.at);
    }
  }));

  return {
    set(v) {
      on = !!v;
      if (on) start();
      else if (ctx) {
        // fade out, then let the context sleep
        master.gain.cancelScheduledValues(now());
        master.gain.setTargetAtTime(0, now(), 0.05);
        setTimeout(() => !on && ctx.state === "running" && ctx.suspend().catch(() => {}), 400);
      }
    },
    get on() {
      return on;
    },
    stats,
    // for tests: the live graph (null until the first gesture with SOUND on), and the master's level right now
    get context() {
      return ctx;
    },
    meter() {
      if (!meter) return null;
      meter.getFloatTimeDomainData(meterBuf);
      let ms = 0;
      let pk = 0;
      for (const v of meterBuf) {
        ms += v * v;
        pk = Math.max(pk, Math.abs(v));
      }
      return { rms: 10 * Math.log10(ms / meterBuf.length + 1e-12), peak: 20 * Math.log10(pk + 1e-9) };
    },
  };
}

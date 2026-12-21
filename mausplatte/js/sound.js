// What the place sounds like: wind, the ropes, the stream, bells, birds, the train behind the barn. No recordings: what
// is struck is a sum of dying tones, what has a throat is a row of harmonics, what blows is noise. Everything follows the
// clock, the plant and the picture. It is off until somebody asks for it, and silent whenever the page rests.
//
// Place is the graph and knows nothing of the page, so that it can also be rendered offline and measured. Levels are in
// decibels, time is the audio context's.

import { sunAt } from "./scene/sun.js";
import { clamp, smooth } from "./scene/noise.js";
import { L } from "./lang.js";

const TAU = Math.PI * 2, LEVEL = 2, FADE = 0.11; // a fade is over after half a second
const amp = (db) => 10 ** (db / 20), any = (a, b) => a + (b - a) * Math.random(), noise = () => Math.random() * 2 - 1;

// ── what the sounds are made of; d: the samples, r: their rate, at: a second in d

/** A struck thing: a tone that has lost 60 dB after `dur` seconds. Runs round the end of d, for the loops. */
const ring = (d, r, f, a, dur, at = 0) => {
  const q = 10 ** (-3 / (dur * r)), c = 2 * q * Math.cos((TAU * f) / r), qq = q * q, n = Math.floor(dur * r), i0 = Math.floor(at * r);
  for (let i = 0, y = 0, z = (-a * Math.sin((TAU * f) / r)) / q; i < n; i++) {
    d[(i0 + i) % d.length] += y;
    const next = c * y - qq * z;
    z = y;
    y = next;
  }
};

/** Something dull: noise below about f hertz that dies away in the same manner. */
const thud = (d, r, f, a, dur, at = 0) => {
  const k = 1 - Math.exp((-TAU * f) / r), q = 10 ** (-3 / (dur * r)), n = Math.floor(dur * r), i0 = Math.floor(at * r);
  for (let i = 0, y = 0; i < n; i++, a *= q) d[(i0 + i) % d.length] += a * (y += k * (noise() - y));
};
const struck = (tones, thuds) => (d, r) => {
  for (const v of tones) ring(d, r, ...v);
  for (const v of thuds) thud(d, r, ...v);
};
/** Nothing cast is quite round: every tone comes twice, a little apart, and beats. */
const twice = (by, share, tones) => tones.flatMap(([f, a, dur]) => [[f, a, dur], [f * by, a * share, dur]]);

/** A throat: harmonics of a moving pitch, each as loud as the mouth lets it through. u runs from 0 to 1, t in seconds. */
const voice = ({ pitch, mouth, shape, rough = 0, top = 9000 }) => (d, r) => {
  const g = new Float64Array(40);
  for (let i = 0, ph = 0, j = 0; i < d.length; i++) {
    const u = i / d.length, t = i / r, f = pitch(u, t) * (1 + rough * (j += 0.004 * (noise() - j))), m = i % 48 ? null : mouth(u);
    ph += (TAU * f) / r;
    let v = 0, s = Math.sin(ph), was = 0;
    for (let k = 1, c = 2 * Math.cos(ph); k < 40 && k * f < top; k++) {
      if (m) g[k] += (m.reduce((sum, [at, wide, a]) => sum + a / (1 + ((k * f - at) / wide) ** 2), 0) * smooth(top, top * 0.8, k * f) - g[k]) * (i ? 0.2 : 1);
      v += g[k] * s;
      [s, was] = [c * s - was, s]; // the sine of the next harmonic, from the last two
    }
    d[i] += v * shape(u, t);
  }
};
const hump = (u, up, down) => smooth(0, up, u) * smooth(1, 1 - down, u);

/** Every sound that starts and ends: its length in seconds, and how it is made. Tones are [hertz, how loud, how long]. */
const THINGS = {
  // the hum an octave down, the minor third, the fifth, and the octave that one hears
  church: [7, struck(twice(1.0017, 0.4, [[147, 0.35, 6.9], [294, 0.4, 6], [350, 0.75, 5.4], [441, 0.15, 3.5], [588, 1, 4.6], [741, 0.3, 2.8], [785, 0.25, 2.6], [885, 0.7, 3.6], [1226, 0.7, 2.8], [1596, 0.55, 2], [1999, 0.4, 1.5], [2411, 0.3, 1.1], [2852, 0.2, 0.8]]), [[2500, 1.5, 0.05]])],
  goatbell: [0.7, struck(twice(1.02, 0.6, [[1851, 0.57, 0.65], [2977, 0.63, 0.43], [3456, 0.5, 0.38], [3732, 0.29, 0.36], [4272, 0.42, 0.32]]), [[7000, 1.2, 0.02]])],
  // a cabin's grip on one roller of the pylon
  roller: [0.2, struck([[172, 1, 0.16], [410, 0.7, 0.09], [960, 0.55, 0.05], [1720, 0.3, 0.03]], [[1800, 0.9, 0.05]])],
  // the button goes in, then the contactor drops
  press: [0.5, struck([[1900, 0.35, 0.02], [82, 1, 0.3, 0.045], [146, 0.9, 0.22, 0.045], [318, 0.6, 0.12, 0.045], [905, 0.4, 0.06, 0.045], [2140, 0.25, 0.03, 0.045]], [[4000, 0.8, 0.025], [2500, 1.6, 0.06, 0.045]])],
  release: [0.2, struck([[240, 0.6, 0.1], [1150, 0.6, 0.05], [2600, 0.4, 0.03]], [[4000, 1, 0.025]])],
  thump: [0.2, struck([[104, 1, 0.13], [190, 0.5, 0.07]], [[700, 1.5, 0.08]])],
  tone: [0.24, voice({ pitch: () => 660, mouth: () => [[660, 200, 1], [1980, 200, 0.16]], shape: (u) => hump(u, 0.08, 0.25) })],
  squeak: [0.17, voice({ top: 12000, pitch: (u) => 3500 + 1500 * Math.sin(TAU * u) ** 2 - 700 * u, mouth: () => [[4200, 2500, 1], [8000, 2500, 0.25]], shape: (u) => Math.sin(TAU * u) ** 2 * (1 - 0.5 * u) })],
  // the Alpine chough has two words: a rolled one and a whistle that falls
  chirr: [0.36, voice({ pitch: (u, t) => 2900 - 500 * u + 420 * Math.sin(TAU * 42 * t), mouth: () => [[2900, 900, 1], [5800, 900, 0.2]], shape: (u, t) => hump(u, 0.12, 0.3) * (0.7 + 0.3 * Math.sin(TAU * 42 * t)) })],
  whistle: [0.42, voice({ pitch: (u) => 3500 - 1500 * u ** 1.4, mouth: () => [[3000, 1500, 1], [6000, 900, 0.12]], shape: (u) => hump(u, 0.1, 0.6) })],
  // the mouth opens and closes again
  meow: [0.8, voice({
    rough: 0.25, pitch: (u) => 560 + 230 * smooth(0, 0.22, u) - 230 * smooth(0.5, 1.05, u), shape: (u) => hump(u, 0.24, 0.5),
    mouth: (u, o = hump(u, 0.3, 0.6)) => [[1500, 190, 0.8], [1700 + 1400 * o, 420, 0.2 + 0.8 * o], [3900, 300, 0.6 * o]],
  })],
  bleat: [0.72, voice({
    rough: 0.8, pitch: (u, t) => 236 + 18 * hump(u, 0.12, 0.8) + 4 * Math.sin(TAU * 13 * t),
    mouth: (u, o = smooth(0.02, 0.12, u)) => [[750, 105, 1], [1960, 200, 0.8 * o], [3700, 420, 0.9 * o], [5600, 900, 0.14 * o]],
    shape: (u, t) => hump(u, 0.1, 0.12) * (1 - 0.55 * u) * (0.85 + 0.15 * Math.sin(TAU * 13 * t)),
  })],
};

/** And the ones that go round and round. */
const LOOPS = {
  air: [5.3, (d) => d.forEach((_, i) => (d[i] = noise()))],
  // a stream: the rush of it, and some sixty bubbles a second, each a short tone
  stream: [7.1, (d, r) => {
    const up = 1 - Math.exp((-TAU * 1500) / r), low = 1 - Math.exp((-TAU * 300) / r);
    for (let i = 0, y = 0, z = 0; i < d.length; i++) d[i] = 0.8 * ((y += up * (noise() - y)) - (z += low * (y - z)));
    for (let n = 0, f; n < 430; n++) ring(d, r, (f = 500 * 5 ** Math.random()), 0.6 * Math.random() ** 2, any(20, 45) / f, any(0, 7.1));
  }],
  // the cogwheel in the rack, a little out of true, and the whine of the gears
  cogs: [2, (d, r) => {
    for (let i = 0; i < d.length; i++) d[i] = 0.12 * Math.sin((TAU * 284 * i) / r) + 0.05 * Math.sin((TAU * 852 * i) / r);
    for (let n = 0; n < 22; n++) for (const [f, a, dur] of [[450, 1, 0.09], [1020, 0.8, 0.06], [1850, 0.5, 0.035], [3300, 0.3, 0.015]]) ring(d, r, f * any(0.97, 1.03), a * (n % 2 ? any(0.35, 0.5) : any(0.8, 1)), dur, n / 11 + any(0, 0.008));
  }],
  // what the valley makes of a clap: its own echo, and one more from the other side
  valley: [2.6, struck([], [[2200, 1, 1.9, 0.05], [900, 0.8, 1.9, 0.62]])],
};

export class Place {
  constructor(ctx) {
    Object.assign(this, { ctx, made: {}, goal: new Map(), t: 0, run: 0, gust: 0.3, aim: 0.3, turn: 0, hour: -1, struck: 0, goat: 2, bird: 5 });
    const add = (kind, set, to) => {
      const n = ctx[`create${kind}`]();
      for (const k in set) n[k] instanceof AudioParam ? (n[k].value = set[k]) : (n[k] = set[k]);
      n.connect(to);
      return n;
    };
    const filter = (type, frequency, Q, to) => add("BiquadFilter", { type, frequency, Q }, to), gain = (to, v = 0) => add("Gain", { gain: v }, to);
    const loop = (buffer, from, ...to) => {
      const s = add("BufferSource", { buffer, loop: true }, to[0]);
      for (const n of to.slice(1)) s.connect(n);
      s.start(0, from);
    };
    // the way out: a limiter, then the one knob
    this.out = gain(ctx.destination);
    const near = (this.near = filter("highpass", 50, 0.7, add("DynamicsCompressor", { threshold: -14, knee: 4, ratio: 20, attack: 0.002, release: 0.2 }, this.out)));
    // far away the air takes the edge off, and the valley answers
    this.far = filter("lowpass", 2600, 0.4, gain(near, 0.55));
    this.far.connect(add("Convolver", { buffer: this.bake("valley") }, gain(near, 0.9)));
    this.wind = gain(near);
    this.low = filter("lowpass", 300, 0.3, this.wind);
    this.rush = gain(near);
    this.mid = filter("bandpass", 500, 4, filter("lowpass", 4500, 0.3, this.rush));
    this.sing = gain(near);
    this.wires = [0.0095, 0.015].map((thick) => ({ thick, f: filter("bandpass", 300, 16, this.sing) }));
    this.bank = gain(near);
    this.hum = gain(add("StereoPanner", { pan: 0.2 }, near));
    this.motor = add("Oscillator", { type: "triangle", frequency: 1 }, gain(this.hum, 0.4));
    this.motor.start();
    this.rope = filter("bandpass", 200, 9, gain(this.hum, 9));
    this.side = add("StereoPanner", {}, near);
    this.train = gain(this.side);
    // the same air from two places in it, or the filters would cancel each other out
    const air = this.bake("air");
    loop(air, 0, this.low, this.rope, this.wires[0].f);
    loop(air, 2.9, this.mid, this.wires[1].f, filter("lowpass", 240, 0.5, gain(this.train, 0.9)));
    loop(this.bake("stream"), 0, filter("lowpass", 3200, 0.4, this.bank));
    loop(this.bake("cogs"), 0, gain(this.train, 0.4));
  }

  /** Makes a sound, as loud as it gets. What ends does so softly; what goes round has two channels that differ. */
  bake(id) {
    const [dur, paint] = THINGS[id] ?? LOOPS[id], ends = id in THINGS, r = this.ctx.sampleRate, b = this.ctx.createBuffer(ends ? 1 : 2, Math.ceil(dur * r), r), n = b.length;
    for (let c = 0; c < b.numberOfChannels; c++) {
      const d = b.getChannelData(c);
      paint(d, r);
      let top = 1e-9;
      for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(d[i]));
      for (let i = 0; i < n; i++) d[i] *= (ends ? Math.min(1, i / (r * 0.001), (n - i) / (r * 0.02)) : 1) / top;
    }
    return b;
  }

  /** One sound at time t. pan: −1 left to 1 right. */
  play(id, t, db, pan = 0, { rate = 1, to = this.near } = {}) {
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner();
    s.buffer = this.made[id] ??= this.bake(id);
    s.playbackRate.value = rate;
    g.gain.value = amp(db);
    p.pan.value = pan;
    s.connect(g).connect(p).connect(to);
    s.onended = () => p.disconnect();
    s.start(t);
  }

  /** A knob on its way to v from time t; nothing to do when it is going there already. */
  glide(knob, v, t, k = 0.4) {
    const was = this.goal.get(knob);
    if (was !== undefined && Math.abs(was - v) <= Math.abs(was) * 0.03) return;
    this.goal.set(knob, v);
    knob.setTargetAtTime(v, t, k);
  }

  /** Follows the world, a few times a second: { season, min, fast, wind, v } and where things are. */
  step(t, w) {
    const dt = clamp(t - this.t, 0, 0.5), el = sunAt(w.season, w.min).el, day = smooth(-3, 4, el), winter = w.season === "winter";
    this.t = t;
    // the wind comes in gusts, and a gust is brighter as well as louder
    if (t > this.turn) (this.aim = Math.random()), (this.turn = t + any(0.7, 2.2));
    this.gust += (this.aim - this.gust) * Math.min(1, dt * 2.5);
    const u = w.wind * (0.6 + 0.8 * this.gust), k = clamp(u / 100, 0, 1.2) ** 0.6;
    this.glide(this.wind.gain, 0.25 * k, t, 0.25);
    this.glide(this.low.frequency, 160 + 3 * u, t, 0.25);
    this.glide(this.rush.gain, 0.18 * k, t, 0.25);
    this.glide(this.mid.frequency, 160 + 3 * w.wind + 480 * this.gust, t, 0.25);
    // a wire in the wind sings at a fifth of the wind's speed over its thickness (Strouhal)
    this.glide(this.sing.gain, 0.5 * smooth(43, 85, u) * smooth(43, 48, w.wind), t);
    for (const { thick, f } of this.wires) this.glide(f.frequency, clamp((0.2 * u) / 3.6 / thick, 150, 900), t, 0.6);
    // the stream: snow melt in spring, glacier water in summer, hardly anything in winter; at night it is all one hears
    this.glide(this.bank.gain, amp({ spring: -21, summer: -22, autumn: -25, winter: -37 }[w.season] - 4 * day), t, 1);
    // the rope hums as its strands run over the wheels: twenty to the metre
    this.glide(this.hum.gain, 0.018 * smooth(0, 5, w.v), t, 0.12);
    this.glide(this.motor.frequency, 1 + 20 * w.v, t, 0.12);
    this.glide(this.rope.frequency, 40 + 40 * w.v, t, 0.12);
    this.run += w.v * dt * 2.4; // as fast as in the picture
    if (this.run > 128 && w.v > 0.5) {
      this.run %= 128;
      const pan = any(0, 0.4);
      for (let i = 0; i < 5; i++) this.play("roller", t + 0.1 + (i * 0.42) / w.v, -23 - Math.abs(i - 1) * 2 + any(-1, 1), pan, { rate: any(0.94, 1.06) });
    }
    // the train behind the barn
    this.glide(this.train.gain, w.train ? 0.22 * w.train.near : 0, t, 0.3);
    if (w.train) this.glide(this.side.pan, w.train.pan, t, 0.3);
    // goats graze and shake their heads; choughs call from somewhere up there
    if (t > this.goat) {
      this.goat = t + any(4, 18);
      const g = Math.floor(any(0, 3)), n = any(2, 7);
      if (day > 0.5 && !winter) for (let i = 0, at = t + 0.1; i < n; i++, at += any(0.11, 0.5)) this.play("goatbell", at, any(-28, -20), w.goats + (g - 1) * 0.1, { rate: [0.98, 1.06, 1.17][g] * any(0.99, 1.01) });
    }
    if (t > this.bird) {
      this.bird = t + any(7, 22);
      const n = any(1, 4), rate = any(0.94, 1.08);
      if (day > 0.6 && w.wind < 60) for (let i = 0, at = t + 0.1; i < n; i++, at += any(0.4, 0.9)) this.play(Math.random() < 0.55 ? "chirr" : "whistle", at, any(-33, -26) - (winter ? 4 : 0), any(-0.6, 0.7), { rate, to: this.far });
    }
    // the hour, but only if the clock got there by itself
    const h = Math.floor(w.min / 60), came = (w.min - (this.min ?? w.min) + 1440) % 1440;
    if (h !== this.hour && this.hour >= 0 && came < 3 && !w.fast) this.strike(t + 0.1, h % 12 || 12, w.church);
    this.hour = h;
    this.min = w.min;
  }

  /** The church, far away. An hour is a minute here, so it gets four strokes at most, then fewer, then every third hour. */
  strike(t, hour, pan) {
    if (this.struck > 2 && hour % 3) return;
    const n = Math.min(hour, Math.max(1, 4 - this.struck));
    for (let i = 0; i < n; i++) this.play("church", t + i * 2.3, -15 - Math.min(2, this.struck) * 2 - i * 0.7, pan, { to: this.far });
    this.struck++;
  }

  // ── what happens, at time t
  mouse(t, fall, pan) {
    this.play("squeak", t, -35, pan, { rate: any(0.92, 1.1) });
    this.play("thump", t + fall, -25, pan);
  }
  meow = (t, pan) => this.play("meow", t, -21, pan, { rate: any(0.95, 1.07) });
  bleat = (t, pan) => this.play("bleat", t, -23, pan, { rate: any(0.94, 1.1) });
  press = (t) => this.play("press", t, -13);
  release = (t) => this.play("release", t, -20);
  /** Three short ones before the rope moves, and two for the wind, high and low. */
  restart = (t) => [0, 1, 2].forEach((i) => this.play("tone", t + 0.15 + i * 0.36, -25, 0.2));
  alarm = (t) => [1.19, 0.89].forEach((rate, i) => this.play("tone", t + 0.1 + i * 0.3, -24, 0.2, { rate }));
}

export const mount = (app) => {
  const { clock, plant, stage } = app;
  let ctx = null, place = null, on = false, still = false, warned = false, timer = 0, sleep = 0;

  // Silent in the pause. But whoever wants less motion starts in the pause, and may still want to hear: then it plays.
  const audible = () => on && !document.hidden && (!app.paused || still);
  // where a thing stands in the picture is where it is heard
  const pan = (x) => clamp((x / (stage.W || 1)) * 1.6 - 0.8, -0.8, 0.8), meadow = () => (stage.fore ? pan(stage.fx + stage.fore.m.meadow[1][0]) : -0.3);
  const step = () => {
    if (ctx.state !== "running") return;
    const p = stage.shown && stage.fore?.pass;
    place.step(ctx.currentTime + 0.02, {
      season: clock.season, min: clock.min, fast: !!clock.lapse, wind: plant.wind, v: plant.v,
      goats: meadow(), church: stage.routes ? pan(stage.routes.tower[0] - stage.X) : 0.4,
      train: p ? { near: Math.sin(Math.PI * clamp((262 - p.x) / 516)), pan: pan(stage.fx + p.x + 118) } : null,
    });
    // further down the page it is further away
    place.glide(place.out.gain, amp(LEVEL - (stage.shown ? 0 : 7)), ctx.currentTime, FADE);
  };

  /** Starts or stops the sound as things now stand. */
  const sync = () => {
    if (!ctx) return;
    clearTimeout(sleep);
    clearInterval(timer);
    if (audible()) {
      wake();
      timer = setInterval(step, 200);
      step();
    } else {
      place.glide(place.out.gain, 0, ctx.currentTime, FADE);
      sleep = setTimeout(() => ctx.suspend().catch(() => {}), 600);
    }
  };
  // a phone may refuse to start, or take the sound away for a call: then the next touch brings it back
  const wake = () => audible() && ctx.state !== "running" && ctx.resume().then(step, () => {});
  const happens = (what) => audible() && ctx.state === "running" && what(ctx.currentTime + 0.01);

  const open = () => {
    if (!window.AudioContext) return false;
    if (navigator.audioSession) navigator.audioSession.type = "ambient"; // beside the visitor's own music, and silent with the switch
    ctx = new AudioContext({ latencyHint: "balanced" });
    place = new Place(ctx);
    ctx.addEventListener("statechange", wake);
    for (const e of ["pointerup", "click", "keydown"]) addEventListener(e, wake, true);
    document.addEventListener("visibilitychange", sync);
    app.addEventListener("pause", () => ((still = false), sync()));
    app.addEventListener("touch", ({ detail }) =>
      happens((t) => {
        if (detail === "cat") place.meow(t, pan(stage.fx + stage.fore.cat.x));
        if (detail === "goat") place.bleat(t, meadow());
      })
    );
    stage.addEventListener("life", ({ detail }) => {
      const m = detail.id === "mouse" && stage.fore.mice.find((m) => m.s === "fall" && !m.t);
      if (m) happens((t) => place.mouse(t, (26 + Math.sqrt(676 + 380 * Math.max(0, stage.fore.floor + 2 - m.y))) / 190, pan(stage.fx + m.x)));
    });
    plant.addEventListener("state", ({ detail: { was, now } }) => {
      happens((t) => {
        if (now === "estop") place.press(t);
        if (was === "estop") place.release(t);
        if ((was === "held" || was === "windstop") && (now === "run" || now === "warn")) place.restart(t);
        if (now === "alarm" && !warned) place.alarm(t);
        step();
      });
      warned = now === "alarm" || (warned && now !== "run"); // once, until the wind has gone
    });
    return true;
  };

  return {
    /** On or off; tells which it is now. Has to be called from a click. */
    toggle() {
      if (!ctx && !open()) return false;
      on = !on;
      still = on && app.reduced && app.paused;
      if (on && !audible()) app.say(L("The sound comes when the picture runs again.", "Der Ton kommt, sobald das Bild wieder läuft."));
      sync();
      return on;
    },
  };
};

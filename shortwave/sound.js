// One row per bar: bass note, then a close voicing for the upper instruments (MIDI pitches).
// The lead plays a short phrase against these changes. Each pair is a sixteenth and a pitch.
const scores = {
  desert: {
    chords: [
      [38,53,57,60,64], [38,53,57,60,64], [34,53,57,60,62], [36,52,55,59,62],
      [38,53,57,60,64], [41,52,57,60,67], [34,53,57,60,62], [33,52,55,60,64],
    ],
    phrase: [
      [[3,69],[6,72],[10,76],[13,74]], [[6,69],[10,65]],
      [[2,65],[7,69],[10,72]], [[4,67],[7,64],[13,62]],
      [[6,72],[9,76],[11,77],[14,76]], [[3,72],[10,69]],
      [[2,65],[6,62],[12,60]], [[3,64],[10,67],[14,69]],
    ],
    kicks: [0,7,10], snare: [4,12], swing: .19, room: .19, level: 1,
  },
  pacific: {
    chords: [
      [41,57,60,64,67], [38,53,57,60,64], [43,53,58,62,69], [36,52,58,62,67],
      [33,55,60,64,67], [38,54,60,64,69], [43,53,58,62,65], [36,52,58,62,69],
    ],
    phrase: [
      [[2,72],[5,76],[7,79],[11,76]], [[2,74],[6,72],[12,69]],
      [[3,70],[6,69],[10,67],[14,65]], [[4,64],[10,67]],
      [[3,69],[6,72],[10,76]], [[2,76],[5,78],[9,81],[12,78]],
      [[0,77],[6,74],[10,69]], [[2,70],[6,67],[12,64],[15,67]],
    ],
    kicks: [0,6,8,14], snare: [4,11], swing: .10, room: .13, level: .9,
  },
  metro: {
    chords: [
      [38,57,61,64,66], [40,56,59,62,66], [37,56,59,64,68], [42,57,61,64,68],
      [38,57,61,64,66], [40,56,59,62,66], [42,57,61,64,68], [42,57,61,64,69],
    ],
    phrase: [
      [[0,73],[6,69],[10,76],[14,73]], [[4,71],[7,68],[10,71]],
      [[2,68],[6,71],[10,73],[14,76]], [[0,73],[10,69]],
      [[0,73],[6,69],[10,76],[14,78]], [[4,76],[10,71]],
      [[2,69],[6,68],[10,66]], [[0,73],[7,71],[10,69],[14,68]],
    ],
    kicks: [0,4,8,12], snare: [4,12], swing: .03, room: .12, level: .71,
  },
  alpine: {
    chords: [
      [38,50,57,62,66], [33,52,57,61,64], [35,54,59,62,66], [31,50,55,59,62],
      [38,50,57,62,66], [42,54,57,62,69], [31,50,55,59,62], [33,52,57,62,64],
    ],
    room: .34, level: 1.65,
  },
  midnight: {
    chords: [
      [36,48,55,62,67], [36,48,55,62,67], [32,51,55,60,67], [32,51,55,60,67],
      [39,51,58,62,65], [39,51,58,62,65], [34,53,58,60,65], [34,53,58,60,65],
    ],
    room: .56, level: 1.24,
  },
};

const hz = note => 440 * 2 ** ((note - 69) / 12);
const random = (lo, hi) => lo + Math.random() * (hi - lo);

function noise(ctx, channels, seconds, decay = 0) {
  const buffer = ctx.createBuffer(channels, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let ch = 0; ch < channels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < data.length; i++) data[i] = random(-1,1) * (1 - i / data.length) ** decay;
  }
  return buffer;
}

function filter(ctx, type, frequency) {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = .65;
  return node;
}

function gain(ctx, amount) {
  const node = ctx.createGain();
  node.gain.value = amount;
  return node;
}

// An instrument's amplitude envelope is also its connection into the stereo mix.
function envelope(bus, at, attack, decay, level, pan = 0) {
  const ctx = bus.context;
  const node = gain(ctx, 0);
  const end = at + attack + decay;
  node.gain.setValueAtTime(0, at);
  node.gain.linearRampToValueAtTime(level, at + attack);
  node.gain.exponentialRampToValueAtTime(.0001, end);
  node.gain.linearRampToValueAtTime(0, end + .02);
  if (pan) {
    const stereo = ctx.createStereoPanner();
    stereo.pan.value = pan;
    node.connect(stereo).connect(bus);
  } else node.connect(bus);
  return node;
}

function tone(bus, at, seconds, frequency, type = "sine") {
  const osc = bus.context.createOscillator();
  osc.type = type;
  osc.frequency.value = frequency;
  osc.connect(bus);
  osc.start(at);
  osc.stop(at + seconds + .03);
  return osc;
}

// A tine and a shorter-lived modulator. The note loses its bright edge as the hammer falls away.
function keys(bus, at, pitch, level, duration, pan, bell = false) {
  const f = hz(pitch);
  const amp = envelope(bus, at, .009, duration, level, pan);
  const note = tone(amp, at, duration, f);
  const amount = gain(bus.context, 0);
  amount.gain.setValueAtTime(f * (bell ? 1.7 : .63), at);
  amount.gain.exponentialRampToValueAtTime(1, at + duration * .42);
  amount.connect(note.frequency);
  tone(amount, at, duration, f * (bell ? 2.008 : 3.001));
}

// Two detuned oscillators through a closing filter. Used both for short stabs and long pads.
function synth(bus, at, pitch, level, attack, length, bright, pan) {
  const f = hz(pitch);
  const amp = envelope(bus, at, attack, length, level, pan);
  const low = filter(bus.context, "lowpass", f * bright);
  low.frequency.setValueAtTime(f * bright, at);
  low.frequency.exponentialRampToValueAtTime(f * .85, at + length * .7);
  low.connect(amp);
  tone(low, at, length + attack, f * 1.0025, "triangle");
  tone(low, at, length + attack, f * .9975, "sawtooth");
}

function kick(bus, at, level) {
  const amp = envelope(bus, at, .004, .58, level);
  const osc = tone(amp, at, .6, 146);
  osc.frequency.exponentialRampToValueAtTime(52, at + .072);
  osc.frequency.exponentialRampToValueAtTime(42, at + .39);
}

function brush(bus, white, at, hat, level, length) {
  const ctx = bus.context;
  const amp = envelope(bus, at, .003, length, level, hat ? .32 : -.12);
  const band = filter(ctx, hat ? "highpass" : "bandpass", hat ? 7700 : 1900);
  const source = ctx.createBufferSource();
  source.buffer = white;
  source.connect(band).connect(amp);
  source.start(at, random(0,1), length);
  if (!hat) {
    const skin = envelope(bus, at, .003, .16, level * .7);
    tone(skin, at, .17, 178, "triangle");
  }
}

class Band {
  constructor(receiver, station) {
    this.station = station;
    this.score = scores[station.id];
    this.receiver = receiver;
    this.beat = 60 / station.bpm;
    const { ctx, mix, reverb } = receiver;
    this.output = gain(ctx, 0);
    this.output.connect(mix);
    this.output.connect(gain(ctx, this.score.room)).connect(reverb);
    // Compensate for the different densities of the five arrangements before the compressor.
    this.output.gain.setTargetAtTime(this.score.level, ctx.currentTime, .06);

    // Only melodic parts go through the dotted eighth tape echo.
    this.notes = gain(ctx, 1);
    this.notes.connect(this.output);
    this.echo = ctx.createDelay(2);
    this.echo.delayTime.value = .75 * this.beat;
    const returnLevel = gain(ctx, station.id === "midnight" ? .48 : .23);
    this.notes.connect(this.echo).connect(filter(ctx, "lowpass", 2350)).connect(returnLevel);
    returnLevel.connect(this.echo);
    returnLevel.connect(this.output);
    this.bar = 0;
    this.next = ctx.currentTime + .035;
    this.schedule();
  }

  // Schedule against the audio clock. A whole bar of headroom lets background tabs keep time.
  schedule() {
    const now = this.receiver.ctx.currentTime;
    if (this.next < now) this.next = now + .03;
    while (this.next < now + 2.25) {
      this.playBar(this.bar++, this.next);
      this.next += this.beat * 4;
    }
  }

  // The scheduler writes ahead. Find the bar we actually hear before picking an overtone.
  chime(key) {
    const now = this.receiver.ctx.currentTime;
    const ahead = Math.ceil((this.next - now) / (4 * this.beat));
    const index = Math.max(0, this.bar - ahead) % this.score.chords.length;
    const [, ...voicing] = this.score.chords[index];
    const low = voicing[0];
    const degrees = [...new Set(voicing.map(n => (n - low) % 12))].sort((a, b) => a - b);
    const pitch = low + 12 + degrees[key % degrees.length] + 12 * Math.floor(key / degrees.length);
    keys(this.notes, now + .008, pitch, .068, this.beat * 3.6, (key - 2) * .29, true);
  }

  fade() {
    this.output.gain.setTargetAtTime(0, this.receiver.ctx.currentTime, .055);
    setTimeout(() => {
      this.output.disconnect();
      this.echo.disconnect();
      this.notes.disconnect();
    }, 450);
  }

  playBar(bar, start) {
    const { score, beat, notes, output } = this;
    const { id } = this.station;
    const n = bar % score.chords.length;
    const [bass, ...chord] = score.chords[n];
    const at = step => start + (step + (step % 2 ? score.swing || 0 : 0)) * beat / 4;
    const section = Math.floor(bar / 8) % 4;
    const velocity = random(.91, 1.05);
    const pan = random(-.32, .32);

    if (id === "midnight") {
      // Slow two-bar swells, with sparse high notes in orbit around a held fifth.
      if (n % 2 === 0) {
        for (const [i, note] of [bass, ...chord].entries()) {
          synth(notes, start + i * .12, note, i ? .041 : .092, 2.8, 14, 1.4, (i - 2) * .26);
        }
      }
      const star = chord[Math.floor(random(1,4))] + 12;
      keys(notes, at(n ? random(1,9) : 0), star, .034, 7, pan * 2, true);
      if (Math.random() < .42) keys(notes, at(12), star - 12, .024, 5, -pan, true);
      return;
    }
    if (id === "alpine") {
      // Alternating thumb and fingers. A bowed answer enters for the second half of the phrase.
      const picking = section % 2 ? [0,2,1,3,0,1,2,1] : [0,1,3,2,0,2,1,3];
      const guitar = (t, note, strength, side) => {
        const amp = envelope(notes, t, .006, 2.9, strength, side);
        tone(amp, t, 3, hz(note), "triangle");
        tone(envelope(notes, t, .004, .44, strength * .5, side), t, .46, hz(note) * 2.002);
      };
      guitar(start, bass, .16, -.1);
      picking.forEach((index, i) => {
        if (i === 7 && Math.random() < .5) return;
        guitar(at(2 * i) + random(.004,.023), chord[index], random(.07,.12), index * .18 - .28);
      });
      if (n >= 4) synth(notes, at(1), chord[3], .049, 1.5, 5, 2, pan);
      return;
    }

    const disco = id === "metro";
    const beach = id === "pacific";
    const sparse = section === 3 && n < 4;
    const kit = this.receiver.white;
    if (!sparse) {
      for (const step of score.kicks) kick(output, at(step), (step % 4 ? .29 : .41) * velocity);
      for (const step of score.snare) brush(output, kit, at(step) + .014, false, .17, beach ? .19 : .35);
      for (let i = 0; i < 16; i += 2) {
        if (!disco && !(i % 4) && Math.random() < .4) continue;
        brush(output, kit, at(i), true, random(.034,.067), disco && i % 4 ? .3 : .12);
      }
      if (n === 7) brush(output, kit, at(15), false, .065, .14);
    }
    const bassLine = disco ? [0,2,6,8,10,14] : beach ? [0,6,8,14] : [0,7,10];
    for (const step of bassLine) {
      const pitch = bass + (disco && step % 4 ? 12 : beach && step >= 8 ? 7 : 0);
      const t = at(step) + .012;
      const length = beat * (disco ? .82 : step === 0 ? 2.9 : 1.5);
      tone(envelope(output, t, .025, length, .186), t, length + .03, hz(pitch), "triangle");
    }
    const rhythm = disco ? [0,6,10] : beach ? [0,3,7,10,14] : n % 2 ? [0,10] : [0];
    for (const step of rhythm) {
      chord.forEach((note, i) => {
        const t = at(step) + i * .017;
        const side = i * .23 - .35;
        if (disco) synth(notes, t, note, .052, .024, beat * 2.3, 5, side);
        else keys(notes, t, note, (step ? .048 : .075) * velocity, beat * (beach ? 2 : 5.3), side);
      });
    }
    if (section === 2) {
      synth(notes, at(0), chord[2] - 12, .052, beat, beat * 5, 1.5, -.35);
    }
    if (sparse || (section === 1 && n % 2 === 0)) return;
    for (const [step, pitch] of score.phrase[n]) {
      if (section && Math.random() < .16) continue;
      const t = at(step) + .015;
      const level = random(.06,.089);
      if (disco) synth(notes, t, pitch, level, .03, beat * 2, 3, pan);
      else keys(notes, t, pitch, level, beat * 2.7, pan, beach);
    }
  }
}

// No context, oscillator or timer is created before an explicit Play.
export class Receiver {
  level = .65;

  init() {
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.white = noise(ctx, 1, 2);
    this.master = gain(ctx, this.level);
    this.scope = ctx.createAnalyser();
    this.scope.fftSize = 1024;
    this.master.connect(this.scope).connect(ctx.destination);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -13;
    limiter.knee.value = 10;
    limiter.ratio.value = 6;
    limiter.attack.value = .003;
    limiter.release.value = .18;
    this.mix = gain(ctx, 1);
    this.mix.connect(limiter).connect(this.master);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = noise(ctx, 2, 3.6, 3.3);
    this.reverb.connect(this.mix);
    const hiss = ctx.createBufferSource();
    hiss.buffer = this.white;
    hiss.loop = true;
    this.interference = gain(ctx, 0);
    hiss.connect(filter(ctx, "bandpass", 1750)).connect(this.interference).connect(limiter);
    hiss.start();
  }

  async play(station) {
    if (!this.ctx) this.init();
    await this.ctx.resume();
    if (this.band?.station !== station) this.tune(station);
    this.band.schedule();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.band.schedule(), 250);
  }

  tune(station) {
    this.band?.fade();
    this.band = new Band(this, station);
  }

  pause() {
    clearInterval(this.timer);
    this.ctx.suspend();
  }

  static(distance) {
    if (!this.ctx) return;
    this.interference.gain.setTargetAtTime(distance * .15, this.ctx.currentTime, .04);
    this.mix.gain.setTargetAtTime(1 - distance * .93, this.ctx.currentTime, .04);
  }

  volume(level) {
    this.level = level;
    if (this.ctx) this.master.gain.setTargetAtTime(level, this.ctx.currentTime, .016);
  }

  chime(key) { this.band?.chime(key); }

  waveform(samples) { this.scope.getFloatTimeDomainData(samples); }
}

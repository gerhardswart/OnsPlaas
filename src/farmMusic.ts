/**
 * The farm song: a written, warm folk tune in G major, played by soft synthesised instruments
 * (a mellow electric piano, a breathy flute, a plucked harp, a round bass and a quiet pad) through
 * a little room reverb. No audio files. Notes are scheduled ahead on the audio clock, so the
 * timing stays steady even when the game is busy.
 *
 * Every pass through the song changes the arrangement a little (who plays the tune, harp or pad,
 * a soft shaker or not), so it does not feel like the same loop over and over.
 */

const BPM = 84;
/** Length of one eighth note, in seconds. */
export const EIGHTH = 60 / BPM / 2;
export const BAR = EIGHTH * 8;

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "F#4" -> MIDI number. */
export function midi(n: string) {
  const m = /^([A-G])(#|b)?(\d)$/.exec(n)!;
  return 12 * (Number(m[3]) + 1) + NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

/** A chord: the bass note and three notes to voice it. */
type Chord = { bass: number; notes: number[] };
const CH: Record<string, Chord> = {
  G: { bass: midi('G2'), notes: ['G3', 'B3', 'D4'].map(midi) },
  D: { bass: midi('F#2'), notes: ['F#3', 'A3', 'D4'].map(midi) },
  D7: { bass: midi('D3'), notes: ['F#3', 'C4', 'D4'].map(midi) },
  Em: { bass: midi('E2'), notes: ['E3', 'G3', 'B3'].map(midi) },
  C: { bass: midi('C3'), notes: ['E3', 'G3', 'C4'].map(midi) },
  Cmaj7: { bass: midi('C3'), notes: ['E3', 'G3', 'B3'].map(midi) },
  Am: { bass: midi('A2'), notes: ['E3', 'A3', 'C4'].map(midi) },
  Bm: { bass: midi('B2'), notes: ['D3', 'F#3', 'B3'].map(midi) },
};

/** One bar of the tune: notes as "name.eighths", a dash for a rest. Each bar adds up to 8. */
type Bar = { chord: string; tune: string; mew?: [string, number][] };
const A: Bar[] = [
  { chord: 'G', tune: 'G4.2 B4.2 D5.3 B4.1' },
  { chord: 'D', tune: 'C5.2 B4.2 A4.4' },
  { chord: 'Em', tune: 'B4.2 G4.2 E5.3 D5.1' },
  { chord: 'C', tune: 'C5.2 B4.1 A4.1 G4.4' },
  { chord: 'G', tune: 'G4.2 B4.2 D5.3 E5.1' },
  { chord: 'Em', tune: 'D5.2 B4.2 G4.4' },
  { chord: 'Am', tune: 'A4.2 C5.2 E5.2 D5.2' },
  { chord: 'D7', tune: 'F#4.2 A4.2 D5.4' },
];
const A2: Bar[] = [
  { chord: 'G', tune: 'G4.2 B4.2 D5.3 B4.1' },
  { chord: 'D', tune: 'C5.2 B4.2 A4.3 D5.1' },
  { chord: 'Em', tune: 'E5.2 D5.2 B4.3 G4.1' },
  { chord: 'Cmaj7', tune: 'C5.3 E5.1 D5.2 C5.2' },
  { chord: 'G', tune: 'B4.2 D5.2 G5.3 F#5.1' },
  { chord: 'C', tune: 'E5.3 D5.1 C5.2 E5.2' },
  { chord: 'D7', tune: 'D5.2 C5.2 B4.2 A4.2' },
  { chord: 'G', tune: 'G4.6 -.2' },
];
const B: Bar[] = [
  { chord: 'C', tune: 'G4.2 C5.2 E5.4' },
  { chord: 'D', tune: 'F#5.2 E5.2 D5.4' },
  { chord: 'Bm', tune: 'D5.2 B4.2 F#4.4' },
  { chord: 'Em', tune: 'G4.2 B4.2 E5.4' },
  { chord: 'Am', tune: 'E5.2 C5.2 A4.2 C5.2' },
  { chord: 'Bm', tune: 'D5.2 B4.2 F#5.4' },
  { chord: 'Cmaj7', tune: 'E5.2 D5.2 C5.2 B4.2' },
  { chord: 'D7', tune: 'A4.4 D5.2 -.2' },
];
/**
 * The cat tune: a playful, tiptoeing part with short plucked notes, like a cat creeping up on a
 * butterfly. Now and then a soft "mew" slides down on the flute ([note, eighth it starts on]).
 */
const CAT: Bar[] = [
  { chord: 'G', tune: 'D5.1 -.1 B4.1 -.1 G4.1 -.1 B4.1 D5.1' },
  { chord: 'C', tune: 'E5.1 -.1 C5.1 -.1 G4.2 -.2', mew: [['G5', 5]] },
  { chord: 'Am', tune: 'C5.1 -.1 A4.1 -.1 E5.1 -.1 C5.1 A4.1' },
  { chord: 'D7', tune: 'D5.2 F#5.2 -.4', mew: [['A5', 5]] },
  { chord: 'G', tune: 'G5.1 -.1 D5.1 -.1 B4.1 -.1 D5.1 G5.1' },
  { chord: 'Em', tune: 'E5.1 -.1 G5.1 -.1 B4.2 -.2', mew: [['B5', 5]] },
  { chord: 'C', tune: 'C5.1 E5.1 G5.1 E5.1 D5.1 C5.1 B4.1 A4.1' },
  { chord: 'D7', tune: 'A4.2 D5.2 -.4', mew: [['A5', 4], ['F#5', 6]] },
];
/** The whole song: A, A again with a home ending, a gentle middle part, the cat tune, then A again. */
const SONG: { bar: Bar; part: 'A' | 'A2' | 'B' | 'CAT' }[] = [
  ...A.map((bar) => ({ bar, part: 'A' as const })),
  ...A2.map((bar) => ({ bar, part: 'A2' as const })),
  ...B.map((bar) => ({ bar, part: 'B' as const })),
  ...CAT.map((bar) => ({ bar, part: 'CAT' as const })),
  ...A2.map((bar) => ({ bar, part: 'A2' as const })),
];
export const SONG_BARS = SONG.length;

/** Parse one bar's tune into [midi or null, start eighth, length in eighths]. */
function parse(tune: string) {
  const out: [number | null, number, number][] = [];
  let at = 0;
  for (const tok of tune.split(' ')) {
    const [n, len] = tok.split('.');
    out.push([n === '-' ? null : midi(n), at, Number(len)]);
    at += Number(len);
  }
  return out;
}
const PARSED = SONG.map((s) => parse(s.bar.tune));

/** The shared sound chain: instruments -> dry + reverb -> gentle compressor -> out. */
export type Bus = { ctx: BaseAudioContext; dry: GainNode; wet: GainNode; noise: AudioBuffer };

let irCache: AudioBuffer | null = null;
let noiseCache: AudioBuffer | null = null;

/** A soft, small-room reverb made from decaying noise (made once). */
function impulse(ctx: BaseAudioContext) {
  if (irCache && irCache.sampleRate === ctx.sampleRate) return irCache;
  const len = Math.floor(ctx.sampleRate * 2.2);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      // Low-passed noise so the tail is warm, not hissy
      lp += 0.35 * ((Math.random() * 2 - 1) - lp);
      d[i] = lp * Math.pow(1 - i / len, 3);
    }
  }
  return (irCache = ir);
}

export function makeBus(ctx: BaseAudioContext, out: AudioNode): Bus {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 3;
  comp.attack.value = 0.01;
  comp.release.value = 0.25;
  comp.connect(out);
  const dry = ctx.createGain();
  dry.gain.value = 1;
  dry.connect(comp);
  const rev = ctx.createConvolver();
  rev.buffer = impulse(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.32;
  wet.connect(rev).connect(comp);
  if (!noiseCache || noiseCache.sampleRate !== ctx.sampleRate) {
    noiseCache = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
    const d = noiseCache.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return { ctx, dry, wet, noise: noiseCache };
}

/** Send a voice to the dry chain and (a little of it) to the reverb. */
function send(bus: Bus, node: AudioNode, wet = 1) {
  node.connect(bus.dry);
  if (wet > 0) {
    if (wet === 1) node.connect(bus.wet);
    else {
      const g = bus.ctx.createGain();
      g.gain.value = wet;
      node.connect(g).connect(bus.wet);
    }
  }
}

/** A mellow electric piano: a sine bell with a soft FM "tine" at the start. */
export function keys(bus: Bus, m: number, t: number, dur: number, vol: number) {
  const { ctx } = bus;
  const f = mtof(m);
  const car = ctx.createOscillator();
  const mod = ctx.createOscillator();
  const modGain = ctx.createGain();
  const amp = ctx.createGain();
  car.frequency.value = f;
  mod.frequency.value = f;
  modGain.gain.setValueAtTime(f * 1.4, t);
  modGain.gain.exponentialRampToValueAtTime(f * 0.08, t + 0.35);
  mod.connect(modGain).connect(car.frequency);
  const end = t + dur + 0.9;
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(vol, t + 0.006);
  amp.gain.exponentialRampToValueAtTime(vol * 0.45, t + 0.25);
  amp.gain.setTargetAtTime(vol * 0.3, t + 0.25, 0.6);
  amp.gain.setTargetAtTime(0.0001, t + dur, 0.22);
  car.connect(amp);
  send(bus, amp);
  car.start(t);
  mod.start(t);
  car.stop(end);
  mod.stop(end);
}

/** A soft wooden flute: a pure tone with a gentle swell and a slow vibrato. */
export function flute(bus: Bus, m: number, t: number, dur: number, vol: number) {
  const { ctx } = bus;
  const f = mtof(m);
  const o = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  const g2 = ctx.createGain();
  const amp = ctx.createGain();
  const lfo = ctx.createOscillator();
  const depth = ctx.createGain();
  o.frequency.value = f;
  o2.type = 'triangle';
  o2.frequency.value = f * 2;
  g2.gain.value = 0.12;
  lfo.frequency.value = 5;
  depth.gain.setValueAtTime(0, t);
  depth.gain.linearRampToValueAtTime(f * 0.005, t + Math.min(0.5, dur));
  lfo.connect(depth);
  depth.connect(o.frequency);
  depth.connect(o2.frequency);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(vol, t + 0.07);
  amp.gain.setTargetAtTime(vol * 0.8, t + 0.07, 0.3);
  amp.gain.setTargetAtTime(0.0001, t + dur - 0.02, 0.09);
  o.connect(amp);
  o2.connect(g2).connect(amp);
  send(bus, amp);
  const end = t + dur + 0.5;
  for (const n of [o, o2, lfo]) {
    n.start(t);
    n.stop(end);
  }
}

/** A plucked harp or nylon string: a bright attack that quickly mellows. */
export function pluck(bus: Bus, m: number, t: number, vol: number, ring = 1.4) {
  const { ctx } = bus;
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = mtof(m);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.7;
  lp.frequency.setValueAtTime(3200, t);
  lp.frequency.exponentialRampToValueAtTime(700, t + 0.3);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(vol, t + 0.004);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + ring);
  o.connect(lp).connect(amp);
  send(bus, amp, 0.8);
  o.start(t);
  o.stop(t + ring + 0.05);
}

/** A round, soft bass (with a touch of overtone so small phone speakers still carry it). */
export function bass(bus: Bus, m: number, t: number, dur: number, vol: number) {
  const { ctx } = bus;
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = mtof(m);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(900, t);
  lp.frequency.exponentialRampToValueAtTime(320, t + 0.4);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(vol, t + 0.012);
  amp.gain.setTargetAtTime(vol * 0.5, t + 0.012, 0.25);
  amp.gain.setTargetAtTime(0.0001, t + dur, 0.08);
  o.connect(lp).connect(amp);
  send(bus, amp, 0.2);
  o.start(t);
  o.stop(t + dur + 0.4);
}

/** A warm string pad holding the chord for a bar. */
export function pad(bus: Bus, notes: number[], t: number, dur: number, vol: number) {
  const { ctx } = bus;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1100;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(vol, t + 0.6);
  amp.gain.setValueAtTime(vol, t + dur - 0.2);
  amp.gain.linearRampToValueAtTime(0.0001, t + dur + 0.5);
  lp.connect(amp);
  send(bus, amp);
  for (const m of notes) {
    for (const det of [-7, 7]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(m);
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 0.6);
    }
  }
}

/** A soft "mew": a breathy note that slides down a few steps, like a friendly cat. */
function mew(bus: Bus, m: number, t: number, vol: number) {
  const { ctx } = bus;
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(mtof(m - 2), t);
  o.frequency.linearRampToValueAtTime(mtof(m + 1), t + 0.07);
  o.frequency.exponentialRampToValueAtTime(mtof(m - 5), t + 0.38);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2200;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(vol, t + 0.06);
  amp.gain.setTargetAtTime(0.0001, t + 0.22, 0.08);
  o.connect(lp).connect(amp);
  send(bus, amp, 0.9);
  o.start(t);
  o.stop(t + 0.7);
}

/** A very soft shaker tick. */
export function shaker(bus: Bus, t: number, vol: number) {
  const { ctx } = bus;
  const src = ctx.createBufferSource();
  src.buffer = bus.noise;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 6000;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(vol, t + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  src.connect(hp).connect(amp);
  send(bus, amp, 0.3);
  src.start(t, Math.random() * 0.15);
  src.stop(t + 0.09);
}

/** How a pass through the song is arranged. Pass 0 is always the full, friendly version. */
function arrangement(pass: number) {
  const k = pass % 4;
  return {
    /** Who plays the tune: the piano, the flute, or both (the flute an octave up, softly). */
    lead: (['keys', 'flute', 'keys', 'both'] as const)[k],
    /** Harp arpeggios under the tune, or only the pad. */
    harp: k !== 1,
    shaker: k === 0 || k === 3,
  };
}

/** Swing the off-beat eighths a little, like a person playing. */
const swing = (eighth: number) => (eighth % 2 === 1 ? EIGHTH * 0.12 : 0);
/** A tiny random push or pull so it never sounds machine-perfect. */
const human = () => (Math.random() - 0.5) * 0.012;

/** Schedule one bar of the song (bar number counts up forever; the song repeats). */
export function scheduleBar(bus: Bus, barNo: number, t: number) {
  const i = barNo % SONG_BARS;
  const pass = Math.floor(barNo / SONG_BARS);
  const { bar, part } = SONG[i];
  const ch = CH[bar.chord];
  const arr = arrangement(pass);
  const middle = part === 'B';
  const cat = part === 'CAT';
  const at = (e: number) => t + e * EIGHTH + swing(e) + human();

  // Bass: root on beat 1, the fifth on beat 3, a little pickup on the last eighth
  bass(bus, ch.bass, at(0), EIGHTH * 3.5, 0.16);
  bass(bus, ch.bass + 7, at(4), EIGHTH * 2.5, 0.12);
  if (i % 4 === 3) bass(bus, ch.bass + 12, at(7), EIGHTH * 0.9, 0.08);

  // Pad: soft all the time, fuller in the middle part
  pad(bus, ch.notes, t, BAR, middle || !arr.harp ? 0.022 : 0.011);

  // Harp: a rolling broken chord, an octave up (the cat tune keeps it light: one pluck per beat)
  if (cat) {
    ch.notes.forEach((n, k) => pluck(bus, n + 12, at(k * 2 + 2), 0.035, 0.6));
  } else if (arr.harp && !middle) {
    const up = ch.notes.map((n) => n + 12);
    const order = [0, 1, 2, 1, 0, 1, 2, 1];
    for (let e = 1; e < 8; e++) pluck(bus, up[order[e]], at(e), e % 2 ? 0.045 : 0.06);
  } else if (middle) {
    // In the middle part, a slow strum on beats 1 and 3
    ch.notes.forEach((n, k) => {
      pluck(bus, n + 12, at(0) + k * 0.03, 0.05, 2);
      pluck(bus, n + 12, at(4) + k * 0.03, 0.04, 2);
    });
  }

  // Shaker on the off-beats (not in the quiet middle)
  if ((arr.shaker || cat) && !middle) for (let e = 1; e < 8; e += 2) shaker(bus, at(e), e === 3 || e === 7 ? 0.05 : 0.03);

  // The tune (short, tiptoeing plucks in the cat tune, with a soft mew now and then)
  for (const [m, start, len] of PARSED[i]) {
    if (m === null) continue;
    const st = at(start);
    const dur = len * EIGHTH * 0.95;
    if (cat) {
      pluck(bus, m, st, 0.1, len > 1 ? 0.9 : 0.45);
      keys(bus, m, st, Math.min(dur, EIGHTH * 0.6), 0.04);
      continue;
    }
    if (arr.lead === 'flute') flute(bus, m, st, dur, 0.11);
    else keys(bus, m, st, dur, 0.13);
    if (arr.lead === 'both' && !middle) flute(bus, m + 12, st, dur, 0.035);
  }
  for (const [n, e] of bar.mew ?? []) mew(bus, midi(n), at(e), 0.07);
}

/**
 * Plays the farm song on a live AudioContext. Looks ahead a little and schedules whole bars,
 * so a slow frame never makes it stumble.
 */
export class FarmSong {
  private bus: Bus | null = null;
  private out: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  private bar = 0;
  private next = 0;

  constructor(private ctx: AudioContext, private volume = 0.55, private canPlay: () => boolean = () => true) {}

  start() {
    this.stop();
    this.bar = 0;
    this.timer = setInterval(() => this.tick(), 200);
    this.tick();
  }

  private tick() {
    const ctx = this.ctx;
    if (!this.canPlay() || ctx.state !== 'running') {
      // Hidden tab or sound off: let what is playing fade, and start fresh on the next bar later
      this.fadeOut();
      return;
    }
    if (!this.bus) {
      this.out = ctx.createGain();
      this.out.gain.setValueAtTime(0.0001, ctx.currentTime);
      this.out.gain.linearRampToValueAtTime(this.volume, ctx.currentTime + 1.5);
      this.out.connect(ctx.destination);
      this.bus = makeBus(ctx, this.out);
      this.next = ctx.currentTime + 0.1;
    }
    while (this.next < ctx.currentTime + 0.5) {
      scheduleBar(this.bus, this.bar++, this.next);
      this.next += BAR;
    }
  }

  /** Fade quickly and let go of the sound chain; notes already queued fade with it. */
  private fadeOut() {
    if (!this.out) return;
    const out = this.out;
    const t = this.ctx.currentTime;
    out.gain.cancelScheduledValues(t);
    out.gain.setValueAtTime(out.gain.value, t);
    out.gain.linearRampToValueAtTime(0.0001, t + 0.4);
    setTimeout(() => out.disconnect(), 600);
    this.out = null;
    this.bus = null;
  }

  stop() {
    clearInterval(this.timer);
    this.timer = undefined;
    this.fadeOut();
  }
}

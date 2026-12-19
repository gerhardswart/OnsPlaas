import { settings } from './settings';

/** Tiny synthesised sound effects. No audio files to download. */
let ctx: AudioContext | null = null;

/** Browsers only allow sound after a tap, so call this from the first tap. */
export function unlockAudio() {
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

function tone(freq: number, dur = 0.1, type: OscillatorType = 'sine', vol = 0.08, delay = 0, slideTo?: number) {
  if (!ctx || !settings.sound) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

let noise: AudioBuffer | null = null;

/** A short, soft puff of filtered noise: a footstep on grass. */
function step(pitch: number) {
  if (!ctx || !settings.sound) return;
  if (!noise) {
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.12), ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  }
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 520 * pitch;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.05, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.13);
}

/** A short puff of noise through a filter: leaves bursting, a soft thump. */
function puff(freq: number, dur: number, vol: number) {
  if (!ctx || !settings.sound) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
  src.stop(t + dur + 0.02);
}

// ---------- Music: the farm and Die Bos ----------

/** Notes of a calm minor pentatonic scale (A minor), from low to high. */
const SCALE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25];

type Tune = 'farm' | 'woods' | 'boss';

/** A sunny major pentatonic scale (C major) for the farm. */
const FARM_SCALE = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99];
/** The farm's bass walks round C, F, G, C, one chord a bar. */
const FARM_BASS = [130.81, 174.61, 196, 130.81];

/** One beat of the farm tune: a bouncy bass with a soft off-beat, a cheerful melody, and birds. */
function farmBeat() {
  const bar = beat % 16;
  const root = FARM_BASS[Math.floor(bar / 4)];
  if (bar % 4 === 0) tone(root, 0.5, 'sine', 0.04);
  else if (bar % 2 === 0) tone(root * 1.5, 0.18, 'sine', 0.02);
  if (bar % 2 === 1) tone(root * 2, 0.08, 'triangle', 0.012);
  if (Math.random() < 0.65) {
    note = Math.max(0, Math.min(FARM_SCALE.length - 1, note + [-2, -1, 1, 1, 2, 0][Math.floor(Math.random() * 6)]));
    tone(FARM_SCALE[note], 0.32, 'triangle', 0.03);
  }
  if (bar === 15) tone(FARM_SCALE[4], 0.5, 'triangle', 0.025, 0.1);
  if (Math.random() < 0.06) {
    const hi = 2400 + Math.random() * 800;
    tone(hi, 0.06, 'sine', 0.016, 0, hi * 1.3);
    tone(hi * 1.15, 0.06, 'sine', 0.014, 0.09, hi * 1.45);
  }
  beat++;
}
let tune: Tune | null = null;
let beatTimer: ReturnType<typeof setInterval> | undefined;
let beat = 0;
let note = 4;

/** One beat of music: a wandering melody over a slow bass; faster and bolder while Christoffel is awake. */
function playBeat() {
  if (!tune || !ctx || !settings.sound || document.hidden) return;
  if (tune === 'farm') return farmBeat();
  const boss = tune === 'boss';
  const bar = beat % 8;
  // Bass: a soft low note every few beats (a steady pulse for the boss)
  if (boss) {
    if (beat % 2 === 0) tone(bar < 4 ? 110 : 98, 0.22, 'triangle', 0.045);
  } else if (bar === 0 || bar === 4) {
    tone(bar === 0 ? 110 : 82.41, 1.6, 'sine', 0.035);
  }
  // Melody: small steps up and down the scale, with rests so it stays calm
  if (Math.random() < (boss ? 0.85 : 0.6)) {
    note = Math.max(0, Math.min(SCALE.length - 1, note + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]));
    const f = SCALE[note];
    tone(f, boss ? 0.18 : 0.5, boss ? 'square' : 'triangle', boss ? 0.018 : 0.03);
    if (!boss && bar === 7) tone(SCALE[Math.max(0, note - 2)], 0.6, 'sine', 0.02, 0.15);
  }
  // Now and then a bird sings in the woods
  if (!boss && Math.random() < 0.08) {
    const hi = 2200 + Math.random() * 900;
    tone(hi, 0.07, 'sine', 0.018, 0, hi * 1.25);
    tone(hi * 1.1, 0.07, 'sine', 0.016, 0.1, hi * 1.4);
    if (Math.random() < 0.5) tone(hi * 0.95, 0.09, 'sine', 0.014, 0.22, hi * 1.2);
  }
  beat++;
}

export const music = {
  /** Start (or switch to) a tune. Playing the tune that is already on changes nothing. */
  play(t: Tune) {
    if (tune === t) return;
    tune = t;
    clearInterval(beatTimer);
    beat = 0;
    beatTimer = setInterval(playBeat, t === 'boss' ? 300 : t === 'farm' ? 420 : 560);
  },
  stop() {
    tune = null;
    clearInterval(beatTimer);
    beatTimer = undefined;
  },
};

export const sfx = {
  /** Soft footsteps; alternate `left` for a gentle left-right rhythm. */
  step: (left: boolean) => step((left ? 0.9 : 1.1) * (0.92 + Math.random() * 0.16)),
  tap: () => tone(660, 0.06, 'triangle', 0.05),
  plant: () => { tone(320, 0.08, 'triangle'); tone(420, 0.1, 'triangle', 0.06, 0.06); },
  water: () => tone(900, 0.25, 'sine', 0.05, 0, 400),
  harvest: () => { tone(660, 0.1); tone(880, 0.14, 'sine', 0.07, 0.08); },
  refill: () => { tone(300, 0.3, 'sine', 0.05, 0, 700); },
  nope: () => tone(220, 0.15, 'triangle', 0.06),
  splash: () => tone(500, 0.3, 'sine', 0.05, 0, 120),
  bite: () => { tone(880, 0.07, 'square', 0.04); tone(990, 0.07, 'square', 0.04, 0.09); },
  catch: () => [523, 659, 784].forEach((f, i) => tone(f, 0.16, 'triangle', 0.07, i * 0.08)),
  wish: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, 'triangle', 0.07, i * 0.1)),
  away: () => tone(400, 0.3, 'sine', 0.05, 0, 200),
  pop: () => tone(520, 0.08, 'sine', 0.05, 0, 780),
  chop: () => tone(180, 0.05, 'square', 0.035),
  caw: () => { tone(300, 0.12, 'sawtooth', 0.03, 0, 220); tone(280, 0.12, 'sawtooth', 0.03, 0.14, 200); },
  shoo: () => tone(700, 0.12, 'triangle', 0.05, 0, 1100),
  swish: () => tone(1200, 0.12, 'triangle', 0.035, 0, 300),
  twang: () => { tone(220, 0.18, 'triangle', 0.05, 0, 330); tone(900, 0.06, 'sine', 0.02); },
  thud: () => tone(140, 0.08, 'square', 0.035, 0, 90),
  /** A monster notices you: a little grumble. */
  grr: () => tone(150, 0.18, 'sawtooth', 0.025, 0, 95),
  /** A monster poofs into leaves. */
  poof: () => { puff(1400, 0.25, 0.08); tone(700, 0.1, 'sine', 0.04, 0.05, 1200); },
  /** Bumped by a monster. */
  oof: () => { tone(260, 0.12, 'triangle', 0.06, 0, 160); puff(400, 0.1, 0.05); },
  /** Christoffel wakes up: a deep, rumbling yawn-roar. */
  roar: () => { tone(110, 0.9, 'sawtooth', 0.04, 0, 55); tone(82, 1.1, 'triangle', 0.05, 0.1, 50); puff(200, 0.8, 0.06); },
  /** The woods are clear: a happy little tune. */
  cleared: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.07, i * 0.13)),
  /** A sheep says hello. */
  baa: () => { tone(330, 0.35, 'sawtooth', 0.02, 0, 300); tone(336, 0.35, 'triangle', 0.025, 0, 290); },
  cluck: () => { tone(760, 0.05, 'square', 0.03); tone(640, 0.06, 'square', 0.03, 0.07); },
};

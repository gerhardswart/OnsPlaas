import { settings } from './settings';
import { FarmSong } from './farmMusic';

/** Animal noises (clucks and baas) are off for now: the family found them annoying. Set true to bring them back. */
export const ANIMAL_SOUNDS = false;

/** Tiny synthesised sound effects. No audio files to download. */
let ctx: AudioContext | null = null;
/** True while a music beat is playing, so its notes follow the Music switch, not the Sounds one. */
let inMusic = false;
const allowed = () => (inMusic ? settings.music : settings.sound);

/** Browsers only allow sound after a tap, so call this from the first tap. */
export function unlockAudio() {
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

/** The sound clock, for a tune that has to keep in step with a game. Null before the first tap. */
export const audioContext = () => ctx;

function tone(freq: number, dur = 0.1, type: OscillatorType = 'sine', vol = 0.08, delay = 0, slideTo?: number) {
  if (!ctx || !allowed()) return;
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
  if (!ctx || !allowed()) return;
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
  if (!ctx || !allowed()) return;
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

/** Water running into the can: it gurgles, and its pitch climbs as the can gets fuller. */
function pour(dur: number) {
  if (!ctx || !allowed()) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 1.6;
  f.frequency.setValueAtTime(550, t);
  f.frequency.exponentialRampToValueAtTime(1500, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.18, t + 0.06);
  g.gain.setValueAtTime(0.18, t + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
  // Bubbles: quick little upward blips, higher as the can fills
  for (let at = 0.05; at < dur - 0.08; at += 0.05 + Math.random() * 0.05) {
    const hz = (380 + 520 * (at / dur)) * (0.85 + Math.random() * 0.3);
    tone(hz, 0.06, 'sine', 0.045, at, hz * 1.5);
  }
}

// ---------- Music: the farm and the Forest ----------

/** Notes of a calm minor pentatonic scale (A minor), from low to high. */
const SCALE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25];

type Tune = 'farm' | 'woods' | 'boss' | 'swap';

/** Crop Swap: a light, plucky tune that hops round F, C, D minor and B flat, with a soft tick. */
const SWAP_BASS = [174.61, 130.81, 146.83, 116.54];
const SWAP_SCALE = [349.23, 392, 440, 523.25, 587.33, 698.46, 783.99, 880];
function swapBeat() {
  const bar = beat % 16;
  const root = SWAP_BASS[Math.floor(bar / 4)];
  if (bar % 4 === 0) tone(root, 0.35, 'triangle', 0.035);
  else if (bar % 4 === 2) tone(root * 1.5, 0.15, 'triangle', 0.02);
  if (bar % 2 === 1) puff(5000, 0.03, 0.01);
  if (Math.random() < 0.55) {
    note = Math.max(0, Math.min(SWAP_SCALE.length - 1, note + [-2, -1, 1, 1, 2, 0][Math.floor(Math.random() * 6)]));
    tone(SWAP_SCALE[note], 0.16, 'sine', 0.025);
    tone(SWAP_SCALE[note] * 2, 0.08, 'sine', 0.008);
  }
  beat++;
}
let tune: Tune | null = null;
let beatTimer: ReturnType<typeof setInterval> | undefined;
let beat = 0;
let note = 4;
let farmSong: FarmSong | null = null;

/** One beat of music: a wandering melody over a slow bass; faster and bolder while Christoffel is awake. */
function playBeat() {
  if (!tune || !ctx || !settings.music || document.hidden) return;
  inMusic = true;
  try {
    beatOf();
  } finally {
    inMusic = false;
  }
}
function beatOf() {
  if (tune === 'swap') return swapBeat();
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
    beatTimer = undefined;
    farmSong?.stop();
    beat = 0;
    if (t === 'farm') {
      // The song needs the audio context, which only exists after the first tap
      const begin = () => {
        if (!ctx || tune !== 'farm') return false;
        farmSong ??= new FarmSong(ctx, 0.35, () => settings.music && !document.hidden);
        farmSong.start();
        return true;
      };
      if (!begin()) beatTimer = setInterval(() => { if (begin()) { clearInterval(beatTimer); beatTimer = undefined; } }, 300);
      return;
    }
    beatTimer = setInterval(playBeat, t === 'boss' ? 300 : t === 'swap' ? 360 : 560);
  },
  stop() {
    tune = null;
    clearInterval(beatTimer);
    beatTimer = undefined;
    farmSong?.stop();
  },
};

export const sfx = {
  /** Soft footsteps; alternate `left` for a gentle left-right rhythm. */
  step: (left: boolean) => step((left ? 0.9 : 1.1) * (0.92 + Math.random() * 0.16)),
  tap: () => tone(660, 0.06, 'triangle', 0.05),
  plant: () => { tone(320, 0.08, 'triangle'); tone(420, 0.1, 'triangle', 0.06, 0.06); },
  water: () => tone(900, 0.25, 'sine', 0.05, 0, 400),
  harvest: () => { tone(660, 0.1); tone(880, 0.14, 'sine', 0.07, 0.08); },
  /** The watering can fills at the well. `share` is how much of the can was empty (0 to 1): a top-up is shorter. */
  fillCan: (share: number) => pour(0.45 + 0.75 * share),
  /** Hearts fill up by the campfire. */
  cosy: () => tone(300, 0.3, 'sine', 0.05, 0, 700),
  nope: () => tone(220, 0.15, 'triangle', 0.06),
  splash: () => tone(500, 0.3, 'sine', 0.05, 0, 120),
  bite: () => { tone(880, 0.07, 'square', 0.04); tone(990, 0.07, 'square', 0.04, 0.09); },
  catch: () => [523, 659, 784].forEach((f, i) => tone(f, 0.16, 'triangle', 0.07, i * 0.08)),
  wish: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, 'triangle', 0.07, i * 0.1)),
  away: () => tone(400, 0.3, 'sine', 0.05, 0, 200),
  pop: () => tone(520, 0.08, 'sine', 0.05, 0, 780),
  // ---------- Horse Jumps ----------
  /** Up it goes, and hooves back on the ground. */
  hop: () => tone(300, 0.14, 'sine', 0.045, 0, 620),
  clop: () => { puff(900, 0.05, 0.05); tone(180, 0.06, 'triangle', 0.04, 0, 110); },
  /** A horse is pleased with its carrots. */
  neigh: () => { tone(780, 0.16, 'triangle', 0.045, 0, 1150); tone(1100, 0.12, 'triangle', 0.045, 0.15, 850); tone(900, 0.26, 'triangle', 0.04, 0.26, 420); },
  // ---------- The kitchen ----------
  /** A slice through the air, a little higher with every piece in the bowl. */
  slice: (n: number) => { puff(3200, 0.09, 0.07); tone(420 + Math.min(n, 12) * 28, 0.09, 'triangle', 0.05, 0.03, 260); },
  /** Koekie throws something up. */
  toss: () => tone(260, 0.16, 'sine', 0.035, 0, 560),
  /** The bowl has to spin the other way: two notes that swap. */
  otherWay: () => { tone(880, 0.12, 'triangle', 0.06); tone(587, 0.2, 'triangle', 0.06, 0.12); },
  /** The ball of wool bounces off. */
  boing: () => { tone(190, 0.16, 'triangle', 0.07, 0, 420); tone(420, 0.2, 'triangle', 0.045, 0.14, 210); },
  /** The rolling pin over the dough. */
  roll: () => puff(420, 0.1, 0.05),
  /** A puff of air on the fire. */
  blow: () => puff(700, 0.28, 0.1),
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
  /** A cat says thank you: a soft little meow (only when a farmer pets or feeds it). */
  meow: () => { tone(620, 0.12, 'triangle', 0.045, 0, 900); tone(900, 0.22, 'triangle', 0.045, 0.11, 520); },
  /** A happy cat purrs: a soft low rumble. */
  purr: () => { for (let i = 0; i < 6; i++) tone(70 + (i % 2) * 6, 0.13, 'sawtooth', 0.018, i * 0.12, 64); },
  /** A sheep says hello. */
  baa: () => {
    if (!ANIMAL_SOUNDS) return;
    tone(330, 0.35, 'sawtooth', 0.02, 0, 300); tone(336, 0.35, 'triangle', 0.025, 0, 290); },
  // ---------- Crop Swap ----------
  /** Two pieces trade places. */
  swap: () => { tone(500, 0.1, 'sine', 0.035, 0, 800); tone(800, 0.1, 'sine', 0.03, 0.05, 500); },
  /** A group clears. Each step of a chain plays a little higher. */
  match: (chain: number, size: number) => {
    const f = 523.25 * Math.pow(2, Math.min(chain - 1, 8) / 12 * 2);
    tone(f, 0.12, 'triangle', 0.06);
    tone(f * 1.5, 0.14, 'triangle', 0.04, 0.06);
    if (size >= 4) tone(f * 2, 0.16, 'sine', 0.035, 0.12);
    puff(2500, 0.08, 0.025);
  },
  /** Pieces land after falling. */
  land: () => tone(240, 0.05, 'sine', 0.025, 0, 160),
  /** A special block appears. */
  made: () => [784, 988, 1175].forEach((f, i) => tone(f, 0.14, 'sine', 0.045, i * 0.05)),
  /** A row or column blast zooms across. */
  zap: () => { tone(1400, 0.22, 'sawtooth', 0.02, 0, 300); puff(3000, 0.2, 0.04); },
  /** A bomb goes off: a soft boom. */
  boom: () => { tone(120, 0.35, 'triangle', 0.08, 0, 45); puff(300, 0.4, 0.12); puff(1200, 0.15, 0.04); },
  /** The sun sweeps away one kind: a bright sparkle. */
  sun: () => [1047, 1319, 1568, 2093, 1568, 2093].forEach((f, i) => tone(f, 0.18, 'sine', 0.035, i * 0.06)),
  /** A crop in the order is done. */
  ding: () => { tone(1319, 0.25, 'sine', 0.05); tone(1976, 0.3, 'sine', 0.025, 0.05); },
  /** The board mixes itself up. */
  shuffle: () => { for (let i = 0; i < 6; i++) tone(400 + i * 120, 0.06, 'triangle', 0.03, i * 0.04); },
  /** The order is filled: a happy little fanfare. */
  fanfare: () => [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i === 5 ? 0.5 : 0.16, 'triangle', 0.07, i * 0.11)),
  /** Out of moves: a gentle two-note ending, nothing sad. */
  done: () => { tone(659, 0.2, 'triangle', 0.05); tone(523, 0.35, 'triangle', 0.05, 0.18); },
  cluck: () => {
    if (!ANIMAL_SOUNDS) return;
    tone(760, 0.05, 'square', 0.03); tone(640, 0.06, 'square', 0.03, 0.07); },
};

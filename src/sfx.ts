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
  cluck: () => { tone(760, 0.05, 'square', 0.03); tone(640, 0.06, 'square', 0.03, 0.07); },
};

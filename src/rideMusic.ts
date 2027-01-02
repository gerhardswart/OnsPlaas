/**
 * The three tunes of Horse Jumps, one for each course, played by the instruments of the farm song. They are written
 * here, like the farm song, and the jumps of a course land on their beats (see game/ride.ts). A tune can start at any
 * beat, so after a bump it picks up again at the flag.
 */
import { Bus, bass, flute, keys, makeBus, midi, pad, pluck, shaker } from './farmMusic';
import type { CourseId } from './game/ride';

/** One bar: the bass note, the notes of the chord, and the tune as "name.eighths" adding up to 8. */
type Bar = [bass: string, chord: string, tune: string];

interface Tune {
  a: Bar[];
  b: Bar[];
  lead: 'keys' | 'pluck' | 'both';
}

const D = ['D3', 'F#3 A3 D4'] as const;
const G = ['G2', 'G3 B3 D4'] as const;
const A = ['A2', 'E3 A3 C#4'] as const;
const BM = ['B2', 'F#3 B3 D4'] as const;
const EM = ['E2', 'E3 G3 B3'] as const;
const CC = ['C3', 'E3 G3 C4'] as const;
const DD = ['D3', 'F#3 A3 D4'] as const;
const AM = ['A2', 'E3 A3 C4'] as const;
const B7 = ['B2', 'F#3 A3 D#4'] as const;
const F = ['F2', 'F3 A3 C4'] as const;
const G7 = ['G2', 'F3 G3 B3'] as const;

const TUNES: Record<CourseId, Tune> = {
  // A bright trot
  farm: {
    lead: 'keys',
    a: [
      [...D, 'D5.1 F#5.1 A5.2 F#5.1 D5.1 A4.2'],
      [...G, 'B4.1 D5.1 G5.2 F#5.1 E5.1 D5.2'],
      [...D, 'F#5.2 A5.1 F#5.1 E5.2 D5.2'],
      [...A, 'E5.1 F#5.1 E5.1 C#5.1 A4.4'],
      [...D, 'D5.1 F#5.1 A5.2 B5.1 A5.1 F#5.2'],
      [...G, 'G5.2 B5.1 G5.1 F#5.2 E5.2'],
      [...A, 'E5.1 G5.1 F#5.1 E5.1 C#5.2 E5.2'],
      [...D, 'D5.4 A4.2 D5.2'],
    ],
    b: [
      [...BM, 'F#5.2 D5.1 F#5.1 B5.4'],
      [...G, 'G5.1 F#5.1 G5.1 B5.1 D5.4'],
      [...D, 'A5.2 F#5.1 D5.1 F#5.4'],
      [...A, 'E5.1 C#5.1 E5.1 A5.1 E5.4'],
      [...BM, 'D5.1 C#5.1 B4.2 F#5.4'],
      [...G, 'B4.1 D5.1 G5.2 B5.2 G5.2'],
      [...A, 'A5.2 G5.1 E5.1 C#5.2 E5.2'],
      [...A, 'A4.1 B4.1 C#5.1 D5.1 E5.1 F#5.1 G5.1 A5.1'],
    ],
  },
  // A tiptoe between the trees
  forest: {
    lead: 'pluck',
    a: [
      [...EM, 'E5.1 -.1 G5.1 -.1 B5.2 A5.1 G5.1'],
      [...CC, 'E5.1 -.1 G5.1 -.1 C5.4'],
      [...G, 'D5.1 -.1 G5.1 -.1 B5.2 G5.2'],
      [...DD, 'F#5.1 E5.1 D5.2 A4.4'],
      [...EM, 'E5.1 -.1 G5.1 -.1 B5.2 D6.2'],
      [...AM, 'C6.1 B5.1 A5.2 G5.1 F#5.1 E5.2'],
      [...B7, 'D#5.2 F#5.2 B5.2 A5.2'],
      [...EM, 'G5.1 F#5.1 E5.4 -.2'],
    ],
    b: [
      [...CC, 'G5.2 E5.1 G5.1 C6.4'],
      [...G, 'B5.2 G5.1 D5.1 G5.4'],
      [...AM, 'A5.1 G5.1 E5.2 C5.2 E5.2'],
      [...EM, 'G5.2 F#5.1 E5.1 B4.4'],
      [...CC, 'E5.1 G5.1 C6.2 B5.1 G5.1 E5.2'],
      [...DD, 'F#5.1 A5.1 D6.2 C6.1 A5.1 F#5.2'],
      [...B7, 'B5.2 A5.1 F#5.1 D#5.2 F#5.2'],
      [...B7, 'B4.1 C#5.1 D#5.1 E5.1 F#5.1 G5.1 A5.1 B5.1'],
    ],
  },
  // A parade up to the palace
  palace: {
    lead: 'both',
    a: [
      [...CC, 'G5.2 G5.1 A5.1 G5.2 E5.2'],
      [...F, 'A5.2 A5.1 B5.1 C6.4'],
      [...CC, 'G5.2 E5.1 G5.1 C6.2 G5.2'],
      [...G7, 'F5.1 E5.1 D5.2 G4.4'],
      [...CC, 'G5.2 G5.1 A5.1 G5.2 C6.2'],
      [...AM, 'E5.1 A5.1 C6.2 B5.1 A5.1 E5.2'],
      [...G7, 'D5.1 F5.1 B5.2 A5.1 G5.1 D5.2'],
      [...CC, 'C5.1 E5.1 G5.1 E5.1 C5.4'],
    ],
    b: [
      [...AM, 'A5.3 G5.1 E5.2 C5.2'],
      [...F, 'F5.3 E5.1 C5.4'],
      [...CC, 'E5.2 G5.2 C6.3 B5.1'],
      [...G7, 'B5.1 A5.1 G5.2 D5.4'],
      [...AM, 'C6.3 B5.1 A5.2 E5.2'],
      [...F, 'A5.1 G5.1 F5.2 A5.2 C6.2'],
      [...G7, 'B5.2 D5.1 F5.1 G5.2 B5.2'],
      [...G7, 'G4.1 A4.1 B4.1 C5.1 D5.1 E5.1 F5.1 G5.1'],
    ],
  },
};

/** The bar a count of bars falls on: the first part twice, the second part, and round again. */
function barOf(t: Tune, n: number) {
  const k = n % 32;
  return k < 16 ? t.a[k % 8] : k < 24 ? t.b[k - 16] : t.a[k - 24];
}

const parsed = new Map<string, Map<number, { m: number; len: number }>>();
function notesOf(tune: string) {
  let out = parsed.get(tune);
  if (out) return out;
  out = new Map();
  let at = 0;
  for (const tok of tune.split(' ')) {
    const [n, len] = tok.split('.');
    if (n !== '-') out.set(at, { m: midi(n), len: Number(len) });
    at += Number(len);
  }
  parsed.set(tune, out);
  return out;
}

/** A soft thump, like a hoof on the lane. */
function hoof(bus: Bus, t: number, vol: number) {
  const { ctx } = bus;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(55, t + 0.09);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
  o.connect(g).connect(bus.dry);
  o.start(t);
  o.stop(t + 0.15);
}

/** Play one eighth note of a tune (counted from the start of the course) at this moment. */
function playEighth(bus: Bus, tune: Tune, n: number, t: number, len: number) {
  const e = n % 8;
  const bar = Math.floor(n / 8);
  const [low, chord, line] = barOf(tune, bar);
  const notes = chord.split(' ').map(midi);
  const root = midi(low);
  if (e % 2 === 0) hoof(bus, t, e % 4 === 0 ? 0.2 : 0.11);
  if (e % 4 === 0) bass(bus, e ? root + 7 : root, t, len * 2.4, e ? 0.14 : 0.18);
  if (e === 0) pad(bus, notes, t, len * 8, 0.012);
  shaker(bus, t, e % 2 ? 0.05 : 0.02);
  // The chord bounces on the off-beats
  if (e % 2) notes.forEach((m) => pluck(bus, m + 12, t, 0.028, 0.35));
  const note = notesOf(line).get(e);
  if (!note) return;
  const dur = note.len * len * 0.92;
  if (tune.lead !== 'pluck') keys(bus, note.m, t, dur, 0.13);
  if (tune.lead !== 'keys') pluck(bus, note.m, t, 0.13, 0.8);
  if (tune.lead === 'both') flute(bus, note.m, t, dur, 0.03);
}

/** Plays a course's tune in step with the horse: `tick` says which beat the horse is at. */
export class RideSong {
  private bus: Bus | null = null;
  private out: GainNode | null = null;
  /** Audio clock time of beat 0, and the next eighth note to play. */
  private zero = 0;
  private next = 0;

  constructor(private ctx: () => AudioContext | null, private course: CourseId, private bpm: number, private canPlay: () => boolean) {}

  tick(beat: number) {
    const ctx = this.ctx();
    if (!ctx || ctx.state !== 'running' || !this.canPlay()) return this.stop();
    const sec = 60 / this.bpm;
    const zero = ctx.currentTime - beat * sec;
    if (!this.bus) {
      this.out = ctx.createGain();
      this.out.gain.value = 0.5;
      this.out.connect(ctx.destination);
      this.bus = makeBus(ctx, this.out);
      this.zero = zero;
      this.next = Math.ceil(beat * 2 - 0.01);
    }
    // Frames are never quite even: only follow the horse when it is clearly off (a slow moment on the phone)
    if (Math.abs(zero - this.zero) > 0.05) this.zero = zero;
    for (; ; this.next++) {
      const at = this.zero + (this.next * sec) / 2;
      if (at > ctx.currentTime + 0.18) break;
      if (at > ctx.currentTime - 0.03) playEighth(this.bus, TUNES[this.course], this.next, Math.max(at, ctx.currentTime), sec / 2);
    }
  }

  stop() {
    if (!this.out) return;
    const out = this.out;
    const t = this.out.context.currentTime;
    out.gain.setValueAtTime(out.gain.value, t);
    out.gain.linearRampToValueAtTime(0.0001, t + 0.15);
    setTimeout(() => out.disconnect(), 300);
    this.out = null;
    this.bus = null;
  }
}

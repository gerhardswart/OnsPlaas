/**
 * Horse Jumps: the three courses, and how a horse runs and jumps. No drawing here, so a course can be checked by
 * running it (see RideScene for the game itself).
 *
 * The horse always runs at the same pace, and a course is written in beats of its tune: `tap` is the beat to
 * jump on, and the thing to jump over is placed half a jump further along. So jumping on the beat always works.
 */
import type { Difficulty } from '../settings';

/** How far the horse runs in one beat, in world units (the horse is about 105 tall). */
export const BEAT = 150;
/** Gravity and the jump, per beat. A tap flies 1.5 beats and about 95 high, a held jump 2.2 beats and 158 high. */
const GRAVITY = 338;
const JUMP = 253;
const HELD = 0.6;
const BOUNCE = 1.36;
/** A tap this long (in beats) before landing, or after running off an edge, still jumps. */
const EARLY = 0.25;
const LATE = 0.15;
/** Half the width of the horse's body when it bumps into something. Smaller than it looks, to be kind. */
const BODY = 16;
/** One step of the sums, in beats. */
const STEP = 1 / 64;

export type HorseId = 'karamel' | 'sneeu' | 'storm';
export const HORSES: { id: HorseId; name: string }[] = [
  { id: 'karamel', name: 'Karamel' },
  { id: 'sneeu', name: 'Sneeu' },
  { id: 'storm', name: 'Storm' },
];
export const horseName = (id: HorseId) => HORSES.find((h) => h.id === id)!.name;

export type CourseId = 'farm' | 'forest' | 'palace';
export type ThingKind = 'fence' | 'bale' | 'bales' | 'water' | 'wagon' | 'mushroom';

export interface Thing {
  kind: ThingKind;
  /** Its left and right side, in world units. */
  x0: number;
  x1: number;
  /** What it stands on (the top of a wagon, or 0), and how high it is. */
  base: number;
  h: number;
  /** The beat to jump on, and whether to hold. A mushroom has none: it works by itself. */
  tap: number | null;
  hold: boolean;
}

export interface Course {
  id: CourseId;
  name: string;
  /** Beats a minute of its tune. */
  bpm: number;
  /** Where the finish is, in beats. */
  end: number;
  flags: number[];
  things: Thing[];
  /** The three golden horseshoes, in world units. */
  shoes: { x: number; y: number }[];
}

export const WAGON_H = 66;

/** Short names for writing a course: [what, beat to jump on, beats long (wagon, or water behind a mushroom)]. */
type Part =
  | ['fence' | 'bale' | 'bales' | 'mushroom', number]
  | ['water' | 'wagon', number, number?]
  /** On top of the wagon. */
  | ['up', number];

function build(parts: Part[]): Thing[] {
  return parts.map(([kind, at, long]) => {
    const thing = (k: ThingKind, mid: number, w: number, h: number, hold = false, tap: number | null = at, base = 0): Thing => ({
      kind: k, x0: mid * BEAT - w / 2, x1: mid * BEAT + w / 2, base, h, tap, hold,
    });
    switch (kind) {
      case 'fence':
        return thing('fence', at + 0.78, 40, 46);
      case 'bale':
        return thing('bale', at + 0.78, 56, 40);
      case 'bales':
        return thing('bales', at + 1.05, 112, 40, true);
      case 'up':
        return thing('fence', at + 0.78, 40, 46, false, at, WAGON_H);
      case 'mushroom':
        // The horse touches its edge, and bounces, right on the beat
        return thing('mushroom', at + 0.3, 60, 36, false, null);
      case 'water': {
        // After a mushroom (short, no tap of its own) or for a held jump
        const w = (long ?? 1.4) * BEAT;
        return thing('water', at + (long ? 1.2 : 1.1), w, 0, !long, long ? null : at);
      }
      default: {
        const w = (long ?? 3) * BEAT;
        const t = thing('wagon', 0, w, WAGON_H);
        t.x0 = (at + 0.72) * BEAT;
        t.x1 = t.x0 + w;
        return t;
      }
    }
  });
}

const shoe = (beat: number, y: number) => ({ x: beat * BEAT, y });

export const COURSES: Course[] = [
  {
    id: 'farm',
    name: 'Farm lane',
    bpm: 108,
    end: 112,
    flags: [32, 60, 88],
    things: build([
      ['fence', 8], ['bale', 12], ['fence', 16], ['fence', 18], ['bale', 22], ['fence', 25], ['fence', 28],
      ['water', 36], ['fence', 40], ['bale', 42], ['water', 46], ['fence', 50], ['wagon', 53, 3],
      ['bale', 64], ['fence', 66], ['water', 70], ['wagon', 74, 4.4], ['up', 76], ['fence', 82], ['fence', 84],
      ['mushroom', 93], ['water', 93, 1.1], ['bale', 97], ['fence', 99], ['water', 102], ['fence', 106],
    ]),
    shoes: [shoe(13.25, 222), shoe(54.9, 224), shoe(94.1, 232)],
  },
  {
    id: 'forest',
    name: 'Forest trail',
    bpm: 116,
    end: 124,
    flags: [32, 64, 92],
    things: build([
      ['bale', 8], ['bale', 10], ['water', 14], ['mushroom', 20], ['water', 20, 1.1], ['bale', 24], ['bale', 26], ['bale', 28],
      ['bales', 36], ['fence', 40], ['fence', 42], ['mushroom', 46], ['bale', 50], ['water', 52], ['wagon', 56, 3.4], ['up', 58],
      ['water', 68], ['water', 71], ['bale', 75], ['bale', 77], ['mushroom', 81], ['mushroom', 83.9], ['water', 83.9, 1.1], ['bale', 88],
      ['wagon', 96, 3], ['wagon', 99.3, 3.2], ['fence', 106], ['bales', 109], ['bale', 113], ['water', 116], ['bale', 120],
    ]),
    shoes: [shoe(25.15, 215), shoe(59.25, 276), shoe(98.3, 236)],
  },
  {
    id: 'palace',
    name: 'Palace road',
    bpm: 124,
    end: 136,
    flags: [32, 64, 100],
    things: build([
      ['fence', 8], ['fence', 10], ['fence', 12], ['bales', 16], ['water', 20], ['fence', 23], ['bale', 25], ['bale', 27],
      ['wagon', 36, 5.6], ['up', 38], ['up', 40], ['fence', 45], ['water', 47], ['water', 50], ['mushroom', 55], ['water', 55, 1.1], ['bale', 58], ['fence', 60],
      ['bales', 68], ['bales', 71], ['fence', 74], ['fence', 76], ['wagon', 79, 2.6], ['wagon', 82, 4.4], ['up', 84], ['mushroom', 90], ['mushroom', 92.9], ['water', 92.9, 1.1], ['fence', 96],
      ['water', 104], ['fence', 107], ['bale', 109], ['water', 111], ['wagon', 115, 4.4], ['up', 117], ['bales', 123], ['fence', 126], ['fence', 128], ['fence', 130],
    ]),
    shoes: [shoe(28.25, 222), shoe(41.25, 276), shoe(81.2, 238)],
  },
];
export const courseOf = (id: string) => COURSES.find((c) => c.id === id);

/** Easy is slower, and a bump knocks the thing over. Tricky is faster, with fewer flags. */
export const PACE: Record<Difficulty, number> = { easy: 0.88, normal: 1, tricky: 1.16 };
export const flagsFor = (c: Course, d: Difficulty) => (d === 'tricky' ? c.flags.slice(1, 2) : c.flags);

export type RideEvent = 'jump' | 'land' | 'bounce' | 'bump' | 'splash' | 'knock' | 'shoe' | 'flag' | 'finish';

/** One horse on its way. */
export class Runner {
  x = 0;
  /** How high its feet are. */
  y = 0;
  vy = 0;
  grounded = true;
  held = false;
  /** Shoes found, as bits. */
  shoes = 0;
  /** The beat of the last flag passed. */
  flag = 0;
  knocked = new Set<Thing>();
  done = false;
  private boost = false;
  private early = 0;
  private late = 0;
  private rest = 0;
  readonly flags: number[];

  constructor(readonly course: Course, readonly diff: Difficulty, private on: (e: RideEvent, i: number) => void) {
    this.flags = flagsFor(course, diff);
  }

  get beat() {
    return this.x / BEAT;
  }

  press() {
    this.held = true;
    this.early = EARLY;
  }

  release() {
    this.held = false;
    this.boost = false;
  }

  /** Back to the last flag after a bump. */
  back() {
    this.x = this.flag * BEAT;
    this.y = this.vy = 0;
    this.grounded = true;
    this.boost = false;
    this.early = this.late = this.rest = 0;
  }

  /** Run on for this many beats. Returns false when the horse bumped into something and has to go back. */
  run(beats: number) {
    for (this.rest += beats; this.rest >= STEP; this.rest -= STEP) if (!this.step()) return false;
    return true;
  }

  private step() {
    const { things, shoes } = this.course;
    this.x += BEAT * STEP;
    this.early -= STEP;
    this.late -= STEP;
    if (this.grounded) this.late = LATE;
    if (this.early > 0 && !this.done && (this.grounded || this.late > 0)) {
      this.early = this.late = 0;
      this.grounded = false;
      this.vy = JUMP;
      this.boost = this.held;
      this.on('jump', 0);
    }
    let floor = 0;
    for (const t of things) {
      if (t.kind === 'wagon' && this.x > t.x0 - BODY && this.x < t.x1 + BODY && this.y >= t.h - 18) floor = t.h;
    }
    if (this.grounded && this.y > floor) this.grounded = false;
    if (!this.grounded) {
      this.vy -= GRAVITY * (this.boost && this.vy > 0 ? HELD : 1) * STEP;
      this.y += this.vy * STEP;
      if (this.vy <= 0 && this.y <= floor) {
        this.y = floor;
        this.vy = 0;
        this.grounded = true;
        this.on('land', 0);
      }
    }
    for (let i = 0; i < things.length; i++) {
      const t = things[i];
      if (this.x < t.x0 - BODY || this.x > t.x1 + BODY || this.knocked.has(t)) continue;
      if (t.kind === 'mushroom') {
        if (this.y > t.h || this.vy > 0) continue;
        this.vy = JUMP * BOUNCE;
        this.grounded = this.boost = false;
        this.late = this.early = 0;
        this.on('bounce', i);
        continue;
      }
      const wet = t.kind === 'water';
      const hit = wet ? this.y <= 0 && this.x > t.x0 + 8 && this.x < t.x1 - 8 : t.kind === 'wagon' ? this.y < t.h - 18 && this.x < t.x0 + BODY : this.y >= t.base - 12 && this.y < t.base + t.h - 8;
      if (!hit) continue;
      if (this.diff !== 'easy') {
        this.on(wet ? 'splash' : 'bump', i);
        return false;
      }
      // Easy: it falls over (or splashes, or the horse is helped up onto the wagon) and the ride goes on
      this.knocked.add(t);
      if (t.kind === 'wagon') {
        this.y = t.h;
        this.vy = 0;
        this.grounded = true;
      }
      this.on('knock', i);
    }
    shoes.forEach((s, i) => {
      if (this.shoes & (1 << i) || Math.hypot(s.x - this.x, s.y - (this.y + 55)) > 52) return;
      this.shoes |= 1 << i;
      this.on('shoe', i);
    });
    for (const f of this.flags) {
      if (this.beat < f || this.flag >= f) continue;
      this.flag = f;
      this.on('flag', f);
    }
    if (!this.done && this.beat >= this.course.end) {
      this.done = true;
      this.on('finish', 0);
    }
    return true;
  }
}

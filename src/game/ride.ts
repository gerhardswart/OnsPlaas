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
/** Gravity and the jump, per beat. A tap flies just under 1.5 beats and about 95 high, a held jump 2.1 beats and 158 high. */
const GRAVITY = 370;
const JUMP = 265;
const HELD = 0.6;
const BOUNCE = 1.36;
/** A tap this long (in beats) before landing, or after running off an edge, still jumps. */
const EARLY = 0.3;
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
export type ThingKind = 'fence' | 'bale' | 'bales' | 'water' | 'wagon' | 'mushroom' | 'tall' | 'branch';

export interface Thing {
  kind: ThingKind;
  /** Its left and right side, in world units. */
  x0: number;
  x1: number;
  /** What it stands on (the top of a wagon, or 0), and how high it is. */
  base: number;
  h: number;
  /** The beat to jump on, and whether to hold. A mushroom has none: it works by itself. Nor has a branch: run under it. */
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
/** How high a branch hangs over the lane, and how high the horse's feet may be to pass under it. */
export const BRANCH_Y = 138;
const UNDER = 22;

/** Short names for writing a course: [what, beat to jump on, beats long (wagon, or water behind a mushroom)]. */
type Part =
  | ['fence' | 'tall' | 'bale' | 'bales' | 'river' | 'mushroom', number]
  /** Where it hangs, not a beat to jump on. */
  | ['branch', number]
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
      case 'tall':
        return thing('tall', at + 0.78, 36, 58);
      case 'branch':
        return thing('branch', at, 44, 30, false, null, BRANCH_Y);
      case 'river':
        return thing('water', at + 1.1, 1.75 * BEAT, 0, true);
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
    end: 136,
    flags: [32, 66, 100],
    things: build([
      ['fence', 6], ['bale', 8], ['fence', 10], ['fence', 11.5], ['branch', 13.7], ['bale', 14.5], ['water', 16.5], ['fence', 19], ['fence', 20.5],
      ['bales', 22.5], ['branch', 25.4], ['tall', 26], ['bale', 28],
      ['water', 35.5], ['fence', 38], ['fence', 39.5], ['bale', 41], ['wagon', 43, 3], ['up', 44.75], ['wagon', 46.5, 2.6], ['up', 48.75], ['branch', 51.2],
      ['tall', 52], ['fence', 53.5], ['mushroom', 55.5], ['water', 55.5, 1.1], ['bale', 58], ['fence', 59.5], ['river', 61.5],
      ['fence', 69], ['fence', 70.5], ['fence', 72], ['branch', 74.1], ['bales', 75], ['fence', 77.5], ['branch', 79.6], ['water', 80.5], ['tall', 83],
      ['bale', 85], ['wagon', 87, 3.4], ['up', 88.75], ['wagon', 90.5, 2.2], ['bale', 93.25], ['fence', 95.5],
      ['tall', 103], ['fence', 104.5], ['water', 106.5], ['bales', 109], ['branch', 111.9], ['fence', 112.5], ['fence', 114], ['bale', 115.5], ['mushroom', 117.5],
      ['mushroom', 120.4], ['water', 120.4, 1.1], ['tall', 123], ['fence', 124.5], ['branch', 126.6], ['river', 127.5], ['fence', 130], ['tall', 131.5],
    ]),
    shoes: [shoe(47.75, 272), shoe(96.75, 222), shoe(118.6, 232)],
  },
  {
    id: 'forest',
    name: 'Forest trail',
    bpm: 116,
    end: 152,
    flags: [36, 74, 112],
    things: build([
      ['bale', 6], ['bale', 7.5], ['bale', 9], ['branch', 11.1], ['bales', 12], ['water', 14.5], ['fence', 17], ['branch', 19.1], ['tall', 20],
      ['mushroom', 22.5], ['water', 22.5, 1.1], ['bale', 25], ['bale', 26.5], ['branch', 28.6], ['river', 29.5], ['bale', 32],
      ['water', 39], ['water', 41.5], ['tall', 44], ['fence', 45.5], ['branch', 47.6], ['fence', 48.5], ['bales', 50.5], ['wagon', 53, 3.2], ['up', 54.75],
      ['wagon', 56.5, 2.2], ['wagon', 59, 2.4], ['up', 61], ['branch', 63.6], ['bale', 64.5], ['tall', 66], ['fence', 67.5], ['water', 69.5],
      ['mushroom', 77], ['mushroom', 79.9], ['mushroom', 82.8], ['water', 82.8, 1.1], ['bale', 85.5], ['bale', 87], ['branch', 89.1], ['bale', 90], ['bale', 91.5],
      ['river', 93.5], ['fence', 96], ['branch', 98.1], ['tall', 99], ['bales', 101], ['branch', 103.9], ['water', 104.5], ['fence', 107],
      ['fence', 115], ['fence', 116.5], ['tall', 118], ['river', 120], ['branch', 122.9], ['river', 123.5], ['bale', 126], ['wagon', 128, 3.4], ['up', 129.75],
      ['wagon', 131.5, 3.2], ['up', 133.25], ['fence', 135.25], ['branch', 137.9], ['tall', 138.75], ['bale', 140.25], ['mushroom', 142.5], ['water', 142.5, 1.1], ['tall', 145],
      ['fence', 146.5], ['bale', 148],
    ]),
    shoes: [shoe(33.25, 222), shoe(57.75, 272), shoe(108.25, 222)],
  },
  {
    id: 'palace',
    name: 'Palace road',
    bpm: 124,
    end: 176,
    flags: [40, 86, 130],
    things: build([
      ['fence', 6], ['fence', 7.5], ['tall', 9], ['branch', 11.1], ['tall', 12], ['bales', 14], ['water', 16.5], ['branch', 19.4], ['river', 20],
      ['fence', 22.5], ['bale', 24], ['fence', 25.5], ['branch', 27.6], ['bale', 28.5], ['tall', 30], ['branch', 32.1], ['river', 33], ['tall', 35.5],
      ['wagon', 43, 5.2], ['up', 44.75], ['up', 46.25], ['wagon', 48.25, 2], ['wagon', 50.5, 2.2], ['fence', 53.25], ['branch', 55.9], ['river', 56.5], ['river', 59],
      ['tall', 61.5], ['fence', 63], ['fence', 64.5], ['branch', 66.6], ['mushroom', 67.5], ['mushroom', 70.4], ['water', 70.4, 1.1], ['tall', 73], ['branch', 75.1],
      ['bales', 76], ['bales', 78.5], ['fence', 81],
      ['tall', 89], ['tall', 90.5], ['fence', 92], ['branch', 94.1], ['water', 95], ['branch', 97.9], ['tall', 98.5], ['bale', 100], ['river', 102],
      ['wagon', 104.5, 3], ['up', 106.25], ['wagon', 108, 4.4], ['up', 109.75], ['up', 111.25], ['fence', 113], ['branch', 115.7], ['fence', 116.5], ['fence', 118],
      ['tall', 119.5], ['branch', 121.6], ['river', 122.5], ['tall', 125],
      ['mushroom', 133], ['mushroom', 135.9], ['mushroom', 138.8], ['water', 138.8, 1.1], ['tall', 141.5], ['fence', 143], ['branch', 145.1], ['bales', 146], ['water', 148.5],
      ['water', 151], ['branch', 153.9], ['tall', 154.5], ['tall', 156], ['river', 158], ['branch', 160.9], ['fence', 161.5], ['fence', 163], ['fence', 164.5],
      ['branch', 166.6], ['tall', 167.5], ['tall', 169], ['river', 171],
    ]),
    shoes: [shoe(36.75, 222), shoe(51.75, 272), shoe(126.25, 222)],
  },
];
export const courseOf = (id: string) => COURSES.find((c) => c.id === id);

/** Easy is slower, and a bump knocks the thing over. Tricky is faster, with fewer flags. */
export const PACE: Record<Difficulty, number> = { easy: 1, normal: 1.2, tricky: 1.4 };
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
      const hit = wet ? this.y <= 0 && this.x > t.x0 + 8 && this.x < t.x1 - 8 : t.kind === 'branch' ? this.y > UNDER : t.kind === 'wagon' ? this.y < t.h - 18 && this.x < t.x0 + BODY : this.y >= t.base - 12 && this.y < t.base + t.h - 8;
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

import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { Baked, resFor } from '../art/bake';
import { drawCat } from '../art/cats';
import { drawPan, drawPancake, drawShelf, PAN_BOX, PANCAKE_BOX, SHELF_BOX } from '../art/kitchen';
import { catDef } from '../game/cats';
import { DPR } from '../config';
import { text, u } from '../ui';
import { sfx } from '../sfx';
import type { Difficulty } from '../settings';
import type { Chef, Stage } from './chopping';
import type { StepEnd, StepGame } from './step';

/**
 * How hard flipping is. `flips` is how often the pancake turns, `air` the seconds it flies, `drift` how far from the
 * pan it can come down (1 is the edge of the screen), `grab` how much of the pan catches it, and with at most
 * `lost` pancakes for the cat the step earns its star.
 */
export const FLIP_LEVELS: Record<Difficulty, { flips: number; air: number; drift: number; grab: number; lost: number }> = {
  easy: { flips: 2, air: 1.8, drift: 0.3, grab: 1.15, lost: 2 },
  normal: { flips: 3, air: 1.5, drift: 0.55, grab: 1, lost: 1 },
  tricky: { flips: 4, air: 1.25, drift: 0.85, grab: 0.85, lost: 1 },
};

/** Half the pan, and how long the pancake cooks before it can be flipped. */
const PAN_R = 62;
const COOK = 0.8;
/** An upward swipe this fast (CSS pixels a second) is a flick. */
const FLICK = 260;

/**
 * The pancake step: flick up to flip the pancake, and move the pan under it to catch it. One that misses the pan is
 * for Mielie, who waits for exactly that; then there is simply a new one. Works in CSS pixels.
 */
export class Flipping implements StepGame {
  private flips = 0;
  private lost = 0;
  private pan: Baked;
  private cake: Baked;
  private puss: Baked;
  private shelf: Baked;
  private live: Phaser.GameObjects.Graphics;
  private word: Phaser.GameObjects.Text | null = null;
  private st!: Stage;
  private panX = 0;
  private panY = 0;
  private half = 100;
  private s = 1;
  private finger: { id: number; x: number; y: number; t: number; vy: number } | null = null;
  private keyDir = 0;
  /** Seconds the pancake has been in the pan, or null while it flies. */
  private cook: number | null = 0;
  private fly: { t: number; x0: number; x1: number; high: number; turns: number } | null = null;
  /** A pancake on its way to the cat. */
  private gone: { t: number; x: number; y: number } | null = null;
  private catAt = { x: 0, y: 0, s: 2 };
  private yum = 0;
  private t = 0;
  private hop = 0;
  private over = false;

  constructor(
    private scene: Phaser.Scene,
    private chef: Chef,
    st: Stage,
    private L: (typeof FLIP_LEVELS)[Difficulty],
    private end: StepEnd,
  ) {
    this.shelf = new Baked(scene).setDepth(5);
    this.puss = new Baked(scene).setDepth(6);
    this.live = scene.add.graphics().setDepth(9);
    this.pan = new Baked(scene).setDepth(10);
    this.cake = new Baked(scene).setDepth(11);
    this.layout(st);
  }

  get share() {
    return this.flips / this.L.flips;
  }

  layout(st: Stage) {
    const was = this.st ? (this.panX - this.st.w / 2) / this.half : 0;
    this.st = st;
    this.s = Phaser.Math.Clamp(Math.min(st.w / 390, st.h / 560), 0.72, 1.35);
    this.half = Math.min(st.w / 2 - PAN_R * this.s - 8, 250);
    this.panX = st.w / 2 + was * this.half;
    this.panY = st.ct - 30 * this.s;
    // Koekie stands back on the right, Mielie waits on a shelf on the left
    this.chef.setPosition(u(Math.min(st.w - 40, st.w / 2 + this.half + 30)), u(st.ct - 2)).setArtScale(DPR * Math.min(st.chef.s, 2.1));
    const cs = Phaser.Math.Clamp(st.h / 340, 1.5, 2.3);
    this.catAt = { x: Math.max(22 * cs, st.w / 2 - this.half - 60), y: st.top + (this.panY - st.top) * 0.55, s: cs };
    this.shelf.show('shelf', SHELF_BOX, resFor(DPR), drawShelf).setPosition(u(this.catAt.x), u(this.catAt.y)).setArtScale((DPR * cs) / 2);
    this.pan.show('pan', PAN_BOX, resFor(DPR * this.s), drawPan).setArtScale(DPR * this.s);
    this.cake.show('pancake', PANCAKE_BOX, resFor(DPR * this.s), drawPancake).setArtScale(DPR * this.s);
    this.finger = null;
    if (this.fly) this.land(true);
    this.draw();
  }

  destroy() {
    if (this.word) this.scene.tweens.killTweensOf(this.word);
    [this.pan, this.cake, this.puss, this.shelf, this.live, this.word].forEach((o) => o?.destroy());
  }

  // ---------- Playing ----------

  down(id: number, px: number, py: number) {
    if (this.finger || this.over) return;
    this.finger = { id, x: px / DPR, y: py / DPR, t: this.t, vy: 0 };
  }

  /** The pan goes sideways with the finger, and a quick swipe up flips. */
  move(id: number, px: number, py: number) {
    const f = this.finger;
    if (f?.id !== id) return;
    const x = px / DPR;
    const y = py / DPR;
    this.slide(x - f.x);
    f.x = x;
    f.vy += f.y - y;
    f.y = y;
  }

  up(id: number) {
    if (this.finger?.id === id) this.finger = null;
  }

  key() {
    this.flip();
  }

  hold(dir: number) {
    this.keyDir = dir;
  }

  private slide(dx: number) {
    this.panX = Phaser.Math.Clamp(this.panX + dx, this.st.w / 2 - this.half, this.st.w / 2 + this.half);
  }

  private flip() {
    if (this.over || this.cook == null) return;
    if (this.cook < COOK) {
      // Still too soft: it only hops
      this.hop = 1;
      return;
    }
    this.cook = null;
    const mid = this.st.w / 2;
    const away = (0.35 + Math.random() * 0.65) * this.L.drift * this.half * (Math.random() < 0.5 ? -1 : 1);
    let x1 = this.panX + away;
    // Off the edge: it goes the other way instead
    if (Math.abs(x1 - mid) > this.half) x1 = this.panX - away;
    this.fly = { t: 0, x0: this.panX, x1: Phaser.Math.Clamp(x1, mid - this.half, mid + this.half), high: (this.panY - this.st.top) * 0.82, turns: 1 + 2 * Math.round(Math.random()) };
    sfx.toss();
  }

  private land(caught: boolean) {
    const f = this.fly!;
    this.fly = null;
    if (caught) {
      this.flips++;
      this.cook = 0;
      sfx.land();
      this.hop = 0.6;
      if (this.flips >= this.L.flips) {
        this.over = true;
        const star = this.lost <= this.L.lost;
        this.end(star, star ? 'Super flipping!' : 'Pancakes are ready!');
      } else this.say(`${this.flips} of ${this.L.flips}`);
      return;
    }
    this.lost++;
    this.gone = { t: 0, x: f.x1, y: this.panY };
    sfx.boing();
  }

  update(dt: number) {
    this.t += dt;
    const fg = this.finger;
    if (fg) {
      // The speed up of the last moments
      fg.vy *= Math.exp(-dt * 11);
      if (fg.vy * 11 > FLICK * 1.6 && this.cook != null) {
        fg.vy = 0;
        this.flip();
      }
    }
    if (this.keyDir) this.slide(this.keyDir * 330 * dt);
    this.hop = Math.max(0, this.hop - dt * 4);
    this.yum = Math.max(0, this.yum - dt);
    if (this.cook != null) this.cook += dt;
    if (this.fly) {
      this.fly.t += dt / this.L.air;
      if (this.fly.t >= 1) this.land(Math.abs(this.fly.x1 - this.panX) < PAN_R * this.s * this.L.grab);
    }
    if (this.gone) {
      this.gone.t += dt / 0.55;
      if (this.gone.t >= 1) {
        this.gone = null;
        this.yum = 1.6;
        this.cook = 0;
        sfx.purr();
        this.say('Yum! Here is a new one');
      }
    }
    this.draw();
  }

  private draw() {
    const { s, panX, panY } = this;
    this.pan.setPosition(u(panX), u(panY));
    const k = DPR * s;
    const f = this.fly;
    const gone = this.gone;
    if (f) {
      const p = Math.min(1, f.t);
      this.cake.setArtScale(k).setRotation(Math.PI * f.turns * p).setPosition(u(f.x0 + (f.x1 - f.x0) * p), u(panY - 6 * s - f.high * 4 * p * (1 - p)));
    } else if (gone) {
      const p = gone.t;
      const to = { x: this.catAt.x + 6, y: this.catAt.y - 20 * this.catAt.s };
      this.cake.setArtScale(k * (1 - p * 0.7)).setRotation(p * 5).setPosition(u(gone.x + (to.x - gone.x) * p), u(gone.y + (to.y - gone.y) * p - Math.sin(p * Math.PI) * 60));
    } else this.cake.setArtScale(k).setRotation(0).setPosition(u(panX), u(panY - 6 * s - Math.sin(this.hop * Math.PI) * 14));

    // Mielie looks where the pancake goes, and reaches for it when it comes close
    const c = this.catAt;
    const close = !!f && f.t > 0.35 && f.x1 < this.st.w / 2;
    const mood = this.yum > 0 ? 4 : 3;
    this.puss.show(`flipcat:${mood}`, { x: -24, y: -42, w: 48, h: 50 }, resFor(DPR * c.s), (g) => drawCat(g, catDef('mielie')!.coat, 'sit', mood)).setPosition(u(c.x), u(c.y)).setArtScale(DPR * c.s);

    const g = this.live;
    g.clear();
    if (close || gone) {
      const coat = catDef('mielie')!.coat;
      g.lineStyle(u(5 * c.s), coat.body, 1);
      const px = c.x + 20 * c.s;
      const py = c.y - 30 * c.s;
      g.lineBetween(u(c.x + 6 * c.s), u(c.y - 14 * c.s), u(px), u(py));
      g.fillStyle(C.white, 1);
      g.fillCircle(u(px), u(py), u(3.4 * c.s));
    }
    // The hob under the pan, with little flames
    const hx = this.st.w / 2;
    const hw = this.half * 2 + PAN_R * 2 * s;
    g.fillStyle(0x5b6670, 1);
    g.fillRoundedRect(u(hx - hw / 2), u(panY + 24 * s), u(hw), u(18 * s), u(6));
    for (let i = -2; i <= 2; i++) {
      const fx = panX + i * 19 * s;
      const fh = (9 + Math.sin(this.t * 9 + i * 2) * 2) * s;
      g.fillStyle(C.fire, 1);
      g.fillTriangle(u(fx - 5 * s), u(panY + 25 * s), u(fx + 5 * s), u(panY + 25 * s), u(fx), u(panY + 25 * s - fh));
    }
    if (f) {
      // A soft shadow on the hob shows where it comes down
      g.fillStyle(C.gold, 0.35 + 0.4 * f.t);
      g.fillEllipse(u(f.x1), u(panY + 30 * s), u(84 * s), u(12 * s));
    } else if (this.cook != null && this.cook >= COOK && !this.over) {
      // Ready: an arrow up, hopping
      const ay = panY - 52 * s - Math.abs(Math.sin(this.t * 4)) * 12;
      g.fillStyle(C.white, 0.95);
      g.fillTriangle(u(panX - 17), u(ay), u(panX + 17), u(ay), u(panX), u(ay - 22));
      g.fillRoundedRect(u(panX - 6), u(ay - 2), u(12), u(20), u(4));
    }
  }

  private say(msg: string) {
    if (this.word) this.scene.tweens.killTweensOf(this.word);
    this.word?.destroy();
    const t = (this.word = text(this.scene, u(this.st.w / 2), u(this.st.top + (this.panY - this.st.top) * 0.35), msg, 24, hex(C.cream), 700).setDepth(31).setStroke('#6b3d22', u(6)));
    this.scene.tweens.add({ targets: t, alpha: 0, delay: 900, duration: 400, onComplete: () => t.setVisible(false) });
  }
}

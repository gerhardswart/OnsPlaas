import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { Baked, freeze, resFor } from '../art/bake';
import { drawCat, drawPaw } from '../art/cats';
import { DOUGH_BOX, drawDough, drawPin, PIN_BOX } from '../art/kitchen';
import { catDef } from '../game/cats';
import { DPR } from '../config';
import { text, u } from '../ui';
import { sfx } from '../sfx';
import type { Difficulty } from '../settings';
import type { Chef, Stage } from './chopping';
import type { StepEnd, StepGame } from './step';

/**
 * How hard rolling is. `rolls` is how often the pin goes all the way over the dough, `visits` how often Vlekkie walks
 * across it, and within `par` seconds the step earns its star.
 */
export const ROLL_LEVELS: Record<Difficulty, { rolls: number; visits: number; par: number }> = {
  easy: { rolls: 12, visits: 1, par: 32 },
  normal: { rolls: 18, visits: 2, par: 30 },
  tricky: { rolls: 24, visits: 3, par: 28 },
};

/** The pin goes this far up and down, on dough that is 100 from its middle to its edge. */
const REACH = 92;
/** Times the pin has to go over a paw print before it is gone. */
const PRESSES = 2;

interface Print {
  x: number;
  y: number;
  left: number;
}

/**
 * The rolling step: swipe up and down to roll the dough flat. Now and then Vlekkie strolls across it, and the
 * paw prints have to be rolled out again. Seen from above, on the whole screen.
 */
export class Rolling implements StepGame {
  private rolled = 0;
  private t = 0;
  private prints: Print[] = [];
  private visitsAt: number[] = [];
  private cat: { x: number; y: number; dir: 1 | -1; next: number } | null = null;
  private finger: { id: number; y: number } | null = null;
  /** Where the pin is, and where the space bar sends it. */
  private pinY = 0;
  private goal: number | null = null;
  private keyDir = 0;
  private table: Baked | null = null;
  private dough: Baked;
  private marks: Phaser.GameObjects.Graphics;
  private pin: Baked;
  private puss: Baked;
  private word: Phaser.GameObjects.Text | null = null;
  private mid = { x: 0, y: 0, k: 1, w: 1 };
  private turn = 0;
  private soundT = 0;
  private over = false;

  constructor(
    private scene: Phaser.Scene,
    private chef: Chef,
    st: Stage,
    private L: (typeof ROLL_LEVELS)[Difficulty],
    private end: StepEnd,
  ) {
    this.dough = new Baked(scene).setDepth(9);
    this.marks = scene.add.graphics().setDepth(10);
    this.pin = new Baked(scene).setDepth(12);
    this.puss = new Baked(scene).setDepth(13);
    for (let i = 1; i <= L.visits; i++) this.visitsAt.push((i - 0.35) / (L.visits + 0.2));
    this.layout(st);
  }

  get share() {
    return Math.min(0.97, this.rolled);
  }

  layout(st: Stage) {
    this.chef.setVisible(false);
    this.table?.destroy();
    const g = this.scene.add.graphics().setDepth(1);
    g.fillStyle(0xcf9a66, 1);
    g.fillRect(0, 0, st.w, st.h);
    g.fillStyle(C.wood, 0.55);
    for (let y = 54; y < st.h; y += 72) g.fillRect(0, y, st.w, 3);
    // Flour on the table
    const top = Math.min(st.top, 112);
    const k = Math.min((st.w - 76) / 200, (st.h - top - 26) / 224, 2.2);
    const x = st.w / 2;
    const y = top + (st.h - top) / 2;
    const wide = st.w > st.h ? Math.min(1.45, (st.w - 90) / (200 * k)) : 1;
    g.fillStyle(C.white, 0.35);
    g.fillEllipse(x, y, 232 * k * wide, 226 * k);
    for (const [a, b, r] of [[-1.1, -0.95, 9], [1.05, -1.05, 7], [1.12, 0.98, 10], [-1.02, 1.08, 6]]) g.fillCircle(x + a * 104 * k * wide, y + b * 104 * k, r);
    this.table = freeze(g, { x: 0, y: 0, w: st.w, h: st.h }, DPR).setArtScale(DPR);
    this.mid = { x, y, k, w: wide };
    this.dough.show('dough', DOUGH_BOX, resFor(DPR * k), drawDough).setPosition(u(x), u(y));
    this.pin.show('pin', PIN_BOX, resFor(DPR * k), drawPin);
    this.finger = null;
    this.draw();
  }

  destroy() {
    if (this.word) this.scene.tweens.killTweensOf(this.word);
    [this.table, this.dough, this.marks, this.pin, this.puss, this.word].forEach((o) => o?.destroy());
  }

  // ---------- Rolling ----------

  private yOf(py: number) {
    return (py / DPR - this.mid.y) / this.mid.k;
  }

  down(id: number, _px: number, py: number) {
    if (this.finger || this.over) return;
    this.goal = null;
    this.finger = { id, y: this.yOf(py) };
  }

  /** The pin moves along with the finger, wherever on the table that is. */
  move(id: number, _px: number, py: number) {
    if (this.finger?.id !== id) return;
    const y = this.yOf(py);
    this.rollTo(this.pinY + y - this.finger.y);
    this.finger.y = y;
  }

  up(id: number) {
    if (this.finger?.id === id) this.finger = null;
  }

  key() {
    this.goal = this.pinY > 0 ? -REACH : REACH;
  }

  hold(dir: number) {
    this.keyDir = dir;
  }

  private rollTo(to: number) {
    if (this.over) return;
    const from = this.pinY;
    this.pinY = Phaser.Math.Clamp(to, -REACH, REACH);
    const d = Math.abs(this.pinY - from);
    if (!d) return;
    this.turn += this.pinY - from;
    this.rolled = Math.min(1, this.rolled + d / (2 * REACH) / this.L.rolls);
    this.soundT -= d;
    if (this.soundT <= 0) {
      this.soundT = 70;
      sfx.roll();
    }
    const lo = Math.min(from, this.pinY);
    const hi = Math.max(from, this.pinY);
    const before = this.prints.length;
    for (const p of this.prints) if (p.y > lo && p.y <= hi) p.left--;
    this.prints = this.prints.filter((p) => p.left > 0);
    if (this.prints.length < before) sfx.pop();
    if (this.visitsAt.length && this.rolled >= this.visitsAt[0] && !this.cat) this.visit();
    this.check();
  }

  private check() {
    if (this.over || this.rolled < 1 || this.prints.length || this.cat) return;
    this.over = true;
    const star = this.t <= this.L.par;
    this.end(star, star ? 'Super rolling!' : 'Nice and flat!');
  }

  /** Vlekkie strolls across the dough. */
  private visit() {
    this.visitsAt.shift();
    const dir = Math.random() < 0.5 ? 1 : -1;
    this.cat = { x: -dir * 135, y: -35 + Math.random() * 80, dir, next: -62 };
    sfx.meow();
    this.say('Vlekkie!');
  }

  update(dt: number) {
    if (!this.over) this.t += dt;
    if (this.keyDir) this.rollTo(this.pinY - this.keyDir * 260 * dt);
    else if (this.goal != null) {
      const d = this.goal - this.pinY;
      this.rollTo(this.pinY + Math.sign(d) * Math.min(Math.abs(d), 420 * dt));
      if (this.pinY === this.goal) this.goal = null;
    }
    const c = this.cat;
    if (c) {
      c.x += c.dir * 92 * dt;
      // A print for every few steps
      if (c.x * c.dir >= c.next && c.next <= 62) {
        this.prints.push({ x: c.next * c.dir, y: c.y + (this.prints.length % 2 ? 7 : -7), left: PRESSES });
        c.next += 31;
        sfx.step(this.prints.length % 2 === 0);
      }
      if (c.x * c.dir > 150) {
        this.cat = null;
        this.check();
      }
    }
    this.draw();
  }

  private draw() {
    const { x, y, k, w } = this.mid;
    // Round and thick at first, wide and flat at the end
    const f = 0.56 + 0.44 * this.rolled;
    this.dough.setArtScale(DPR * k * f * w, DPR * k * f);
    const g = this.marks;
    g.clear();
    for (const p of this.prints) drawPaw(g, u(x + p.x * k * w), u(y + p.y * k), 27 * DPR * k, p.left > 1 ? 0xcfac6c : 0xe2c68d);
    const s = Math.min(k, (this.mid.x * 2 - 24) / 268);
    this.pin.setArtScale(DPR * s * Math.min(w, 1.2), DPR * k).setPosition(u(x), u(y + this.pinY * k));
    const c = this.cat;
    if (!c) {
      this.puss.hide();
      return;
    }
    const pose = Math.floor(c.x / 9) % 2 ? 'walk1' : 'walk0';
    const size = DPR * k * 1.5;
    this.puss
      .show(`roll:${pose}`, { x: -24, y: -42, w: 48, h: 50 }, resFor(size), (q) => drawCat(q, catDef('vlekkie')!.coat, pose, 3))
      .setArtScale(c.dir * size, size)
      .setPosition(u(x + c.x * k * w), u(y + c.y * k));
  }

  private say(msg: string) {
    this.word?.destroy();
    const t = (this.word = text(this.scene, u(this.mid.x), u(this.mid.y - 70 * this.mid.k), msg, 26, hex(C.cream), 700).setDepth(31).setStroke('#6b3d22', u(6)));
    this.scene.tweens.add({ targets: t, alpha: 0, delay: 900, duration: 400, onComplete: () => t.setVisible(false) });
  }
}

import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { Baked, resFor } from '../art/bake';
import { drawPaw } from '../art/cats';
import { drawSpinBowl, SPIN_BOX } from '../art/kitchen';
import { DPR } from '../config';
import { text, u } from '../ui';
import { sfx } from '../sfx';
import type { Difficulty } from '../settings';
import type { Chef, Stage } from './chopping';
import type { StepGame } from './step';

/**
 * How hard spinning is. `circles` mixes the bowl, `turns` is how often it changes direction, `sink` how fast the
 * bowl loses height (1 is all of it in a second), `grace` the seconds to switch hands, and with at most `drops`
 * falls the step earns its star.
 */
export const SPIN_LEVELS: Record<Difficulty, { circles: number; turns: number; sink: number; grace: number; drops: number }> = {
  easy: { circles: 6, turns: 1, sink: 0.2, grace: 1.7, drops: 3 },
  normal: { circles: 9, turns: 2, sink: 0.3, grace: 1.3, drops: 2 },
  tricky: { circles: 12, turns: 4, sink: 0.42, grace: 1, drops: 1 },
};

/** How much height one full circle gives. */
const LIFT = 0.5;
const FULL = Math.PI * 2;

/**
 * The stirring step: Koekie throws the bowl up and the player keeps it in the air by swiping in circles.
 * Now and then it has to turn the other way. A bowl that sinks is caught and thrown up again, and what is
 * mixed stays mixed. Works in CSS pixels.
 */
export class Spinning implements StepGame {
  /** Circles done, and how often the bowl came down. */
  mixed = 0;
  drops = 0;
  /** 1 is clockwise. */
  private dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  private height = 0;
  /** Seconds until Koekie throws it (again). */
  private wait = 0.45;
  private grace = 0;
  private turnsAt: number[] = [];
  private head = -Math.PI / 2;
  private finger: { id: number; a: number | null } | null = null;
  private keyDir = 0;
  private bowl: Baked;
  private live: Phaser.GameObjects.Graphics;
  private ring: Phaser.GameObjects.Graphics;
  private words = new Set<Phaser.GameObjects.Text>();
  private swirl = 0;
  private tilt = 0;
  private t = 0;
  private over = false;
  private mid = { x: 0, y: 0, r: 100 };
  private s = 1;

  constructor(
    private scene: Phaser.Scene,
    private chef: Chef,
    private st: Stage,
    private mix: number,
    private L: (typeof SPIN_LEVELS)[Difficulty],
    private onMixed: () => void,
  ) {
    this.ring = scene.add.graphics().setDepth(7);
    this.bowl = new Baked(scene).setDepth(9);
    this.live = scene.add.graphics().setDepth(10);
    // Spread over the mixing, never right at the start or the end
    for (let i = 1; i <= L.turns; i++) this.turnsAt.push((L.circles * (i + (Math.random() - 0.5) * 0.4)) / (L.turns + 1));
    this.layout(st);
  }

  get share() {
    return this.mixed / this.L.circles;
  }

  layout(st: Stage) {
    this.st = st;
    // Koekie stands right under the bowl
    this.chef.x = u(st.w / 2);
    const catTop = st.ct - 44 * st.chef.s;
    const r = Phaser.Math.Clamp(Math.min(st.w * 0.3, (catTop - st.top + 24) / 2), 58, 150);
    this.mid = { x: st.w / 2, y: st.top + r - 4, r };
    this.s = r / 118;
    this.bowl.show(`spin:${this.mix}`, SPIN_BOX, resFor(DPR * this.s), (g) => drawSpinBowl(g, this.mix)).setArtScale(DPR * this.s);
    this.finger = null;
  }

  destroy() {
    this.words.forEach((w) => {
      this.scene.tweens.killTweensOf(w);
      w.destroy();
    });
    this.ring.destroy();
    this.bowl.destroy();
    this.live.destroy();
  }

  // ---------- Spinning ----------

  private angleAt(px: number, py: number) {
    const dx = px / DPR - this.mid.x;
    const dy = py / DPR - this.mid.y;
    // Too close to the middle a tiny wobble looks like a whole turn
    return Math.hypot(dx, dy) < this.mid.r * 0.25 ? null : Math.atan2(dy, dx);
  }

  down(id: number, px: number, py: number) {
    if (this.over || this.finger) return;
    this.finger = { id, a: this.angleAt(px, py) };
    // A tap gives a small push too, for anyone who finds circles hard
    if (Math.hypot(px / DPR - this.mid.x, py / DPR - this.mid.y) < this.mid.r * 1.3) this.push((this.dir * FULL) / 8);
  }

  move(id: number, px: number, py: number) {
    const f = this.finger;
    if (!f || f.id !== id || this.over) return;
    const a = this.angleAt(px, py);
    if (a != null && f.a != null) this.push(Phaser.Math.Angle.Wrap(a - f.a));
    f.a = a;
  }

  up(id: number) {
    if (this.finger?.id === id) this.finger = null;
  }

  /** The keyboard's way: a push with the space bar, or hold an arrow for the side it should turn to. */
  key() {
    if (!this.over) this.push((this.dir * FULL) / 8);
  }

  hold(dir: number) {
    this.keyDir = dir;
  }

  /** The bowl is turned by this angle (clockwise is more than 0). */
  private push(a: number) {
    this.swirl += a;
    const good = a * this.dir;
    if (good <= 0) {
      // The wrong way: it wobbles down. Not while the player is still switching.
      if (!this.grace && !this.wait) this.height = Math.max(0, this.height + (good / FULL) * LIFT);
      return;
    }
    if (this.wait) return;
    this.height = Math.min(1, this.height + (good / FULL) * LIFT);
    this.mixed = Math.min(this.L.circles, this.mixed + good / FULL);
    if (this.mixed >= this.L.circles) {
      this.over = true;
      this.finger = null;
      this.onMixed();
    } else if (this.turnsAt.length && this.mixed >= this.turnsAt[0]) this.turn();
  }

  /** Time to go the other way: the ring turns gold and the bowl hops up, so there is time to switch. */
  private turn() {
    this.turnsAt.shift();
    this.dir = this.dir === 1 ? -1 : 1;
    this.grace = this.L.grace;
    this.height = Math.max(this.height, 0.9);
    sfx.otherWay();
    this.say('Other way!', C.gold, 27);
  }

  update(dt: number) {
    this.t += dt;
    if (this.keyDir && !this.over) this.push(this.keyDir * FULL * dt * 1.1);
    if (this.grace) this.grace = Math.max(0, this.grace - dt);
    if (this.wait) {
      this.wait = Math.max(0, this.wait - dt);
      if (!this.wait) {
        this.height = 0.75;
        sfx.toss();
        this.chef.pose('throw');
      }
    } else if (!this.over && !this.grace) {
      this.height -= this.L.sink * dt;
      if (this.height <= 0) {
        this.height = 0;
        this.drops++;
        this.wait = 0.7;
        sfx.land();
        this.say('Hup!', C.cream, 24);
      }
    }
    // The paw on the ring shows which way to go: it runs ahead by itself, and stays with a finger that goes the right way
    const a = this.finger?.a;
    if (a != null && !this.grace) this.head += Phaser.Math.Angle.Wrap(a - this.head) * Math.min(1, dt * 14);
    else this.head += this.dir * dt * 3.4;
    this.draw(dt);
  }

  private shown = 0;
  private draw(dt: number) {
    const { x, y, r } = this.mid;
    const s = this.s;
    // Eased, so a throw is a throw and not a jump
    this.shown += (this.height - this.shown) * Math.min(1, dt * 7);
    const low = this.st.ct - 46 * this.st.chef.s;
    const high = y + 42 * s;
    const by = low + (high - low) * Math.min(1, this.shown * 1.25) + Math.sin(this.t * 5) * 3 * this.shown;
    this.tilt += (Math.sin(this.t * 4) * (this.grace ? 0.24 : 0.12) * (0.4 + this.shown) - this.tilt) * Math.min(1, dt * 10);
    this.bowl.setPosition(u(x), u(by)).setRotation(this.tilt);

    const g = this.live;
    g.clear();
    g.setPosition(u(x), u(by)).setRotation(this.tilt).setScale(DPR * s);
    g.lineStyle(4, 0xffffff, 0.6);
    g.beginPath();
    for (let i = 0; i < 26; i++) {
      const a = this.swirl + i * 0.35 * this.dir;
      const q = (60 * i) / 26;
      if (i) g.lineTo(Math.cos(a) * q, -60 + Math.sin(a) * q * 0.2);
      else g.moveTo(0, -60);
    }
    g.strokePath();

    const k = this.ring;
    const gold = this.grace > 0;
    const color = gold ? C.gold : 0x3f9a4a;
    k.clear();
    k.lineStyle(u(15), C.cream, 0.65);
    k.strokeCircle(u(x), u(y), u(r));
    // A tail that gets thinner behind the paw
    const n = 22;
    const long = 4.2;
    for (let i = 0; i < n; i++) {
      const from = this.head - this.dir * long * (i / n);
      const to = this.head - this.dir * long * ((i + 1.25) / n);
      k.lineStyle(u(15 * (1 - i / n)), color, 1);
      k.beginPath();
      k.arc(u(x), u(y), u(r), Math.min(from, to), Math.max(from, to));
      k.strokePath();
    }
    const hx = u(x + Math.cos(this.head) * r);
    const hy = u(y + Math.sin(this.head) * r);
    k.fillStyle(color, 1);
    k.fillCircle(hx, hy, u(21));
    drawPaw(k, hx, hy, u(27), C.cream);

    // How much is mixed
    const w = Math.min(260, this.st.w - 60);
    const bx = this.st.w / 2 - w / 2;
    const barY = Math.min(this.st.h - 44, this.st.ct + (this.st.h - this.st.ct) * 0.5);
    k.fillStyle(0x000000, 0.18);
    k.fillRoundedRect(u(bx), u(barY + 4), u(w), u(32), u(16));
    k.fillStyle(C.cream, 1);
    k.fillRoundedRect(u(bx), u(barY), u(w), u(32), u(16));
    k.fillStyle(0xe9ddc4, 1);
    k.fillRoundedRect(u(bx + 7), u(barY + 7), u(w - 14), u(18), u(9));
    k.fillStyle(this.mix === 0xf3e3c3 ? C.gold : this.mix, 1);
    k.fillRoundedRect(u(bx + 7), u(barY + 7), u(Math.max(18, (w - 14) * (this.mixed / this.L.circles))), u(18), u(9));
  }

  private say(msg: string, color: number, size: number) {
    this.words.forEach((w) => w.destroy());
    this.words.clear();
    const t = text(this.scene, u(this.mid.x), u(this.mid.y - this.mid.r * 0.55), msg, size, hex(color), 700).setDepth(31).setStroke('#6b3d22', u(6));
    this.words.add(t);
    t.setScale(0.5);
    this.scene.tweens.add({ targets: t, scale: 1, duration: 180, ease: 'Back.Out' });
    this.scene.tweens.add({
      targets: t,
      alpha: 0,
      delay: 1000,
      duration: 400,
      onComplete: () => {
        this.words.delete(t);
        t.destroy();
      },
    });
  }
}

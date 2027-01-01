import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { Baked, bake, resFor } from '../art/bake';
import { BOWL_BOX, BOWL_FULL, CHEF_BOX, ChefPose, drawBowl, drawChef, drawFood, drawYarn } from '../art/kitchen';
import { DPR } from '../config';
import { text, u } from '../ui';
import { sfx } from '../sfx';
import type { CutFood } from '../game/items';
import type { Difficulty } from '../settings';

/** Where things stand in the kitchen, in CSS pixels. */
export interface Stage {
  w: number;
  h: number;
  /** Top of the counter. */
  ct: number;
  /** Food flies below this line. */
  top: number;
  chef: { x: number; s: number };
  bowl: { x: number; s: number };
}

/**
 * How hard chopping is. `cuts` fills the bowl, `up` is how many seconds food rises, `gap` the seconds between
 * throws, `most` how many fly up at once, `wool` how many balls of wool come along, and with at most `slips`
 * misses the step earns its star.
 */
export const CHOP_LEVELS: Record<Difficulty, { cuts: number; up: number; gap: number; most: number; wool: number; slips: number }> = {
  easy: { cuts: 6, up: 1.25, gap: 1.7, most: 1, wool: 0, slips: 4 },
  normal: { cuts: 9, up: 1, gap: 1.35, most: 2, wool: 1, slips: 3 },
  tricky: { cuts: 12, up: 0.8, gap: 1.05, most: 3, wool: 3, slips: 2 },
};

/** Koekie on the counter, in a few poses. */
export class Chef extends Baked {
  constructor(scene: Phaser.Scene) {
    super(scene);
    this.setDepth(8);
  }

  place(st: Stage) {
    this.scene.tweens.killTweensOf(this);
    this.setPosition(u(st.chef.x), u(st.ct - 2)).setArtScale(DPR * st.chef.s);
    return this.pose('sit');
  }

  pose(p: ChefPose) {
    this.show(`chef:${p}`, CHEF_BOX, 4, (g) => drawChef(g, p));
    return this;
  }
}

interface Flyer {
  img: Phaser.GameObjects.Image;
  wool: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  spin: number;
  /** A ball of wool that was hit bounces off and cannot be hit again. */
  hit: boolean;
}

/** One finger's (or the mouse's) swipe. */
interface Swipe {
  pts: { x: number; y: number; t: number }[];
  cuts: number;
  /** Still touching the screen. */
  down: boolean;
}

/**
 * The chopping step: Koekie throws the recipe's food in the air and the player swipes through it.
 * Food that falls down uncut is thrown again, so the bowl always gets full. Works in CSS pixels.
 */
export class Chopping {
  cuts = 0;
  slips = 0;
  private air: Flyer[] = [];
  /** Throws that are on their way, one after another. */
  private queue: { at: number; wool: boolean }[] = [];
  private nextVolley = 0.5;
  private t = 0;
  private woolAt: number[] = [];
  private swipes = new Map<number, Swipe>();
  private trail: Phaser.GameObjects.Graphics;
  private bowl: Baked;
  private count: Phaser.GameObjects.Text;
  private bits = new Set<Phaser.GameObjects.Image | Phaser.GameObjects.Text>();
  private size = 80;
  private over = false;
  private armsDown = 0;

  constructor(
    private scene: Phaser.Scene,
    private chef: Chef,
    private st: Stage,
    private food: CutFood,
    private juice: number,
    private L: (typeof CHOP_LEVELS)[Difficulty],
    /** Following someone else's chopping in a game together: nothing can be cut or missed here. */
    private watching: boolean,
    private h: { onFull: () => void },
  ) {
    this.trail = scene.add.graphics().setDepth(14);
    this.bowl = new Baked(scene).setDepth(9);
    this.count = text(scene, 0, 0, '', 20, hex(C.cream), 700).setDepth(10).setStroke('#3f6f95', u(5));
    if (!watching) for (let i = 0; i < L.wool; i++) this.woolAt.push(Math.floor(((i + 0.35 + Math.random() * 0.5) * L.cuts) / L.wool));
    this.layout(st);
  }

  /** Put everything in its place, also after the screen changed size. Food in the air is thrown again. */
  layout(st: Stage) {
    this.st = st;
    this.size = Phaser.Math.Clamp(Math.min(st.w, st.h) * 0.23, 62, 100);
    this.air.forEach((f) => {
      if (f.wool && !f.hit) this.woolAt.push(this.cuts);
      f.img.destroy();
    });
    this.air = [];
    this.swipes.clear();
    this.bowl.setPosition(u(st.bowl.x), u(st.ct - 2)).setArtScale(DPR * st.bowl.s);
    this.count.setPosition(u(st.bowl.x), u(st.ct - 2 - 28 * st.bowl.s));
    this.showBowl();
  }

  destroy() {
    this.air.forEach((f) => f.img.destroy());
    this.bits.forEach((b) => {
      this.scene.tweens.killTweensOf(b);
      b.destroy();
    });
    this.trail.destroy();
    this.bowl.destroy();
    this.count.destroy();
  }

  private showBowl() {
    const n = this.cuts ? Math.max(1, Math.round((Math.min(this.cuts, this.L.cuts) / this.L.cuts) * BOWL_FULL)) : 0;
    this.bowl.show(`bowl:${this.food}:${n}`, BOWL_BOX, resFor(DPR * this.st.bowl.s), (g) => drawBowl(g, this.food, n));
    this.count.setText(`${Math.min(this.cuts, this.L.cuts)} of ${this.L.cuts}`);
  }

  // ---------- Throwing ----------

  private plan() {
    const flying = this.air.filter((f) => !f.wool).length + this.queue.filter((q) => !q.wool).length;
    const left = this.L.cuts - this.cuts - flying;
    if (left > 0) {
      const n = Math.min(left, 1 + Math.floor(Math.random() * this.L.most));
      for (let i = 0; i < n; i++) this.queue.push({ at: this.t + i * 0.13, wool: false });
    }
    const due = this.woolAt.findIndex((c) => this.cuts >= c);
    if (due >= 0) {
      this.woolAt.splice(due, 1);
      this.queue.push({ at: this.t + 0.3, wool: true });
    }
    this.nextVolley = this.t + this.L.gap;
  }

  private toss(wool: boolean) {
    const { st, size } = this;
    const key = wool
      ? bake(this.scene, 'yarn', { x: 0, y: 0, w: 48, h: 48 }, 4, drawYarn)
      : bake(this.scene, `food:${this.food}`, { x: 0, y: 0, w: 48, h: 48 }, 4, (g) => drawFood(g, this.food));
    const x = st.chef.x + 10;
    const y = st.ct - 30 * st.chef.s;
    // Rise to somewhere in the free part of the wall, and come down anywhere along the counter
    const room = Math.max(40, y - st.top - size / 2);
    const rise = room * (0.6 + Math.random() * 0.4);
    const up = this.L.up * (0.9 + Math.random() * 0.2);
    const g = (2 * rise) / (up * up);
    const reach = Math.min(st.w - size, 760);
    const land = st.w / 2 + (Math.random() - 0.35) * reach * 1.3;
    const img = this.scene.add.image(u(x), u(y), key).setDisplaySize(u(size), u(size)).setDepth(12);
    img.setAngle(Math.random() * 60 - 30);
    this.air.push({
      img,
      wool,
      x,
      y,
      vx: (Phaser.Math.Clamp(land, size / 2, st.w - size / 2) - x) / (up * 2),
      vy: -g * up,
      g,
      spin: (Math.random() < 0.5 ? -1 : 1) * (40 + Math.random() * 80),
      hit: false,
    });
    sfx.toss();
    this.chef.pose('throw');
    this.armsDown = this.t + 0.28;
  }

  update(dt: number) {
    this.t += dt;
    if (!this.over) {
      if (this.t >= this.nextVolley) this.plan();
      while (this.queue.length && this.queue[0].at <= this.t) this.toss(this.queue.shift()!.wool);
    }
    if (this.armsDown && this.t > this.armsDown) {
      this.armsDown = 0;
      this.chef.pose('sit');
    }
    const floor = this.st.ct - 8;
    for (const f of [...this.air]) {
      f.vy += f.g * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.img.setPosition(u(f.x), u(f.y));
      f.img.angle += f.spin * dt;
      if (f.y > floor - this.size * 0.3 && f.vy > 0) this.fell(f);
    }
    this.drawTrail();
  }

  /** Landed uncut: it hops back to Koekie, who throws it again. */
  private fell(f: Flyer) {
    this.air.splice(this.air.indexOf(f), 1);
    if (!f.wool && !this.watching && !this.over) {
      this.slips++;
      sfx.land();
    }
    this.fly(f.img, this.st.chef.x, this.st.ct - 14 * this.st.chef.s, 0.3, 320);
  }

  /** Send a loose picture somewhere while it shrinks, then drop it. */
  private fly(img: Phaser.GameObjects.Image, x: number, y: number, shrink: number, ms: number, delay = 0) {
    this.bits.add(img);
    this.scene.tweens.add({
      targets: img,
      x: u(x),
      y: u(y),
      scaleX: img.scaleX * shrink,
      scaleY: img.scaleY * shrink,
      delay,
      duration: ms,
      ease: 'Sine.In',
      onComplete: () => this.drop(img),
    });
  }

  private drop(o: Phaser.GameObjects.Image | Phaser.GameObjects.Text) {
    this.bits.delete(o);
    o.destroy();
  }

  // ---------- Cutting ----------

  down(id: number, px: number, py: number) {
    if (this.watching || this.over) return;
    const p = { x: px / DPR, y: py / DPR, t: this.t };
    const s: Swipe = { pts: [p], cuts: 0, down: true };
    this.swipes.set(id, s);
    this.sweep(s, p, p); // a tap on the food cuts it too
  }

  move(id: number, px: number, py: number) {
    const s = this.swipes.get(id);
    if (!s?.down || this.over) return;
    const p = { x: px / DPR, y: py / DPR, t: this.t };
    const from = s.pts[s.pts.length - 1];
    if (this.t - from.t > 0.25) s.cuts = 0; // the finger rested: a new swipe
    s.pts.push(p);
    this.sweep(s, from, p);
  }

  up(id: number) {
    const s = this.swipes.get(id);
    if (s) s.down = false;
  }

  /** The keyboard's way to chop: cut the food that is highest up. */
  key() {
    if (this.watching || this.over) return;
    const f = this.air.filter((a) => !a.wool).sort((a, b) => a.y - b.y)[0];
    if (f) this.cut(f, 0);
  }

  /** Everything the blade passes between two points. */
  private sweep(s: Swipe, a: { x: number; y: number }, b: { x: number; y: number }) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const reach = this.size * 0.45;
    for (const f of [...this.air]) {
      if (f.hit || this.over) continue;
      // The point of this stretch of the swipe that is closest to the food
      const k = len2 ? Phaser.Math.Clamp(((f.x - a.x) * dx + (f.y - a.y) * dy) / len2, 0, 1) : 0;
      if (Math.hypot(a.x + dx * k - f.x, a.y + dy * k - f.y) > reach) continue;
      if (f.wool) {
        f.hit = true;
        f.vy = -Math.abs(f.vy) * 0.5 - 220;
        f.vx *= -1;
        f.spin *= 5;
        sfx.boing();
        this.say('Boing!', f.x, f.y, C.flowerPink);
        this.slips++;
        continue;
      }
      s.cuts++;
      if (s.cuts === 2) this.say('Two in one swipe!', f.x, f.y - 30, C.gold);
      if (s.cuts === 3) this.say('Three in one swipe!', f.x, f.y - 30, C.gold);
      this.cut(f, Math.atan2(dy, dx));
    }
  }

  private cut(f: Flyer, angle: number) {
    this.air.splice(this.air.indexOf(f), 1);
    this.cuts++;
    sfx.slice(this.cuts);
    this.halves(f, angle);
    this.showBowl();
    if (this.cuts >= this.L.cuts && !this.watching) {
      this.over = true;
      this.queue = [];
      // What is still in the air (wool) just comes down
      this.h.onFull();
    }
  }

  /** Two halves drift apart, then drop in the bowl. */
  private halves(f: Flyer, angle: number) {
    const { st, size } = this;
    const key = f.img.texture.key;
    const sideways = this.food === 'goldfish' || this.food === 'pumpkin';
    for (const i of [0, 1]) {
      const img = this.scene.add.image(f.img.x, f.img.y, key).setDisplaySize(u(size), u(size)).setDepth(12).setAngle(f.img.angle);
      const w = img.width;
      const h = img.height;
      if (sideways) img.setCrop((i * w) / 2, 0, w / 2, h);
      else img.setCrop(0, i * h * 0.55, w, i ? h * 0.45 : h * 0.55);
      this.bits.add(img);
      // Apart along the food's own length
      const a = img.rotation + (sideways ? 0 : Math.PI / 2) + (i ? 0 : Math.PI);
      this.scene.tweens.add({
        targets: img,
        x: img.x + Math.cos(a) * u(size * 0.28),
        y: img.y + Math.sin(a) * u(size * 0.28),
        angle: img.angle + (i ? 22 : -22),
        duration: 220,
        ease: 'Quad.Out',
        onComplete: () => this.fly(img, st.bowl.x + (i ? 14 : -14), st.ct - 66 * st.bowl.s, 0.4, 260),
      });
    }
    const dot = bake(this.scene, `juice:${this.juice}`, { x: -5, y: -5, w: 10, h: 10 }, 2, (g) => {
      g.fillStyle(this.juice, 1);
      g.fillCircle(0, 0, 4);
    });
    for (let i = 0; i < 6; i++) {
      const d = this.scene.add.image(f.img.x, f.img.y, dot).setScale((DPR / 2) * (0.7 + Math.random() * 0.6)).setDepth(11);
      this.bits.add(d);
      const a = angle + (i % 2 ? Math.PI / 2 : -Math.PI / 2) + (Math.random() - 0.5) * 1.6;
      const far = size * (0.5 + Math.random() * 0.5);
      this.scene.tweens.add({
        targets: d,
        x: d.x + Math.cos(a) * u(far),
        y: d.y + Math.sin(a) * u(far) + u(14),
        alpha: 0,
        duration: 420,
        ease: 'Quad.Out',
        onComplete: () => this.drop(d),
      });
    }
  }

  private say(msg: string, x: number, y: number, color: number) {
    const t = text(this.scene, 0, 0, msg, 20, hex(color), 700).setDepth(31).setStroke('#6b3d22', u(5));
    const half = t.width / 2 + u(8);
    t.setPosition(Phaser.Math.Clamp(u(x), half, u(this.st.w) - half), Math.max(u(this.st.top + 10), u(y)));
    this.bits.add(t);
    this.scene.tweens.add({ targets: t, y: t.y - u(26), alpha: 0, delay: 450, duration: 450, onComplete: () => this.drop(t) });
  }

  /** In a game together: show how far the one who is chopping got. */
  follow(n: number) {
    while (this.cuts < n) {
      const f = this.air.filter((a) => a.y < this.st.ct - this.size).sort((a, b) => a.y - b.y)[0];
      if (f) this.cut(f, 0);
      else {
        this.cuts++;
        this.showBowl();
      }
    }
    if (this.cuts > n) {
      this.cuts = n;
      this.showBowl();
    }
  }

  /** The shine behind the finger: thin where it was, thick where it is. */
  private drawTrail() {
    const g = this.trail;
    g.clear();
    for (const [id, s] of this.swipes) {
      const last = s.pts[s.pts.length - 1];
      s.pts = s.pts.filter((p) => this.t - p.t < 0.14 || p === last);
      if (s.pts.length < 2) {
        if (!s.down) this.swipes.delete(id);
        continue;
      }
      for (const [color, alpha, fat] of [[C.gold, 0.75, 7], [C.white, 1, 4]] as const) {
        const left: { x: number; y: number }[] = [];
        const right: { x: number; y: number }[] = [];
        s.pts.forEach((p, i) => {
          const q = s.pts[i + 1] ?? p;
          const o = s.pts[i - 1] ?? p;
          const len = Math.hypot(q.x - o.x, q.y - o.y) || 1;
          const r = (fat * i) / (s.pts.length - 1);
          const nx = (-(q.y - o.y) / len) * r;
          const ny = ((q.x - o.x) / len) * r;
          left.push({ x: u(p.x + nx), y: u(p.y + ny) });
          right.unshift({ x: u(p.x - nx), y: u(p.y - ny) });
        });
        g.fillStyle(color, alpha);
        g.fillPoints([...left, ...right] as Phaser.Math.Vector2[], true);
      }
    }
  }
}

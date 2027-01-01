import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { Baked, resFor } from '../art/bake';
import { drawFlame, drawOven, FLAME_BOX, OVEN, OVEN_BOX } from '../art/kitchen';
import { drawItem } from '../art/icons';
import { DPR } from '../config';
import { button, text, u } from '../ui';
import { sfx } from '../sfx';
import type { ItemId } from '../game/items';
import type { Difficulty } from '../settings';
import type { Chef, Stage } from './chopping';
import type { StepEnd, StepGame } from './step';

/**
 * How hard the oven is. `time` is the seconds until the treat is golden on a good fire, `gold` how long (as a part
 * of that time) it stays golden, and `cool` how fast the fire goes down (1 is all of it in a second).
 */
export const OVEN_LEVELS: Record<Difficulty, { time: number; gold: number; cool: number }> = {
  easy: { time: 8, gold: 0.45, cool: 0.07 },
  normal: { time: 9, gold: 0.28, cool: 0.11 },
  tricky: { time: 10, gold: 0.17, cool: 0.16 },
};

/** How much one tap on the fire helps, and the heat from which the oven is too hot and bakes twice as fast. */
const PUFF = 0.16;
const HOT = 0.85;
/** Under this heat the baking stands still. */
const COLD = 0.15;
/** Golden begins here on the strip. Past golden, this much longer and Koekie takes it out. */
const READY = 1;
const TOO_LONG = 0.5;

/**
 * The baking step: tap the fire to blow on it and keep it warm, watch the treat rise and turn golden, and take it
 * out in time. A fire that goes down only makes it wait, and a treat that stays in too long is crispy but fine.
 */
export class OvenWatch implements StepGame {
  /** 0 is raw, 1 is golden, more is brown. */
  private baked = 0;
  private heat = 0.6;
  private oven: Baked;
  private food: Baked;
  private raw: Baked;
  private flames: Baked[] = [];
  private live: Phaser.GameObjects.Graphics;
  private out!: Phaser.GameObjects.Container;
  private words = new Set<Phaser.GameObjects.Text>();
  private s = 1;
  private x = 0;
  private y = 0;
  private strip = { x: 0, y: 0, h: 100 };
  private t = 0;
  private puff = 0;
  private early = 0;
  private rang = false;
  private over = false;

  constructor(
    private scene: Phaser.Scene,
    private chef: Chef,
    st: Stage,
    private treat: ItemId,
    private L: (typeof OVEN_LEVELS)[Difficulty],
    private end: StepEnd,
  ) {
    this.oven = new Baked(scene).setDepth(7);
    this.food = new Baked(scene).setDepth(9);
    this.raw = new Baked(scene).setDepth(10);
    for (let i = 0; i < 5; i++) this.flames.push(new Baked(scene).setDepth(9));
    this.live = scene.add.graphics().setDepth(11);
    this.layout(st);
  }

  get share() {
    return Math.min(1, this.baked / READY);
  }

  layout(st: Stage) {
    const side = st.h < 480;
    const bottom = side ? st.h - 8 : Math.min(st.ct + 60, st.h - 100);
    const room = bottom - st.top;
    // On a tall screen Koekie sits on the warm oven, on a phone on its side next to it
    const cat = side ? 0 : Math.min(st.chef.s, 2.5);
    this.s = Phaser.Math.Clamp(Math.min((room - 47 * cat) / OVEN.h, (st.w - 104) / OVEN.w), 0.6, 1.4);
    const half = (OVEN.w * this.s) / 2;
    this.x = st.w / 2 - (side ? 10 : 30);
    this.y = bottom - OVEN.h * this.s;
    if (cat) this.chef.setPosition(u(this.x), u(this.y + 3)).setArtScale(DPR * cat);
    else this.chef.x = u(Math.max(40, Math.min(st.chef.x, this.x - half - 15 * st.chef.s)));

    const k = DPR * this.s;
    this.oven.show('oven', OVEN_BOX, resFor(k), drawOven).setPosition(u(this.x), u(this.y)).setArtScale(k);
    for (const f of [this.food, this.raw]) f.show(`tray:${this.treat}`, { x: -24, y: -38, w: 48, h: 48 }, resFor(k * 2.4), (g) => {
      g.translateCanvas(-24, -38);
      drawItem(g, this.treat);
    });
    this.raw.setTint(0xfbe9c4).setTintMode(Phaser.TintModes.FILL);
    this.flames.forEach((f) => f.show('flame', FLAME_BOX, resFor(k * 1.6), drawFlame));
    this.strip = { x: this.x + half + 24, y: this.y + 6, h: Math.min(190, OVEN.h * this.s - 12) };

    this.out?.destroy();
    const bx = side ? Math.min(st.w - 84, this.strip.x + 110) : st.w / 2;
    this.out = button(this.scene, u(bx), u(side ? st.ct - 30 : st.h - 48), 'Take out', () => this.takeOut(), { w: side ? 140 : 200, size: 22, fill: 0x3f9a4a }).setDepth(30);
    this.draw();
  }

  destroy() {
    this.words.forEach((w) => {
      this.scene.tweens.killTweensOf(w);
      w.destroy();
    });
    [this.oven, this.food, this.raw, ...this.flames, this.live, this.out].forEach((o) => o.destroy());
  }

  // ---------- Playing ----------

  down(_id: number, px: number, py: number) {
    const x = (px / DPR - this.x) / this.s;
    const y = (py / DPR - this.y) / this.s;
    // A generous area: the fire and everything close to it
    if (Math.abs(x) < 112 && y > OVEN.fire.top - 14 && y < OVEN.h + 22) this.blow();
  }

  move() {}
  up() {}

  /** The space bar blows; an arrow up takes the treat out. */
  key() {
    this.blow();
  }

  hold(dir: number) {
    if (dir) this.takeOut();
  }

  private blow() {
    if (this.over) return;
    const hot = this.heat >= HOT;
    this.heat = Math.min(1, this.heat + PUFF);
    this.puff = 1;
    sfx.blow();
    if (!hot && this.heat >= HOT) this.say('Hot!', C.fireLight);
  }

  private get limit() {
    return READY + this.L.gold;
  }

  private takeOut() {
    if (this.over) return;
    if (this.baked < READY) {
      // Too early: a look inside, and the door closes again
      if (this.t - this.early < 0.5) return;
      this.early = this.t;
      sfx.nope();
      this.say('Not golden yet!', C.cream);
      return;
    }
    this.finish(this.baked <= this.limit);
  }

  private finish(star: boolean) {
    this.over = true;
    this.out.setVisible(false);
    this.end(star, star ? 'Golden brown!' : 'A little crispy, still tasty!');
  }

  update(dt: number) {
    this.t += dt;
    this.puff = Math.max(0, this.puff - dt * 3);
    if (!this.over) {
      const was = this.heat;
      this.heat = Math.max(0, this.heat - this.L.cool * dt);
      if (was >= COLD && this.heat < COLD) this.say('Blow on the fire!', C.cream);
      const speed = this.heat < COLD ? 0 : this.heat >= HOT ? 2 : 0.55 + this.heat * 0.65;
      this.baked += (speed * dt) / this.L.time;
      if (!this.rang && this.baked >= READY) {
        this.rang = true;
        sfx.ding();
        this.say('Golden!', C.gold);
        this.scene.tweens.add({ targets: this.out, scale: 1.08, duration: 260, yoyo: true, repeat: -1 });
      }
      if (this.baked >= this.limit + TOO_LONG) this.finish(false);
    }
    this.draw();
  }

  private draw() {
    const { x, y, s } = this;
    const k = DPR * s;
    // The treat rises, goes from pale to its own colour, and then to brown
    const b = this.baked;
    const rise = 0.72 + 0.28 * Math.min(1, b);
    const size = 2.5;
    for (const f of [this.food, this.raw]) f.setPosition(u(x), u(y + (OVEN.shelf + 2) * s)).setArtScale(k * size, k * size * rise);
    this.raw.setAlpha(Math.max(0, 0.75 * (1 - b)));
    const brown = Phaser.Math.Clamp((b - this.limit) / TOO_LONG, 0, 1);
    const c = Phaser.Display.Color.Interpolate.RGBWithRGB(255, 255, 255, 125, 85, 60, 100, brown * 100);
    this.food.setTint(Phaser.Display.Color.GetColor(c.r, c.g, c.b));
    this.flames.forEach((f, i) => {
      const mid = 1 - Math.abs(i - 2) * 0.16;
      const big = (0.25 + this.heat * 1.35 + this.puff * 0.25) * mid * (1 + Math.sin(this.t * (7 + i) + i * 2) * 0.08);
      f.setPosition(u(x + (i - 2) * 31 * s), u(y + 228 * s)).setArtScale(k * Math.min(1.25, 0.5 + big * 0.55), k * big);
    });

    const g = this.live;
    g.clear();
    // A glow behind the glass, and puffs of air when somebody blows
    g.fillStyle(this.heat >= HOT ? C.fire : C.fireLight, 0.08 + this.heat * 0.16);
    g.fillRoundedRect(u(x - 82 * s), u(y + 37 * s), 164 * k, 108 * k, 10 * k);
    if (this.puff > 0) {
      g.lineStyle(u(4), C.white, this.puff);
      for (const i of [-1, 0, 1]) {
        const px = x + (88 - 34 * (1 - this.puff)) * s;
        g.lineBetween(u(px), u(y + (205 + i * 15) * s), u(px + (i ? 16 : 26) * s), u(y + (205 + i * 15) * s));
      }
    }
    // The strip: pale at the bottom, golden, brown at the top
    const S = this.strip;
    const all = this.limit + TOO_LONG;
    const at = (v: number) => S.y + S.h - 7 - (S.h - 14) * Math.min(1, v / all);
    g.fillStyle(0x000000, 0.18);
    g.fillRoundedRect(u(S.x - 17), u(S.y + 4), u(34), u(S.h), u(17));
    g.fillStyle(C.cream, 1);
    g.fillRoundedRect(u(S.x - 17), u(S.y), u(34), u(S.h), u(17));
    g.fillStyle(0x9a5a2a, 1);
    g.fillRoundedRect(u(S.x - 11), u(at(all)), u(22), u(at(0) - at(all)), u(11));
    g.fillStyle(0xf0dcae, 1);
    g.fillRoundedRect(u(S.x - 11), u(at(READY)), u(22), u(at(0) - at(READY)), { tl: 0, tr: 0, bl: u(11), br: u(11) });
    g.fillStyle(C.gold, 1);
    g.fillRect(u(S.x - 11), u(at(this.limit)), u(22), u(at(READY) - at(this.limit)));
    const py = at(b);
    g.fillStyle(C.ink, 1);
    g.fillTriangle(u(S.x + 8), u(py), u(S.x + 25), u(py - 9), u(S.x + 25), u(py + 9));
    g.fillRect(u(S.x - 11), u(py - 1.5), u(20), u(3));
  }

  private say(msg: string, color: number) {
    this.words.forEach((w) => w.destroy());
    this.words.clear();
    const t = text(this.scene, u(this.x), u(this.y + 60 * this.s), msg, 25, hex(color), 700).setDepth(31).setStroke('#6b3d22', u(6));
    this.words.add(t);
    this.scene.tweens.add({
      targets: t,
      alpha: 0,
      y: t.y - u(16),
      delay: 900,
      duration: 400,
      onComplete: () => {
        this.words.delete(t);
        t.destroy();
      },
    });
  }
}

import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { Baked, freeze, resFor } from '../art/bake';
import { drawKitchen, drawOven, OVEN, OVEN_BOX } from '../art/kitchen';
import { DPR } from '../config';
import { button, text, u } from '../ui';
import { drawItem, itemIcon } from '../art/icons';
import { CookStep, ItemId, itemName, Recipe, RECIPES } from '../game/items';
import { STEPS } from '../world/kitchen';
import { cooking, LiveCook } from '../game/cooking';
import { store } from '../game/store';
import { Difficulty } from '../settings';
import { sfx } from '../sfx';
import { topBar, rewardCard, leave, restartOnResize, Together, togetherResult } from './mini';
import { LiveState } from '../net/live';
import { Chef, CHOP_LEVELS, Chopping, Stage } from './chopping';
import { SPIN_LEVELS, Spinning } from './spinning';
import type { FarmScene } from './FarmScene';

/** Baking: how wide the gold part of the dial is, and how fast the needle swings. */
const LEVELS: Record<Difficulty, { zone: number; speed: number }> = {
  easy: { zone: 0.3, speed: 0.5 },
  normal: { zone: 0.2, speed: 0.75 },
  tricky: { zone: 0.13, speed: 1.05 },
};

/** Why the close-up opens: wait for the family to bake together, do the next step, or show what the family baked. */
export type KitchenData = { join: true } | { host: number } | { step: true } | { result: true };

/**
 * Kitchen Rush, up close. The farmer walks around the kitchen map (FarmScene) and opens this at a table or the
 * oven for one step of the recipe: chopping.ts, spinning.ts, or the oven's dial here. What is being baked
 * lives in game/cooking.ts. Every treat comes out fine; a star for each step bakes a second one for free.
 */
export class KitchenScene extends Phaser.Scene {
  private opened: KitchenData = { step: true };
  private phase: 'wait' | 'cook' | 'pause' | 'result' = 'wait';
  private recipe: Recipe = RECIPES[0];
  private at = 0;
  private stepT = 0;
  private needle = 0;
  private needleDir = 1;
  private zoneAt = 0.6;
  private layer: Phaser.GameObjects.GameObject[] = [];
  private art!: Phaser.GameObjects.Graphics;
  private status!: Phaser.GameObjects.Text;
  private room: Baked | null = null;
  private chef!: Chef;
  private stage!: Stage;
  private chop: Chopping | null = null;
  private spin: Spinning | null = null;
  private oven: Baked | null = null;
  private ovenScale = 1;
  /** Baking together: the session this step belongs to. */
  private live: string | null = null;
  /** The ingredients the host took for a baking together that has not started yet. */
  private paid: Recipe | null = null;
  private sendT = 0;
  private lastSent = -1;

  constructor() {
    super('Kitchen');
  }

  init(data?: Partial<Record<string, unknown>>) {
    this.opened = (data && Object.keys(data).length ? data : { step: true }) as KitchenData;
  }

  private get L() {
    return LEVELS[cooking.difficulty];
  }

  private get step(): CookStep {
    return this.recipe.steps[this.at];
  }

  create() {
    this.phase = 'wait';
    this.layer = [];
    this.room = null;
    this.chop = null;
    this.spin = null;
    this.oven = null;
    this.live = null;
    this.paid = null;
    this.lastSent = -1;
    this.art = this.add.graphics().setDepth(9);
    this.status = text(this, 0, 0, '', 21, hex(C.cream), 700).setDepth(30);
    this.status.setStroke(hex(0x6b3d22), u(5));
    this.chef = new Chef(this);
    this.furnish();
    topBar(this, () => this.done());

    const onResize = () => this.resized();
    this.scale.on('resize', onResize);
    const onLive = () => this.checkLive();
    store.on('live', onLive);
    this.events.once('shutdown', () => {
      this.scale.off('resize', onResize);
      store.off('live', onLive);
      this.refund();
      // The family has seen what it baked: close the session (the host) or step out of it
      if ('result' in this.opened || this.phase === 'result') if (store.live?.phase === 'done' && store.live.game === 'kitchen') void store.liveLeave();
    });

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.phase !== 'cook') return;
      this.chop?.down(p.id, p.x, p.y);
      this.spin?.down(p.id, p.x, p.y);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.phase !== 'cook' || !p.isDown) return;
      this.chop?.move(p.id, p.x, p.y);
      this.spin?.move(p.id, p.x, p.y);
    });
    const onUp = (p: Phaser.Input.Pointer) => {
      this.chop?.up(p.id);
      this.spin?.up(p.id);
    };
    this.input.on('pointerup', onUp);
    this.input.on('pointerupoutside', onUp);
    const kb = this.input.keyboard;
    kb?.on('keydown-ESC', () => this.done());
    kb?.on('keydown-SPACE', (e: KeyboardEvent) => {
      if (this.phase !== 'cook' || e.repeat) return;
      if (this.chop) this.chop.key();
      else if (this.spin) this.spin.key();
      else this.stopOven();
    });
    kb?.on('keydown-RIGHT', () => this.spin?.hold(1));
    kb?.on('keydown-LEFT', () => this.spin?.hold(-1));
    kb?.on('keyup-RIGHT', () => this.spin?.hold(0));
    kb?.on('keyup-LEFT', () => this.spin?.hold(0));

    if ('result' in this.opened) {
      const l = store.live;
      if (l) this.showTogetherResult(l);
      else leave(this);
    } else if ('join' in this.opened || 'host' in this.opened) this.openLobby();
    else this.beginStep();
  }

  /** Draw the room for this screen and decide where everything stands. */
  private furnish() {
    const w = this.scale.width / DPR;
    const h = this.scale.height / DPR;
    const ct = h - Phaser.Math.Clamp(h * 0.26, 62, 220);
    // On a phone on its side the words sit next to the Done button, so there is more room to play
    const flat = h < 480 && w >= 620;
    const s = Phaser.Math.Clamp(Math.min(h / 250, w / 130), 1.7, 3.4);
    const off = Math.min(w * 0.255, 230);
    this.stage = { w, h, ct, top: flat ? 66 : 112, chef: { x: w / 2 - off, s }, bowl: { x: w / 2 + off, s: s / 3 } };
    // Between the Done button and the step list, or under them
    this.status.setPosition(u(flat ? (122 + w - 62 - 86 * this.recipe.steps.length) / 2 : w / 2), u(flat ? 37 : 92));
    this.room?.destroy();
    const g = this.add.graphics();
    drawKitchen(g, w, h, ct, flat ? 62 : 116);
    this.room = freeze(g, { x: 0, y: 0, w, h }, DPR).setArtScale(DPR).setDepth(-1);
    this.chef.place(this.stage).setVisible(true);
  }

  /** The screen turned or changed size: everything moves along, nothing is lost. */
  private resized() {
    if (this.phase === 'wait' || this.phase === 'result') return;
    this.furnish();
    this.setUp();
  }

  /** Back to the kitchen. A step that is not finished can be started again there. */
  private done() {
    leave(this);
  }

  private clear() {
    this.layer.forEach((o) => o.destroy());
    this.layer = [];
    this.art.clear();
    this.status.setText('');
  }

  /** Put away what belongs to the step. */
  private tidy() {
    this.clear();
    this.chop?.destroy();
    this.chop = null;
    this.spin?.destroy();
    this.spin = null;
    this.oven?.destroy();
    this.oven = null;
  }

  // ---------- Baking together: waiting for the family ----------

  private openLobby() {
    const o = this.opened;
    const r = 'host' in o ? o.host : 0;
    const together = new Together(this, 'kitchen', 'Kitchen Rush', {
      onStart: () => {
        this.paid = null;
        // From here on it happens in the kitchen: everyone walks there and takes turns
        together.letGo();
        leave(this);
        (this.scene.get('Farm') as FarmScene).toKitchen();
      },
      onGone: () => {
        this.refund();
        this.time.delayedCall(1800, () => leave(this));
      },
    });
    together.startExtra = () => {
      this.paid = null; // the treat is on its way now
      return { cook: cooking.firstTurn(r) };
    };
    restartOnResize(this, () => this.phase === 'wait' && !together.active);
    if ('host' in o) {
      if (!store.takeIngredients(RECIPES[r])) return leave(this);
      this.paid = RECIPES[r];
      void together.host();
    } else void together.join();
  }

  /** Put back the ingredients of a baking together that never started. */
  private refund() {
    if (!this.paid) return;
    store.addItems(this.paid.need);
    this.paid = null;
  }

  /** The session ended, or the turn went to someone else, while this player was busy. */
  private checkLive() {
    if (!this.live || this.phase !== 'cook') return;
    const b = cooking.now();
    if (b?.live?.id !== this.live || !b.mine || b.at !== this.at) leave(this);
  }

  // ---------- One step ----------

  private beginStep() {
    const b = cooking.now();
    if (!b?.mine) return leave(this);
    this.recipe = b.recipe;
    this.at = b.at;
    this.live = b.live?.id ?? null;
    this.stepT = 0;
    this.needle = 0;
    this.needleDir = 1;
    this.zoneAt = b.live?.cook?.zone ?? 0.35 + Math.random() * 0.45;
    this.phase = 'cook';
    this.furnish();
    this.setUp();
  }

  /** Put out what this step needs. Progress stays as it is. */
  private setUp() {
    const st = this.stage;
    this.clear();
    this.oven?.destroy();
    this.oven = null;
    if (this.stepT < 4) {
      // A word or two to begin with, then it gets out of the way
      this.status.setText(STEPS[this.step].help).setAlpha(1);
      this.tweens.killTweensOf(this.status);
      this.tweens.add({ targets: this.status, alpha: 0, delay: 3500, duration: 500 });
    }
    this.drawChips();
    this.chef.place(st);
    const diff = cooking.difficulty;
    const r = this.recipe;
    if (this.step === 'chop') {
      const L = CHOP_LEVELS[diff];
      if (this.chop) return this.chop.layout(st);
      this.chop = new Chopping(this, this.chef, st, r.cut ?? 'carrot', r.chop, L, () => {
        const star = this.chop!.slips <= L.slips;
        this.stepDone(star, star ? 'Super chopping!' : 'All chopped!');
      });
      return;
    }
    if (this.step === 'stir') {
      // Koekie stands right under the bowl
      this.chef.x = u(st.w / 2);
      const L = SPIN_LEVELS[diff];
      if (this.spin) return this.spin.layout(st);
      this.spin = new Spinning(this, this.chef, st, r.mix, L, () => {
        const star = this.spin!.drops <= L.drops;
        this.stepDone(star, star ? 'Super spinning!' : 'All mixed!');
      });
      return;
    }
    // The oven stands in the counter, with Stop under it (or beside it on a phone on its side)
    const side = st.h < 480;
    const bottom = side ? st.h - 8 : Math.min(st.ct + 75, st.h - 96);
    const s = Phaser.Math.Clamp((bottom - st.top - (side ? 0 : 10)) / OVEN.h, 0.5, 1.25);
    const x = st.w < 500 ? st.w - (OVEN.w * s) / 2 - 24 : st.w / 2;
    this.ovenScale = DPR * s;
    this.oven = new Baked(this, u(x), u(bottom - OVEN.h * s)).setDepth(8);
    this.oven.show(`oven:${this.recipe.treat}`, OVEN_BOX, resFor(this.ovenScale), (g) => drawOven(g, (o) => this.drawTray(o, this.recipe.treat))).setArtScale(this.ovenScale);
    this.chef.x = Math.min(this.chef.x, u(Math.max(36, x - (OVEN.w * s) / 2 - 15 * st.chef.s)));
    const bx = side ? Math.min(st.w - 78, x + (OVEN.w * s) / 2 + 100) : st.w / 2;
    const b = button(this, u(bx), u(side ? st.ct - 40 : st.h - 50), 'Stop', () => this.stopOven(), { w: side ? 140 : 190, size: 24, fill: 0x3f9a4a });
    b.setDepth(30);
    this.layer.push(b);
  }

  /** Two of the treats on the oven's tray. */
  private drawTray(g: Phaser.GameObjects.Graphics, treat: ItemId) {
    for (const x of [-70, 4]) {
      g.save();
      g.translateCanvas(x, 205);
      g.scaleCanvas(1.4, 1.4);
      drawItem(g, treat);
      g.restore();
    }
  }

  /** The steps of this recipe, at the top right: a star for each one done well. */
  private drawChips() {
    const r = this.recipe;
    const n = r.steps.length;
    const won = cooking.won();
    const sw = this.stage.w;
    const each = Math.min(86, (sw - 134 - 12 - 50) / n);
    const w = 50 + each * n;
    const x0 = sw - 12 - w;
    const g = this.add.graphics().setDepth(20);
    g.fillStyle(0x000000, 0.18);
    g.fillRoundedRect(u(x0), u(16), u(w), u(50), u(25));
    g.fillStyle(C.cream, 1);
    g.fillRoundedRect(u(x0), u(12), u(w), u(50), u(25));
    this.layer.push(g, itemIcon(this, r.treat, u(x0 + 27), u(37), u(34)).setDepth(21));
    r.steps.forEach((s, i) => {
      const x = x0 + 46 + i * each;
      const now = i === this.at;
      const done = i < this.at;
      g.fillStyle(now ? C.gold : done ? 0x3f9a4a : 0xe9ddc4, 1);
      g.fillRoundedRect(u(x + 2), u(20), u(each - 4), u(34), u(17));
      this.layer.push(text(this, u(x + each / 2), u(37), (won[i] && done ? '★ ' : '') + STEPS[s].name, each < 70 ? 14 : 16, hex(done ? C.cream : C.ink), 700).setDepth(21));
    });
  }

  /** Bake: stop the needle. */
  private stopOven() {
    if (this.phase !== 'cook' || this.step !== 'bake') return;
    const inZone = Math.abs(this.needle - this.zoneAt) < this.L.zone / 2;
    this.stepDone(inZone, inZone ? 'Golden brown!' : 'A little crispy, still tasty!');
  }

  private pop(msg: string, star: boolean) {
    const y = u(Math.max(this.stage.top + 30, this.stage.ct * 0.45));
    const t = text(this, this.scale.width / 2, y, (star ? '★ ' : '') + msg, 24, hex(star ? C.gold : C.cream), 700).setDepth(35);
    t.setStroke(hex(0x6b3d22), u(5)).setWordWrapWidth(this.scale.width - u(30), true);
    this.tweens.add({ targets: t, y: t.y - u(30), alpha: 0, delay: 700, duration: 500, onComplete: () => t.destroy() });
  }

  private stepDone(star: boolean, msg: string) {
    this.phase = 'pause';
    sfx[star ? 'wish' : 'harvest']();
    this.pop(msg, star);
    this.chef.pose('happy');
    // The bowl moves on right away, so closing the game now does not lose the step
    if (this.live) {
      const passed = cooking.passOn(star).then((cook) => this.afterTurn(cook));
      this.time.delayedCall(1100, () => void passed.then((show) => this.scene.isActive() && show()));
      return;
    }
    const won = [...cooking.won(), star];
    const last = cooking.stepDone(star);
    const out = last ? cooking.finish(won.every(Boolean)) : null;
    if (out) store.addItem(out.recipe.treat, out.n);
    this.time.delayedCall(1100, () => {
      if (!out) return leave(this);
      this.tidy();
      this.phase = 'result';
      this.chef.place(this.stage).pose('happy');
      const stars = won.filter(Boolean).length;
      rewardCard(this, out.n > 1 ? 'Perfect! A second one for free' : `${out.recipe.name}: ready!`, { [out.recipe.treat]: out.n }, {
        line: `${'★'.repeat(stars)}${'☆'.repeat(won.length - stars)}`,
        again: () => leave(this),
        againLabel: 'Back to the kitchen',
        noAdd: true,
      });
    });
  }

  // ---------- Baking together: after a turn ----------

  /** Returns what to show next: the kitchen again, or what the family baked. */
  private async afterTurn(cook: LiveCook | null) {
    if (cook && cook.step >= this.recipe.steps.length) return this.finishTogether(cook);
    return () => leave(this);
  }

  /** The last cook takes the treat out of the oven for everyone. */
  private async finishTogether(cook: LiveCook) {
    const r = this.recipe;
    const n = cook.stars >= r.steps.length ? 2 : 1;
    const reward = { [r.treat]: n } as Partial<Record<ItemId, number>>;
    const l = store.live;
    const first = await store.liveClaimReward();
    if (first) {
      store.addItem(r.treat, n);
      store.event(`and the family baked ${n} ${itemName(r.treat, n)} together`);
      store.liveEnd(cook.by ?? {}, { reward });
    }
    return () => (l ? this.showTogetherResult(l, reward, cook) : leave(this));
  }

  private showTogetherResult(l: LiveState, reward?: Partial<Record<ItemId, number>>, cook?: LiveCook) {
    cooking.seen = l.id;
    this.tidy();
    this.phase = 'result';
    this.chef.place(this.stage).pose('happy');
    const c = cook ?? l.cook;
    const r = RECIPES[c?.r ?? 0] ?? RECIPES[0];
    const stars = Math.min(c?.stars ?? 0, r.steps.length);
    const perfect = stars >= r.steps.length;
    togetherResult(
      this,
      l,
      perfect ? `Perfect! ${stars} stars` : `${r.name}: ready!`,
      (c?.by ?? l.result ?? {}) as Record<string, number>,
      'steps',
      reward ?? l.reward ?? { [r.treat]: perfect ? 2 : 1 },
      false,
    );
  }

  update(_time: number, dtMs: number) {
    const dt = Math.min(dtMs / 1000, 0.05);
    if (this.phase !== 'cook' && this.phase !== 'pause') return;
    this.chop?.update(dt);
    this.spin?.update(dt);
    if (this.phase === 'cook') {
      this.stepT += dt;
      if (this.step === 'bake') {
        this.needle += this.needleDir * this.L.speed * dt;
        if (this.needle >= 1) (this.needle = 1), (this.needleDir = -1);
        if (this.needle <= 0) (this.needle = 0), (this.needleDir = 1);
      }
      this.sendProgress(dtMs);
    }
    if (this.oven) this.drawDial(this.oven);
  }

  /** Baking together: the others in the kitchen see how far this step is. */
  private sendProgress(dtMs: number) {
    if (!this.live || this.phase !== 'cook') return;
    this.sendT -= dtMs;
    if (this.sendT > 0) return;
    this.sendT = 250;
    const f = this.chop ? this.chop.cuts / CHOP_LEVELS[cooking.difficulty].cuts : this.spin ? this.spin.mixed / SPIN_LEVELS[cooking.difficulty].circles : 0.5;
    // Never 0: the others see that someone is busy
    const v = Math.max(0.01, Math.min(1, Math.round(f * 100) / 100));
    if (v === this.lastSent) return;
    this.lastSent = v;
    void store.liveSet('cook/prog', v);
  }

  /** The needle and the gold part on the oven's dial, and the fire. */
  private drawDial(oven: Baked) {
    const g = this.art;
    g.clear();
    const s = this.ovenScale;
    const cx = oven.x;
    const cy = oven.y + OVEN.dial * s;
    const rr = OVEN.r * s;
    const A0 = Math.PI * 1.08;
    const A1 = Math.PI * 1.92;
    const ang = (f: number) => A0 + (A1 - A0) * f;
    const arc = (color: number, from: number, to: number) => {
      g.lineStyle(18 * s, color, 1);
      g.beginPath();
      g.arc(cx, cy, rr, ang(from), ang(to));
      g.strokePath();
    };
    arc(0xe2d2ae, 0, 1);
    arc(C.gold, Math.max(0, this.zoneAt - this.L.zone / 2), Math.min(1, this.zoneAt + this.L.zone / 2));
    const na = ang(this.needle);
    g.lineStyle(6 * s, C.ink, 1);
    g.lineBetween(cx, cy, cx + Math.cos(na) * rr * 1.03, cy + Math.sin(na) * rr * 1.03);
    g.fillStyle(C.ink, 1);
    g.fillCircle(cx, cy, 9 * s);
    // The fire flickers
    g.fillStyle(C.fireLight, 0.4 + 0.15 * Math.sin(this.stepT * 6));
    g.fillEllipse(cx, cy + 156 * s, 140 * s, 24 * s);
  }
}

import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { freeze } from '../art/bake';
import { button, text, u } from '../ui';
import { itemIcon } from '../art/icons';
import { CookStep, ItemId, itemName, Recipe, RECIPES } from '../game/items';
import { store } from '../game/store';
import { settings, Difficulty } from '../settings';
import { sfx, unlockAudio } from '../sfx';
import { topBar, rewardCard, leave, restartOnResize, card, canPlayTogether, Together, togetherResult } from './mini';
import { LiveState, playerOrder } from '../net/live';

type Cook = NonNullable<LiveState['cook']>;

const LEVELS: Record<Difficulty, { chops: number; turns: number; zone: number; speed: number; par: number }> = {
  easy: { chops: 6, turns: 2, zone: 0.3, speed: 0.5, par: 7 },
  normal: { chops: 9, turns: 3, zone: 0.2, speed: 0.75, par: 5.5 },
  tricky: { chops: 12, turns: 4, zone: 0.13, speed: 1.05, par: 4.5 },
};

const STEP_NAME: Record<CookStep, string> = { chop: 'Chop!', stir: 'Stir!', bake: 'Bake!' };
const STEP_HELP: Record<CookStep, string> = {
  chop: 'Tap the board to chop',
  stir: 'Draw circles in the pot (or tap it)',
  bake: 'Tap Stop when the needle is in the gold part',
};

/**
 * Kitchen Rush: pick a recipe, then chop, stir and bake in order.
 * Ingredients come out of the family storehouse. Every treat comes out fine;
 * doing every step well (a star each) cooks a second one for free.
 */
export class KitchenScene extends Phaser.Scene {
  private phase: 'menu' | 'cook' | 'result' = 'menu';
  private recipe: Recipe | null = null;
  private stepIdx = 0;
  private stars = 0;
  private stepT = 0;
  private progress = 0;
  private lastAngle: number | null = null;
  private needle = 0;
  private needleDir = 1;
  private zoneAt = 0.6;
  private layer: Phaser.GameObjects.GameObject[] = [];
  private art!: Phaser.GameObjects.Graphics;
  private status!: Phaser.GameObjects.Text;
  private center = { x: 0, y: 0, r: 0 };
  /** True from taking the ingredients until the treat is in the storehouse. */
  private cooking = false;
  private joining = false;
  private together: Together | null = null;
  /** Picking a recipe to cook together. */
  private togetherMenu = false;
  /** The ingredients the host took for a game together that has not started yet. */
  private paid: Recipe | null = null;
  private pickedR = 0;
  private live: LiveState | null = null;
  /** Together: is the current step this player's turn? */
  private mine = false;
  private turnKey = '';
  private sendT = 0;
  private lastSent = '';
  private ended = false;

  constructor() {
    super('Kitchen');
  }

  init(data?: { join?: boolean }) {
    this.joining = !!data?.join;
  }

  private get L() {
    return LEVELS[this.live?.diff ?? settings.difficulty];
  }

  create() {
    this.phase = 'menu';
    this.cooking = false;
    this.togetherMenu = false;
    this.paid = null;
    this.live = null;
    this.mine = false;
    this.turnKey = '';
    this.ended = false;
    this.layer = [];
    const W = this.scale.width;
    const H = this.scale.height;
    const g = this.add.graphics();
    // Kitchen wall with tiles, and a wooden counter
    g.fillStyle(C.wall, 1);
    g.fillRect(0, 0, W, H);
    g.fillStyle(C.wallShade, 1);
    for (let y = 0; y < H * 0.62; y += u(36)) for (let x = (y / u(36)) % 2 ? u(18) : 0; x < W; x += u(36)) g.fillRect(x, y, u(34), u(34));
    g.fillStyle(C.woodDark, 1);
    g.fillRect(0, H * 0.62, W, H);
    g.fillStyle(C.wood, 1);
    g.fillRect(0, H * 0.62, W, u(18));
    g.fillStyle(C.window, 1);
    g.fillRoundedRect(W * 0.5 - u(60), u(160), u(120), u(80), u(10));
    g.lineStyle(u(5), C.cream, 1);
    g.strokeRoundedRect(W * 0.5 - u(60), u(160), u(120), u(80), u(10));
    g.lineBetween(W * 0.5, u(160), W * 0.5, u(240));
    freeze(g, { x: 0, y: 0, w: W, h: H });

    this.art = this.add.graphics().setDepth(5);
    this.status = text(this, W / 2, u(96), '', 20, hex(C.cream), 700).setDepth(30);
    this.status.setStroke(hex(0x6b3d22), u(5));
    this.center = { x: W / 2, y: Math.min(H * 0.6, H - u(170)), r: Math.min(W * 0.32, H * 0.22, u(150)) };

    topBar(this, () => this.done(), () => this.phase === 'menu' && !this.together?.active);
    restartOnResize(this, () => this.phase === 'menu' && !this.together?.active);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', () => (this.lastAngle = null));
    this.input.keyboard?.on('keydown-ESC', () => this.done());
    this.input.keyboard?.on('keydown-SPACE', () => this.onAction());

    this.together = new Together(this, 'kitchen', 'Kitchen Rush', {
      onStart: (l) => this.startTogether(l),
      onLive: (l) => this.onLive(l),
      onGone: () => {
        this.refund();
        if (this.phase === 'menu' || !this.live) this.showMenu();
      },
    });
    this.together.startExtra = () => {
      this.paid = null; // the treat is on its way now
      const l = store.live;
      return { cook: { r: this.pickedR, step: 0, stars: 0, order: l ? playerOrder(l) : [], prog: 0, needle: 0, zone: 0.35 + Math.random() * 0.45 } };
    };
    this.events.once('shutdown', () => this.refund());
    if (this.joining) void this.together.join();
    else this.showMenu();
  }

  private done() {
    if (this.live) return leave(this); // the family keeps cooking
    if (this.cooking) return this.finishCooking();
    leave(this);
  }

  /** Put back the ingredients of a game together that never started. */
  private refund() {
    if (!this.paid) return;
    store.addItems(this.paid.need);
    this.paid = null;
  }

  private clear() {
    this.layer.forEach((o) => o.destroy());
    this.layer = [];
  }

  // ---------- Picking a recipe ----------

  private showMenu() {
    this.phase = 'menu';
    this.clear();
    this.art.clear();
    this.status.setText('');
    const W = this.scale.width;
    const H = this.scale.height;
    const h = Math.min(H - u(100), u(520));
    const tog0 = canPlayTogether();
    // Six treats: on a short, wide screen (a phone on its side) they sit in two columns
    const cols = (h - u(70) - (tog0 ? u(62) : 0)) / RECIPES.length < u(50) && W >= u(620) ? 2 : 1;
    const w = Math.min(W - u(24), u(cols === 2 ? 860 : 520));
    const cy = u(80) + h / 2;
    this.layer.push(card(this, W / 2, cy, w, h));
    const top = cy - h / 2;
    const tog = canPlayTogether();
    if (!tog) this.togetherMenu = false;
    this.layer.push(text(this, W / 2, top + u(30), this.togetherMenu ? 'What shall we bake together?' : 'Which cat treat shall we bake?', 22, hex(C.ink), 700).setDepth(41));
    const rowH = (h - u(70) - (tog ? u(62) : 0)) / Math.ceil(RECIPES.length / cols);
    const colW = w / cols;
    if (tog) {
      const tb = button(this, W / 2, top + h - u(40), this.togetherMenu ? 'Bake alone' : 'Bake together', () => {
        unlockAudio();
        this.togetherMenu = !this.togetherMenu;
        this.showMenu();
      }, { w: 220, size: 18, fill: this.togetherMenu ? C.cream : 0x3f9a4a, color: this.togetherMenu ? hex(C.ink) : hex(C.cream) });
      tb.setDepth(42);
      this.layer.push(tb);
    }
    RECIPES.forEach((r, i) => {
      const y = top + u(60) + Math.floor(i / cols) * rowH;
      const left = W / 2 - w / 2 + (i % cols) * colW;
      const ok = store.canCook(r);
      const bg = this.add.graphics().setDepth(41);
      bg.fillStyle(ok ? 0xe9f5d8 : 0xf1e8d4, 1);
      bg.fillRoundedRect(left + u(12), y + u(4), colW - u(24), rowH - u(8), u(14));
      this.layer.push(bg);
      const x0 = left + u(14);
      const iconS = Math.min(u(54), rowH * 0.7);
      this.layer.push(itemIcon(this, r.treat, x0 + u(8) + iconS / 2, y + rowH / 2, iconS).setDepth(42));
      const tx = x0 + u(16) + iconS;
      this.layer.push(text(this, tx, y + rowH * 0.32, r.name, rowH < u(56) ? 14 : 16, hex(C.ink), 700).setOrigin(0, 0.5).setDepth(42));
      let ix = tx;
      for (const [id, n] of Object.entries(r.need) as [ItemId, number][]) {
        const enough = store.s.store[id] >= n;
        this.layer.push(itemIcon(this, id, ix + u(12), y + rowH * 0.68, Math.min(u(26), rowH * 0.4)).setDepth(42));
        this.layer.push(text(this, ix + u(26), y + rowH * 0.68, `${Math.min(store.s.store[id], n)}/${n}`, 13, enough ? '#2e7d32' : '#8a5a3a', 700).setOrigin(0, 0.5).setDepth(42));
        ix += u(58);
      }
      const b = button(this, left + colW - u(66), y + rowH / 2, ok ? (this.togetherMenu ? 'Together' : 'Bake') : 'Need more', () => {
        unlockAudio();
        if (!ok) {
          sfx.nope();
          const missing = (Object.entries(r.need) as [ItemId, number][]).find(([id, n]) => store.s.store[id] < n);
          if (missing) this.flash(`Need ${missing[1] - store.s.store[missing[0]]} more ${itemName(missing[0], 2)}`);
          return;
        }
        if (this.togetherMenu) this.hostTogether(r, i);
        else this.startCooking(r);
      }, { w: 100, size: ok ? 17 : 12, fill: ok ? 0x3f9a4a : 0xcfc4ad, color: ok ? hex(C.cream) : hex(0x6b5a45) });
      b.setDepth(42);
      this.layer.push(b);
    });
  }

  private flash(msg: string) {
    const t = text(this, this.scale.width / 2, this.scale.height - u(40), msg, 16, hex(C.cream), 700).setDepth(60);
    t.setStroke(hex(0x6b3d22), u(5));
    this.tweens.add({ targets: t, alpha: 0, delay: 1500, duration: 500, onComplete: () => t.destroy() });
  }

  // ---------- Cooking together ----------

  /** Take the ingredients and open a game together. Everyone takes turns doing a step. */
  private hostTogether(r: Recipe, i: number) {
    if (!store.takeIngredients(r)) return;
    this.paid = r;
    this.pickedR = i;
    this.clear();
    this.togetherMenu = false;
    void this.together!.host();
  }

  private startTogether(l: LiveState) {
    unlockAudio();
    this.paid = null;
    this.live = l;
    const cook = l.cook;
    this.recipe = RECIPES[cook?.r ?? 0] ?? RECIPES[0];
    this.cooking = true;
    this.phase = 'cook';
    this.stars = 0;
    this.turnKey = '';
    this.syncTurn(l);
  }

  /** Whose turn a step is: everyone in turn, skipping anyone who left. */
  private whoFor(l: LiveState, cook: Cook) {
    const ids = (cook.order ?? []).filter((id) => l.players[id]);
    if (!ids.length) return l.host;
    return ids[cook.step % ids.length];
  }

  private onLive(l: LiveState) {
    this.live = l;
    if (this.ended) return; // this player is putting the treat away and shows the result
    if (l.phase === 'done') return this.showTogetherResult(l);
    if (this.cooking) this.syncTurn(l);
  }

  private syncTurn(l: LiveState) {
    const cook = l.cook;
    if (!cook || !this.recipe || this.ended) return;
    if (cook.step >= this.recipe.steps.length) return; // the last cook is finishing up
    const who = this.whoFor(l, cook);
    const key = `${cook.step}|${who}`;
    this.zoneAt = cook.zone ?? 0.6;
    if (key === this.turnKey) return;
    const advanced = this.turnKey !== '' && cook.step > this.stepIdx;
    if (advanced && !this.mine && cook.stars > this.stars) this.pop('★ Well done!', true);
    this.turnKey = key;
    this.stepIdx = cook.step;
    this.stars = cook.stars;
    this.mine = who === store.remote?.uid;
    this.phase = 'cook';
    this.beginStep();
    if (!this.mine) {
      const name = l.players[who]?.name ?? 'Someone';
      const verb: Record<CookStep, string> = { chop: 'chopping', stir: 'stirring', bake: 'baking' };
      this.clear();
      this.status.setText(`${this.recipe.name} · step ${cook.step + 1} of ${this.recipe.steps.length}: ${name} is ${verb[this.step]}`);
      const order = (cook.order ?? []).filter((id) => l.players[id]);
      const next = order.length > 1 && order[(cook.step + 1) % order.length] === store.remote?.uid && cook.step + 1 < this.recipe.steps.length;
      this.layer.push(text(this, this.scale.width / 2, u(130), next ? 'You are next! Get ready.' : 'Cheer them on!', 15, hex(0x5b4a36), 700).setDepth(30));
    } else sfx.wish();
  }

  /** The current cook passes the pot on to the next player. */
  private async passOn(star: boolean) {
    const uid = store.remote?.uid ?? '';
    const step = this.stepIdx;
    const total = this.recipe!.steps.length;
    let after: Cook | null = null;
    await store.liveTx<Cook>('cook', (cur) => {
      if (!cur || cur.step !== step) return undefined;
      after = {
        ...cur,
        step: step + 1,
        stars: cur.stars + (star ? 1 : 0),
        prog: 0,
        needle: 0,
        zone: 0.35 + Math.random() * 0.45,
        by: { ...(cur.by ?? {}), [uid]: (cur.by?.[uid] ?? 0) + 1 },
      };
      return after;
    });
    const done = after as Cook | null;
    if (done && done.step >= total) void this.finishTogether(done);
  }

  private async finishTogether(cook: Cook) {
    const r = this.recipe!;
    this.ended = true;
    const perfect = cook.stars >= r.steps.length;
    const n = perfect ? 2 : 1;
    const reward = { [r.treat]: n } as Partial<Record<ItemId, number>>;
    const first = await store.liveClaimReward();
    if (first) {
      store.event(`and the family baked ${n} ${itemName(r.treat, n)} together`);
      store.liveEnd(cook.by ?? {}, { reward });
    }
    this.showTogetherResult(store.live ?? this.live!, reward, first, cook);
  }

  private showTogetherResult(l: LiveState, reward?: Partial<Record<ItemId, number>>, add = false, cook?: Cook) {
    if (this.phase === 'result' && !this.cooking) return;
    if (!this.scene.isActive()) return;
    this.ended = true;
    this.cooking = false;
    this.phase = 'result';
    this.mine = false;
    this.clear();
    this.art.clear();
    this.status.setText('');
    const r = this.recipe ?? RECIPES[l.cook?.r ?? 0];
    const c = cook ?? l.cook;
    const stars = Math.min(c?.stars ?? 0, r.steps.length);
    const perfect = stars >= r.steps.length;
    this.layer = togetherResult(
      this,
      l,
      perfect ? `Perfect! ${stars} stars` : `${r.name} is ready!`,
      (c?.by ?? l.result ?? {}) as Record<string, number>,
      'steps',
      reward ?? l.reward ?? { [r.treat]: perfect ? 2 : 1 },
      add,
    );
  }

  private pop(msg: string, star: boolean) {
    const W = this.scale.width;
    const t = text(this, W / 2, this.center.y - this.center.r - u(30), msg, 20, hex(star ? C.gold : C.cream), 700).setDepth(35);
    t.setStroke(hex(0x6b3d22), u(5));
    this.tweens.add({ targets: t, y: t.y - u(30), alpha: 0, delay: 500, duration: 600, onComplete: () => t.destroy() });
  }

  // ---------- Cooking ----------

  private startCooking(r: Recipe) {
    if (!store.takeIngredients(r)) return;
    this.clear();
    this.recipe = r;
    this.cooking = true;
    this.phase = 'cook';
    this.stepIdx = 0;
    this.stars = 0;
    this.beginStep();
  }

  private get step(): CookStep {
    return this.recipe!.steps[this.stepIdx];
  }

  private beginStep() {
    this.stepT = 0;
    this.progress = 0;
    this.lastAngle = null;
    this.needle = 0;
    this.needleDir = 1;
    this.zoneAt = 0.35 + Math.random() * 0.45;
    this.clear();
    const n = this.recipe!.steps.length;
    this.status.setText(`${this.recipe!.name} · step ${this.stepIdx + 1} of ${n}: ${STEP_NAME[this.step]}`);
    this.status.setWordWrapWidth(this.scale.width - u(30), true);
    const help = text(this, this.scale.width / 2, u(130), STEP_HELP[this.step], 15, hex(0x5b4a36), 700).setDepth(30);
    this.layer.push(help);
    if (this.step === 'bake') {
      const b = button(this, this.scale.width / 2, this.center.y + this.center.r + u(60), 'Stop', () => this.onAction(), { w: 180, size: 22, fill: C.roof });
      b.setDepth(30);
      this.layer.push(b);
    }
  }

  private onDown(p: Phaser.Input.Pointer) {
    if (this.phase !== 'cook' || (this.live && !this.mine)) return;
    const { x, y, r } = this.center;
    const near = Math.hypot(p.x - x, p.y - y) < r * 1.4;
    if (this.step === 'chop' && near) this.chop();
    if (this.step === 'stir' && near) {
      // A tap counts for a little stirring too, for anyone who finds circles hard
      this.progress += 1 / 8;
      this.lastAngle = Math.atan2(p.y - y, p.x - x);
      this.checkStir();
    }
  }

  private onMove(p: Phaser.Input.Pointer) {
    if (this.phase !== 'cook' || this.step !== 'stir' || !p.isDown || (this.live && !this.mine)) return;
    const a = Math.atan2(p.y - this.center.y, p.x - this.center.x);
    if (this.lastAngle != null) {
      let d = a - this.lastAngle;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      this.progress += Math.abs(d) / (Math.PI * 2);
    }
    this.lastAngle = a;
    this.checkStir();
  }

  private onAction() {
    if (this.phase !== 'cook' || (this.live && !this.mine)) return;
    if (this.step === 'chop') return this.chop();
    if (this.step === 'stir') {
      this.progress += 1 / 8;
      return this.checkStir();
    }
    // Bake: stop the needle
    const inZone = Math.abs(this.needle - this.zoneAt) < this.L.zone / 2;
    this.stepDone(inZone, inZone ? 'Golden brown!' : 'A little crispy, still tasty!');
  }

  private chop() {
    this.progress += 1;
    sfx.chop();
    this.cameras.main.shake(60, 0.002);
    if (this.progress >= this.L.chops) this.stepDone(this.stepT <= this.L.par, this.stepT <= this.L.par ? 'Quick chopping!' : 'All chopped!');
  }

  private checkStir() {
    if (this.progress >= this.L.turns) this.stepDone(this.stepT <= this.L.par * 1.3, this.stepT <= this.L.par * 1.3 ? 'Nicely stirred!' : 'All stirred!');
  }

  private stepDone(star: boolean, msg: string) {
    sfx[star ? 'wish' : 'harvest']();
    this.pop((star ? '★ ' : '') + msg, star);
    if (this.live) {
      // Together: pass the pot to the next cook
      this.phase = 'result';
      this.time.delayedCall(700, () => void this.passOn(star));
      return;
    }
    if (star) this.stars++;
    this.phase = 'result'; // pause input briefly
    this.time.delayedCall(800, () => {
      if (!this.cooking) return;
      this.phase = 'cook';
      this.stepIdx++;
      if (this.stepIdx >= this.recipe!.steps.length) this.finishCooking();
      else this.beginStep();
    });
  }

  /** The treat is ready. Leaving halfway still gives the treat: nothing is wasted. */
  private finishCooking() {
    const r = this.recipe!;
    if (!this.cooking) return;
    this.cooking = false;
    this.phase = 'result';
    this.clear();
    this.art.clear();
    this.status.setText('');
    const perfect = this.stars === r.steps.length;
    const n = perfect ? 2 : 1;
    store.event(`baked ${n} ${itemName(r.treat, n)}`);
    this.layer = rewardCard(this, perfect ? 'Perfect! A second one for free' : `${r.name} is ready!`, { [r.treat]: n }, {
      line: `${'★'.repeat(this.stars)}${'☆'.repeat(r.steps.length - this.stars)}`,
      again: () => this.showMenu(),
      againLabel: 'Cook more',
    });
  }

  update(_time: number, dtMs: number) {
    const dt = Math.min(dtMs / 1000, 0.05);
    if (this.phase !== 'cook' && this.phase !== 'result') return;
    if (!this.cooking) return;
    const watching = !!this.live && !this.mine;
    if (watching) {
      // Show what the current cook is doing
      const cook = this.live!.cook;
      if (cook) {
        this.progress = cook.prog ?? 0;
        this.needle = cook.needle ?? 0;
      }
      this.stepT += dt;
    } else if (this.phase === 'cook') {
      this.stepT += dt;
      if (this.live) {
        this.sendT -= dtMs;
        if (this.sendT <= 0) {
          this.sendT = 120;
          const v = `${Math.round(this.progress * 100)}|${Math.round(this.needle * 100)}`;
          if (v !== this.lastSent) {
            this.lastSent = v;
            void store.liveSet('cook/prog', Math.round(this.progress * 100) / 100);
            if (this.step === 'bake') void store.liveSet('cook/needle', Math.round(this.needle * 100) / 100);
          }
        }
      }
      if (this.step === 'bake') {
        this.needle += this.needleDir * this.L.speed * dt;
        if (this.needle >= 1) (this.needle = 1), (this.needleDir = -1);
        if (this.needle <= 0) (this.needle = 0), (this.needleDir = 1);
      }
    }
    if (this.recipe && this.stepIdx < this.recipe.steps.length) this.drawStep();
  }

  private drawStep() {
    const g = this.art;
    const { x, y, r } = this.center;
    g.clear();
    const step = this.step;
    if (step === 'chop') {
      // Board with the vegetable getting cut into slices
      g.fillStyle(0x000000, 0.15);
      g.fillRoundedRect(x - r * 1.2, y - r * 0.55 + u(6), r * 2.4, r * 1.1, u(16));
      g.fillStyle(0xd9a56a, 1);
      g.fillRoundedRect(x - r * 1.2, y - r * 0.55, r * 2.4, r * 1.1, u(16));
      g.fillStyle(0xc48f55, 1);
      g.fillCircle(x + r * 1.05, y - r * 0.38, u(7));
      const veg = this.recipe!.chop;
      const cuts = Math.min(this.progress, this.L.chops);
      const total = this.L.chops;
      const len = r * 1.6;
      for (let i = 0; i <= total; i++) {
        const seg = len / (total + 1);
        const sx = x - len / 2 + i * seg + (i < cuts ? -u(4) * (cuts - i) * 0.15 : 0);
        g.fillStyle(veg, 1);
        g.fillRoundedRect(sx, y - r * 0.18, seg - (i < cuts ? u(3) : 0), r * 0.36, u(6));
      }
      g.fillStyle(C.leaf, 1);
      g.fillTriangle(x + len / 2, y, x + len / 2 + u(26), y - u(16), x + len / 2 + u(24), y + u(14));
    } else if (step === 'stir') {
      g.fillStyle(0x000000, 0.15);
      g.fillEllipse(x, y + r * 0.85, r * 2.3, r * 0.5);
      g.fillStyle(0x5b6670, 1);
      g.fillRoundedRect(x - r, y - r * 0.2, r * 2, r * 1.05, u(26));
      g.fillStyle(0x76828c, 1);
      g.fillEllipse(x, y - r * 0.2, r * 2.1, r * 0.75);
      const soup = this.recipe!.mix;
      g.fillStyle(soup, 1);
      g.fillEllipse(x, y - r * 0.18, r * 1.85, r * 0.6);
      // A swirl that turns as you stir, and a spoon
      const a = this.progress * Math.PI * 2;
      g.lineStyle(u(4), 0xffffff, 0.55);
      g.beginPath();
      for (let i = 0; i < 24; i++) {
        const t = a + i * 0.35;
        const rr = (r * 0.75 * i) / 24;
        const px = x + Math.cos(t) * rr;
        const py = y - r * 0.18 + Math.sin(t) * rr * 0.32;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.strokePath();
      const sx = x + Math.cos(a) * r * 0.5;
      const sy = y - r * 0.18 + Math.sin(a) * r * 0.16;
      g.lineStyle(u(8), C.wood, 1);
      g.lineBetween(sx, sy, sx + r * 0.3, sy - r * 0.9);
      // Progress ring
      const f = Math.min(1, this.progress / this.L.turns);
      g.lineStyle(u(8), 0xe2d6bd, 1);
      g.beginPath();
      g.arc(x, y - r * 1.05, u(22), 0, Math.PI * 2);
      g.strokePath();
      g.lineStyle(u(8), 0x3f9a4a, 1);
      g.beginPath();
      g.arc(x, y - r * 1.05, u(22), -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2);
      g.strokePath();
    } else {
      // Oven with a dial: the needle swings, the gold part is "just right"
      g.fillStyle(0x000000, 0.15);
      g.fillRoundedRect(x - r * 1.1, y - r * 0.9 + u(6), r * 2.2, r * 1.8, u(20));
      g.fillStyle(0x8d5a3b, 1);
      g.fillRoundedRect(x - r * 1.1, y - r * 0.9, r * 2.2, r * 1.8, u(20));
      g.fillStyle(0x3d2a20, 1);
      g.fillRoundedRect(x - r * 0.8, y - r * 0.05, r * 1.6, r * 0.75, u(14));
      g.fillStyle(0xf08a24, 0.6 + 0.3 * Math.sin(this.stepT * 6));
      g.fillRoundedRect(x - r * 0.7, y + r * 0.45, r * 1.4, r * 0.15, u(6));
      const cx = x, cy = y - r * 0.2, rr = r * 0.6;
      const A0 = Math.PI * 1.1, A1 = Math.PI * 1.9;
      const ang = (f: number) => A0 + (A1 - A0) * f;
      g.lineStyle(u(14), 0xf1e4c8, 1);
      g.beginPath();
      g.arc(cx, cy, rr, A0, A1);
      g.strokePath();
      g.lineStyle(u(14), C.gold, 1);
      g.beginPath();
      g.arc(cx, cy, rr, ang(this.zoneAt - this.L.zone / 2), ang(this.zoneAt + this.L.zone / 2));
      g.strokePath();
      const na = ang(this.needle);
      g.lineStyle(u(5), C.ink, 1);
      g.lineBetween(cx, cy, cx + Math.cos(na) * rr * 1.05, cy + Math.sin(na) * rr * 1.05);
      g.fillStyle(C.ink, 1);
      g.fillCircle(cx, cy, u(8));
    }
  }
}

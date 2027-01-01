import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { Baked, freeze, resFor } from '../art/bake';
import { drawKitchen, drawOven, drawPot, OVEN, OVEN_BOX, POT_BOX } from '../art/kitchen';
import { DPR } from '../config';
import { button, text, u } from '../ui';
import { drawItem, itemIcon } from '../art/icons';
import { CookStep, ItemId, itemName, Recipe, RECIPES } from '../game/items';
import { store } from '../game/store';
import { settings, Difficulty } from '../settings';
import { sfx, unlockAudio } from '../sfx';
import { topBar, rewardCard, leave, restartOnResize, card, canPlayTogether, Together, togetherResult } from './mini';
import { LiveState, playerOrder } from '../net/live';
import { Chef, CHOP_LEVELS, Chopping, Stage } from './chopping';

type Cook = NonNullable<LiveState['cook']>;

const LEVELS: Record<Difficulty, { turns: number; zone: number; speed: number; par: number }> = {
  easy: { turns: 2, zone: 0.3, speed: 0.5, par: 7 },
  normal: { turns: 3, zone: 0.2, speed: 0.75, par: 5.5 },
  tricky: { turns: 4, zone: 0.13, speed: 1.05, par: 4.5 },
};

const STEP_NAME: Record<CookStep, string> = { chop: 'Chop', stir: 'Stir', bake: 'Bake' };
const STEP_HELP: Record<CookStep, string> = {
  chop: 'Swipe to chop!',
  stir: 'Stir in circles!',
  bake: 'Stop on the gold part!',
};

/**
 * Kitchen Rush: pick a recipe in the farmhouse kitchen, then chop, stir and bake in order.
 * Koekie helps: for chopping it throws the food in the air (chopping.ts).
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
  private room: Baked | null = null;
  private chef!: Chef;
  private stage!: Stage;
  private chop: Chopping | null = null;
  /** The pot or the oven, and the star on the step that is busy. */
  private tool: Baked | null = null;
  private chips: Phaser.GameObjects.GameObject[] = [];
  private toolScale = 1;
  /** Which steps earned their star. */
  private won: boolean[] = [];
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
    this.room = null;
    this.chop = null;
    this.tool = null;
    this.chips = [];
    this.art = this.add.graphics().setDepth(9);
    this.status = text(this, 0, 0, '', 21, hex(C.cream), 700).setDepth(30);
    this.status.setStroke(hex(0x6b3d22), u(5));
    this.chef = new Chef(this);
    this.furnish();

    topBar(this, () => this.done());
    restartOnResize(this, () => this.phase === 'menu' && !this.together?.active);

    const onResize = () => this.resized();
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    const onUp = (p: Phaser.Input.Pointer) => {
      this.lastAngle = null;
      this.chop?.up(p.id);
    };
    this.input.on('pointerup', onUp);
    this.input.on('pointerupoutside', onUp);
    this.input.keyboard?.on('keydown-ESC', () => this.done());
    this.input.keyboard?.on('keydown-SPACE', (e: KeyboardEvent) => this.onAction(e.repeat));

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
    this.status.setPosition(u(w / 2), u(flat ? 37 : 92));
    this.room?.destroy();
    const g = this.add.graphics();
    drawKitchen(g, w, h, ct, flat ? 62 : 116);
    this.room = freeze(g, { x: 0, y: 0, w, h }, DPR).setArtScale(DPR).setDepth(-1);
    this.chef.place(this.stage).setVisible(true);
    const r = Math.min(w * 0.28, h * 0.2, 130);
    this.center = { x: u(w / 2 + (w < 500 ? w * 0.12 : 0)), y: u(ct - 4 - r * 0.85), r: u(r) };
  }

  /** The screen turned or changed size while cooking: everything moves along, nothing is lost. */
  private resized() {
    if (this.phase === 'menu' || !this.cooking || !this.recipe) return;
    this.furnish();
    if (this.stepIdx < this.recipe.steps.length) this.setUp();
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

  /** Put away the bowl, the pot or the oven, and the step list. */
  private tidy() {
    this.clear();
    this.art.clear();
    this.chop?.destroy();
    this.chop = null;
    this.tool?.destroy();
    this.tool = null;
    this.chips.forEach((o) => o.destroy());
    this.chips = [];
    this.status.setText('');
    this.chef.pose('sit');
  }

  // ---------- Picking a recipe ----------

  private showMenu() {
    this.phase = 'menu';
    this.tidy();
    const { w: sw, h: sh, ct, chef } = this.stage;
    const tog = canPlayTogether();
    if (!tog) this.togetherMenu = false;
    const cols = sw >= 620 ? 3 : 2;
    const rows = Math.ceil(RECIPES.length / cols);
    const w = Math.min(sw - 24, cols === 3 ? 660 : 420);
    const rest = 48 + 8 + (tog ? 60 : 0);
    const top = 74;
    // Leave Koekie in view when there is room; on a small screen the card needs the space
    const above = ct - 47 * chef.s - 8 - top;
    const keep = above - rest >= rows * 84;
    const rowH = Phaser.Math.Clamp(((keep ? above : sh - top - 10) - rest) / rows, 66, 112);
    const h = rest + rows * rowH;
    this.chef.setVisible(keep);
    this.layer.push(card(this, u(sw / 2), u(top + h / 2), u(w), u(h)));
    this.layer.push(text(this, u(sw / 2), u(top + 26), this.togetherMenu ? 'What shall we bake together?' : 'Which cat treat shall we bake?', w < 350 ? 18 : 20, hex(C.ink), 700).setDepth(41));
    if (tog) {
      const tb = button(this, u(sw / 2), u(top + h - 34), this.togetherMenu ? 'Bake alone' : 'Bake together', () => {
        unlockAudio();
        this.togetherMenu = !this.togetherMenu;
        this.showMenu();
      }, { w: 220, size: 18, fill: this.togetherMenu ? C.cream : 0x3f9a4a, color: this.togetherMenu ? hex(C.ink) : hex(C.cream) });
      tb.setDepth(42);
      this.layer.push(tb);
    }
    const colW = (w - 16) / cols;
    RECIPES.forEach((r, i) => {
      const x = sw / 2 - w / 2 + 8 + (i % cols) * colW;
      const y = top + 48 + Math.floor(i / cols) * rowH;
      this.layer.push(...this.recipeTile(r, i, x + 3, y + 3, colW - 6, rowH - 6));
    });
  }

  /** One recipe to tap: the treat, its name and what it needs. In CSS pixels. */
  private recipeTile(r: Recipe, i: number, x: number, y: number, w: number, h: number) {
    const ok = store.canCook(r);
    const objs: Phaser.GameObjects.GameObject[] = [];
    const bg = this.add.graphics().setDepth(41);
    const paint = (pressed: boolean) => {
      bg.clear();
      bg.fillStyle(ok ? (pressed ? 0xcfe8b4 : 0xe9f5d8) : 0xf1e8d4, 1);
      bg.fillRoundedRect(u(x), u(y), u(w), u(h), u(14));
    };
    paint(false);
    objs.push(bg);
    const icon = Math.min(50, h * 0.55);
    objs.push(itemIcon(this, r.treat, u(x + 8 + icon / 2), u(y + h * 0.36), u(icon)).setDepth(42));
    const nameW = w - icon - 20;
    const name = text(this, u(x + 12 + icon + nameW / 2), u(y + h * 0.34), r.name, h < 76 ? 13 : 15, hex(C.ink), 700).setDepth(42);
    name.setWordWrapWidth(u(nameW), true);
    objs.push(name);
    const needs = Object.entries(r.need) as [ItemId, number][];
    const slot = Math.min(56, (w - 8) / needs.length);
    needs.forEach(([id, n], j) => {
      const nx = x + w / 2 + (j - (needs.length - 1) / 2) * slot;
      const have = store.s.store[id];
      objs.push(itemIcon(this, id, u(nx - 13), u(y + h * 0.81), u(Math.min(24, h * 0.3))).setDepth(42));
      objs.push(text(this, u(nx + 11), u(y + h * 0.81), `${Math.min(have, n)}/${n}`, 13, have >= n ? '#2e7d32' : '#8a5a3a', 700).setDepth(42));
    });
    const zone = this.add.zone(u(x + w / 2), u(y + h / 2), u(w), u(h)).setDepth(43).setInteractive({ useHandCursor: true });
    let down = false; // the tap must begin here too, not on the door of the farmhouse
    zone.on('pointerdown', () => paint((down = true)));
    zone.on('pointerout', () => paint((down = false)));
    zone.on('pointerup', () => {
      if (!down) return;
      paint((down = false));
      this.pick(r, i, ok);
    });
    objs.push(zone);
    return objs;
  }

  private pick(r: Recipe, i: number, ok: boolean) {
    unlockAudio();
    if (!ok) {
      sfx.nope();
      const missing = (Object.entries(r.need) as [ItemId, number][]).find(([id, n]) => store.s.store[id] < n);
      if (missing) {
        const n = missing[1] - store.s.store[missing[0]];
        this.flash(`Need ${n} more ${itemName(missing[0], n)}`);
      }
      return;
    }
    sfx.tap();
    if (this.togetherMenu) this.hostTogether(r, i);
    else this.startCooking(r);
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
    this.won = [];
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
    if (advanced) this.won[cook.step - 1] = cook.stars > this.stars;
    this.turnKey = key;
    this.stepIdx = cook.step;
    this.stars = cook.stars;
    this.mine = who === store.remote?.uid;
    this.phase = 'cook';
    this.beginStep();
    if (!this.mine) {
      const name = l.players[who]?.name ?? 'Someone';
      const verb: Record<CookStep, string> = { chop: 'chopping', stir: 'stirring', bake: 'baking' };
      this.status.setText(`${name} is ${verb[this.step]}`);
      const order = (cook.order ?? []).filter((id) => l.players[id]);
      const next = order.length > 1 && order[(cook.step + 1) % order.length] === store.remote?.uid && cook.step + 1 < this.recipe.steps.length;
      this.hint(next ? 'You are next! Get ready.' : 'Cheer them on!');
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
    this.tidy();
    this.chef.pose('happy');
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
    const t = text(this, W / 2, u(Math.max(this.stage.top + 30, this.stage.ct * 0.45)), msg, 24, hex(star ? C.gold : C.cream), 700).setDepth(35);
    t.setStroke(hex(0x6b3d22), u(5));
    this.tweens.add({ targets: t, y: t.y - u(30), alpha: 0, delay: 500, duration: 600, onComplete: () => t.destroy() });
  }

  // ---------- Cooking ----------

  private startCooking(r: Recipe) {
    if (!store.takeIngredients(r)) return;
    this.recipe = r;
    this.cooking = true;
    this.phase = 'cook';
    this.stepIdx = 0;
    this.stars = 0;
    this.won = [];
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
    this.lastSent = '';
    this.chop?.destroy();
    this.chop = null;
    this.setUp();
  }

  /** Put out what this step needs: the bowl, the pot or the oven. Progress stays as it is. */
  private setUp() {
    const st = this.stage;
    const watching = !!this.live && !this.mine;
    this.clear();
    this.art.clear();
    this.tool?.destroy();
    this.tool = null;
    this.status.setText(STEP_HELP[this.step]);
    this.drawChips();
    this.chef.place(st);
    const r = this.recipe!;
    if (this.step === 'chop') {
      const L = CHOP_LEVELS[this.live?.diff ?? settings.difficulty];
      if (this.chop) this.chop.layout(st);
      else
        this.chop = new Chopping(this, this.chef, st, r.cut ?? 'carrot', r.chop, L, watching, {
          onFull: () => {
            const star = this.chop!.slips <= L.slips;
            this.stepDone(star, star ? 'Super chopping!' : 'All chopped!');
          },
        });
      if (L.wool && !watching) this.hint('Leave the ball of wool');
    } else if (this.step === 'stir') {
      const s = this.center.r / 100;
      this.tool = new Baked(this, this.center.x, this.center.y).setDepth(8).show(`pot:${r.mix}`, POT_BOX, resFor(s), (g) => drawPot(g, r.mix)).setArtScale(s);
      this.chef.x = Math.min(this.chef.x, this.center.x - this.center.r * 1.1 - u(13 * st.chef.s));
    } else {
      // The oven stands in the counter, with Stop under it (or beside it on a phone on its side)
      const side = st.h < 480;
      const bottom = side ? st.h - 8 : Math.min(st.ct + 75, st.h - 96);
      const s = Phaser.Math.Clamp((bottom - st.top - (side ? 0 : 10)) / OVEN.h, 0.5, 1.25);
      const x = st.w < 500 ? st.w - (OVEN.w * s) / 2 - 24 : st.w / 2;
      this.toolScale = DPR * s;
      this.tool = new Baked(this, u(x), u(bottom - OVEN.h * s)).setDepth(8);
      this.tool.show(`oven:${r.treat}`, OVEN_BOX, resFor(this.toolScale), (g) => drawOven(g, (o) => this.drawTray(o, r.treat))).setArtScale(this.toolScale);
      this.chef.x = Math.min(this.chef.x, u(Math.max(36, x - (OVEN.w * s) / 2 - 15 * st.chef.s)));
      if (!watching) {
        const bx = side ? Math.min(st.w - 78, x + (OVEN.w * s) / 2 + 100) : st.w / 2;
        const b = button(this, u(bx), u(side ? st.ct - 40 : st.h - 50), 'Stop', () => this.onAction(), { w: side ? 140 : 190, size: 24, fill: 0x3f9a4a });
        b.setDepth(30);
        this.layer.push(b);
      }
    }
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

  /** A small line under the big one. */
  private hint(msg: string) {
    const t = text(this, this.status.x, this.status.y + u(25), msg, 15, hex(C.cream), 700).setDepth(30);
    t.setStroke(hex(0x6b3d22), u(4));
    this.layer.push(t);
  }

  /** The steps of this recipe, at the top right: a star for each one done well. */
  private drawChips() {
    this.chips.forEach((o) => o.destroy());
    this.chips = [];
    const r = this.recipe!;
    const n = r.steps.length;
    const sw = this.stage.w;
    const each = Math.min(86, (sw - 134 - 12 - 50) / n);
    const w = 50 + each * n;
    const x0 = sw - 12 - w;
    const g = this.add.graphics().setDepth(20);
    g.fillStyle(0x000000, 0.18);
    g.fillRoundedRect(u(x0), u(16), u(w), u(50), u(25));
    g.fillStyle(C.cream, 1);
    g.fillRoundedRect(u(x0), u(12), u(w), u(50), u(25));
    this.chips.push(g, itemIcon(this, r.treat, u(x0 + 27), u(37), u(34)).setDepth(21));
    r.steps.forEach((s, i) => {
      const x = x0 + 46 + i * each;
      const now = i === this.stepIdx;
      const done = i < this.stepIdx;
      g.fillStyle(now ? C.gold : done ? 0x3f9a4a : 0xe9ddc4, 1);
      g.fillRoundedRect(u(x + 2), u(20), u(each - 4), u(34), u(17));
      this.chips.push(text(this, u(x + each / 2), u(37), (this.won[i] && done ? '★ ' : '') + STEP_NAME[s], each < 70 ? 14 : 16, hex(done ? C.cream : C.ink), 700).setDepth(21));
    });
  }

  private onDown(p: Phaser.Input.Pointer) {
    if (this.phase !== 'cook' || (this.live && !this.mine)) return;
    const { x, y, r } = this.center;
    const near = Math.hypot(p.x - x, p.y - y) < r * 1.4;
    if (this.step === 'chop') this.chop?.down(p.id, p.x, p.y);
    if (this.step === 'stir' && near) {
      // A tap counts for a little stirring too, for anyone who finds circles hard
      this.progress += 1 / 8;
      this.lastAngle = Math.atan2(p.y - y, p.x - x);
      this.checkStir();
    }
  }

  private onMove(p: Phaser.Input.Pointer) {
    if (this.phase !== 'cook' || !p.isDown || (this.live && !this.mine)) return;
    if (this.step === 'chop') this.chop?.move(p.id, p.x, p.y);
    if (this.step !== 'stir') return;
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

  private onAction(held = false) {
    if (this.phase !== 'cook' || (this.live && !this.mine)) return;
    if (this.step === 'chop') return held ? undefined : this.chop?.key();
    if (this.step === 'stir') {
      this.progress += 1 / 8;
      return this.checkStir();
    }
    // Bake: stop the needle
    const inZone = Math.abs(this.needle - this.zoneAt) < this.L.zone / 2;
    this.stepDone(inZone, inZone ? 'Golden brown!' : 'A little crispy, still tasty!');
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
    this.won[this.stepIdx] = star;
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
    this.tidy();
    this.chef.pose('happy');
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
        if (this.step === 'chop' && cook.step === this.stepIdx) this.chop?.follow(Math.round(this.progress));
        this.needle = cook.needle ?? 0;
      }
      this.stepT += dt;
    } else if (this.phase === 'cook') {
      if (this.chop) this.progress = this.chop.cuts;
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
    this.chop?.update(dt);
    if (this.recipe && this.stepIdx < this.recipe.steps.length) this.drawStep();
  }

  /** The moving parts of a step: the swirl and spoon in the pot, or the needle on the oven's dial. */
  private drawStep() {
    const g = this.art;
    g.clear();
    if (this.step === 'stir') {
      const { x, y, r } = this.center;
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
      const ry = y - r * 1.2 - u(26);
      g.fillStyle(C.cream, 1);
      g.fillCircle(x, ry, u(28));
      g.lineStyle(u(8), 0xe2d6bd, 1);
      g.beginPath();
      g.arc(x, ry, u(20), 0, Math.PI * 2);
      g.strokePath();
      g.lineStyle(u(8), 0x3f9a4a, 1);
      g.beginPath();
      g.arc(x, ry, u(20), -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2);
      g.strokePath();
    } else if (this.step === 'bake' && this.tool) {
      const s = this.toolScale;
      const cx = this.tool.x;
      const cy = this.tool.y + OVEN.dial * s;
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
}

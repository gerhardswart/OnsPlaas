import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { button, text, u } from '../ui';
import { itemIcon } from '../art/icons';
import { CookStep, ItemId, itemName, Recipe, RECIPES } from '../game/items';
import { store } from '../game/store';
import { settings, Difficulty } from '../settings';
import { sfx, unlockAudio } from '../sfx';
import { topBar, rewardCard, leave, restartOnResize, card } from './mini';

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
 * Ingredients come out of the family storehouse. Every meal comes out fine;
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
  /** True from taking the ingredients until the meal is in the storehouse. */
  private cooking = false;

  constructor() {
    super('Kitchen');
  }

  private get L() {
    return LEVELS[settings.difficulty];
  }

  create() {
    this.phase = 'menu';
    this.cooking = false;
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

    this.art = this.add.graphics().setDepth(5);
    this.status = text(this, W / 2, u(96), '', 20, hex(C.cream), 700).setDepth(30);
    this.status.setStroke(hex(0x6b3d22), u(5));
    this.center = { x: W / 2, y: Math.min(H * 0.6, H - u(170)), r: Math.min(W * 0.32, H * 0.22, u(150)) };

    topBar(this, () => (this.cooking ? this.finishCooking() : leave(this)), () => this.phase === 'menu');
    restartOnResize(this, () => this.phase === 'menu');

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', () => (this.lastAngle = null));
    this.input.keyboard?.on('keydown-ESC', () => (this.cooking ? this.finishCooking() : leave(this)));
    this.input.keyboard?.on('keydown-SPACE', () => this.onAction());
    this.showMenu();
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
    const w = Math.min(W - u(24), u(520));
    const h = Math.min(H - u(100), u(470));
    const cy = u(80) + h / 2;
    this.layer.push(card(this, W / 2, cy, w, h));
    const top = cy - h / 2;
    this.layer.push(text(this, W / 2, top + u(30), 'What shall we cook?', 22, hex(C.ink), 700).setDepth(41));
    const rowH = (h - u(70)) / RECIPES.length;
    RECIPES.forEach((r, i) => {
      const y = top + u(60) + i * rowH;
      const ok = store.canCook(r);
      const bg = this.add.graphics().setDepth(41);
      bg.fillStyle(ok ? 0xe9f5d8 : 0xf1e8d4, 1);
      bg.fillRoundedRect(W / 2 - w / 2 + u(12), y + u(4), w - u(24), rowH - u(8), u(14));
      this.layer.push(bg);
      const x0 = W / 2 - w / 2 + u(14);
      const iconS = Math.min(u(54), rowH * 0.7);
      this.layer.push(itemIcon(this, r.meal, x0 + u(8) + iconS / 2, y + rowH / 2, iconS).setDepth(42));
      const tx = x0 + u(16) + iconS;
      this.layer.push(text(this, tx, y + rowH * 0.32, r.name, 16, hex(C.ink), 700).setOrigin(0, 0.5).setDepth(42));
      let ix = tx;
      for (const [id, n] of Object.entries(r.need) as [ItemId, number][]) {
        const enough = store.s.store[id] >= n;
        this.layer.push(itemIcon(this, id, ix + u(12), y + rowH * 0.68, u(26)).setDepth(42));
        this.layer.push(text(this, ix + u(26), y + rowH * 0.68, `${Math.min(store.s.store[id], n)}/${n}`, 13, enough ? '#2e7d32' : '#8a5a3a', 700).setOrigin(0, 0.5).setDepth(42));
        ix += u(62);
      }
      const b = button(this, W / 2 + w / 2 - u(66), y + rowH / 2, ok ? 'Cook' : 'Need more', () => {
        unlockAudio();
        if (!ok) {
          sfx.nope();
          const missing = (Object.entries(r.need) as [ItemId, number][]).find(([id, n]) => store.s.store[id] < n);
          if (missing) this.flash(`Need ${missing[1] - store.s.store[missing[0]]} more ${itemName(missing[0], 2)}`);
          return;
        }
        this.startCooking(r);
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
    if (this.phase !== 'cook') return;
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
    if (this.phase !== 'cook' || this.step !== 'stir' || !p.isDown) return;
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
    if (this.phase !== 'cook') return;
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
    if (star) this.stars++;
    sfx[star ? 'wish' : 'harvest']();
    const W = this.scale.width;
    const t = text(this, W / 2, this.center.y - this.center.r - u(30), (star ? '★ ' : '') + msg, 20, hex(star ? C.gold : C.cream), 700).setDepth(35);
    t.setStroke(hex(0x6b3d22), u(5));
    this.tweens.add({ targets: t, y: t.y - u(30), alpha: 0, delay: 500, duration: 600, onComplete: () => t.destroy() });
    this.phase = 'result'; // pause input briefly
    this.time.delayedCall(800, () => {
      if (!this.cooking) return;
      this.phase = 'cook';
      this.stepIdx++;
      if (this.stepIdx >= this.recipe!.steps.length) this.finishCooking();
      else this.beginStep();
    });
  }

  /** The meal is ready. Leaving halfway still gives the meal: nothing is wasted. */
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
    store.event(`cooked ${n} ${itemName(r.meal, n)}`);
    this.layer = rewardCard(this, perfect ? 'Perfect! A second one for free' : `${r.name} is ready!`, { [r.meal]: n }, {
      line: `${'★'.repeat(this.stars)}${'☆'.repeat(r.steps.length - this.stars)}`,
      again: () => this.showMenu(),
      againLabel: 'Cook more',
    });
  }

  update(_time: number, dtMs: number) {
    const dt = Math.min(dtMs / 1000, 0.05);
    if (this.phase !== 'cook' && this.phase !== 'result') return;
    if (!this.cooking) return;
    if (this.phase === 'cook') {
      this.stepT += dt;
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
      const veg = this.recipe!.meal === 'soup' ? C.pumpkin : this.recipe!.meal === 'pie' ? C.berry : C.carrot;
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
      const soup = this.recipe!.meal === 'bread' || this.recipe!.meal === 'pie' ? 0xf3e3c3 : this.recipe!.meal === 'soup' ? 0xf0a030 : 0xe07a2e;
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

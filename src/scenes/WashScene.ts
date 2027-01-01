import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { Baked, freeze, resFor } from '../art/bake';
import { drawCat } from '../art/cats';
import { DISH_BOX, drawBubble, drawDishFront, drawSponge, SPONGE_BOX } from '../art/dishes';
import { drawKitchen } from '../art/kitchen';
import { DPR } from '../config';
import { text, u } from '../ui';
import { CatDef, catDef, CatId } from '../game/cats';
import { catsHere, pilesOf, WASH_FINDS } from '../game/state';
import { store } from '../game/store';
import { settings, Difficulty } from '../settings';
import { sfx } from '../sfx';
import { leave, rewardCard, topBar } from './mini';

/** How dirty the plates are: spots on each one, and how far to rub over a spot (1 is half a plate) to get it off. */
const LEVELS: Record<Difficulty, { spots: number; rub: number }> = {
  easy: { spots: 3, rub: 0.9 },
  normal: { spots: 4, rub: 1.5 },
  tricky: { spots: 6, rub: 2.1 },
};
const PLATES = 3;
/** Crumbs, berry, pumpkin and egg. */
const SPOTS = [0xb5702f, 0xe2344a, 0xe8912e, 0xe9bb3a];

interface Spot {
  /** On the plate, which is 1 from its middle to its edge. */
  x: number;
  y: number;
  w: number;
  c: number;
  /** 1 is as dirty as it came, 0 is clean. */
  dirt: number;
}

interface Bubble {
  x: number;
  y: number;
  r: number;
  vx: number;
  t: number;
}

/**
 * Washing up: rub the plates clean with the sponge. No clock and no star. A cat on the counter bats at the bubbles,
 * just for fun. One clean pile gives one small ingredient. Works in CSS pixels.
 */
export class WashScene extends Phaser.Scene {
  private phase: 'wash' | 'next' | 'result' = 'wash';
  private done = 0;
  private spots: Spot[] = [];
  private back: Phaser.GameObjects.GameObject[] = [];
  private help!: Phaser.GameObjects.Text;
  private dish!: Baked;
  private sponge!: Baked;
  private puss!: Baked;
  private dirt!: Phaser.GameObjects.Graphics;
  private live!: Phaser.GameObjects.Graphics;
  private cat!: CatDef;
  private finger: { id: number; x: number; y: number } | null = null;
  private at = { x: 0, y: 0, r: 100 };
  private catAt = { x: 0, y: 0, s: 2 };
  private hand = { x: 0, y: 0 };
  /** How far the plate is from its place, when it comes and goes (0 is in the sink). */
  private off = 1;
  private bubbles: Bubble[] = [];
  private foam = 0;
  /** The cat's paw: where it bats, and how long it still does. */
  private bat: { x: number; y: number; t: number } | null = null;
  private soundT = 0;

  constructor() {
    super('Wash');
  }

  create() {
    if (!pilesOf(store.s)) return leave(this);
    this.phase = 'wash';
    this.done = 0;
    this.back = [];
    this.bubbles = [];
    this.finger = null;
    this.bat = null;
    this.off = 1;
    // The cat who likes the sink best, of the ones that live here
    const here = catsHere(store.s);
    this.cat = catDef((['skaduwee', 'vlekkie'] as CatId[]).find((id) => here.includes(id)) ?? here[0])!;
    this.help = text(this, 0, 0, 'Rub the plates clean!', 21, hex(C.cream), 700).setDepth(30).setStroke('#6b3d22', u(5));
    this.tweens.add({ targets: this.help, alpha: 0, delay: 3500, duration: 500 });
    this.dish = new Baked(this).setDepth(4);
    this.dirt = this.add.graphics().setDepth(5);
    this.puss = new Baked(this).setDepth(6);
    this.live = this.add.graphics().setDepth(9);
    this.sponge = new Baked(this).setDepth(10);
    this.dirty();
    this.layout();
    topBar(this, () => leave(this));

    const onResize = () => this.phase !== 'result' && this.layout();
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.down(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.move(p));
    const up = (p: Phaser.Input.Pointer) => {
      if (this.finger?.id === p.id) this.finger = null;
    };
    this.input.on('pointerup', up);
    this.input.on('pointerupoutside', up);
    this.input.keyboard?.on('keydown-ESC', () => leave(this));
  }

  /** The spots on the next plate, apart from each other and above the foam. */
  private dirty() {
    const n = LEVELS[settings.difficulty].spots;
    const turn = Math.random() * 6;
    this.spots = Array.from({ length: n }, (_, i) => {
      const a = turn + (i / n) * Math.PI * 2;
      const far = i % 2 ? 0.34 : 0.62;
      return { x: Math.cos(a) * far, y: Math.sin(a) * far * 0.72 - 0.2, w: 0.17 + Math.random() * 0.08, c: SPOTS[(i + this.done) % SPOTS.length], dirt: 1 };
    });
  }

  private layout() {
    this.back.forEach((o) => o.destroy());
    const w = this.scale.width / DPR;
    const h = this.scale.height / DPR;
    const flat = h < 480;
    const r = Math.min(w * 0.3, h * (flat ? 0.28 : 0.21), 190);
    const x = w / 2 - Math.min(22, w * 0.04);
    const y = flat ? 76 + r : h * 0.5;
    this.at = { x, y, r };
    const ct = y + r * 0.45;
    const bg = this.add.graphics();
    drawKitchen(bg, w, h, ct, flat ? 62 : 90);
    // The sink, with its tap behind the plate
    const sw = r * 2.5;
    const steel = 0x8a98a3;
    bg.fillStyle(steel, 1);
    bg.fillRoundedRect(x + sw / 2 - r * 0.28, y - r * 0.75, r * 0.15, r * 1.3, r * 0.07);
    bg.fillRoundedRect(x + sw / 2 - r * 0.72, y - r * 0.8, r * 0.6, r * 0.15, r * 0.07);
    bg.fillRoundedRect(x - sw / 2, ct - r * 0.05, sw, r * 1.25, r * 0.2);
    bg.fillStyle(C.waterLight, 1);
    bg.fillRoundedRect(x - sw / 2 + r * 0.12, ct + r * 0.07, sw - r * 0.24, r, r * 0.14);
    this.back = [freeze(bg, { x: 0, y: 0, w, h }, DPR).setArtScale(DPR).setDepth(-1)];
    // Foam in front of the plate
    const fg = this.add.graphics().setDepth(7);
    const n = 9;
    for (let i = 0; i < n; i++) drawBubble(fg, u(x + (i / (n - 1) - 0.5) * (sw - r * 0.55)), u(ct + r * (0.42 + (i % 2) * 0.1)), u(r * (0.15 + ((i * 7) % 3) * 0.02)));
    this.back.push(freeze(fg, { x: 0, y: 0, w: this.scale.width, h: this.scale.height }, 1).setDepth(7));

    const k = (DPR * r) / 100;
    this.dish.show('dish', DISH_BOX, resFor(k), drawDishFront).setArtScale(k);
    this.sponge.show('sponge', SPONGE_BOX, resFor(k), drawSponge).setArtScale(Math.max(k * 0.85, DPR * 0.8));
    this.hand = { x: x + r * 0.75, y: y + r * 0.1 };
    const s = Phaser.Math.Clamp(r / 52, 1.5, 2.8);
    this.catAt = { x: Math.min(w - 21 * s, x + sw / 2 + 24 * s), y: ct + 10, s };
    this.puss.show(`washcat:${this.cat.id}`, { x: -24, y: -42, w: 48, h: 50 }, resFor(DPR * s), (g) => drawCat(g, this.cat.coat, 'sit', 3)).setArtScale(-DPR * s, DPR * s);
    this.puss.setPosition(u(this.catAt.x), u(this.catAt.y));
    this.help.setPosition(u(w / 2), u(flat ? 37 : Math.max(100, y - r - 46)));
    this.finger = null;
    this.draw();
  }

  // ---------- Rubbing ----------

  private down(p: Phaser.Input.Pointer) {
    if (this.finger || this.phase === 'result') return;
    const x = p.x / DPR;
    const y = p.y / DPR;
    // A tap on a bubble pops it
    const i = this.bubbles.findIndex((b) => Math.hypot(b.x - x, b.y - y) < b.r + 12);
    if (i >= 0) this.burst(i);
    this.finger = { id: p.id, x, y };
    this.hand = { x, y };
  }

  private move(p: Phaser.Input.Pointer) {
    const f = this.finger;
    if (f?.id !== p.id || !p.isDown) return;
    const x = p.x / DPR;
    const y = p.y / DPR;
    const d = Math.hypot(x - f.x, y - f.y);
    const from = { x: f.x, y: f.y };
    f.x = x;
    f.y = y;
    this.hand = { x, y };
    if (this.phase !== 'wash' || this.off > 0.05 || d <= 0) return;
    const { r } = this.at;
    // Look at a few places along the way, so a quick rub counts as much as a slow one
    const steps = Math.max(1, Math.ceil(d / (r * 0.15)));
    const rub = LEVELS[settings.difficulty].rub;
    let hit = false;
    for (let i = 1; i <= steps; i++) {
      const px = (from.x + ((x - from.x) * i) / steps - this.at.x) / r;
      const py = (from.y + ((y - from.y) * i) / steps - this.at.y) / r;
      for (const s of this.spots) {
        if (s.dirt <= 0 || Math.hypot(px - s.x, py - s.y) > s.w + 0.24) continue;
        hit = true;
        s.dirt = Math.max(0, s.dirt - d / steps / r / rub);
        if (s.dirt === 0) sfx.pop();
      }
    }
    if (Math.hypot((x - this.at.x) / r, (y - this.at.y) / r) < 1.1) {
      this.foam += (d / r) * (hit ? 1.4 : 0.5);
      if (this.foam > 0.9) {
        this.foam = 0;
        this.blow(x, y - 14);
      }
      if (this.soundT <= 0) {
        this.soundT = 0.16;
        sfx.roll();
      }
    }
    if (this.spots.every((s) => s.dirt <= 0)) this.clean();
  }

  private blow(x: number, y: number) {
    if (this.bubbles.length > 11) return;
    this.bubbles.push({ x, y, r: 7 + Math.random() * 10, vx: 12 + Math.random() * 26, t: Math.random() * 6 });
  }

  private burst(i: number) {
    this.bubbles.splice(i, 1);
    sfx.pop();
  }

  private clean() {
    this.phase = 'next';
    this.done++;
    sfx.ding();
    for (let i = 0; i < 4; i++) this.blow(this.at.x + (i - 1.5) * this.at.r * 0.4, this.at.y - this.at.r * 0.4);
    this.time.delayedCall(700, () => {
      if (this.done >= PLATES) return this.finish();
      this.tweens.add({
        targets: this,
        off: -1,
        duration: 260,
        ease: 'Quad.In',
        onComplete: () => {
          this.dirty();
          this.off = 1;
          this.phase = 'wash';
        },
      });
    });
  }

  private finish() {
    this.phase = 'result';
    this.finger = null;
    const find = WASH_FINDS[Math.floor(Math.random() * WASH_FINDS.length)];
    const ok = store.wash(find);
    sfx.wish();
    rewardCard(this, 'All clean!', ok ? { [find]: 1 } : {}, {
      line: ok ? 'Look what was under the plates' : 'Someone in the family helped, so they were clean already',
      again: () => leave(this),
      againLabel: 'Back to the kitchen',
      noAdd: true,
    });
  }

  // ---------- Every frame ----------

  update(_t: number, ms: number) {
    if (!this.dish?.active || this.phase === 'result') return;
    const dt = Math.min(ms / 1000, 0.05);
    this.soundT -= dt;
    if (this.off > 0) this.off = Math.max(0, this.off - dt * 4);
    const paw = { x: this.catAt.x - 14 * this.catAt.s, y: this.catAt.y - 34 * this.catAt.s };
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.t += dt;
      // Up and over towards the cat
      b.y -= (30 + b.r) * dt;
      b.x += (b.vx + Math.sin(b.t * 3) * 14) * dt;
      if (!this.bat && Math.hypot(b.x - paw.x, b.y - paw.y) < 20 * this.catAt.s) {
        this.bat = { x: b.x, y: b.y, t: 0.35 };
        this.burst(i);
      } else if (b.y < -20) this.bubbles.splice(i, 1);
    }
    if (this.bat && (this.bat.t -= dt) <= 0) this.bat = null;
    this.draw();
  }

  private draw() {
    const { x, y, r } = this.at;
    const px = x + (this.off > 0 ? 0 : this.off * this.scale.width / DPR);
    const py = y + (this.off > 0 ? this.off * r * 1.5 : 0);
    this.dish.setPosition(u(px), u(py)).setAlpha(this.off > 0 ? 1 - this.off : 1);
    this.sponge.setPosition(u(this.hand.x), u(this.hand.y));
    const d = this.dirt.clear();
    if (this.off < 0.5)
      for (const s of this.spots) {
        if (s.dirt <= 0) continue;
        const k = 0.55 + 0.45 * s.dirt;
        d.fillStyle(s.c, 0.25 + 0.65 * s.dirt);
        d.fillEllipse(u(px + s.x * r), u(py + s.y * r), u(s.w * 2.3 * r * k), u(s.w * 1.5 * r * k));
        d.fillCircle(u(px + (s.x + s.w * 1.05) * r), u(py + (s.y + s.w * 0.75) * r), u(s.w * 0.28 * r * k));
      }
    const g = this.live.clear();
    for (const b of this.bubbles) drawBubble(g, u(b.x), u(b.y), u(b.r));
    const c = this.catAt;
    if (this.bat) {
      const to = { x: Math.max(this.bat.x, c.x - 26 * c.s), y: Math.max(this.bat.y, c.y - 44 * c.s) };
      g.lineStyle(u(5 * c.s), this.cat.coat.body, 1);
      g.lineBetween(u(c.x - 6 * c.s), u(c.y - 14 * c.s), u(to.x), u(to.y));
      g.fillStyle(this.cat.coat.belly, 1);
      g.fillCircle(u(to.x), u(to.y), u(3.6 * c.s));
      g.lineStyle(u(2.5), C.white, 0.9);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.lineBetween(u(this.bat.x + Math.cos(a) * 11), u(this.bat.y + Math.sin(a) * 11), u(this.bat.x + Math.cos(a) * 17), u(this.bat.y + Math.sin(a) * 17));
      }
    }
    if (this.phase === 'next' && this.off === 0) {
      // It shines
      g.fillStyle(C.gold, 1);
      for (const [sx, sy, sr] of [[-0.45, -0.5, 0.17], [0.4, -0.3, 0.13], [-0.1, 0.05, 0.1]]) {
        const a = u(px + sx * r);
        const b = u(py + sy * r);
        const k = u(sr * r);
        g.fillTriangle(a - k * 0.3, b, a + k * 0.3, b, a, b - k);
        g.fillTriangle(a - k * 0.3, b, a + k * 0.3, b, a, b + k);
        g.fillTriangle(a, b - k * 0.3, a, b + k * 0.3, a - k, b);
        g.fillTriangle(a, b - k * 0.3, a, b + k * 0.3, a + k, b);
      }
    }
    // How many plates are clean, at the top right
    const w = this.scale.width / DPR;
    g.fillStyle(C.cream, 1);
    g.fillRoundedRect(u(w - 12 - 132), u(12), u(132), u(50), u(25));
    for (let i = 0; i < PLATES; i++) {
      const cx = u(w - 12 - 132 + 26 + i * 40);
      g.fillStyle(i < this.done ? 0x3f9a4a : 0xe0d3b6, 1);
      g.fillCircle(cx, u(37), u(17));
      g.fillStyle(C.white, 1);
      g.fillCircle(cx, u(37), u(14));
      if (i < this.done) {
        g.lineStyle(u(4), 0x3f9a4a, 1);
        g.beginPath();
        g.moveTo(cx - u(6), u(37));
        g.lineTo(cx - u(1), u(42));
        g.lineTo(cx + u(7), u(32));
        g.strokePath();
      } else {
        g.fillStyle(0xe6eef2, 1);
        g.fillCircle(cx, u(37), u(9));
      }
    }
  }
}

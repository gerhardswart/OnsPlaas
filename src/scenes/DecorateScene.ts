import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { Baked, freeze, resFor } from '../art/bake';
import { drawIcing, drawTop, ICING, TOP_BOX } from '../art/icing';
import { CHEF_BOX, drawChef } from '../art/kitchen';
import { itemIcon } from '../art/icons';
import { DPR } from '../config';
import { text, u } from '../ui';
import { BERRY, DESIGN_MAX, onTreat, packDesign, Stroke, unpackDesign } from '../game/icing';
import { cooking } from '../game/cooking';
import { store } from '../game/store';
import { sfx } from '../sfx';
import type { TreatKind } from '../game/items';
import { leave, topBar } from './mini';

/**
 * Decorating: draw with icing and drop berries on a treat from the storehouse. There is no star and no clock.
 * The design stays with the farm, and the cat who gets the treat sees it.
 */
export class DecorateScene extends Phaser.Scene {
  private treat: TreatKind = 'tart';
  private strokes: Stroke[] = [];
  private before = '';
  private color = 1;
  private finger: { id: number; now: Stroke | null } | null = null;
  private layer: Phaser.GameObjects.GameObject[] = [];
  private icing: Baked | null = null;
  private live!: Phaser.GameObjects.Graphics;
  private mid = { x: 0, y: 0, k: 1 };

  constructor() {
    super('Decorate');
  }

  create() {
    const first = cooking.toDecorate();
    if (!first) return leave(this);
    this.layer = [];
    this.icing = null;
    this.finger = null;
    this.color = 1;
    this.live = this.add.graphics().setDepth(6);
    topBar(this, () => this.finish());
    this.take(first);

    const onResize = () => {
      this.finger = null;
      this.build();
    };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.down(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.move(p));
    const up = (p: Phaser.Input.Pointer) => {
      if (this.finger?.id !== p.id) return;
      this.finger = null;
      this.settle();
    };
    this.input.on('pointerup', up);
    this.input.on('pointerupoutside', up);
    this.input.keyboard?.on('keydown-ESC', () => this.finish());
    this.input.keyboard?.on('keydown-Z', () => this.undo());
  }

  /** Put a treat on the plate, with the design it has already. */
  private take(t: TreatKind) {
    this.treat = t;
    this.before = store.s.deco?.[t]?.s ?? '';
    this.strokes = unpackDesign(this.before);
    this.build();
  }

  private save() {
    const s = packDesign(this.strokes);
    if (s !== this.before) store.decorate(this.treat, s);
    this.before = s;
    if (s) cooking.fresh = null;
  }

  private finish() {
    this.save();
    leave(this);
  }

  // ---------- The table ----------

  private build() {
    this.layer.forEach((o) => o.destroy());
    this.layer = [];
    const w = this.scale.width / DPR;
    const h = this.scale.height / DPR;
    const flat = w > h;
    const bg = this.add.graphics().setDepth(-1);
    bg.fillStyle(0xcf9a66, 1);
    bg.fillRect(0, 0, w, h);
    bg.fillStyle(C.wood, 0.55);
    for (let y = 54; y < h; y += 72) bg.fillRect(0, y, w, 3);
    const back = freeze(bg, { x: 0, y: 0, w, h }, DPR).setArtScale(DPR);
    this.layer.push(back);

    // The colours: a row at the bottom, or a column on the right
    const n = ICING.length + 2;
    const gap = Math.min(64, (flat ? h - 84 : w - 20) / n);
    const at = (i: number) => (flat ? { x: w - 50, y: 74 + gap * (i + 0.5) } : { x: w / 2 + (i - (n - 1) / 2) * gap, y: h - 56 });
    const room = flat ? { x: 20, y: 70, w: w - 120, h: h - 80 } : { x: 10, y: 130, w: w - 20, h: h - 240 };
    const k = Math.min(room.w / 250, room.h / 254, 2.6);
    this.mid = { x: room.x + room.w / 2, y: room.y + room.h / 2, k };
    const plate = new Baked(this, u(this.mid.x), u(this.mid.y)).show(`top:${this.treat}`, TOP_BOX, resFor(DPR * k), (g) => drawTop(g, this.treat)).setArtScale(DPR * k);
    this.layer.push(plate);

    const tray = this.add.graphics().setDepth(10);
    const a = at(0);
    const b = at(n - 1);
    tray.fillStyle(0x000000, 0.15);
    tray.fillRoundedRect(u(a.x - 32), u(a.y - 28), u(b.x - a.x + 64), u(b.y - a.y + 64), u(30));
    tray.fillStyle(C.cream, 1);
    tray.fillRoundedRect(u(a.x - 32), u(a.y - 32), u(b.x - a.x + 64), u(b.y - a.y + 64), u(30));
    this.layer.push(tray);
    for (let i = 0; i < n; i++) {
      const p = at(i);
      const on = i === this.color;
      if (on) {
        tray.fillStyle(C.ink, 1);
        tray.fillCircle(u(p.x), u(p.y), u(25));
        tray.fillStyle(C.cream, 1);
        tray.fillCircle(u(p.x), u(p.y), u(22));
      }
      if (i < BERRY) {
        tray.fillStyle(0xd8c9a6, 1);
        tray.fillCircle(u(p.x), u(p.y), u(19));
        tray.fillStyle(ICING[i], 1);
        tray.fillCircle(u(p.x), u(p.y), u(17));
      } else if (i === BERRY) {
        tray.fillStyle(0xd92a45, 1);
        for (const [x, y] of [[-6, 4], [6, 4], [0, -6]]) tray.fillCircle(u(p.x + x), u(p.y + y), u(8));
        tray.fillStyle(C.white, 0.7);
        for (const [x, y] of [[-8, 1], [4, 1], [-2, -9]]) tray.fillCircle(u(p.x + x), u(p.y + y), u(2));
      } else {
        // Undo: an arrow that turns back
        tray.lineStyle(u(4), C.ink, 1);
        tray.beginPath();
        tray.arc(u(p.x), u(p.y + 1), u(11), -Math.PI * 0.8, Math.PI * 0.6);
        tray.strokePath();
        tray.fillStyle(C.ink, 1);
        tray.fillTriangle(u(p.x - 17), u(p.y - 4), u(p.x - 3), u(p.y - 6), u(p.x - 12), u(p.y - 17));
      }
      const hit = this.add.zone(u(p.x), u(p.y), u(flat ? 62 : gap), u(flat ? gap : 62)).setInteractive({ useHandCursor: true }).setDepth(11);
      hit.on('pointerdown', () => {
        sfx.tap();
        if (i === n - 1) return this.undo();
        this.color = i;
        this.build();
      });
      this.layer.push(hit);
    }

    // Other treats that can be decorated, at the top right
    const others = cooking.decorable();
    if (others.length > 1) others.forEach((t, i) => {
      const x = w - 40 - (others.length - 1 - i) * 56;
      const g = this.add.graphics().setDepth(10);
      g.fillStyle(t === this.treat ? C.gold : C.cream, 1);
      g.fillCircle(u(x), u(37), u(25));
      const hit = this.add.zone(u(x), u(37), u(54), u(54)).setInteractive({ useHandCursor: true }).setDepth(12);
      hit.on('pointerdown', () => {
        if (t === this.treat) return;
        sfx.tap();
        this.save();
        this.take(t);
      });
      this.layer.push(g, itemIcon(this, t, u(x), u(37), u(36)).setDepth(11), hit);
    });
    if (!flat && h > 700) {
      // Koekie looks on
      const chef = new Baked(this, u(w / 2), u(room.y + 4)).show('chef:sit', CHEF_BOX, 4, (g) => drawChef(g, 'sit')).setArtScale(DPR * 1.7).setDepth(3);
      if (this.mid.y - 124 * k > room.y + 2) this.layer.push(chef.setY(u(this.mid.y - 122 * k + 6)));
      else chef.destroy();
    }
    this.settle();
  }

  /** Everything drawn so far becomes one still picture, so a long drawing stays as fast as an empty plate. */
  private settle() {
    this.icing?.destroy();
    this.icing = null;
    this.live.clear();
    if (!this.strokes.length) return;
    const g = this.add.graphics().setDepth(5);
    drawIcing(g, this.strokes);
    const k = DPR * this.mid.k;
    this.icing = freeze(g, { x: -106, y: -106, w: 212, h: 212 }, Math.min(3, k)).setArtScale(k).setPosition(u(this.mid.x), u(this.mid.y)).setDepth(5);
  }

  // ---------- Drawing ----------

  private at(p: Phaser.Input.Pointer) {
    return { x: (p.x / DPR - this.mid.x) / this.mid.k / 100, y: (p.y / DPR - this.mid.y) / this.mid.k / 100 };
  }

  private down(p: Phaser.Input.Pointer) {
    if (this.finger) return;
    const q = this.at(p);
    if (!onTreat(this.treat, q.x, q.y)) {
      // Starting beside the treat is fine: the line begins where the finger comes on
      if (Math.hypot(q.x, q.y) < 1.24 && this.color !== BERRY) this.finger = { id: p.id, now: null };
      return;
    }
    if (this.full()) return;
    const s: Stroke = { c: this.color, pts: [q] };
    this.strokes.push(s);
    if (this.color === BERRY) {
      sfx.pop();
      return this.settle();
    }
    this.finger = { id: p.id, now: s };
    this.draw();
  }

  private move(p: Phaser.Input.Pointer) {
    const f = this.finger;
    if (!f || f.id !== p.id || !p.isDown) return;
    const q = this.at(p);
    if (!onTreat(this.treat, q.x, q.y)) {
      f.now = null;
      return;
    }
    const last = f.now?.pts[f.now.pts.length - 1];
    if (last && Math.hypot(q.x - last.x, q.y - last.y) < 0.045) return;
    if (this.full()) {
      this.finger = null;
      return this.settle();
    }
    if (f.now) f.now.pts.push(q);
    else this.strokes.push((f.now = { c: this.color, pts: [q] }));
    this.draw();
  }

  /** The line under the finger, on top of what is there already. */
  private draw() {
    const now = this.finger?.now;
    if (!now) return;
    this.live.clear().setPosition(u(this.mid.x), u(this.mid.y)).setScale(DPR * this.mid.k);
    // A line that went off the treat and came back is several strokes: settle the earlier ones
    drawIcing(this.live, this.strokes.slice(this.strokes.indexOf(now)));
  }

  private told = 0;
  private full() {
    if (packDesign(this.strokes).length < DESIGN_MAX - 8) return false;
    if (this.time.now - this.told > 2500) {
      this.told = this.time.now;
      const t = text(this, u(this.mid.x), u(96), 'The icing is used up!', 20, hex(C.cream), 700).setDepth(30).setStroke('#6b3d22', u(5));
      this.tweens.add({ targets: t, alpha: 0, delay: 1500, duration: 400, onComplete: () => t.destroy() });
    }
    return true;
  }

  private undo() {
    if (!this.strokes.length) return;
    this.strokes.pop();
    this.settle();
  }
}

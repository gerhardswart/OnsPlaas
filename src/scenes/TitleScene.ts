import Phaser from 'phaser';
import { DPR } from '../config';
import { C, hex } from '../art/palette';
import { CRITTERS, SCARVES, CritterSprite } from '../art/characters';
import { loadLook, saveLook, PlayerLook } from '../save';
import { button, text, u } from '../ui';
import { store } from '../game/store';
import { loadFamily } from '../family';
import { isOnlineConfigured } from '../net/firebase';
import { showFamilySetup } from '../setup';

/** Title screen: pick your farmer and scarf colour, then walk onto the farm. */
export class TitleScene extends Phaser.Scene {
  private look!: PlayerLook;
  private previews: CritterSprite[] = [];
  private cardFrames: Phaser.GameObjects.Graphics[] = [];
  private swatchRings: Phaser.GameObjects.Graphics[] = [];

  constructor() {
    super('Title');
  }

  create() {
    this.look = loadLook();
    this.previews = [];
    this.cardFrames = [];
    this.swatchRings = [];
    this.layout();
    const onResize = () => this.scene.restart();
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));
  }

  private layout() {
    const W = this.scale.width;
    const H = this.scale.height;
    const cssW = W / DPR;
    const cssH = H / DPR;

    // Sky, hills and sun
    const bg = this.add.graphics();
    bg.fillGradientStyle(0x9fd3e8, 0x9fd3e8, 0xd7eef2, 0xd7eef2, 1);
    bg.fillRect(0, 0, W, H * 0.42);
    bg.fillStyle(C.gold, 1);
    bg.fillCircle(W * 0.86, H * 0.1, u(34));
    bg.fillStyle(0x7fbf5f, 1);
    bg.fillEllipse(W * 0.2, H * 0.44, W * 0.9, H * 0.22);
    bg.fillEllipse(W * 0.85, H * 0.45, W * 0.8, H * 0.2);
    bg.fillStyle(C.grassA, 1);
    bg.fillRect(0, H * 0.44, W, H * 0.56);
    bg.fillStyle(C.white, 0.9);
    for (const [x, y, s] of [[0.12, 0.1, 1], [0.32, 0.17, 0.7], [0.62, 0.08, 0.85]]) {
      bg.fillEllipse(W * x, H * y, u(70 * s), u(26 * s));
      bg.fillEllipse(W * x + u(22 * s), H * y - u(9 * s), u(46 * s), u(26 * s));
    }

    const compact = cssH < 560;
    let y = H * (compact ? 0.1 : 0.12);
    text(this, W / 2, y, 'Ons Plaas', compact ? 40 : 54, hex(0x3a2a1a), 700);
    y += u(compact ? 34 : 46);
    text(this, W / 2, y, 'Our family farm', compact ? 16 : 19, hex(0x3a2a1a), 500);

    // Character cards
    const n = CRITTERS.length;
    const gap = u(12);
    const maxCard = Math.min((W - u(32) - gap * (n - 1)) / n, H * (compact ? 0.28 : 0.24), u(150));
    const card = maxCard;
    const rowY = H * (compact ? 0.44 : 0.46);
    text(this, W / 2, rowY - card / 2 - u(20), 'Choose your farmer', 17, hex(0x2b2118), 600);
    const x0 = W / 2 - ((card + gap) * n - gap) / 2 + card / 2;
    CRITTERS.forEach((c, i) => {
      const cx = x0 + i * (card + gap);
      const frame = this.add.graphics();
      this.cardFrames.push(frame);
      const sprite = new CritterSprite(this, cx, rowY + card * 0.3, c, SCARVES[this.look.scarf], card * 0.95);
      sprite.g.setDepth(2);
      this.previews.push(sprite);
      const name = text(this, cx, rowY + card / 2 - u(14), c.name, Math.max(13, Math.min(16, card / DPR / 7)), hex(C.ink), 600);
      name.setDepth(3);
      const hit = this.add.zone(cx, rowY, card, card).setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => {
        this.look.critter = i;
        this.refresh();
      });
      this.tweens.add({
        targets: sprite.g,
        y: sprite.g.y - u(4),
        duration: 700 + i * 90,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      frame.setData('rect', { x: cx - card / 2, y: rowY - card / 2, w: card, h: card });
    });

    // Scarf colours
    const swY = rowY + card / 2 + u(compact ? 34 : 44);
    const swGap = u(10);
    // Shrink the swatches a little if they would not fit a narrow phone; the tap zone stays 44px+.
    const sw = Math.min(u(compact ? 40 : 44), (W - u(24) - swGap * (SCARVES.length - 1)) / SCARVES.length);
    const sx0 = W / 2 - ((sw + swGap) * SCARVES.length - swGap) / 2 + sw / 2;
    SCARVES.forEach((col, i) => {
      const x = sx0 + i * (sw + swGap);
      const ring = this.add.graphics();
      ring.setData('pos', { x, y: swY, r: sw / 2 });
      this.swatchRings.push(ring);
      const dot = this.add.graphics();
      dot.fillStyle(col, 1);
      dot.fillCircle(x, swY, sw / 2 - u(5));
      const hit = this.add.zone(x, swY, sw + swGap, sw + swGap).setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => {
        this.look.scarf = i;
        this.refresh();
      });
    });

    const btnY = Math.min(H - u(compact ? 40 : 70), swY + u(compact ? 64 : 84));
    button(this, W / 2, btnY, 'Start farming', () => {
      saveLook(this.look);
      const l = loadLook();
      store.setMe({ name: l.name || 'Farmer', critter: l.critter, scarf: l.scarf });
      this.scene.start('Farm');
    }, { w: Math.min(280, cssW - 48), size: compact ? 19 : 22 });

    const fam = loadFamily();
    const where = store.remote ? `Family farm ${store.remote.code}` : fam?.mode === 'online' ? `Family farm ${fam.code} · offline` : 'Playing on this device';
    const foot = text(this, W / 2, H - u(compact ? 10 : 22), where, 13, hex(0x2f5d3a), 600).setOrigin(0.5, 1);
    if (isOnlineConfigured()) {
      const fy = foot.y - foot.height / 2;
      foot.setText(where + '  ·  change');
      foot.setInteractive({ useHandCursor: true });
      // Make the tap area at least 44px tall.
      const hit = this.add.zone(W / 2, fy, foot.width + u(24), Math.max(foot.height, u(44))).setInteractive({ useHandCursor: true });
      const open = () => showFamilySetup(() => this.scene.restart());
      foot.on('pointerup', open);
      hit.on('pointerup', open);
    }

    this.refresh();
  }

  private refresh() {
    this.cardFrames.forEach((f, i) => {
      const r = f.getData('rect') as { x: number; y: number; w: number; h: number };
      const on = i === this.look.critter;
      f.clear();
      f.fillStyle(0x000000, 0.12);
      f.fillRoundedRect(r.x, r.y + u(4), r.w, r.h, u(18));
      f.fillStyle(on ? C.cream : 0xf4ecd8, on ? 1 : 0.85);
      f.fillRoundedRect(r.x, r.y, r.w, r.h, u(18));
      if (on) {
        f.lineStyle(u(4), SCARVES[this.look.scarf], 1);
        f.strokeRoundedRect(r.x, r.y, r.w, r.h, u(18));
      }
    });
    this.previews.forEach((p) => p.setLook(p.critter, SCARVES[this.look.scarf]));
    this.swatchRings.forEach((g, i) => {
      const p = g.getData('pos') as { x: number; y: number; r: number };
      g.clear();
      g.fillStyle(C.cream, 1);
      g.fillCircle(p.x, p.y, p.r);
      if (i === this.look.scarf) {
        g.lineStyle(u(3), C.ink, 1);
        g.strokeCircle(p.x, p.y, p.r);
      }
    });
  }
}

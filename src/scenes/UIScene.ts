import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { button, text, u } from '../ui';

/** Screen-space overlay on top of the farm: title pill, menu button and a first-time hint. */
export class UIScene extends Phaser.Scene {
  constructor() {
    super('UI');
  }

  create() {
    this.build();
    const onResize = () => {
      this.children.removeAll(true);
      this.build(false);
    };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));
  }

  private build(withHint = true) {
    const W = this.scale.width;
    const H = this.scale.height;

    const pill = this.add.graphics();
    const title = text(this, 0, 0, 'Ons Plaas', 18, hex(C.ink), 700).setOrigin(0, 0.5);
    const sub = text(this, 0, 0, 'Art preview', 13, hex(0x6b5a45), 500).setOrigin(0, 0.5);
    const pad = u(14);
    const h = u(44);
    const x = u(12);
    const y = u(12);
    title.setPosition(x + pad, y + h / 2);
    sub.setPosition(title.x + title.width + u(8), y + h / 2 + u(1));
    const w = sub.x + sub.width + pad - x;
    pill.fillStyle(C.cream, 0.94);
    pill.fillRoundedRect(x, y, w, h, h / 2);

    button(
      this,
      W - u(12) - u(70),
      y + h / 2 + u(2),
      'Farmer',
      () => {
        this.scene.stop('Farm');
        this.scene.start('Title');
      },
      { w: 140, size: 16, fill: C.cream, color: hex(C.ink) },
    );

    if (withHint) {
      const hint = text(this, W / 2, H - u(28), 'Tap anywhere to walk. Tap a building to see what it will do.', 15, hex(C.cream), 600);
      hint.setStroke(hex(0x2f5d3a), u(4));
      this.tweens.add({ targets: hint, alpha: 0, delay: 7000, duration: 800, onComplete: () => hint.destroy() });
    }
  }
}

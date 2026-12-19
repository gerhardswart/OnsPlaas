import Phaser from 'phaser';
import { DPR, FONT } from './config';
import { C, hex } from './art/palette';

/** Size helper for screen-space UI: `u(16)` is 16 CSS pixels on any screen. */
export const u = (css: number) => css * DPR;

export function text(
  scene: Phaser.Scene,
  x: number,
  y: number,
  str: string,
  size: number,
  color = hex(C.ink),
  weight = 600,
) {
  return scene.add
    .text(x, y, str, {
      fontFamily: FONT,
      fontSize: `${Math.round(u(size))}px`,
      fontStyle: String(weight),
      color,
      align: 'center',
    })
    .setOrigin(0.5);
}

/** A chunky rounded button with a 44px+ touch target. */
export function button(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  onClick: () => void,
  opts: { w?: number; fill?: number; color?: string; size?: number } = {},
) {
  const size = opts.size ?? 20;
  const w = u(opts.w ?? 220);
  const h = u(Math.max(48, size * 2.4));
  const c = scene.add.container(x, y);
  const bg = scene.add.graphics();
  const draw = (pressed: boolean) => {
    bg.clear();
    bg.fillStyle(0x000000, 0.18);
    bg.fillRoundedRect(-w / 2, -h / 2 + u(4), w, h, h / 2);
    bg.fillStyle(opts.fill ?? C.roof, 1);
    bg.fillRoundedRect(-w / 2, -h / 2 + (pressed ? u(3) : 0), w, h, h / 2);
  };
  draw(false);
  const t = text(scene, 0, 0, label, size, opts.color ?? hex(C.cream), 700);
  c.add([bg, t]);
  c.setSize(w, h);
  c.setInteractive({ useHandCursor: true });
  c.on('pointerdown', () => {
    draw(true);
    t.y = u(3);
  });
  c.on('pointerout', () => {
    draw(false);
    t.y = 0;
  });
  c.on('pointerup', () => {
    draw(false);
    t.y = 0;
    onClick();
  });
  return c;
}

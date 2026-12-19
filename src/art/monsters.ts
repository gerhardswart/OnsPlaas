import Phaser from 'phaser';
import { C } from './palette';
import { TILE } from '../config';
import type { MobKind } from '../game/monsters';

type G = Phaser.GameObjects.Graphics;
const T = TILE;

/** Two grumpy eyes with eyebrows, or closed sleepy eyes. */
function eyes(g: G, x: number, y: number, gap: number, r: number, asleep: boolean) {
  if (asleep) {
    g.lineStyle(Math.max(1.5, r * 0.5), C.ink, 1);
    g.lineBetween(x - gap - r, y, x - gap + r, y);
    g.lineBetween(x + gap - r, y, x + gap + r, y);
    return;
  }
  g.fillStyle(C.white, 1);
  g.fillCircle(x - gap, y, r);
  g.fillCircle(x + gap, y, r);
  g.fillStyle(C.ink, 1);
  g.fillCircle(x - gap + r * 0.25, y + r * 0.2, r * 0.55);
  g.fillCircle(x + gap - r * 0.25, y + r * 0.2, r * 0.55);
  // Cross little eyebrows
  g.lineStyle(Math.max(1.5, r * 0.45), C.ink, 1);
  g.lineBetween(x - gap - r, y - r * 1.5, x - gap + r * 0.8, y - r * 0.9);
  g.lineBetween(x + gap + r, y - r * 1.5, x + gap - r * 0.8, y - r * 0.9);
}

/**
 * Draw a monster with local (0, 0) at the middle of its feet.
 * `frame` 0 or 1 is a little hop or step; `asleep` closes its eyes.
 */
export function drawMob(g: G, kind: MobKind, frame: number, asleep = false) {
  g.clear();
  switch (kind) {
    case 'doringbol': {
      // A round bramble ball with thorns and tiny feet
      const r = T * 0.3;
      const cy = -r - (frame ? 4 : 1);
      g.fillStyle(C.shadow, 0.16);
      g.fillEllipse(0, 0, r * 2, r * 0.6);
      g.fillStyle(C.trunk, 1);
      g.fillEllipse(-r * 0.45, -2, r * 0.5, r * 0.3);
      g.fillEllipse(r * 0.45, -2, r * 0.5, r * 0.3);
      g.fillStyle(C.bush, 1);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        g.fillTriangle(Math.cos(a - 0.2) * r * 0.9, cy + Math.sin(a - 0.2) * r * 0.9, Math.cos(a + 0.2) * r * 0.9, cy + Math.sin(a + 0.2) * r * 0.9, Math.cos(a) * r * 1.35, cy + Math.sin(a) * r * 1.35);
      }
      g.fillCircle(0, cy, r);
      g.fillStyle(C.bushLight, 1);
      g.fillCircle(-r * 0.35, cy - r * 0.4, r * 0.3);
      g.fillStyle(C.berry, 1);
      g.fillCircle(r * 0.6, cy + r * 0.35, 2.5);
      g.fillCircle(-r * 0.7, cy + r * 0.1, 2.5);
      eyes(g, 0, cy - 1, r * 0.38, r * 0.22, asleep);
      break;
    }
    case 'distelspringer': {
      // A purple thistle head on springy legs
      const lift = frame ? 6 : 0;
      const cy = -T * 0.42 - lift;
      g.fillStyle(C.shadow, 0.16);
      g.fillEllipse(0, 0, T * 0.4, T * 0.12);
      g.lineStyle(3, C.leaf, 1);
      g.lineBetween(-5, cy + 8, -7, -1);
      g.lineBetween(5, cy + 8, 7, -1);
      g.fillStyle(C.leaf, 1);
      g.fillEllipse(0, cy + 6, T * 0.36, T * 0.2);
      g.fillStyle(0x9b5fc0, 1);
      for (let i = 0; i < 7; i++) {
        const x = -T * 0.15 + i * T * 0.05;
        g.fillTriangle(x - 3, cy, x + 3, cy, x, cy - T * 0.2 - (i % 2) * 4);
      }
      g.fillStyle(0xb98ad6, 1);
      g.fillEllipse(0, cy - 2, T * 0.34, T * 0.14);
      eyes(g, 0, cy + 6, 5, 3, asleep);
      break;
    }
    case 'knorstomp': {
      // A grumpy tree stump with a leafy sprout on top
      const w = T * 0.6;
      const h = T * 0.55 + (frame ? 3 : 0);
      g.fillStyle(C.shadow, 0.18);
      g.fillEllipse(0, 0, w * 1.15, T * 0.2);
      g.fillStyle(C.trunk, 1);
      g.fillRoundedRect(-w / 2, -h, w, h, 6);
      g.fillTriangle(-w / 2, -4, -w / 2 - 7, 0, -w / 2 + 6, 0);
      g.fillTriangle(w / 2, -4, w / 2 + 7, 0, w / 2 - 6, 0);
      g.fillStyle(C.wood, 1);
      g.fillEllipse(0, -h, w, T * 0.2);
      g.fillStyle(C.woodDark, 1);
      g.fillEllipse(0, -h, w * 0.5, T * 0.08);
      g.fillStyle(C.leafLight, 1);
      g.fillEllipse(w * 0.15, -h - 8, 12, 7);
      g.lineStyle(2, C.leaf, 1);
      g.lineBetween(w * 0.05, -h - 1, w * 0.12, -h - 7);
      eyes(g, 0, -h * 0.55, w * 0.2, 4, asleep);
      if (!asleep) {
        g.lineStyle(2, C.ink, 1);
        g.lineBetween(-5, -h * 0.28, 5, -h * 0.28);
      }
      break;
    }
    case 'christoffel': {
      // The big old bramble king: a huge thorny bush with a mossy beard
      const r = T * 0.8;
      const cy = -r - (frame ? 4 : 0);
      g.fillStyle(C.shadow, 0.2);
      g.fillEllipse(0, 0, r * 2.2, r * 0.5);
      g.fillStyle(C.treeDark, 1);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        g.fillTriangle(Math.cos(a - 0.15) * r * 0.9, cy + Math.sin(a - 0.15) * r * 0.9, Math.cos(a + 0.15) * r * 0.9, cy + Math.sin(a + 0.15) * r * 0.9, Math.cos(a) * r * 1.3, cy + Math.sin(a) * r * 1.3);
      }
      g.fillCircle(0, cy, r);
      g.fillStyle(C.bush, 1);
      g.fillCircle(-r * 0.3, cy - r * 0.35, r * 0.45);
      g.fillCircle(r * 0.4, cy - r * 0.2, r * 0.4);
      // Crown of thorns
      g.fillStyle(C.gold, 1);
      for (let i = -2; i <= 2; i++) g.fillTriangle(i * 8 - 5, cy - r * 0.85, i * 8 + 5, cy - r * 0.85, i * 8, cy - r * 1.25);
      // Mossy beard
      g.fillStyle(C.moss, 1);
      g.fillEllipse(0, cy + r * 0.55, r * 1.1, r * 0.55);
      g.fillStyle(C.berry, 1);
      for (const [x, y] of [[-0.6, 0.1], [0.65, 0.25], [0.2, -0.55], [-0.2, 0.4]]) g.fillCircle(x * r, cy + y * r, 3.5);
      eyes(g, 0, cy - r * 0.05, r * 0.3, r * 0.14, asleep);
      break;
    }
  }
}

/** A small health bar above a monster, shown once it has been hit. */
export function drawHpBar(g: G, frac: number, w: number) {
  g.clear();
  g.fillStyle(C.ink, 0.55);
  g.fillRoundedRect(-w / 2 - 1, -1, w + 2, 6, 3);
  g.fillStyle(frac > 0.5 ? 0x7cc95a : frac > 0.25 ? C.gold : C.roof, 1);
  g.fillRoundedRect(-w / 2, 0, Math.max(2, w * frac), 4, 2);
}

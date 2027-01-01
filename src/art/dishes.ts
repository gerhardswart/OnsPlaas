import Phaser from 'phaser';
import { C } from './palette';
import { drawCat } from './cats';
import { drawItem } from './icons';
import { catDef } from '../game/cats';
import type { ItemId } from '../game/items';

type G = Phaser.GameObjects.Graphics;

/** Plates, the sink and the cat café. Everything for washing up and serving. */

const at = (g: G, x: number, y: number, s: number, draw: () => void) => {
  g.save();
  g.translateCanvas(x, y);
  g.scaleCanvas(s, s);
  draw();
  g.restore();
};

/** Plates to wash on the kitchen map, beside the sink, with foam in the water. In the space of the sink's tiles. */
export function drawPile(g: G, piles: number) {
  for (let p = 0; p < piles; p++) {
    for (let i = 0; i < 3; i++) {
      const x = -4 + (p ? 1.5 : 0);
      const y = 46 - (p * 3 + i) * 4.5;
      g.fillStyle(0xbfd3de, 1);
      g.fillEllipse(x, y + 1.6, 35, 10);
      g.fillStyle(C.white, 1);
      g.fillEllipse(x, y, 35, 9);
    }
  }
  const top = 46 - (piles * 3 - 1) * 4.5;
  g.fillStyle(0xb5702f, 1);
  g.fillEllipse(-6, top - 0.5, 11, 3.4);
  g.fillStyle(C.berry, 0.8);
  g.fillEllipse(4, top + 0.8, 6, 2.2);
  g.fillStyle(C.white, 0.95);
  for (const [x, y, r] of [[27, 46, 5], [34, 43, 6.5], [42, 46, 5], [56, 45, 5], [62, 47, 4]]) g.fillCircle(x, y, r);
  g.fillStyle(C.glass, 0.9);
  for (const [x, y, r] of [[35, 44, 4], [57, 46, 3]]) g.fillCircle(x, y, r);
}

/** The café on the kitchen map: a round table on a pink rug with cats waiting. (cx, 0) is the top middle of its tiles. */
export function drawCafe(g: G, cx: number) {
  const cy = 52;
  g.fillStyle(0xe8b9a8, 1);
  g.fillEllipse(cx, cy, 142, 88);
  g.fillStyle(0xf6ddd0, 1);
  g.fillEllipse(cx, cy, 128, 76);
  const cat = (id: string, x: number, y: number, flip: number, cushion: number) => {
    g.fillStyle(cushion, 1);
    g.fillEllipse(x, y, 32, 12);
    g.save();
    g.translateCanvas(x, y);
    g.scaleCanvas(flip, 1);
    drawCat(g, catDef(id)!.coat, 'sit', 3);
    g.restore();
  };
  cat('vlekkie', cx, cy - 20, 1, 0x2fa58a);
  g.fillStyle(C.woodDark, 1);
  g.fillEllipse(cx, cy + 24, 30, 8);
  g.fillRect(cx - 5, cy, 10, 24);
  g.fillStyle(C.wood, 1);
  g.fillEllipse(cx, cy + 2, 66, 28);
  g.fillStyle(C.cream, 1);
  g.fillEllipse(cx, cy - 2, 66, 27);
  at(g, cx - 12, cy - 17, 0.5, () => drawItem(g, 'biscuit'));
  cat('mielie', cx - 49, cy + 8, 1, 0x9a5ee0);
}

export const PLATE_BOX = { x: -52, y: -48, w: 104, h: 72 };

/** A treat on its plate, seen from the front. The plate's middle is at (0, 0), 92 wide. */
export function drawPlate(g: G, treat: ItemId | null) {
  g.fillStyle(C.shadow, 0.14);
  g.fillEllipse(0, 5, 94, 26);
  g.fillStyle(0xcfdde4, 1);
  g.fillEllipse(0, 2, 92, 26);
  g.fillStyle(C.white, 1);
  g.fillEllipse(0, 0, 92, 25);
  g.fillStyle(0xe6eef2, 1);
  g.fillEllipse(0, 0, 66, 16);
  if (treat) at(g, -27, -43, 1.12, () => drawItem(g, treat));
}

export const TABLE_BOX = { x: -72, y: -22, w: 144, h: 52 };

/** A little round café table. The middle of its top is at (0, 0). */
export function drawTable(g: G) {
  g.fillStyle(C.shadow, 0.12);
  g.fillEllipse(0, 14, 140, 26);
  g.fillStyle(C.woodDark, 1);
  g.fillEllipse(0, 7, 136, 32);
  g.fillStyle(C.wood, 1);
  g.fillEllipse(0, 0, 136, 32);
  g.fillStyle(C.white, 0.1);
  g.fillEllipse(-14, -4, 84, 14);
}

export const DISH_BOX = { x: -104, y: -104, w: 208, h: 212 };

/** A plate held up in the sink, from the front: 200 across, its middle at (0, 0). */
export function drawDishFront(g: G) {
  g.fillStyle(0xbfd3de, 1);
  g.fillCircle(0, 4, 100);
  g.fillStyle(C.white, 1);
  g.fillCircle(0, 0, 100);
  g.fillStyle(0xe6eef2, 1);
  g.fillCircle(0, 0, 70);
  g.fillStyle(C.white, 0.7);
  g.fillEllipse(-28, -32, 36, 20);
}

export const SPONGE_BOX = { x: -32, y: -24, w: 64, h: 50 };

export function drawSponge(g: G) {
  g.fillStyle(C.shadow, 0.15);
  g.fillRoundedRect(-28, -16, 56, 38, 9);
  g.fillStyle(C.gold, 1);
  g.fillRoundedRect(-28, -20, 56, 38, 9);
  g.fillStyle(0x3f9a4a, 1);
  g.fillRoundedRect(-28, -20, 56, 13, 6);
  g.fillStyle(0xd9a92a, 1);
  for (const [x, y] of [[-16, 2], [-2, 9], [10, 0], [18, 10]]) g.fillCircle(x, y, 2.6);
}

/** A soap bubble. */
export function drawBubble(g: G, x: number, y: number, r: number, alpha = 1) {
  g.fillStyle(C.white, 0.85 * alpha);
  g.fillCircle(x, y, r);
  g.fillStyle(C.glass, 0.95 * alpha);
  g.fillCircle(x + r * 0.13, y + r * 0.13, r * 0.72);
  g.fillStyle(C.white, alpha);
  g.fillCircle(x - r * 0.35, y - r * 0.35, r * 0.2);
}

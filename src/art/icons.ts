import Phaser from 'phaser';
import { C } from './palette';
import { drawCrop } from './world';
import { TILE } from '../config';
import { ItemId } from '../game/items';

type G = Phaser.GameObjects.Graphics;

/** Fish facing right inside a 48 x 48 box. */
export function drawFish(g: G, golden = false) {
  const body = golden ? C.gold : 0x7fb2d6;
  const fin = golden ? 0xd9a21f : 0x5f93ba;
  g.fillStyle(fin, 1);
  g.fillTriangle(8, 14, 8, 34, 18, 24);
  g.fillStyle(body, 1);
  g.fillEllipse(27, 24, 28, 17);
  g.fillStyle(fin, 1);
  g.fillTriangle(22, 16, 30, 11, 32, 18);
  g.fillStyle(C.white, golden ? 0.7 : 0.45);
  g.fillEllipse(29, 21, 12, 4);
  g.fillStyle(C.ink, 1);
  g.fillCircle(35, 22, 2.2);
  if (golden) {
    g.fillStyle(C.white, 0.9);
    g.fillCircle(40, 10, 2);
    g.fillCircle(12, 8, 1.5);
  }
}

/** Draw any storehouse item into a 48 x 48 box. */
export function drawItem(g: G, id: ItemId) {
  if (id === 'fish' || id === 'goldfish') drawFish(g, id === 'goldfish');
  else drawCrop(g, id, 2);
}

/** Place an item icon centred at (x, y), `size` wide. */
export function itemIcon(scene: Phaser.Scene, id: ItemId, x: number, y: number, size: number) {
  const g = scene.add.graphics();
  drawItem(g, id);
  const s = size / TILE;
  g.setScale(s).setPosition(x - (TILE * s) / 2, y - (TILE * s) / 2);
  return g;
}

export function drawHeart(g: G, cx: number, cy: number, size: number, color: number = C.berry) {
  const r = size * 0.27;
  g.fillStyle(color, 1);
  g.fillCircle(cx - r * 0.95, cy - r * 0.4, r);
  g.fillCircle(cx + r * 0.95, cy - r * 0.4, r);
  g.fillTriangle(cx - r * 1.9, cy - r * 0.15, cx + r * 1.9, cy - r * 0.15, cx, cy + size * 0.45);
  g.fillStyle(C.white, 0.55);
  g.fillCircle(cx - r * 1.1, cy - r * 0.7, r * 0.3);
}

/** Watering can centred at (cx, cy). */
export function drawCan(g: G, cx: number, cy: number, size: number) {
  const s = size / 48;
  const X = (v: number) => cx + (v - 24) * s;
  const Y = (v: number) => cy + (v - 24) * s;
  g.fillStyle(0x6a9fc9, 1);
  g.fillTriangle(X(30), Y(26), X(44), Y(12), X(46), Y(16));
  g.fillRoundedRect(X(10), Y(18), 24 * s, 22 * s, 5 * s);
  g.lineStyle(4 * s, 0x4f7fa6, 1);
  g.strokeCircle(X(22), Y(17), 8 * s);
  g.fillStyle(0x8cbbe0, 1);
  g.fillRect(X(12), Y(22), 20 * s, 4 * s);
  g.fillStyle(0x4f7fa6, 1);
  g.fillCircle(X(45), Y(14), 3.5 * s);
}

/** Wooden crate for the storehouse button. */
export function drawCrate(g: G, cx: number, cy: number, size: number) {
  const s = size / 48;
  const x = cx - 18 * s;
  const y = cy - 14 * s;
  g.fillStyle(C.wood, 1);
  g.fillRoundedRect(x, y, 36 * s, 28 * s, 3 * s);
  g.fillStyle(C.woodDark, 1);
  g.fillRect(x, y + 9 * s, 36 * s, 2.5 * s);
  g.fillRect(x, y + 18 * s, 36 * s, 2.5 * s);
  g.fillRect(x + 3 * s, y, 3 * s, 28 * s);
  g.fillRect(x + 30 * s, y, 3 * s, 28 * s);
  g.fillStyle(C.carrot, 1);
  g.fillCircle(cx - 6 * s, y - 2 * s, 5 * s);
  g.fillStyle(C.berry, 1);
  g.fillCircle(cx + 5 * s, y - 3 * s, 5 * s);
  g.fillStyle(C.leaf, 1);
  g.fillCircle(cx, y - 6 * s, 4 * s);
}

/** A water drop, for "needs water" markers. */
export function drawDrop(g: G, cx: number, cy: number, size: number) {
  g.fillStyle(0x4aa3d8, 1);
  g.fillCircle(cx, cy + size * 0.12, size * 0.32);
  g.fillTriangle(cx - size * 0.28, cy, cx + size * 0.28, cy, cx, cy - size * 0.45);
  g.fillStyle(C.white, 0.7);
  g.fillCircle(cx - size * 0.1, cy + size * 0.05, size * 0.08);
}

import Phaser from 'phaser';
import { C } from './palette';
import { drawCrop, drawCob } from './world';
import { TILE } from '../config';
import { ItemId, CropKind } from '../game/items';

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
  switch (id) {
    case 'fish':
    case 'goldfish':
      return drawFish(g, id === 'goldfish');
    case 'corn':
      return drawCob(g, 24, 24, 42);
    case 'egg':
      return drawEggs(g);
    case 'wool':
      return drawWool(g);
    case 'biscuit':
      return drawBiscuits(g);
    case 'crunchy':
      return drawCrunchies(g);
    case 'tart':
      return drawPie(g);
    case 'puree':
      return drawBowl(g, 0xf0a030, false);
    case 'custard':
      return drawCustard(g);
    case 'fishcake':
      return drawFishCake(g);
    case 'pancake':
      return drawPancakes(g);
    case 'bark':
      return drawBark(g);
    case 'prickle':
      return drawPrickles(g);
    case 'fluff':
      return drawFluff(g);
    case 'pebble':
      return drawPebbles(g);
    case 'bell':
      return drawBell(g);
    default:
      return drawCrop(g, id, 2);
  }
}

function drawEggs(g: G) {
  g.fillStyle(C.strawLine, 1);
  g.fillEllipse(24, 34, 38, 14);
  g.fillStyle(C.straw, 1);
  g.fillEllipse(24, 32, 34, 10);
  for (const [x, y, c] of [[16, 25, 0xfffaf0], [31, 24, 0xf3dcc0], [24, 20, 0xfffaf0]] as const) {
    g.fillStyle(c, 1);
    g.fillEllipse(x, y, 13, 16);
    g.fillStyle(C.white, 0.8);
    g.fillCircle(x - 2, y - 4, 2);
  }
}

function drawWool(g: G) {
  g.fillStyle(0xd9cdb8, 1);
  g.fillCircle(24, 28, 15);
  g.fillStyle(0xf7f1e6, 1);
  for (const [x, y, r] of [[16, 24, 8], [24, 18, 9], [32, 24, 8], [20, 31, 8], [29, 31, 8]] as const) g.fillCircle(x, y, r);
  g.lineStyle(2, C.roof, 1);
  g.lineBetween(14, 36, 34, 36);
}

/** Two fish-shaped biscuits. */
function drawBiscuits(g: G) {
  for (const [x, y, flip] of [[22, 30, 1], [27, 20, -1]] as const) {
    g.fillStyle(0xb5702f, 1);
    g.fillEllipse(x + 1, y + 2, 26, 14);
    g.fillTriangle(x - 13 * flip, y + 2, x - 21 * flip, y - 5, x - 21 * flip, y + 9);
    g.fillStyle(0xe0a85e, 1);
    g.fillEllipse(x, y, 26, 14);
    g.fillTriangle(x - 12 * flip, y, x - 20 * flip, y - 7, x - 20 * flip, y + 7);
    g.fillStyle(0x8a5524, 1);
    g.fillCircle(x + 7 * flip, y - 1, 1.8);
    g.fillCircle(x - 2 * flip, y + 2, 1.2);
    g.fillCircle(x + 1 * flip, y - 3, 1.2);
  }
}

/** A little dish of crunchy orange kibble. */
function drawCrunchies(g: G) {
  g.fillStyle(0xc8553d, 1);
  g.fillEllipse(24, 33, 38, 14);
  g.fillStyle(0xe06a4f, 1);
  g.fillEllipse(24, 30, 36, 11);
  for (const [x, y] of [[14, 27], [20, 24], [27, 25], [34, 27], [17, 30], [24, 29], [31, 30], [23, 21]] as const) {
    g.fillStyle(0xb8601e, 1);
    g.fillCircle(x + 0.8, y + 0.8, 4);
    g.fillStyle(C.carrot, 1);
    g.fillCircle(x, y, 4);
    g.fillStyle(C.white, 0.45);
    g.fillCircle(x - 1.3, y - 1.3, 1.2);
  }
}

/** Two curls of bark from Knorstomp. */
function drawBark(g: G) {
  for (const [x, y, a] of [[18, 28, -0.35], [29, 24, 0.3]] as const) {
    const c = Math.cos(a), sn = Math.sin(a);
    const pt = (px: number, py: number) => ({ x: x + px * c - py * sn, y: y + px * sn + py * c });
    g.fillStyle(0x6b4428, 1);
    g.fillPoints([pt(-6, -14), pt(6, -14), pt(7, 14), pt(-7, 14)] as Phaser.Math.Vector2[], true);
    g.fillStyle(0x8a5d33, 1);
    g.fillPoints([pt(-4, -13), pt(5, -13), pt(5, 13), pt(-5, 13)] as Phaser.Math.Vector2[], true);
    g.lineStyle(1.6, 0x5a3820, 1);
    g.lineBetween(pt(-1, -11).x, pt(-1, -11).y, pt(-2, 11).x, pt(-2, 11).y);
    g.lineBetween(pt(2.5, -9).x, pt(2.5, -9).y, pt(3, 6).x, pt(3, 6).y);
  }
}

/** A little bundle of green prickles from Doringbol. */
function drawPrickles(g: G) {
  g.fillStyle(0x4e8f3e, 1);
  for (const [x, y, a] of [[16, 30, -0.5], [24, 28, 0], [32, 30, 0.5], [20, 33, -0.2], [28, 33, 0.25]] as const) {
    const dx = Math.sin(a) * 18, dy = -Math.cos(a) * 18;
    g.fillTriangle(x - 3, y, x + 3, y, x + dx, y + dy);
  }
  g.fillStyle(0xd9c27a, 1);
  g.fillRoundedRect(13, 31, 22, 6, 3);
  g.fillStyle(C.roof, 1);
  g.fillRect(22, 30, 4, 8);
}

/** A soft tuft of thistle fluff from Distelspringer. */
function drawFluff(g: G) {
  g.lineStyle(1.4, 0xd8cde6, 1);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.lineBetween(24, 24, 24 + Math.cos(a) * 15, 24 + Math.sin(a) * 15);
  }
  g.fillStyle(0xf6f0fb, 1);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.fillCircle(24 + Math.cos(a) * 15, 24 + Math.sin(a) * 15, 3.2);
  }
  g.fillStyle(0xb48ad6, 1);
  g.fillCircle(24, 24, 5);
  g.fillStyle(0x6a9a4a, 1);
  g.fillRect(23, 29, 2, 12);
}

/** Three shiny pebbles. */
function drawPebbles(g: G) {
  for (const [x, y, w, h, c] of [[17, 31, 16, 11, 0x7fb2d6], [31, 32, 15, 10, 0xb48ad6], [24, 22, 15, 12, 0x6cc0a8]] as const) {
    g.fillStyle(0x000000, 0.12);
    g.fillEllipse(x + 1, y + 2, w, h);
    g.fillStyle(c, 1);
    g.fillEllipse(x, y, w, h);
    g.fillStyle(C.white, 0.75);
    g.fillEllipse(x - w * 0.18, y - h * 0.2, w * 0.3, h * 0.22);
  }
  g.fillStyle(C.white, 0.95);
  g.fillCircle(37, 15, 1.8);
  g.fillCircle(11, 20, 1.3);
}

/** Christoffel's Golden bell, for the Cat Lord's palace. */
function drawBell(g: G) {
  g.fillStyle(0xc0392b, 1);
  g.fillRoundedRect(19, 6, 10, 6, 3);
  g.fillStyle(0xd9a21f, 1);
  g.fillPoints([{ x: 24, y: 10 }, { x: 34, y: 16 }, { x: 37, y: 34 }, { x: 11, y: 34 }, { x: 14, y: 16 }] as Phaser.Math.Vector2[], true);
  g.fillStyle(C.gold, 1);
  g.fillPoints([{ x: 24, y: 11 }, { x: 32, y: 17 }, { x: 34, y: 32 }, { x: 14, y: 32 }, { x: 16, y: 17 }] as Phaser.Math.Vector2[], true);
  g.fillStyle(0xd9a21f, 1);
  g.fillRoundedRect(9, 32, 30, 5, 2.5);
  g.fillCircle(24, 39, 3.5);
  g.fillStyle(C.white, 0.6);
  g.fillEllipse(19, 20, 4, 9);
  g.fillStyle(C.white, 0.95);
  g.fillCircle(38, 10, 1.8);
}

/** A cup of egg custard with a caramel top. */
function drawCustard(g: G) {
  g.fillStyle(0x5b8fb8, 1);
  g.fillRoundedRect(11, 20, 26, 20, 6);
  g.fillStyle(0x6ea6d0, 1);
  g.fillEllipse(24, 21, 28, 9);
  g.fillStyle(0xf6d77a, 1);
  g.fillEllipse(24, 20, 24, 7);
  g.fillStyle(0xc98a2e, 1);
  g.fillEllipse(24, 19, 15, 4);
  g.fillStyle(C.white, 0.5);
  g.fillRoundedRect(14, 25, 4, 11, 2);
}

/** A stack of pancakes with butter and a berry. */
function drawPancakes(g: G) {
  g.fillStyle(0x6ea6d0, 1);
  g.fillEllipse(24, 37, 42, 11);
  for (const y of [34, 28, 22]) {
    g.fillStyle(0xc98a3e, 1);
    g.fillEllipse(24, y, 33, 12);
    g.fillStyle(0xecba6c, 1);
    g.fillEllipse(24, y - 2.5, 33, 11);
  }
  g.fillStyle(C.corn, 1);
  g.fillRoundedRect(20, 14, 10, 6, 2);
  g.fillStyle(C.berry, 1);
  g.fillCircle(15, 19, 3);
}

/** A round golden cake with a little fish on top. */
function drawFishCake(g: G) {
  g.fillStyle(0xd9a21f, 1);
  g.fillRoundedRect(8, 22, 32, 16, 7);
  g.fillStyle(C.gold, 1);
  g.fillEllipse(24, 22, 32, 12);
  g.fillStyle(C.cream, 1);
  for (const x of [12, 18, 24, 30, 36]) g.fillCircle(x, 27, 2.6);
  g.fillStyle(0xf28c28, 1);
  g.fillEllipse(25, 18, 15, 8);
  g.fillTriangle(17, 18, 12, 14, 12, 22);
  g.fillStyle(C.ink, 1);
  g.fillCircle(29, 17, 1.3);
  g.fillStyle(C.white, 0.9);
  g.fillCircle(38, 12, 1.8);
  g.fillCircle(10, 10, 1.3);
}

function drawBowl(g: G, soup: number, chunks: boolean) {
  g.fillStyle(0x5b8fb8, 1);
  g.fillEllipse(24, 26, 38, 14);
  g.fillStyle(soup, 1);
  g.fillEllipse(24, 25, 32, 10);
  if (chunks) {
    g.fillStyle(C.carrot, 1);
    g.fillCircle(17, 25, 2.6);
    g.fillCircle(28, 23, 2.6);
    g.fillStyle(C.leaf, 1);
    g.fillCircle(23, 26, 2);
  } else {
    g.fillStyle(C.cream, 0.9);
    g.fillEllipse(26, 24, 10, 3);
  }
  g.fillStyle(0x6ea6d0, 1);
  g.slice(24, 26, 19, 0, Math.PI, false);
  g.fillPath();
  g.fillStyle(C.white, 0.5);
  g.fillEllipse(14, 32, 6, 3);
  g.fillStyle(C.white, 0.7);
  g.fillCircle(20, 13, 2);
  g.fillCircle(27, 9, 2.5);
}

function drawPie(g: G) {
  g.fillStyle(0xb5702f, 1);
  g.fillEllipse(24, 30, 40, 16);
  g.fillStyle(0xe3a85c, 1);
  g.fillEllipse(24, 26, 38, 15);
  g.fillStyle(C.berry, 1);
  g.fillEllipse(24, 25, 28, 9);
  g.lineStyle(3, 0xe3a85c, 1);
  g.lineBetween(14, 25, 34, 25);
  g.lineBetween(24, 21, 24, 29);
  g.lineBetween(17, 22, 31, 28);
  g.lineBetween(17, 28, 31, 22);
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

/** A small burlap seed bag with the chosen crop on its label, centred at (cx, cy). */
export function drawSeedBag(g: G, cx: number, cy: number, size: number, crop: CropKind) {
  const s = size / 48;
  g.fillStyle(0xb08a5a, 1);
  g.fillRoundedRect(cx - 15 * s, cy - 10 * s, 30 * s, 28 * s, 8 * s);
  g.fillStyle(0x9a7548, 1);
  g.fillTriangle(cx - 12 * s, cy - 10 * s, cx + 12 * s, cy - 10 * s, cx, cy - 2 * s);
  g.fillStyle(0xc9a26e, 1);
  g.fillEllipse(cx, cy - 14 * s, 22 * s, 9 * s);
  g.fillStyle(C.roof, 1);
  g.fillRect(cx - 9 * s, cy - 12 * s, 18 * s, 3 * s);
  g.fillStyle(C.cream, 1);
  g.fillCircle(cx, cy + 5 * s, 9 * s);
  const col: Record<CropKind, number> = { carrot: C.carrot, wheat: C.wheat, berry: C.berry, pumpkin: C.pumpkin, corn: C.corn };
  g.fillStyle(col[crop], 1);
  g.fillCircle(cx, cy + 5 * s, 5.5 * s);
  g.fillStyle(C.leaf, 1);
  g.fillCircle(cx + 3 * s, cy, 2.5 * s);
}

/** A small scythe for harvesting, centred at (cx, cy). */
export function drawScythe(g: G, cx: number, cy: number, size: number) {
  const s = size / 48;
  const X = (v: number) => cx + (v - 24) * s;
  const Y = (v: number) => cy + (v - 24) * s;
  // Curved blade
  g.fillStyle(0xaab4bc, 1);
  g.beginPath();
  g.moveTo(X(30), Y(8));
  g.lineTo(X(6), Y(12));
  g.lineTo(X(4), Y(18));
  g.lineTo(X(14), Y(14));
  g.lineTo(X(31), Y(13));
  g.closePath();
  g.fillPath();
  g.fillStyle(0xe4eaee, 1);
  g.fillTriangle(X(28), Y(9), X(8), Y(12.5), X(10), Y(14));
  // Handle with a grip
  g.lineStyle(4 * s, C.trunk, 1);
  g.lineBetween(X(30), Y(8), X(38), Y(44));
  g.lineStyle(3 * s, C.wood, 1);
  g.lineBetween(X(34), Y(26), X(41), Y(24));
}

/** Wooden crate for the storehouse button. */
/** A wooden practice sword, point up. */
export function drawSword(g: G, cx: number, cy: number, size: number) {
  const s = size / 48;
  const X = (v: number) => cx + (v - 24) * s;
  const Y = (v: number) => cy + (v - 24) * s;
  // Blade with a light edge
  g.fillStyle(0xd9b07a, 1);
  g.fillTriangle(X(20), Y(10), X(28), Y(10), X(24), Y(2));
  g.fillRect(X(20), Y(10), 8 * s, 22 * s);
  g.fillStyle(0xf2d7a8, 1);
  g.fillRect(X(21.5), Y(8), 2.5 * s, 23 * s);
  // Crossguard, grip and pommel
  g.fillStyle(C.woodDark, 1);
  g.fillRoundedRect(X(13), Y(32), 22 * s, 5 * s, 2 * s);
  g.fillStyle(C.trunk, 1);
  g.fillRect(X(21.5), Y(37), 5 * s, 8 * s);
  g.fillStyle(C.gold, 1);
  g.fillCircle(X(24), Y(46), 3.2 * s);
}

/** A bow, bulging to the right, with its string on the left. */
export function drawBow(g: G, cx: number, cy: number, size: number) {
  const s = size / 48;
  const X = (v: number) => cx + (v - 24) * s;
  const Y = (v: number) => cy + (v - 24) * s;
  g.lineStyle(1.6 * s, 0xf3ead8, 1);
  g.lineBetween(X(18), Y(5), X(18), Y(43));
  g.lineStyle(5 * s, C.woodDark, 1);
  g.beginPath();
  g.arc(X(12), Y(24), 21 * s, -1.1, 1.1, false);
  g.strokePath();
  g.lineStyle(3 * s, C.wood, 1);
  g.beginPath();
  g.arc(X(12), Y(24), 21 * s, -0.9, 0.9, false);
  g.strokePath();
  g.fillStyle(C.trunk, 1);
  g.fillRoundedRect(X(30), Y(20), 5 * s, 8 * s, 2 * s);
}

/** An arrow pointing right, centred on (0, 0). */
export function drawArrow(g: G, len: number) {
  g.lineStyle(2.5, C.trunk, 1);
  g.lineBetween(-len / 2, 0, len / 2 - 4, 0);
  g.fillStyle(0xaab4bc, 1);
  g.fillTriangle(len / 2, 0, len / 2 - 8, -4, len / 2 - 8, 4);
  g.fillStyle(C.cream, 1);
  g.fillTriangle(-len / 2, 0, -len / 2 + 6, -4, -len / 2 + 2, 0);
  g.fillTriangle(-len / 2, 0, -len / 2 + 6, 4, -len / 2 + 2, 0);
}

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

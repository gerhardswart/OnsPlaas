import Phaser from 'phaser';
import { C } from './palette';
import { drawCat } from './cats';
import { drawFish } from './icons';
import { catDef } from '../game/cats';
import type { CutFood } from '../game/items';

/**
 * The farmhouse kitchen: the room, Koekie the helper in a chef's hat, the bowl, the pot, the oven
 * and the food that flies through the air. Everything here stands still, so bake it (art/bake.ts).
 */
type G = Phaser.GameObjects.Graphics;

/** The room, in CSS pixels. `ct` is the top of the counter, `top` where the window may start. */
export function drawKitchen(g: G, w: number, h: number, ct: number, top: number) {
  g.fillStyle(C.wall, 1);
  g.fillRect(0, 0, w, h);
  g.fillStyle(C.wallShade, 0.55);
  for (let y = 0, r = 0; y < ct; y += 34, r++) for (let x = r % 2 ? -17 : 0; x < w; x += 34) g.fillRoundedRect(x + 1.5, y + 1.5, 31, 31, 4);

  // The window, with the farm outside, and curtains
  const ww = 154;
  const wh = 112;
  const wx = w / 2 - ww / 2;
  const wy = top + 16;
  g.fillStyle(C.woodDark, 1);
  g.fillRoundedRect(wx - 9, wy - 9, ww + 18, wh + 18, 10);
  g.fillStyle(C.window, 1);
  g.fillRect(wx, wy, ww, wh);
  g.fillStyle(C.white, 0.8);
  g.fillEllipse(wx + 45, wy + 26, 40, 12);
  g.fillEllipse(wx + 60, wy + 21, 24, 13);
  g.fillStyle(C.grassA, 1);
  g.fillRect(wx, wy + 74, ww, wh - 74);
  g.fillStyle(C.treeMid, 1);
  g.fillCircle(wx + 118, wy + 58, 19);
  g.fillStyle(C.trunk, 1);
  g.fillRect(wx + 115, wy + 74, 6, 14);
  g.fillStyle(C.soil, 1);
  g.fillRoundedRect(wx + 28, wy + 88, 62, 15, 4);
  g.fillStyle(C.cream, 1);
  g.fillRect(wx + ww / 2 - 3, wy, 6, wh);
  g.fillRect(wx, wy + wh / 2 - 3, ww, 6);
  g.fillStyle(C.roof, 1);
  g.fillTriangle(wx - 9, wy - 9, wx + 46, wy - 9, wx - 9, wy + 84);
  g.fillTriangle(wx + ww + 9, wy - 9, wx + ww - 46, wy - 9, wx + ww + 9, wy + 84);
  g.fillStyle(C.roofDark, 1);
  g.fillRoundedRect(wx - 16, wy - 16, ww + 32, 11, 5);
  g.fillStyle(C.woodDark, 1);
  g.fillRoundedRect(wx - 16, wy + wh + 4, ww + 32, 10, 4);

  // Shelves with jars, as many as fit beside the window
  const jars = [[C.carrot, C.berry], [C.corn, C.leaf], [C.pumpkin, C.wheat], [C.flowerPink, C.water]];
  const gap = w < 500 ? w / 2 - 49 : 170;
  for (let i = 0; i < 4; i++) {
    const cx = w / 2 + (i % 2 ? 1 : -1) * gap * (1 + Math.floor(i / 2) * 0.8);
    if (cx < 46 || cx > w - 46) continue;
    const sx = cx - 41;
    const sy = wy + 98;
    g.fillStyle(C.woodDark, 1);
    g.fillRoundedRect(sx, sy, 82, 9, 4);
    jars[i].forEach((c, j) => {
      const x = sx + 8 + j * 36;
      g.fillStyle(C.glass, 1);
      g.fillRoundedRect(x, sy - 40, 30, 40, 7);
      g.fillStyle(c, 1);
      g.fillRoundedRect(x + 3, sy - 26, 24, 23, 5);
      g.fillStyle(C.wood, 1);
      g.fillRoundedRect(x + 2, sy - 46, 26, 9, 3);
    });
  }

  // The counter, with cupboards under it
  g.fillStyle(C.woodDark, 1);
  g.fillRect(0, ct, w, h - ct);
  const n = Math.max(2, Math.round(w / 130));
  const cw = w / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle(0x9a6a3c, 1);
    g.fillRoundedRect(i * cw + 4, ct + 40, cw - 8, Math.max(20, h - ct - 46), 10);
    g.fillStyle(C.gold, 1);
    g.fillCircle((i + 0.5) * cw, ct + 56, 5);
  }
  g.fillStyle(C.wood, 1);
  g.fillRect(0, ct - 22, w, 48);
  g.fillStyle(0xcf9a66, 1);
  g.fillRect(0, ct - 22, w, 22);
}

export type ChefPose = 'sit' | 'throw' | 'happy';
export const CHEF_BOX = { x: -24, y: -48, w: 48, h: 54 };

/** Koekie, the greedy cat, as the kitchen helper. Feet at (0, 0), about 45 tall. */
export function drawChef(g: G, pose: ChefPose) {
  const coat = catDef('koekie')!.coat;
  drawCat(g, coat, 'sit', pose === 'happy' ? 4 : 3);
  g.fillStyle(C.white, 1);
  g.fillCircle(-1.4, -39, 3.1);
  g.fillCircle(5.4, -39, 3.1);
  g.fillCircle(2, -41, 3.8);
  g.fillRoundedRect(-2.2, -39, 8.4, 6, 1);
  g.fillStyle(0xe0d5bd, 1);
  g.fillRoundedRect(-2.6, -35, 9.2, 3.4, 1.2);
  if (pose !== 'throw') return;
  for (const [x0, x, y] of [[7, 16, -24], [-7, -14, -25]] as const) {
    g.lineStyle(4.6, coat.body, 1);
    g.lineBetween(x0, -15, x, y);
    g.fillStyle(coat.belly, 1);
    g.fillCircle(x, y, 3.1);
    g.fillStyle(0xf4a9bb, 1);
    g.fillCircle(x, y, 1.4);
  }
}

export const BOWL_BOX = { x: -84, y: -98, w: 168, h: 108 };
/** How full the bowl can look. */
export const BOWL_FULL = 10;

const SPOTS = [[-22, -62], [14, -62], [-46, -65], [40, -65], [-4, -68], [-32, -73], [24, -73], [-4, -78], [-18, -83], [12, -84]];

/** The mixing bowl with `n` (0 to BOWL_FULL) pieces of chopped food in it. Bottom middle at (0, 0). */
export function drawBowl(g: G, food: CutFood, n: number) {
  g.fillStyle(C.shadow, 0.15);
  g.fillEllipse(0, 0, 150, 16);
  g.fillStyle(0x5f93ba, 1);
  g.fillEllipse(0, -60, 156, 34);
  // The pieces at the back first, so the heap looks right
  SPOTS.slice(0, n)
    .sort((a, b) => a[1] - b[1])
    .forEach(([x, y]) => drawPiece(g, food, x, y));
  g.fillStyle(0x7fb2d6, 1);
  g.fillPoints([{ x: -78, y: -58 }, { x: 78, y: -58 }, { x: 42, y: 0 }, { x: -42, y: 0 }] as Phaser.Math.Vector2[], true);
  g.fillStyle(0xa9d0ea, 1);
  g.fillRoundedRect(-80, -62, 160, 9, 4);
}

/** One slice or chunk of chopped food. */
function drawPiece(g: G, food: CutFood, x: number, y: number) {
  const [edge, body, heart] = {
    carrot: [0xcf6f1c, C.carrot, 0xf9b56a],
    berry: [0xb3203a, C.berry, 0xff9aa6],
    pumpkin: [C.pumpkinDark, C.pumpkin, 0xffd08a],
    goldfish: [0xd9a21f, C.gold, 0xfff0b8],
  }[food];
  g.fillStyle(edge, 1);
  g.fillEllipse(x, y + 2, 28, 16);
  g.fillStyle(body, 1);
  g.fillEllipse(x, y, 28, 15);
  g.fillStyle(heart, 1);
  g.fillEllipse(x, y, 12, 6);
}

/** Food in the air, in a 48 x 48 box. */
export function drawFood(g: G, food: CutFood) {
  if (food === 'goldfish') return drawFish(g, true);
  if (food === 'carrot') {
    g.fillStyle(C.leaf, 1);
    g.fillEllipse(18, 9, 7, 15);
    g.fillEllipse(30, 9, 7, 15);
    g.fillStyle(C.leafLight, 1);
    g.fillEllipse(24, 8, 7, 16);
    g.fillStyle(C.carrot, 1);
    g.fillTriangle(13, 17, 35, 17, 24, 47);
    g.fillEllipse(24, 17, 22, 9);
    g.lineStyle(1.6, 0xcf6f1c, 1);
    g.lineBetween(17, 23, 24, 23);
    g.lineBetween(24, 30, 29, 30);
    g.lineBetween(21, 36, 25, 36);
    return;
  }
  if (food === 'berry') {
    g.fillStyle(0xb3203a, 1);
    g.fillCircle(24, 28, 17);
    g.fillStyle(C.berry, 1);
    g.fillCircle(23, 27, 16);
    g.fillStyle(C.white, 0.55);
    g.fillEllipse(17, 21, 7, 5);
    g.fillStyle(C.leaf, 1);
    for (const a of [-1, -0.5, 0, 0.5, 1]) g.fillTriangle(20, 13, 28, 13, 24 + a * 15, 13 + (1 - Math.abs(a)) * 9);
    g.fillRoundedRect(22.5, 4, 3, 10, 1.5);
    return;
  }
  g.fillStyle(C.trunk, 1);
  g.fillRoundedRect(21, 5, 6, 12, 2);
  g.fillStyle(C.pumpkinDark, 1);
  g.fillEllipse(24, 28, 42, 31);
  g.fillStyle(C.pumpkin, 1);
  g.fillEllipse(13, 28, 17, 27);
  g.fillEllipse(35, 28, 17, 27);
  g.fillEllipse(24, 28, 17, 30);
  g.fillStyle(C.white, 0.35);
  g.fillEllipse(20, 21, 4, 9);
}

/** Koekie's ball of wool, in a 48 x 48 box. */
export function drawYarn(g: G) {
  g.fillStyle(0xf07fb0, 1);
  g.fillCircle(24, 24, 18);
  g.lineStyle(2, 0xc9588a, 1);
  g.strokeEllipse(24, 24, 14, 34);
  g.strokeEllipse(24, 24, 25, 34);
  g.strokeEllipse(24, 24, 34, 14);
  g.lineStyle(2.4, 0xf07fb0, 1);
  g.lineBetween(36, 36, 46, 42);
}

/** The pot for stirring, with a radius of 100: its middle at (0, 0), its bottom at y = 85. */
export const POT_BOX = { x: -120, y: -62, w: 240, h: 175 };
export function drawPot(g: G, mix: number) {
  g.fillStyle(C.shadow, 0.15);
  g.fillEllipse(0, 85, 215, 26);
  g.fillStyle(0x5b6670, 1);
  g.fillRoundedRect(-116, 2, 232, 16, 8);
  g.fillRoundedRect(-100, -20, 200, 105, 26);
  g.fillStyle(0x76828c, 1);
  g.fillEllipse(0, -20, 210, 75);
  g.fillStyle(mix, 1);
  g.fillEllipse(0, -18, 185, 60);
}

/** The oven. Top middle at (0, 0). The dial's middle is at (0, OVEN.dial). */
export const OVEN = { w: 222, h: 345, dial: 132, r: 74 };
export const OVEN_BOX = { x: -113, y: -2, w: 226, h: 355 };
export function drawOven(g: G, tray: (g: G) => void) {
  const { w, h } = OVEN;
  g.fillStyle(C.shadow, 0.18);
  g.fillRoundedRect(-w / 2, 6, w, h, 18);
  g.fillStyle(C.roof, 1);
  g.fillRoundedRect(-w / 2, 0, w, h, 18);
  g.fillStyle(C.roofDark, 1);
  g.fillRoundedRect(-w / 2, 0, w, 15, 7);
  g.fillStyle(C.cream, 1);
  g.fillRoundedRect(-92, 27, 184, 124, 14);
  g.fillRoundedRect(-60, 158, 120, 8, 4);
  g.fillStyle(0x3d2a20, 1);
  g.fillRoundedRect(-92, 172, 184, 140, 14);
  g.fillStyle(C.fire, 0.55);
  g.fillRoundedRect(-82, 182, 164, 120, 10);
  g.fillStyle(0x5b6670, 1);
  g.fillRoundedRect(-80, 268, 160, 7, 3);
  tray(g);
}

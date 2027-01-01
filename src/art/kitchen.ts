import Phaser from 'phaser';
import { C } from './palette';
import { drawCat, drawPaw } from './cats';
import { drawFish, drawItem } from './icons';
import { catDef } from '../game/cats';
import { TILE } from '../config';
import { ROOM } from '../world/kitchen';
import { drawCafe } from './dishes';
import { KITCHEN_DOOR_COL, Prop } from '../world/map';
import type { CutFood, ItemId, Recipe } from '../game/items';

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

export type ChefPose = 'sit' | 'throw' | 'happy' | 'walk0' | 'walk1';
/** A chef's hat between a cat's ears, its bottom middle at (x, y). */
function drawHat(g: G, x: number, y: number) {
  g.fillStyle(C.white, 1);
  g.fillCircle(x - 3.4, y - 6, 3.1);
  g.fillCircle(x + 3.4, y - 6, 3.1);
  g.fillCircle(x, y - 8, 3.8);
  g.fillRoundedRect(x - 4.2, y - 6, 8.4, 6, 1);
  g.fillStyle(0xe0d5bd, 1);
  g.fillRoundedRect(x - 4.6, y - 2, 9.2, 3.4, 1.2);
}

export const CHEF_BOX = { x: -24, y: -48, w: 48, h: 54 };

/** Koekie, the greedy cat, as the kitchen helper. Feet at (0, 0), about 45 tall. */
export function drawChef(g: G, pose: ChefPose) {
  const coat = catDef('koekie')!.coat;
  if (pose === 'walk0' || pose === 'walk1') {
    drawCat(g, coat, pose, 3);
    return drawHat(g, 13, -29.5);
  }
  drawCat(g, coat, 'sit', pose === 'happy' ? 4 : 3);
  drawHat(g, 2, -33);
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

/** The bowl that spins in the air, full of mix. Bottom middle at (0, 0); the mix is an ellipse around (0, -60). */
export const SPIN_BOX = { x: -84, y: -84, w: 168, h: 92 };
export function drawSpinBowl(g: G, mix: number) {
  g.fillStyle(0x5f93ba, 1);
  g.fillEllipse(0, -60, 156, 40);
  g.fillStyle(mix, 1);
  g.fillEllipse(0, -60, 140, 31);
  g.fillStyle(0x7fb2d6, 1);
  g.fillPoints([[-78, -58], [-60, -49], [-30, -43], [0, -41], [30, -43], [60, -49], [78, -58], [42, 0], [-42, 0]].map(([x, y]) => ({ x, y })) as Phaser.Math.Vector2[], true);
  g.fillStyle(0xa9d0ea, 1);
  g.fillEllipse(0, 0, 84, 9);
}

/** The oven, with the treat behind glass and a wood fire under it. Top middle at (0, 0). `food` and `fire` are the middles of both. */
export const OVEN = { w: 222, h: 262, food: 95, shelf: 128, fire: { y: 205, top: 168, h: 74, w: 184 } };
export const OVEN_BOX = { x: -113, y: -2, w: 226, h: 272 };
export function drawOven(g: G) {
  const { w, h, fire } = OVEN;
  g.fillStyle(C.shadow, 0.18);
  g.fillRoundedRect(-w / 2, 6, w, h, 18);
  g.fillStyle(C.roof, 1);
  g.fillRoundedRect(-w / 2, 0, w, h, 18);
  g.fillStyle(C.roofDark, 1);
  g.fillRoundedRect(-w / 2, 0, w, 15, 7);
  g.fillStyle(0x3d2a20, 1);
  g.fillRoundedRect(-92, 27, 184, 128, 14);
  g.fillRoundedRect(-92, fire.top, 184, fire.h, 14);
  g.fillStyle(C.fire, 0.4);
  g.fillRoundedRect(-82, 37, 164, 108, 10);
  g.fillStyle(0x8a98a3, 1);
  g.fillRoundedRect(-78, OVEN.shelf, 156, 6, 3);
  // Logs
  for (const [x, y] of [[-44, 234], [4, 234], [-20, 226]] as const) {
    g.fillStyle(C.trunk, 1);
    g.fillRoundedRect(x - 20, y - 5, 58, 11, 5);
    g.fillStyle(C.wood, 1);
    g.fillCircle(x + 34, y + 0.5, 4.4);
  }
}

/** One flame of the fire, its foot at (0, 0), 30 tall. */
export const FLAME_BOX = { x: -13, y: -32, w: 26, h: 42 };
export function drawFlame(g: G) {
  g.fillStyle(C.fire, 1);
  g.fillCircle(0, -3, 11);
  g.fillTriangle(-10.4, -7, 10.4, -7, 2, -31);
  g.fillStyle(C.fireLight, 1);
  g.fillCircle(0, 0, 6);
  g.fillTriangle(-5.6, -2, 5.6, -2, 0, -17);
}

/** Dough seen from above, its middle at (0, 0) and 100 to its edge. */
export const DOUGH_BOX = { x: -106, y: -106, w: 212, h: 216 };
export function drawDough(g: G) {
  g.fillStyle(0xd4b678, 1);
  g.fillEllipse(0, 5, 204, 200);
  g.fillStyle(0xf4dfb0, 1);
  g.fillEllipse(0, 0, 204, 200);
  g.fillStyle(0xfae9c3, 1);
  g.fillEllipse(-4, -5, 176, 170);
}

/** The rolling pin, lying across. Its middle at (0, 0). */
export const PIN_BOX = { x: -136, y: -20, w: 272, h: 48 };
export function drawPin(g: G) {
  g.fillStyle(C.woodDark, 1);
  g.fillRoundedRect(-132, -7, 264, 14, 7);
  g.fillStyle(C.shadow, 0.14);
  g.fillRoundedRect(-104, -10, 208, 36, 13);
  g.fillStyle(C.wood, 1);
  g.fillRoundedRect(-104, -18, 208, 36, 13);
  g.fillStyle(0xd5a272, 1);
  g.fillRoundedRect(-95, -13, 190, 9, 4);
}

/** A frying pan from the side. The pancake lies at (0, -6). */
export const PAN_BOX = { x: -72, y: -18, w: 196, h: 46 };
export function drawPan(g: G) {
  g.fillStyle(0x2b2b30, 1);
  g.fillRoundedRect(50, -5, 70, 11, 5);
  g.fillStyle(0x3a3a42, 1);
  g.fillEllipse(0, 8, 134, 30);
  g.fillStyle(0x2b2b30, 1);
  g.fillEllipse(0, 0, 138, 30);
  g.fillStyle(0x4a4a54, 1);
  g.fillEllipse(0, 0, 122, 22);
}

/** A pancake from the side: golden on top, pale under it. Middle at (0, 0). */
export const PANCAKE_BOX = { x: -52, y: -20, w: 104, h: 42 };
export function drawPancake(g: G) {
  g.fillStyle(0xf3d9a0, 1);
  g.fillEllipse(0, 4, 94, 24);
  g.fillStyle(0xc98a3e, 1);
  g.fillEllipse(0, 1, 94, 24);
  g.fillStyle(0xe9b565, 1);
  g.fillEllipse(0, -2, 92, 22);
  g.fillStyle(0xd99c4a, 1);
  g.fillEllipse(-6, -2, 56, 12);
}

/** The shelf a cat sits on. Its top middle at (0, 0). */
export const SHELF_BOX = { x: -34, y: -4, w: 68, h: 20 };
export function drawShelf(g: G) {
  g.fillStyle(C.woodDark, 1);
  g.fillRoundedRect(-32, -2, 64, 9, 4);
  g.fillTriangle(-20, 6, -8, 6, -20, 15);
  g.fillTriangle(20, 6, 8, 6, 20, 15);
}

/** A storehouse item drawn inside other art, centred at (x, y). */
function item(g: G, id: ItemId, x: number, y: number, size: number) {
  const s = size / 48;
  g.save();
  g.translateCanvas(x - size / 2, y - size / 2);
  g.scaleCanvas(s, s);
  drawItem(g, id);
  g.restore();
}

/** What the cook carries: a basket with the food, or the bowl once something has been done to it. Middle at (0, 0), about 32 wide. */
export function drawDish(g: G, r: Recipe, stepsDone: number) {
  if (!stepsDone) {
    const ids = Object.keys(r.need) as ItemId[];
    ids.slice(0, 2).forEach((id, i, all) => item(g, id, all.length > 1 ? i * 14 - 7 : 0, -5, 20));
    g.fillStyle(C.woodDark, 1);
    g.fillRoundedRect(-15, -1, 30, 14, 4);
    g.fillStyle(C.wood, 1);
    g.fillRoundedRect(-15, -1, 30, 4, 2);
    g.fillRoundedRect(-15, 6, 30, 3, 1.5);
    return;
  }
  if (r.steps[stepsDone - 1] === 'roll') {
    // Flat dough on a board
    g.fillStyle(C.woodDark, 1);
    g.fillRoundedRect(-17, -2, 34, 12, 4);
    g.fillStyle(C.wood, 1);
    g.fillRoundedRect(-17, -5, 34, 12, 4);
    g.fillStyle(0xfae9c3, 1);
    g.fillEllipse(0, 0, 27, 8);
    return;
  }
  const stirred = r.steps.slice(0, stepsDone).includes('stir');
  g.fillStyle(0x5f93ba, 1);
  g.fillEllipse(0, 0, 31, 10);
  g.fillStyle(stirred ? r.mix : r.chop, 1);
  g.fillEllipse(0, -1, 26, 8);
  if (!stirred) for (const [x, y] of [[-6, -3], [6, -3], [0, -5]]) g.fillCircle(x, y, 4.4);
  g.fillStyle(0x7fb2d6, 1);
  g.fillPoints([{ x: -15.5, y: 0 }, { x: 15.5, y: 0 }, { x: 8.5, y: 13 }, { x: -8.5, y: 13 }] as Phaser.Math.Vector2[], true);
}

const T = TILE;
/** The part of the map the kitchen's floor and walls cover, with a little path outside the door. */
export const ROOM_BOX = { x: ROOM.x * T, y: ROOM.y * T, w: ROOM.w * T, h: ROOM.h * T };

/** The kitchen seen from above: the wooden floor, the back wall with its window and sink, the rug and the door mat. */
export function drawRoom(g: G) {
  const X = (t: number) => (ROOM.x + t) * T;
  const Y = (t: number) => (ROOM.y + t) * T;
  const { x: left, w } = ROOM_BOX;
  for (let y = 2; y < ROOM.h; y++) {
    for (let x = 0; x < ROOM.w; x++) {
      g.fillStyle((x + y) % 2 ? 0xd5a56c : 0xdcae77, 1);
      g.fillRect(X(x), Y(y), T, T);
    }
    g.fillStyle(0xc4935b, 0.6);
    g.fillRect(left, Y(y), w, 1.5);
  }
  // The back wall
  g.fillStyle(C.wall, 1);
  g.fillRect(left, Y(0), w, T * 2);
  g.fillStyle(C.wallShade, 0.55);
  for (let r = 0; r < 4; r++) for (let x = r % 2 ? 0 : 12; x < w - 12; x += 24) g.fillRoundedRect(left + x + 1, Y(0) + r * 21 + 1, 22, 19, 3);
  g.fillStyle(C.woodDark, 1);
  g.fillRect(left, Y(2) - 11, w, 11);
  g.fillStyle(C.shadow, 0.12);
  g.fillRect(left, Y(2), w, 10);
  // The window
  const wx = X(3.4);
  const wy = Y(0.2);
  g.fillStyle(C.white, 1);
  g.fillRoundedRect(wx - 5, wy - 5, 112, 66, 6);
  g.fillStyle(C.window, 1);
  g.fillRect(wx, wy, 102, 56);
  g.fillStyle(C.grassA, 1);
  g.fillRect(wx, wy + 39, 102, 17);
  g.fillStyle(C.treeMid, 1);
  g.fillCircle(wx + 76, wy + 30, 12);
  g.fillStyle(C.white, 1);
  g.fillRect(wx + 48.5, wy, 5, 56);
  g.fillStyle(C.roof, 1);
  g.fillTriangle(wx - 5, wy - 5, wx + 29, wy - 5, wx - 5, wy + 42);
  g.fillTriangle(wx + 107, wy - 5, wx + 73, wy - 5, wx + 107, wy + 42);
  // The counter with the sink and two jars
  const cx = X(2.5);
  const cy = Y(1.75);
  g.fillStyle(0xcf9a66, 1);
  g.fillRect(cx, cy, T * 3.5, 27);
  g.fillStyle(C.woodDark, 1);
  g.fillRect(cx, cy + 27, T * 3.5, 29);
  for (let i = 0; i < 3; i++) {
    const dw = (T * 3.5) / 3;
    g.fillStyle(0x9a6a3c, 1);
    g.fillRoundedRect(cx + i * dw + 3, cy + 30, dw - 6, 23, 4);
    g.fillStyle(C.gold, 1);
    g.fillCircle(cx + (i + 0.5) * dw, cy + 36, 2.4);
  }
  g.fillStyle(0x9aa6ae, 1);
  g.fillRoundedRect(cx + 42, cy + 4, 54, 18, 8);
  g.fillStyle(C.waterLight, 1);
  g.fillRoundedRect(cx + 47, cy + 8, 44, 10, 5);
  [C.carrot, C.berry].forEach((c, i) => {
    const x = cx + 118 + i * 22;
    g.fillStyle(C.glass, 1);
    g.fillRoundedRect(x, cy - 12, 17, 25, 4);
    g.fillStyle(c, 1);
    g.fillRoundedRect(x + 2, cy - 3, 13, 14, 3);
    g.fillStyle(C.wood, 1);
    g.fillRoundedRect(x + 1, cy - 16, 15, 6, 2);
  });
  // The rug
  const rx = X(4.5);
  const ry = Y(9.6);
  for (const [c, rw, rh] of [[0x4f7fa6, 152, 100], [C.cream, 133, 86], [0x7fb2d6, 118, 74]] as const) {
    g.fillStyle(c, 1);
    g.fillEllipse(rx, ry, rw, rh);
  }
  drawPaw(g, rx, ry, 46, C.cream);
  // The front wall, with the door open to the path
  const by = Y(ROOM.h);
  g.fillStyle(C.woodDark, 1);
  g.fillRect(left, by - 11, w, 11);
  const dx = KITCHEN_DOOR_COL * T;
  g.fillStyle(C.path, 1);
  g.fillRect(dx, by - 11, T, 11);
  g.fillStyle(C.roof, 1);
  g.fillRoundedRect(dx - 9, by - 50, T + 18, 34, 5);
  drawPaw(g, dx + T / 2, by - 33, 24, C.cream);
}

/** The things in the kitchen, in their own space: top left of their tiles at (0, 0). */
export function drawKitchenProp(g: G, p: Prop) {
  const w = p.w * T;
  const h = p.h * T;
  g.fillStyle(C.shadow, 0.16);
  switch (p.kind) {
    case 'book': {
      const x = w * 0.6;
      g.fillEllipse(x, h - 4, 54, 12);
      g.fillStyle(C.woodDark, 1);
      g.fillRect(x - 4, h - 40, 8, 36);
      g.fillRoundedRect(x - 18, h - 11, 36, 7, 3);
      g.fillStyle(C.wood, 1);
      g.fillRoundedRect(x - 33, h - 46, 66, 9, 3);
      g.fillStyle(C.roof, 1);
      g.fillRoundedRect(x - 31, h - 78, 62, 37, 4);
      g.fillStyle(C.cream, 1);
      g.fillRoundedRect(x - 28, h - 81, 27, 36, 3);
      g.fillRoundedRect(x + 1, h - 81, 27, 36, 3);
      g.fillStyle(0xcdbf9f, 1);
      for (let i = 0; i < 3; i++) g.fillRect(x + 6, h - 73 + i * 8, 17, 2.6);
      item(g, 'tart', x - 14.5, h - 63, 23);
      return;
    }
    case 'oven': {
      const x = w / 2 - 51;
      const y = -2;
      g.fillEllipse(w / 2, h - 2, 106, 13);
      g.fillStyle(C.roof, 1);
      g.fillRoundedRect(x, y, 102, h - y, 7);
      g.fillStyle(0x5b6670, 1);
      g.fillRoundedRect(x, y, 102, 22, 7);
      g.fillStyle(0x3d2a20, 1);
      g.fillEllipse(x + 27, y + 11, 30, 11);
      g.fillEllipse(x + 75, y + 11, 30, 11);
      // The pancake pan
      g.fillStyle(0x2b2b30, 1);
      g.fillRoundedRect(x - 13, y + 6, 26, 4.5, 2);
      g.fillEllipse(x + 27, y + 8, 38, 12);
      g.fillStyle(0x4a4a54, 1);
      g.fillEllipse(x + 27, y + 7.5, 31, 8);
      g.fillStyle(C.cream, 1);
      for (const k of [18, 35, 67, 84]) g.fillCircle(x + k, y + 32, 4);
      g.fillRoundedRect(x + 22, y + 40, 58, 4, 2);
      g.fillStyle(0x3d2a20, 1);
      g.fillRoundedRect(x + 12, y + 47, 78, 42, 6);
      g.fillStyle(C.fire, 0.55);
      g.fillRoundedRect(x + 17, y + 52, 68, 32, 4);
      return;
    }
    case 'choptable':
    case 'decotable':
    case 'mixtable': {
      const x = p.kind !== 'mixtable' ? 14 : w - 134;
      const y = 8;
      g.fillEllipse(x + 60, h - 6, 128, 14);
      g.fillStyle(C.woodDark, 1);
      g.fillRect(x + 6, y + 42, 10, h - y - 48);
      g.fillRect(x + 104, y + 42, 10, h - y - 48);
      g.fillStyle(C.wood, 1);
      g.fillRoundedRect(x, y + 5, 120, 51, 8);
      g.fillStyle(0xcf9a66, 1);
      g.fillRoundedRect(x, y, 120, 46, 8);
      const cx = x + 60;
      const cy = y + 23;
      if (p.kind === 'choptable') {
        g.fillStyle(0xf0cd9b, 1);
        g.fillRoundedRect(cx - 38, cy - 15, 76, 30, 6);
        g.fillStyle(C.woodDark, 1);
        g.fillCircle(cx - 30, cy, 2.8);
        g.fillStyle(0xc9d2d8, 1);
        g.fillRoundedRect(cx + 1, cy - 5, 25, 9, 3);
        g.fillStyle(C.ink, 1);
        g.fillRoundedRect(cx + 25, cy - 4, 14, 6, 2);
      } else if (p.kind === 'decotable') {
        g.fillStyle(C.white, 1);
        g.fillEllipse(cx - 28, cy, 50, 32);
        g.fillStyle(0xe3a85c, 1);
        g.fillEllipse(cx - 28, cy - 2, 38, 24);
        g.fillStyle(0xf5a9b8, 1);
        g.fillEllipse(cx - 28, cy - 3, 29, 17);
        drawPaw(g, cx - 28, cy - 3, 14, C.cream);
        [0xf07fb0, 0x4aa3cf, C.corn].forEach((c, i) => {
          const jx = cx + 8 + i * 16;
          g.fillStyle(C.glass, 1);
          g.fillRoundedRect(jx, cy - 12, 13, 22, 3);
          g.fillStyle(c, 1);
          g.fillRoundedRect(jx + 1.5, cy - 4, 10, 12, 2);
          g.fillStyle(C.wood, 1);
          g.fillRoundedRect(jx + 1, cy - 15, 11, 5, 1.5);
        });
      } else {
        // Dough with the rolling pin, and the bowl
        g.fillStyle(0xfae9c3, 1);
        g.fillEllipse(cx - 27, cy + 1, 42, 26);
        g.fillStyle(C.woodDark, 1);
        g.fillRoundedRect(cx - 56, cy - 2, 58, 4, 2);
        g.fillStyle(0xe0b27c, 1);
        g.fillRoundedRect(cx - 47, cy - 5, 40, 10, 4);
        g.fillStyle(0x5f93ba, 1);
        g.fillEllipse(cx + 32, cy - 5, 40, 11);
        g.fillStyle(0x7fb2d6, 1);
        g.fillPoints([[12, -5], [52, -5], [43, 14], [21, 14]].map(([a, b]) => ({ x: cx + a, y: cy + b })) as Phaser.Math.Vector2[], true);
      }
      return;
    }
    case 'sink':
      return; // part of the room; the plates beside it come and go (art/dishes.ts)
    case 'cafe':
      return drawCafe(g, w / 2);
    default: {
      // A crate of food from the farm
      g.fillEllipse(w / 2, h - 4, 48, 10);
      item(g, p.label === 'Wheat' ? 'wheat' : p.label === 'Corn' ? 'corn' : 'pumpkin', w / 2, 10, 32);
      g.fillStyle(C.woodDark, 1);
      g.fillRoundedRect(1, 15, 46, 29, 4);
      g.fillStyle(C.wood, 1);
      g.fillRoundedRect(1, 15, 46, 8, 3);
      g.fillRoundedRect(1, 28, 46, 7, 3);
    }
  }
}

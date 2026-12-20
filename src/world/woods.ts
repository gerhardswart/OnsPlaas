/**
 * Die Bos, the woods to the left of the farm. Same size as the farm, entered by
 * following the farm path off its left edge. It gets wilder from right to left:
 *
 *   Die Kamp            (right)        safe camp where you arrive
 *   Die Doringbos       (middle)       winding path between bushes and rocks
 *   Die Paddastoelkuil  (bottom left)  a mossy hollow full of mushrooms
 *   Die Grot            (top left)     the cave where Christoffel sleeps
 *
 * Monsters come in a later phase; for now the woods are for exploring together.
 */
import { Ground, MAP_W, MAP_H, Prop, GATE_ROW, hash } from './map';

/** The camp clearing: monsters will never come in here. */
export const CAMP = { x: 21, y: 8, w: 8, h: 9 };
/** The mossy mushroom hollow. */
export const HOLLOW = { x: 1, y: 13, w: 8, h: 6 };

export const WOODS_PROPS: Prop[] = [
  { kind: 'cave', x: 2, y: 1, w: 4, h: 3, label: 'Die Grot', note: 'Something big is snoring in there…' },
  { kind: 'campfire', x: 25, y: 10, w: 1, h: 1, label: 'Campfire', note: 'A cosy fire. You are safe in the camp.' },
  { kind: 'stump', x: 23, y: 14, w: 1, h: 1, label: 'Old stump', note: 'A good spot to rest.' },
  { kind: 'dummy', x: 26, y: 14, w: 1, h: 1, label: 'Practice dummy', note: 'Walk close with the sword or bow: you attack by yourself.' },
  { kind: 'post', x: 27, y: 11, w: 1, h: 1, label: 'Ons Plaas', note: 'Follow the path right to go home to the farm.', to: 'farm' },
];

/** Names shown on the ground, in tiles. */
export const WOODS_AREAS = [
  { name: 'Die Kamp', x: 24.5, y: 15.6 },
  { name: 'Die Doringbos', x: 15.5, y: 9.4 },
  { name: 'Die Paddastoelkuil', x: 4.5, y: 18.1 },
];

export function buildWoods(): Ground[][] {
  const g: Ground[][] = [];
  for (let y = 0; y < MAP_H; y++) {
    const row: Ground[] = [];
    for (let x = 0; x < MAP_W; x++) {
      const border = y === 0 || y === MAP_H - 1 || x === 0 || x === MAP_W - 1;
      row.push(border ? 'T' : 'D');
    }
    g.push(row);
  }
  const fill = (x0: number, y0: number, w: number, h: number, c: Ground) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) g[y][x] = c;
  };
  const inside = (r: { x: number; y: number; w: number; h: number }, x: number, y: number) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

  // The camp is soft grass, the hollow is moss
  fill(CAMP.x, CAMP.y, CAMP.w, CAMP.h, '.');
  fill(HOLLOW.x, HOLLOW.y, HOLLOW.w, HOLLOW.h, 'M');

  // Paths: in from the farm on the right, then forking up to the cave and down to the hollow
  fill(13, GATE_ROW, MAP_W - 13, 1, '=');
  fill(13, 5, 1, GATE_ROW - 5, '=');
  fill(4, 4, 1, 2, '=');
  fill(4, 5, 10, 1, '=');
  fill(13, GATE_ROW, 1, 4, '=');
  fill(6, 15, 8, 1, '=');

  // Bushes, rocks and trees in the wild parts, never on or right beside a path
  const nearPath = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (g[y + dy]?.[x + dx] === '=') return true;
    return false;
  };
  for (let y = 1; y < MAP_H - 1; y++) {
    for (let x = 1; x < MAP_W - 1; x++) {
      if (inside(CAMP, x, y) || g[y][x] !== 'D' && g[y][x] !== 'M') continue;
      if (nearPath(x, y) || (x <= 6 && y <= 4)) continue;
      const h = hash(x * 2 + 5, y * 3 + 1);
      const hollow = g[y][x] === 'M';
      if (h < (hollow ? 0.04 : 0.08)) g[y][x] = 'T';
      else if (h < (hollow ? 0.08 : 0.16)) g[y][x] = 'B';
      else if (h < (hollow ? 0.1 : 0.2)) g[y][x] = 'R';
    }
  }
  // A few trees around the camp edge for shelter
  for (const [x, y] of [[21, 8], [28, 8], [21, 16], [28, 16], [22, 9]]) g[y][x] = 'T';

  for (const p of WOODS_PROPS) fill(p.x, p.y, p.w, p.h, '#');
  return g;
}

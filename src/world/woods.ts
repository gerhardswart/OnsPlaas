/**
 * The Forest (the "woods" in the code), to the left of the farm. Same size as the farm,
 * entered by following the farm path off its left edge.
 *
 * Three things are always in the same place: the gate on the right, Die Kamp (the safe camp
 * where you arrive) and Die Grot (the cave top left where Christoffel sleeps). Everything
 * else (the paths, the mossy mushroom hollow, trees, bushes and rocks) is rolled from a
 * seed, so each round has a new forest and every phone in the family grows the same one.
 */
import { Ground, MAP_W, MAP_H, Prop, GATE_ROW, isSolid } from './map';
import { seeded } from '../net/live';

/** The camp clearing: monsters will never come in here. */
export const CAMP = { x: 21, y: 8, w: 8, h: 9 };
/** Kept clear in every forest: the cave, and the open spot in front of it where Christoffel sleeps. */
const CAVE_CLEAR = { x: 1, y: 1, w: 6, h: 5 };

export const WOODS_PROPS: Prop[] = [
  { kind: 'cave', x: 2, y: 1, w: 4, h: 3, label: 'Die Grot', note: 'Something big is snoring in there…' },
  { kind: 'campfire', x: 25, y: 10, w: 1, h: 1, label: 'Campfire', note: 'A cosy fire. You are safe in the camp.' },
  { kind: 'stump', x: 23, y: 14, w: 1, h: 1, label: 'Old stump', note: 'A good spot to rest.' },
  { kind: 'dummy', x: 26, y: 14, w: 1, h: 1, label: 'Practice dummy', note: 'Walk close with the sword or bow: you attack by yourself.' },
  { kind: 'post', x: 27, y: 11, w: 1, h: 1, label: 'Ons Plaas', note: 'Follow the path right to go home to the farm.', to: 'farm' },
];

type Rect = { x: number; y: number; w: number; h: number };
const inside = (r: Rect, x: number, y: number) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** Turn a name (like a family code and a round) into a seed, the same on every phone. */
export function seedOf(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Every tile a farmer can walk to from the gate. */
export function reachable(g: Ground[][]): boolean[][] {
  const seen = g.map((row) => row.map(() => false));
  const queue: [number, number][] = [[MAP_W - 2, GATE_ROW]];
  seen[GATE_ROW][MAP_W - 2] = true;
  for (const [x, y] of queue) {
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (isSolid(g, nx, ny) || seen[ny][nx]) continue;
      seen[ny][nx] = true;
      queue.push([nx, ny]);
    }
  }
  return seen;
}

export function buildWoods(seed: number): Ground[][] {
  const rand = seeded(seed);
  /** A whole number from a to b, both included. */
  const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  const g: Ground[][] = [];
  for (let y = 0; y < MAP_H; y++) {
    const row: Ground[] = [];
    for (let x = 0; x < MAP_W; x++) {
      const border = y === 0 || y === MAP_H - 1 || x === 0 || x === MAP_W - 1;
      row.push(border ? 'T' : 'D');
    }
    g.push(row);
  }
  const fill = (r: Rect, c: Ground) => {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) g[y][x] = c;
  };

  // The camp is soft grass; the mossy hollow is somewhere on the left, below the cave
  fill(CAMP, '.');
  const w = int(6, 9);
  const h = int(5, 7);
  const hollow = { x: int(1, 18 - w), y: int(7, MAP_H - 1 - h), w, h };
  fill(hollow, 'M');

  // Paths: in from the farm to a fork, then up to the cave, off to the hollow, and a side path to explore.
  // Each leg is an L. Going up or down first keeps the ones near the top away from the cave itself.
  const leg = (x0: number, y0: number, x1: number, y1: number, upFirst: boolean) => {
    const bendX = upFirst ? x0 : x1;
    const bendY = upFirst ? y1 : y0;
    fill({ x: bendX, y: Math.min(y0, y1), w: 1, h: Math.abs(y1 - y0) + 1 }, '=');
    fill({ x: Math.min(x0, x1), y: bendY, w: Math.abs(x1 - x0) + 1, h: 1 }, '=');
  };
  const fork = { x: int(10, 18), y: int(7, 16) };
  const turn = { x: int(8, 17), y: int(2, 10) };
  const nook = { x: int(16, 27), y: int(2, 5) };
  fill({ x: CAMP.x - 1, y: GATE_ROW, w: MAP_W - CAMP.x + 1, h: 1 }, '=');
  leg(CAMP.x - 1, GATE_ROW, fork.x, fork.y, rand() < 0.5);
  leg(fork.x, fork.y, turn.x, turn.y, rand() < 0.5);
  leg(turn.x, turn.y, 4, 5, true);
  g[4][4] = '=';
  leg(fork.x, fork.y, hollow.x + (w >> 1), hollow.y + (h >> 1), rand() < 0.5);
  leg(turn.x, turn.y, nook.x, nook.y, true);

  // Bushes, rocks and trees in the wild parts, never on or right beside a path. Some forests are
  // thicker than others, and each has a few thickets.
  const nearPath = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (g[y + dy]?.[x + dx] === '=') return true;
    return false;
  };
  const wild = 0.14 + rand() * 0.1;
  const thickets = Array.from({ length: int(3, 5) }, () => ({ x: int(2, MAP_W - 3), y: int(2, MAP_H - 3) }));
  for (let y = 1; y < MAP_H - 1; y++) {
    for (let x = 1; x < MAP_W - 1; x++) {
      if (g[y][x] !== 'D' && g[y][x] !== 'M') continue;
      if (nearPath(x, y) || inside(CAVE_CLEAR, x, y)) continue;
      const thick = thickets.some((t) => Math.abs(t.x - x) + Math.abs(t.y - y) <= 2);
      if (rand() >= (g[y][x] === 'M' ? 0.1 : thick ? 0.5 : wild)) continue;
      const kind = rand();
      g[y][x] = kind < 0.4 ? 'T' : kind < 0.8 ? 'B' : 'R';
    }
  }
  // A few trees around the camp edge for shelter
  for (const [x, y] of [[21, 8], [28, 8], [21, 16], [28, 16], [22, 9]]) g[y][x] = 'T';

  for (const p of WOODS_PROPS) fill(p, '#');
  // Little gaps nobody can walk into become bushes, so every open spot can be reached
  const open = reachable(g);
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) if (!open[y][x] && !isSolid(g, x, y)) g[y][x] = 'B';
  return g;
}

/**
 * The farm layout. One shared map for the whole family.
 *
 * Ground tiles:
 *   T tree (blocks)      . grass             f grass with flowers
 *   P field soil         = path              w pond water (blocks)
 *   r river (blocks)     m locked meadow     N animal pen floor
 *   # building footprint (blocks)
 *   b broken bridge (blocks until repaired, later in the game)
 * In the woods (world/woods.ts) there is also:
 *   D woods floor        M mossy mushroom hollow floor
 *   B bush (blocks)      R rock (blocks)
 *
 * Buildings and props sit on top of the ground and are listed in PROPS.
 */

export const MAP_W = 30;
export const MAP_H = 20;

export type Ground = 'T' | '.' | 'f' | 'P' | '=' | 'w' | 'r' | 'm' | 'N' | '#' | 'b' | 'D' | 'M' | 'B' | 'R';

/** The maps a farmer can be on. */
export type MapId = 'farm' | 'woods';

export type PropKind =
  | 'house'
  | 'shed'
  | 'barn'
  | 'greenhouse'
  | 'board'
  | 'bell'
  | 'sign'
  | 'well'
  | 'post'
  | 'campfire'
  | 'stump'
  | 'cave'
  | 'dummy';

export interface Prop {
  kind: PropKind;
  /** Top-left tile */
  x: number;
  y: number;
  /** Size in tiles */
  w: number;
  h: number;
  label: string;
  /** Short line shown when a player taps it in the preview. */
  note: string;
}

export const PROPS: Prop[] = [
  { kind: 'house', x: 15, y: 2, w: 5, h: 4, label: 'Kitchen: cook meals', note: 'Cook meals in Kitchen Rush.' },
  { kind: 'shed', x: 3, y: 2, w: 2, h: 2, label: 'Seed shed', note: 'Pick which seeds to plant.' },
  { kind: 'board', x: 10, y: 2, w: 1, h: 1, label: 'Wish board', note: 'Fill villager wishes to earn hearts.' },
  { kind: 'barn', x: 3, y: 14, w: 4, h: 3, label: 'Barn: Animal Round-up', note: 'Round up the runaway animals.' },
  { kind: 'greenhouse', x: 21, y: 2, w: 4, h: 4, label: 'Old greenhouse: project', note: 'A family project will repair this.' },
  { kind: 'bell', x: 14, y: 15, w: 1, h: 1, label: 'Bell: Harvest Rush', note: 'Ring the bell for Harvest Rush.' },
  { kind: 'well', x: 13, y: 8, w: 1, h: 1, label: 'Well', note: 'Fill your watering can here.' },
  { kind: 'sign', x: 27, y: 9, w: 1, h: 1, label: 'River meadow', note: 'Fix the bridge to explore the meadow.' },
  { kind: 'post', x: 1, y: 11, w: 1, h: 1, label: 'Die Bos', note: 'Follow the path left into the woods.' },
];

/** The row of the path that leads off the left of the farm into the woods. */
export const GATE_ROW = 12;

/** Where the pond is, for drawing it as one rounded shape. */
export const POND = { x: 19, y: 14, w: 5, h: 4 };
/** The animal pen. */
export const PEN = { x: 7, y: 14, w: 5, h: 4 };
/** The first field. */
export const FIELD = { x: 3, y: 6, w: 8, h: 5 };
/** The second field, in the river meadow (opens when the bridge is fixed). */
export const MEADOW_FIELD = { x: 27, y: 3, w: 2, h: 6 };
/** Bridge tile over the river. */
export const BRIDGE = { x: 26, y: 10 };
export const RIVER_X = 26;
export const SPAWN = { x: 13.5, y: 11.5 };

function hash(x: number, y: number) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
export { hash };

/** Which parts of the farm the family has opened up. */
export interface Unlocks {
  bridge: boolean;
  greenhouse: boolean;
}

export function buildGround(open: Unlocks = { bridge: false, greenhouse: false }): Ground[][] {
  const g: Ground[][] = [];
  for (let y = 0; y < MAP_H; y++) {
    const row: Ground[] = [];
    for (let x = 0; x < MAP_W; x++) {
      const border = y === 0 || y === MAP_H - 1 || x === 0;
      row.push(border ? 'T' : hash(x, y) < 0.12 ? 'f' : '.');
    }
    g.push(row);
  }
  const fill = (x0: number, y0: number, w: number, h: number, c: Ground) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) g[y][x] = c;
  };

  // River on the east, with the locked meadow beyond
  fill(RIVER_X, 1, 1, MAP_H - 2, 'r');
  fill(RIVER_X + 1, 0, MAP_W - RIVER_X - 1, MAP_H, 'm');
  g[BRIDGE.y][BRIDGE.x] = 'b';

  // Paths (the main path runs off the left edge into the woods)
  fill(0, GATE_ROW, RIVER_X, 1, '=');
  fill(12, 3, 1, 9, '=');
  fill(17, 6, 1, 6, '=');
  fill(10, 3, 1, 1, '=');
  fill(11, 3, 1, 1, '=');
  fill(14, 13, 1, 2, '=');

  fill(FIELD.x, FIELD.y, FIELD.w, FIELD.h, 'P');
  fill(POND.x, POND.y, POND.w, POND.h, 'w');
  fill(PEN.x, PEN.y, PEN.w, PEN.h, 'N');

  for (const p of PROPS) {
    if (p.kind === 'sign') continue;
    fill(p.x, p.y, p.w, p.h, '#');
  }
  g[PROPS.find((p) => p.kind === 'sign')!.y][27] = 'm';
  if (open.bridge) {
    // The bridge is fixed: the meadow becomes grass you can walk on, with its own field.
    g[BRIDGE.y][BRIDGE.x] = '=';
    for (let y = 1; y < MAP_H - 1; y++) for (let x = RIVER_X + 1; x < MAP_W; x++) g[y][x] = hash(x, y) < 0.25 ? 'f' : '.';
    fill(RIVER_X + 1, BRIDGE.y, MAP_W - RIVER_X - 1, 1, '=');
    fill(MEADOW_FIELD.x, MEADOW_FIELD.y, MEADOW_FIELD.w, MEADOW_FIELD.h, 'P');
    for (let y = 0; y < MAP_H; y++) g[y][MAP_W - 1] = 'T';
    for (const [x, y] of [[27, 14], [28, 17], [27, 1]]) g[y][x] = 'T';
  }

  // A few trees inside the farm for shade and depth
  for (const [x, y] of [
    [8, 2], [13, 2], [25, 7], [24, 11], [2, 18 - 1], [12, 17], [17, 16], [25, 16], [1, 9], [20, 8], [7, 12 - 1],
  ]) {
    if (g[y][x] === '.' || g[y][x] === 'f') g[y][x] = 'T';
  }
  return g;
}

const SOLID = new Set<Ground>(['T', 'w', 'r', '#', 'b', 'B', 'R']);

export function isSolid(g: Ground[][], tx: number, ty: number) {
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return true;
  return SOLID.has(g[ty][tx]);
}

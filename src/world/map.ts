/**
 * The farm layout. One shared map for the whole family.
 *
 * Ground tiles:
 *   T tree (blocks)      . grass             f grass with flowers
 *   P field soil         = path              w pond water (blocks)
 *   r river (blocks)     m locked meadow     N animal or horse pen (fenced, blocks)
 *   # building footprint (blocks)
 *   b broken bridge (blocks until repaired, later in the game)
 * In the woods (world/woods.ts) there is also:
 *   D woods floor        M mossy mushroom hollow floor
 *   B bush (blocks)      R rock (blocks)
 * At the palace (world/palace.ts) there is also:
 *   S stone courtyard    K royal carpet path
 *   H trimmed hedge (blocks)
 *
 * In the kitchen (world/kitchen.ts) there is also:
 *   F wooden floor
 *
 * Buildings and props sit on top of the ground and are listed in PROPS.
 */

export const MAP_W = 30;
export const MAP_H = 20;

export type Ground = 'T' | '.' | 'f' | 'P' | '=' | 'w' | 'r' | 'm' | 'N' | '#' | 'b' | 'D' | 'M' | 'B' | 'R' | 'S' | 'K' | 'H' | 'F';

/** The maps a farmer can be on. */
export type MapId = 'farm' | 'woods' | 'palace' | 'kitchen';

/**
 * A way off one map onto another: a path through one edge, on this row (left/right) or column (top/bottom),
 * or a door in a building: on this column, with its doorstep on `row`.
 */
export interface Exit {
  map: MapId;
  side: 'left' | 'right' | 'top' | 'bottom' | 'door';
  at: number;
  row?: number;
  to: MapId;
}

export type PropKind =
  | 'house'
  | 'shed'
  | 'greenhouse'
  | 'board'
  | 'bell'
  | 'sign'
  | 'well'
  | 'trough'
  | 'horsetrough'
  | 'post'
  | 'campfire'
  | 'stump'
  | 'cave'
  | 'dummy'
  | 'catlord'
  | 'scratchpost'
  | 'cushions'
  | 'fountain'
  | 'palace'
  | 'palacesite'
  | 'catstatue'
  | 'book'
  | 'choptable'
  | 'mixtable'
  | 'oven'
  | 'decotable'
  | 'sink'
  | 'cafe'
  | 'crate';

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
  /** A build that only stands on the farm once the family has finished it. */
  needs?: keyof Unlocks;
  /** For a signpost (or the farmhouse): the map its path (or door) leads to. */
  to?: MapId;
}

export const PROPS: Prop[] = [
  { kind: 'house', x: 15, y: 2, w: 5, h: 4, label: 'Kitchen: bake cat treats', note: 'Go in to bake cat treats.', to: 'kitchen' },
  { kind: 'shed', x: 3, y: 3, w: 2, h: 2, label: 'Tool shed', note: 'Pick a seed, the watering can or the scythe.' },
  { kind: 'catlord', x: 10, y: 1, w: 2, h: 2, label: 'Lord Snorbaard', note: 'The Cat Lord. Tap to see what he wants built.' },
  { kind: 'greenhouse', x: 21, y: 2, w: 4, h: 4, label: 'Old greenhouse: project', note: 'A family project will repair this.' },
  { kind: 'bell', x: 14, y: 15, w: 1, h: 1, label: 'Bell: Crop Swap', note: 'Ring the bell for Crop Swap.' },
  { kind: 'well', x: 6, y: 4, w: 1, h: 1, label: 'Well', note: 'Fill your watering can here.' },
  { kind: 'trough', x: 8, y: 13, w: 2, h: 1, label: 'Chicken food', note: 'Feed the chickens 4 corn, then find their eggs in the pen.' },
  { kind: 'horsetrough', x: 2, y: 13, w: 2, h: 1, label: 'Horse food', note: 'Feed a horse 3 carrots, then ride it.' },
  { kind: 'sign', x: 27, y: 9, w: 1, h: 1, label: 'River meadow', note: 'Fix the bridge to explore the meadow.' },
  { kind: 'post', x: 1, y: 11, w: 1, h: 1, label: 'Forest', note: 'Follow the path left into the Forest.', to: 'woods' },
  { kind: 'post', x: 13, y: 2, w: 1, h: 1, label: 'Die Paleis', note: "Follow the path up to Lord Snorbaard's palace.", to: 'palace' },
  // Lord Snorbaard's builds: they appear when the family finishes them
  { kind: 'scratchpost', x: 15, y: 9, w: 1, h: 1, label: 'Scratching post', note: 'The cats love to scratch here.', needs: 'post' },
  { kind: 'cushions', x: 21, y: 10, w: 2, h: 1, label: 'Cushion pile', note: 'Soft cushions for the cats.', needs: 'cushions' },
  { kind: 'fountain', x: 18, y: 9, w: 2, h: 2, label: 'Fish fountain', note: 'Hertog likes to sit by it.', needs: 'fountain' },
];

/** The props standing on the farm now (builds only once they are finished). */
export const propsFor = (open: Unlocks) => PROPS.filter((p) => !p.needs || open[p.needs]);

/** The row of the path that leads off the left of the farm into the woods. */
export const GATE_ROW = 12;

/** The column of the path that leads off the top of the farm, up to Lord Snorbaard's palace. */
export const PALACE_COL = 12;
/** The column of the palace's carpet path, which leads off the bottom of the palace grounds to the farm. */
export const PALACE_GATE_COL = 15;
/** The farmhouse door on the farm, and the door at the bottom of the kitchen. */
export const HOUSE_DOOR = { col: 17, row: 6 };
export const KITCHEN_DOOR_COL = 14;

/** Every way from one map to another. */
export const EXITS: Exit[] = [
  { map: 'farm', side: 'left', at: GATE_ROW, to: 'woods' },
  { map: 'farm', side: 'top', at: PALACE_COL, to: 'palace' },
  { map: 'woods', side: 'right', at: GATE_ROW, to: 'farm' },
  { map: 'palace', side: 'bottom', at: PALACE_GATE_COL, to: 'farm' },
  { map: 'farm', side: 'door', at: HOUSE_DOOR.col, row: HOUSE_DOOR.row, to: 'kitchen' },
  { map: 'kitchen', side: 'bottom', at: KITCHEN_DOOR_COL, to: 'farm' },
];

/** Where you arrive on a map coming from another (in tiles, feet): on the path, a step in from that edge. */
export function arriveAt(map: MapId, from: MapId) {
  const e = EXITS.find((x) => x.map === map && x.to === from) ?? EXITS.find((x) => x.map === map)!;
  switch (e.side) {
    case 'left':
      return { x: 1.4, y: e.at + 0.55, side: e.side };
    case 'right':
      return { x: MAP_W - 1.4, y: e.at + 0.55, side: e.side };
    case 'door':
      return { x: e.at + 0.5, y: e.row! + 0.75, side: e.side };
    case 'top':
      return { x: e.at + 0.5, y: 1.4, side: e.side };
    default:
      return { x: e.at + 0.5, y: MAP_H - 1.4, side: e.side };
  }
}

/** Where the pond is, for drawing it as one rounded shape. */
export const POND = { x: 19, y: 14, w: 5, h: 4 };
/** The animal pen. Tap it to start Egg Hunt once the chickens are fed. */
export const PEN = { x: 7, y: 14, w: 5, h: 4 };
/** The horse pen, left of it. Tap it to feed the horses and ride them. */
export const HORSE_PEN = { x: 1, y: 14, w: 5, h: 4 };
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
  post?: boolean;
  cushions?: boolean;
  fountain?: boolean;
  palace?: boolean;
}

/** A short text that changes whenever a part of the farm opens up or a build appears. */
export const unlockSig = (o: Unlocks) => ['bridge', 'greenhouse', 'post', 'cushions', 'fountain', 'palace'].map((k) => (o[k as keyof Unlocks] ? 1 : 0)).join('');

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
  // Up past Lord Snorbaard's cushion and off the top edge, to his palace
  fill(PALACE_COL, 0, 1, 3, '=');

  fill(FIELD.x, FIELD.y, FIELD.w, FIELD.h, 'P');
  fill(POND.x, POND.y, POND.w, POND.h, 'w');
  for (const p of [PEN, HORSE_PEN]) fill(p.x, p.y, p.w, p.h, 'N');

  for (const p of propsFor(open)) {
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
    [8, 2], [25, 7], [24, 11], [12, 17], [17, 16], [25, 16], [1, 9], [20, 8], [7, 12 - 1],
  ]) {
    if (g[y][x] === '.' || g[y][x] === 'f') g[y][x] = 'T';
  }
  return g;
}

const SOLID = new Set<Ground>(['T', 'w', 'r', '#', 'b', 'B', 'R', 'H', 'N']);

export function isSolid(g: Ground[][], tx: number, ty: number) {
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return true;
  return SOLID.has(g[ty][tx]);
}

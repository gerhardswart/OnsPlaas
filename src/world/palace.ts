/**
 * Die Paleis, Lord Snorbaard's palace grounds, up the path from the top of the farm.
 * Same size as the farm. You arrive at the bottom, on a royal carpet that runs up
 * between hedges and flower gardens to the palace door:
 *
 *   The palace       (top middle)    a building site until the family finishes it
 *   The courtyard    (middle)        stone tiles with two golden cat statues
 *   The gardens      (bottom)        hedges, flower beds and two lily pools
 */
import { Ground, MAP_W, MAP_H, Prop, PALACE_GATE_COL, hash, Unlocks } from './map';

/** The palace itself (or its building site): 11 x 5 tiles, the door in the middle of the bottom. */
export const PALACE = { x: PALACE_GATE_COL - 5, y: 2, w: 11, h: 5 };
/** The stone courtyard in front of the palace. */
export const COURT = { x: 6, y: 7, w: 19, h: 4 };
/** The two lily pools in the gardens. */
export const POOLS = [
  { x: 3, y: 14, w: 5, h: 3 },
  { x: 23, y: 14, w: 5, h: 3 },
];

/** The props at the palace: the palace once it is built, before that its building site. */
export function palaceProps(open: Unlocks): Prop[] {
  const main: Prop = open.palace
    ? { kind: 'palace', ...PALACE, label: "Lord Snorbaard's palace", note: 'The Cat Lord’s palace. Every cat is welcome!' }
    : { kind: 'palacesite', ...PALACE, label: 'Palace building site', note: 'Build the palace for Lord Snorbaard.' };
  return [
    main,
    { kind: 'catstatue', x: PALACE_GATE_COL - 3, y: 8, w: 1, h: 1, label: 'Golden cat', note: 'A golden statue of a very proud cat.' },
    { kind: 'catstatue', x: PALACE_GATE_COL + 3, y: 8, w: 1, h: 1, label: 'Golden cat', note: 'A golden statue of a very proud cat.' },
    { kind: 'post', x: PALACE_GATE_COL + 1, y: MAP_H - 3, w: 1, h: 1, label: 'Ons Plaas', note: 'Follow the carpet down to go home to the farm.', to: 'farm' },
  ];
}

export function buildPalace(open: Unlocks = { bridge: false, greenhouse: false }): Ground[][] {
  const g: Ground[][] = [];
  for (let y = 0; y < MAP_H; y++) {
    const row: Ground[] = [];
    for (let x = 0; x < MAP_W; x++) {
      const border = y === 0 || y === MAP_H - 1 || x === 0 || x === MAP_W - 1;
      row.push(border ? 'T' : hash(x + 40, y) < 0.18 ? 'f' : '.');
    }
    g.push(row);
  }
  const fill = (x0: number, y0: number, w: number, h: number, c: Ground) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) g[y][x] = c;
  };

  // Stone under and in front of the palace
  fill(PALACE.x - 1, PALACE.y, PALACE.w + 2, PALACE.h, 'S');
  fill(COURT.x, COURT.y, COURT.w, COURT.h, 'S');

  // The royal carpet: from the gate at the bottom edge up to the palace door
  fill(PALACE_GATE_COL, COURT.y, 1, MAP_H - COURT.y, 'K');
  // A garden path across, to the pools
  fill(2, 15 - 2, MAP_W - 4, 1, 'S');

  // Hedges line the carpet, with gaps for the garden path
  for (let y = COURT.y + COURT.h + 1; y < MAP_H - 2; y++) {
    if (y === 13) continue;
    g[y][PALACE_GATE_COL - 2] = 'H';
    g[y][PALACE_GATE_COL + 2] = 'H';
  }
  // A hedge wall along the bottom of the courtyard, open at the carpet and the garden ends
  for (let x = 3; x < MAP_W - 3; x++) {
    if (Math.abs(x - PALACE_GATE_COL) <= 2) continue;
    g[COURT.y + COURT.h][x] = 'H';
  }

  for (const p of POOLS) fill(p.x, p.y, p.w, p.h, 'w');

  // Trees around the palace and in the garden corners
  for (const [x, y] of [[2, 2], [4, 3], [2, 5], [27, 2], [25, 3], [27, 5], [2, 18], [27, 18], [10, 17], [20, 17]]) g[y][x] = 'T';

  for (const p of palaceProps(open)) fill(p.x, p.y, p.w, p.h, '#');
  return g;
}

/**
 * Walking around a fenced box instead of through it: the farm's animal pen and the horse pen.
 * A box holds every spot where a body's feet would be in (or on) the fence. Its edges are free to stand on.
 */
import { TILE as T } from '../config';
import { HORSE_PEN, PEN, PROPS } from './map';

const TROUGH = PROPS.find((p) => p.kind === 'trough')!;
const HORSE_TROUGH = PROPS.find((p) => p.kind === 'horsetrough')!;
const BELL = PROPS.find((p) => p.kind === 'bell')!;

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Spot {
  x: number;
  y: number;
}

/** Some tiles as a box, for a body that reaches this far to each side, above and below its feet. */
const tiles = (t: { x: number; y: number; w: number; h: number }, side: number, up: number, down: number): Box => ({
  x0: t.x * T - side,
  y0: t.y * T - down,
  x1: (t.x + t.w) * T + side,
  y1: (t.y + t.h) * T + up,
});

/**
 * What to walk around at the farm pen: the pen itself first, then the chickens' trough against its top fence,
 * the tree against its right side and the bell beyond it.
 */
export const penWalls = (side: number, up: number, down: number) => [
  tiles(PEN, side, up, down),
  tiles(TROUGH, side, up, down),
  tiles({ x: PEN.x + PEN.w, y: PEN.y + PEN.h - 1, w: 1, h: 1 }, side, up, down),
  tiles(BELL, side, up, down),
];

/** The horse pen and its trough. The trees along the edge of the farm stand against its left side, so nobody goes around there. */
export const horsePenWalls = (side: number, up: number, down: number) => [
  { ...tiles(HORSE_PEN, side, up, down), x0: -2 * T },
  tiles(HORSE_TROUGH, side, up, down),
];

/** Everything to walk around on the farm: both pens first, then what stands against them. */
export const farmWalls = (side: number, up: number, down: number) => {
  const [pen, ...rest] = penWalls(side, up, down);
  const [horses, trough] = horsePenWalls(side, up, down);
  return [pen, horses, ...rest, trough];
};

/** The spots to walk by when going around the farm pen (clear of the trough above it and the tree on its right), and around the bell. */
export const PEN_CORNERS: Spot[] = [
  { x: (PEN.x - 0.5) * T, y: (PEN.y - 1.5) * T },
  { x: (PEN.x + PEN.w + 1.5) * T, y: (PEN.y - 1.5) * T },
  { x: (PEN.x + PEN.w + 1.5) * T, y: (PEN.y + PEN.h + 0.5) * T },
  { x: (PEN.x - 0.5) * T, y: (PEN.y + PEN.h + 0.5) * T },
  { x: (BELL.x + 1.5) * T, y: (BELL.y - 0.5) * T },
  { x: (BELL.x + 1.5) * T, y: (BELL.y + 1.5) * T },
  { x: (HORSE_TROUGH.x - 0.5) * T, y: (HORSE_TROUGH.y - 0.5) * T },
];

const inBox = (b: Box, x: number, y: number) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1;

/** A spot inside the pen (the first box) moves to just outside its nearest side. Any other spot stays as it is. */
export function outOfPen([b, trough]: Box[], x: number, y: number): Spot {
  if (!inBox(b, x, y)) return { x, y };
  const left = x - b.x0;
  const right = b.x1 - x;
  const top = y - b.y0;
  const bottom = b.y1 - y;
  const near = Math.min(left, right, top, bottom);
  if (near === left) return { x: b.x0 - 0.5, y };
  if (near === right) return { x: b.x1 + 0.5, y };
  // The trough stands against the top fence: go to the far side of it
  if (near === top) return { x, y: (x > trough.x0 && x < trough.x1 ? trough.y0 : b.y0) - 0.5 };
  return { x, y: b.y1 + 0.5 };
}

/** A spot by the pen's fence that the trough or the tree takes up moves to a free one beside it, still at the fence. */
export function atFence([, trough, tree]: (Box | undefined)[], { x, y }: Spot): [number, number] {
  if (tree && inBox(tree, x, y)) return [x, tree.y0 - 0.5];
  if (!trough || !inBox(trough, x, y)) return [x, y];
  return [x - trough.x0 < trough.x1 - x ? trough.x0 - 0.5 : trough.x1 + 0.5, y];
}

/** Does the straight line between two spots go through the box? */
function crosses(b: Box, ax: number, ay: number, bx: number, by: number) {
  let t0 = 0;
  let t1 = 1;
  for (const [from, d, lo, hi] of [[ax, bx - ax, b.x0, b.x1], [ay, by - ay, b.y0, b.y1]]) {
    if (d === 0) {
      if (from <= lo || from >= hi) return false;
      continue;
    }
    const a = (lo - from) / d;
    const c = (hi - from) / d;
    t0 = Math.max(t0, Math.min(a, c));
    t1 = Math.min(t1, Math.max(a, c));
  }
  return t0 < t1;
}

/**
 * Where to head now to reach a spot: straight there, or by the corners of the shortest way around the boxes.
 * If there is no way around them all, only the first two (the pens) count, and then only the first.
 */
export function headFor(boxes: Box[], corners: Spot[], x: number, y: number, to: Spot): Spot {
  const shut = (a: Spot, c: Spot) => boxes.some((b) => crosses(b, a.x, a.y, c.x, c.y));
  const at = { x, y };
  if (!shut(at, to)) return to;
  let best = to;
  let len = Infinity;
  const gap = (a: Spot, c: Spot) => Math.hypot(c.x - a.x, c.y - a.y);
  // By one or two corners, and from a tight spot (beside the horses' trough) by three
  for (const far of [false, true]) {
    if (len < Infinity) break;
    for (const c of corners) {
      const first = gap(at, c);
      if (first < 1 || shut(at, c)) continue;
      for (const m of far ? corners : [c]) {
        if (shut(c, m)) continue;
        for (const n of corners) {
          if (shut(m, n) || shut(n, to)) continue;
          const total = first + gap(c, m) + gap(m, n) + gap(n, to);
          if (total < len) {
            len = total;
            best = c;
          }
        }
      }
    }
  }
  return len === Infinity && boxes.length > 1 ? headFor(boxes.slice(0, boxes.length > 2 ? 2 : 1), corners, x, y, to) : best;
}

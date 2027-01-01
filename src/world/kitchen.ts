/**
 * The farmhouse kitchen, in at the farmhouse door. A room of 9 x 15 tiles (it fits a phone held upright),
 * with the door at the bottom:
 *
 *   The recipe book  (top left)      pick a cat treat here
 *   The oven         (top right)     the last step of most recipes, and the pan for pancakes
 *   Chopping table   (left)          Koekie throws the food, you cut it
 *   Mixing table     (right)         roll the dough, or keep the bowl spinning in the air
 *   Decorating table (left, lower) draw with icing on a treat, whenever you like
 *   The sink         (top middle)    wash the plates that every few bakes leave behind
 *   Cat café         (right, lower)  the farm's own cats order treats that were baked
 *
 * It sits at the bottom of a map as big as the others, so the way out works like their paths.
 */
import { Ground, KITCHEN_DOOR_COL, MAP_H, MAP_W, Prop } from './map';
import type { CookStep } from '../game/items';

export const ROOM = { x: 10, y: 5, w: 9, h: 15 };

export const KITCHEN_PROPS: Prop[] = [
  { kind: 'book', x: ROOM.x, y: ROOM.y + 1, w: 2, h: 2, label: 'Recipe book', note: 'Pick a cat treat to bake.' },
  { kind: 'oven', x: ROOM.x + 6, y: ROOM.y + 1, w: 3, h: 2, label: 'Oven', note: 'The treats bake here.' },
  { kind: 'choptable', x: ROOM.x, y: ROOM.y + 6, w: 3, h: 2, label: 'Chopping table', note: 'Cut the food that Koekie throws.' },
  { kind: 'mixtable', x: ROOM.x + 6, y: ROOM.y + 6, w: 3, h: 2, label: 'Mixing table', note: 'Roll the dough, or keep the bowl spinning in the air.' },
  { kind: 'decotable', x: ROOM.x, y: ROOM.y + 9, w: 3, h: 2, label: 'Decorating table', note: 'Bake biscuits, a tart, a fish cake or pancakes to decorate.' },
  { kind: 'sink', x: ROOM.x + 3, y: ROOM.y + 1, w: 3, h: 2, label: 'Sink', note: 'All clean! Baking leaves plates to wash here.' },
  { kind: 'cafe', x: ROOM.x + 6, y: ROOM.y + 9, w: 3, h: 2, label: 'Cat café', note: 'Bake treats first, then your cats come to eat here.' },
  { kind: 'crate', x: ROOM.x, y: ROOM.y + 12, w: 1, h: 1, label: 'Wheat', note: 'From the field.' },
  { kind: 'crate', x: ROOM.x + 1, y: ROOM.y + 12, w: 1, h: 1, label: 'Corn', note: 'From the field.' },
  { kind: 'crate', x: ROOM.x + 8, y: ROOM.y + 12, w: 1, h: 1, label: 'Pumpkins', note: 'From the field.' },
];

/** Where Koekie waits by the recipe book (feet, in tiles). */
export const KOEKIE_HOME = { x: ROOM.x + 4.1, y: ROOM.y + 4 };

/** Where Koekie waits when there is a fresh treat to decorate. */
export const KOEKIE_DECO = { x: ROOM.x + 3.45, y: ROOM.y + 10.6 };

/**
 * Every cooking step in one place: where in the kitchen it is done (several steps may share a place), where Koekie
 * waits for it, its name in the step list, the word under its button and the first words of its mini game.
 * The mini game itself is set up in `KitchenScene.setUp`.
 */
export const STEPS: Record<CookStep, { place: Prop['kind']; koekie: { x: number; y: number }; name: string; button: string; help: string }> = {
  chop: { place: 'choptable', koekie: { x: ROOM.x + 3.45, y: ROOM.y + 7.6 }, name: 'Chop', button: 'Chop', help: 'Swipe to chop!' },
  stir: { place: 'mixtable', koekie: { x: ROOM.x + 5.55, y: ROOM.y + 7.6 }, name: 'Stir', button: 'Spin', help: 'Swipe in circles!' },
  roll: { place: 'mixtable', koekie: { x: ROOM.x + 5.55, y: ROOM.y + 7.6 }, name: 'Roll', button: 'Roll', help: 'Swipe up and down!' },
  bake: { place: 'oven', koekie: { x: ROOM.x + 5.5, y: ROOM.y + 3.7 }, name: 'Bake', button: 'Bake', help: 'Tap the fire to keep it warm!' },
  flip: { place: 'oven', koekie: { x: ROOM.x + 5.5, y: ROOM.y + 3.7 }, name: 'Flip', button: 'Flip', help: 'Swipe up to flip, then catch it!' },
};

export function buildKitchen(): Ground[][] {
  const g: Ground[][] = [];
  for (let y = 0; y < MAP_H; y++) {
    const row: Ground[] = [];
    for (let x = 0; x < MAP_W; x++) {
      const inside = x >= ROOM.x && x < ROOM.x + ROOM.w && y >= ROOM.y + 3 && y < ROOM.y + ROOM.h;
      row.push(inside ? 'F' : '#');
    }
    g.push(row);
  }
  for (const p of KITCHEN_PROPS) for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) g[y][x] = '#';
  // The front wall, open at the door
  for (let x = ROOM.x; x < ROOM.x + ROOM.w; x++) if (x !== KITCHEN_DOOR_COL) g[MAP_H - 1][x] = '#';
  return g;
}

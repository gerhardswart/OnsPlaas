/**
 * The monsters of the Forest. Cute and a bit grumpy: when beaten they poof into leaves
 * and leave something for the family storehouse. Numbers are in tiles and seconds.
 */
import type { Difficulty } from '../settings';
import type { ItemId } from './items';
import { Ground, MAP_W, MAP_H } from '../world/map';
import { CAMP, reachable } from '../world/woods';
import { seeded } from '../net/live';

export type MobKind = 'doringbol' | 'distelspringer' | 'knorstomp' | 'christoffel';
type SmallKind = Exclude<MobKind, 'christoffel'>;

export interface MobDef {
  name: string;
  /** Health; the sword does 3 per hit, an arrow 1. */
  hp: number;
  /** Walking speed while chasing. */
  speed: number;
  /** How close a farmer must come before it notices them. */
  notice: number;
  /** How far from home it chases before giving up. */
  leash: number;
  /** Hearts a bump takes. */
  bump: number;
  /** Body size, in tiles (for drawing and for bumping). */
  size: number;
}

export const MOBS: Record<MobKind, MobDef> = {
  // Slow; hops towards you when you come near
  doringbol: { name: 'Doringbol', hp: 6, speed: 1.3, notice: 4, leash: 6, bump: 1, size: 0.75 },
  // Fast bursts, then runs off after a bump
  distelspringer: { name: 'Distelspringer', hp: 3, speed: 3.4, notice: 4.5, leash: 7, bump: 1, size: 0.6 },
  // Sits still like a stump, then lunges when you walk close
  knorstomp: { name: 'Knorstomp', hp: 9, speed: 4.5, notice: 2.4, leash: 3, bump: 1, size: 0.85 },
  // The boss: big and slow, wakes up when every other monster is beaten
  christoffel: { name: 'Christoffel', hp: 60, speed: 1.0, notice: 7, leash: 9, bump: 1, size: 1.9 },
};

/** Easy is gentler and Tricky is livelier: speed, how far they notice you, and health. */
export function tuned(kind: MobKind, diff: Difficulty): MobDef {
  const d = MOBS[kind];
  const f = diff === 'easy' ? { speed: 0.8, notice: 0.8, hp: 0.7 } : diff === 'tricky' ? { speed: 1.2, notice: 1.15, hp: 1.3 } : { speed: 1, notice: 1, hp: 1 };
  const bump = kind === 'christoffel' && diff === 'tricky' ? 2 : d.bump;
  return { ...d, speed: d.speed * f.speed, notice: d.notice * f.notice, hp: Math.max(1, Math.round(d.hp * f.hp)), bump };
}

/** Christoffel sleeps in front of Die Grot. */
export const BOSS_HOME = { x: 4.5, y: 5.2 };

export interface Spawn {
  id: string;
  kind: MobKind;
  /** In tiles. */
  x: number;
  y: number;
}

/** How many small monsters a round can have (fewest, most). Easy has fewer. */
export const COUNT: Record<Difficulty, [number, number]> = { easy: [6, 10], normal: [9, 15], tricky: [9, 15] };
/** How far from the camp and from Christoffel they start, in tiles. */
const CAMP_GAP = 3;
const BOSS_GAP = 4;

/**
 * This round's small monsters: how many, which ones and where they live, rolled from the forest's seed so
 * every phone gets the same. Always on open ground a farmer can walk to, spread out, and away from the camp.
 */
export function rollSpawns(seed: number, ground: Ground[][], diff: Difficulty): Spawn[] {
  const rand = seeded(seed ^ 0x5eed);
  const [min, max] = COUNT[diff];
  const count = min + Math.floor(rand() * (max - min + 1));

  const open = reachable(ground);
  const spots: { x: number; y: number }[] = [];
  for (let y = 1; y < MAP_H - 1; y++) {
    for (let x = 1; x < MAP_W - 1; x++) {
      if (!open[y][x]) continue;
      const nearCamp = x >= CAMP.x - CAMP_GAP && x < CAMP.x + CAMP.w + CAMP_GAP && y >= CAMP.y - CAMP_GAP && y < CAMP.y + CAMP.h + CAMP_GAP;
      if (nearCamp || Math.hypot(x + 0.5 - BOSS_HOME.x, y + 0.5 - BOSS_HOME.y) < BOSS_GAP) continue;
      spots.push({ x: x + 0.5, y: y + 0.5 });
    }
  }
  shuffle(spots, rand);

  // Two of each kind first, so every building material turns up, then a surprise mix
  const kinds: SmallKind[] = shuffle(['doringbol', 'doringbol', 'distelspringer', 'distelspringer', 'knorstomp', 'knorstomp'], rand);
  const out: Spawn[] = [];
  // Well apart if there is room, a little closer together if not
  for (let gap = 3; gap >= 0 && out.length < count; gap--) {
    for (const s of spots) {
      if (out.length >= count) break;
      if (out.some((o) => Math.hypot(o.x - s.x, o.y - s.y) < Math.max(gap, 0.5))) continue;
      const r = rand();
      const kind = kinds[out.length] ?? (r < 0.42 ? 'doringbol' : r < 0.75 ? 'distelspringer' : 'knorstomp');
      out.push({ id: `m${out.length}`, kind, ...s });
    }
  }
  return out;
}

function shuffle<A>(list: A[], rand: () => number) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/**
 * What a beaten monster leaves behind: building materials for Lord Snorbaard's builds.
 * Each monster drops its own material, and now and then a shiny pebble instead.
 */
const DROPS: Record<SmallKind, ItemId> = {
  doringbol: 'prickle',
  distelspringer: 'fluff',
  knorstomp: 'bark',
};

export const PEBBLE_CHANCE = 0.1;

export function rollLoot(kind: MobKind, rand = Math.random): ItemId {
  if (kind === 'christoffel') return 'bell';
  return rand() < PEBBLE_CHANCE ? 'pebble' : DROPS[kind];
}

/** Christoffel leaves the Golden bell and a pile of everything for the whole family. */
export const BOSS_LOOT: Partial<Record<ItemId, number>> = { bell: 1, bark: 3, prickle: 3, fluff: 3, pebble: 2 };

/**
 * The monsters of Die Bos. Cute and a bit grumpy: when beaten they poof into leaves
 * and leave something for the family storehouse. Numbers are in tiles and seconds.
 */
import type { Difficulty } from '../settings';
import type { ItemId } from './items';

export type MobKind = 'doringbol' | 'distelspringer' | 'knorstomp' | 'christoffel';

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

/** Where each round's monsters live (tiles). Easy uses the first 8, other levels all 12. */
export const SPAWNS: { kind: MobKind; x: number; y: number }[] = [
  { kind: 'doringbol', x: 17.5, y: 10.5 },
  { kind: 'doringbol', x: 11.5, y: 8.5 },
  { kind: 'distelspringer', x: 16.5, y: 14.5 },
  { kind: 'knorstomp', x: 9.5, y: 3.5 },
  { kind: 'doringbol', x: 7.5, y: 11.5 },
  { kind: 'distelspringer', x: 19.5, y: 4.5 },
  { kind: 'doringbol', x: 4.5, y: 15.5 },
  { kind: 'knorstomp', x: 15.5, y: 17.5 },
  { kind: 'distelspringer', x: 3.5, y: 9.5 },
  { kind: 'doringbol', x: 18.5, y: 16.5 },
  { kind: 'knorstomp', x: 6.5, y: 17.5 },
  { kind: 'distelspringer', x: 11.5, y: 13.5 },
];

/** Christoffel sleeps in front of Die Grot. */
export const BOSS_HOME = { x: 4.5, y: 5.2 };

export const spawnCount = (diff: Difficulty) => (diff === 'easy' ? 8 : SPAWNS.length);

/**
 * What a beaten monster leaves behind: building materials for Lord Snorbaard's builds.
 * Each monster drops its own material, and now and then a shiny pebble instead.
 */
const DROPS: Record<Exclude<MobKind, 'christoffel'>, ItemId> = {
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

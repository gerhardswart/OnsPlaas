/**
 * Playing together live: one shared game session per family farm, kept at
 * farms/{CODE}/live. Someone starts a game together, everyone else on the farm
 * sees an invite, and the host presses Start. Each mini game keeps its own
 * small bits of shared state inside the session.
 */
import type { Difficulty } from '../settings';
import type { ItemId } from '../game/items';

export type LiveGame = 'harvest' | 'fishing' | 'roundup' | 'kitchen';

export const LIVE_SCENE: Record<LiveGame, string> = { harvest: 'HarvestRush', fishing: 'Fishing', roundup: 'Roundup', kitchen: 'Kitchen' };
export const LIVE_NAME: Record<LiveGame, string> = {
  harvest: 'Harvest Rush',
  fishing: 'a fishing contest',
  roundup: 'Animal Round-up',
  kitchen: 'Kitchen Rush',
};

export interface LivePlayer {
  name: string;
  critter: number;
  scarf: number;
  at: number;
}

export interface LiveState {
  id: string;
  game: LiveGame;
  host: string;
  hostName: string;
  phase: 'lobby' | 'play' | 'done';
  created: number;
  /** Server time when play starts (after a short countdown). */
  startAt?: number;
  seed: number;
  diff: Difficulty;
  /** Field shape (width / height) the host plays on, for games that share positions. */
  ar?: number;
  players: Record<string, LivePlayer>;
  scores?: Record<string, number>;
  /** Harvest Rush: who grabbed each crop, and who shooed each crow. */
  grabs?: Record<string, string>;
  shoo?: Record<string, string>;
  /** Animal Round-up: animal positions from the host, and each farmer's position. */
  herd?: { a: number[][] };
  /** Animal Round-up: the pen as fractions (of 1000) of the host's field: x, y, w, h, gate left, gate right. */
  pen?: number[];
  pos?: Record<string, number[]>;
  /** Kitchen Rush: the shared recipe and whose turn it is. */
  cook?: { r: number; step: number; stars: number; order: string[]; prog?: number; needle?: number; zone?: number; by?: Record<string, number> };
  /** Set once by whoever puts the shared reward in the storehouse. */
  rewarded?: boolean;
  result?: Record<string, number>;
  /** What the family got, for players who did not put it in the storehouse themselves. */
  reward?: Partial<Record<ItemId, number>>;
}

const GAMES: LiveGame[] = ['harvest', 'fishing', 'roundup', 'kitchen'];

/** A lobby nobody started goes stale after 15 minutes; a game after 30. */
export function parseLive(raw: unknown, now: number): LiveState | null {
  if (!raw || typeof raw !== 'object') return null;
  const v = raw as Partial<LiveState>;
  if (!v.id || !v.game || !GAMES.includes(v.game) || !v.host || typeof v.created !== 'number') return null;
  const age = now - v.created;
  if ((v.phase === 'lobby' && age > 15 * 60e3) || age > 30 * 60e3) return null;
  const players: Record<string, LivePlayer> = {};
  for (const [uid, p] of Object.entries(v.players ?? {})) if (p && typeof p.name === 'string') players[uid] = p;
  return {
    ...(v as LiveState),
    phase: v.phase === 'play' || v.phase === 'done' ? v.phase : 'lobby',
    diff: v.diff === 'easy' || v.diff === 'tricky' ? v.diff : 'normal',
    seed: typeof v.seed === 'number' ? v.seed : 1,
    players,
  };
}

/** Players in the order they joined (the host first). */
export function playerOrder(l: LiveState): string[] {
  return Object.entries(l.players)
    .sort((a, b) => Number(b[0] === l.host) - Number(a[0] === l.host) || a[1].at - b[1].at)
    .map(([uid]) => uid);
}

/** A small, fast random number generator, so every device rolls the same dice from the same seed. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

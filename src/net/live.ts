/**
 * Playing together live: one shared game session per family farm, kept at
 * farms/{CODE}/live. Someone starts a game together, everyone else on the farm
 * sees an invite, and the host presses Start. Each mini game keeps its own
 * small bits of shared state inside the session.
 */
import type { Difficulty } from '../settings';
import type { ItemId } from '../game/items';

export type LiveGame = 'swap' | 'fishing' | 'eggs' | 'kitchen' | 'cafe' | 'ride';

export const LIVE_SCENE: Record<LiveGame, string> = { swap: 'CropSwap', fishing: 'Fishing', eggs: 'Eggs', kitchen: 'Kitchen', cafe: 'Cafe', ride: 'Ride' };
export const LIVE_NAME: Record<LiveGame, string> = {
  swap: 'Crop Swap',
  fishing: 'a fishing contest',
  eggs: 'Egg Hunt',
  kitchen: 'Kitchen Rush',
  cafe: 'Cat café',
  ride: 'Horse Jumps',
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
  /** Crop Swap: each player's crops so far (carrot, wheat, berry, pumpkin) and moves left. */
  swap?: Record<string, number[]>;
  /** Egg Hunt, from the host: animals (x, y, 1 + the egg it sits on) and eggs (x, y, in a nest / taken / dropped). */
  herd?: { a: number[][]; e?: number[][] };
  /** Egg Hunt: when the chickens had the meal these eggs came from. */
  meal?: number;
  /** Egg Hunt and Horse Jumps: each farmer's position. */
  pos?: Record<string, number[]>;
  /** Kitchen Rush: the shared recipe and whose turn it is. */
  cook?: { r: number; step: number; stars: number; order: string[]; prog?: number; needle?: number; zone?: number; by?: Record<string, number> };
  /** Cat café: what each cat ordered, and who brought it. */
  cafe?: { orders: Record<string, string>; served?: Record<string, string> };
  /** Horse Jumps: which course, the host's horse, and when it was fed (by index, see game/ride.ts). */
  ride?: { course: number; horse: number; fed: number };
  /** Horse Jumps: who reached the finish (`pos` holds where each horse is: hundredths of a beat, and how high). */
  home?: Record<string, boolean>;
  /** Set once by whoever puts the shared reward in the storehouse. */
  rewarded?: boolean;
  result?: Record<string, number>;
  /** What the family got, for players who did not put it in the storehouse themselves. */
  reward?: Partial<Record<ItemId, number>>;
}

const GAMES: LiveGame[] = ['swap', 'fishing', 'eggs', 'kitchen', 'cafe', 'ride'];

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

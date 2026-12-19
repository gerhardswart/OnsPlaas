import { CropKind, CROP_DEFS, ITEM_IDS, ItemId } from './items';
import { VILLAGERS } from './villagers';
import { FIELD } from '../world/map';

/**
 * The farm's saved state. Plain JSON on purpose: in Phase 2 this same shape is
 * stored online so every family member shares one farm.
 */
export interface Plot {
  crop: CropKind | null;
  /** 0 seed, 1 sprout, 2 ripe */
  stage: 0 | 1 | 2;
  /** When the current stage was watered (ms since epoch), or null if it is waiting for water. */
  wateredAt: number | null;
}

export interface Wish {
  id: string;
  villager: number;
  need: Partial<Record<ItemId, number>>;
  hearts: number;
}

export interface FarmState {
  v: 1;
  plots: Record<string, Plot>;
  store: Record<ItemId, number>;
  hearts: number;
  wishes: Wish[];
  wishesDone: number;
  seed: CropKind;
  water: number;
  fishCaught: number;
}

export const WATER_MAX = 8;

export const plotKey = (x: number, y: number) => `${x},${y}`;

export function freshFarm(now = Date.now()): FarmState {
  const plots: Record<string, Plot> = {};
  for (let y = FIELD.y; y < FIELD.y + FIELD.h; y++) {
    for (let x = FIELD.x; x < FIELD.x + FIELD.w; x++) plots[plotKey(x, y)] = { crop: null, stage: 0, wateredAt: null };
  }
  // A head start so the first thing a new player can do is harvest.
  for (const x of [3, 4, 5, 6]) plots[plotKey(x, 6)] = { crop: 'carrot', stage: 2, wateredAt: null };
  plots[plotKey(3, 7)] = { crop: 'wheat', stage: 1, wateredAt: null };
  plots[plotKey(4, 7)] = { crop: 'wheat', stage: 1, wateredAt: null };
  const store = Object.fromEntries(ITEM_IDS.map((id) => [id, 0])) as Record<ItemId, number>;
  const s: FarmState = { v: 1, plots, store, hearts: 0, wishes: [], wishesDone: 0, seed: 'carrot', water: WATER_MAX, fishCaught: 0 };
  while (s.wishes.length < 3) s.wishes.push(newWish(s, now));
  return s;
}

/** Move crops forward based on the clock. Returns true if anything changed. */
export function growAll(s: FarmState, now = Date.now()) {
  let changed = false;
  for (const p of Object.values(s.plots)) {
    if (!p.crop || p.stage >= 2 || p.wateredAt == null) continue;
    if (now - p.wateredAt >= CROP_DEFS[p.crop].stageSec * 1000) {
      p.stage = (p.stage + 1) as 1 | 2;
      p.wateredAt = null;
      changed = true;
    }
  }
  return changed;
}

/** Seconds until this plot's crop moves to its next stage, or null if it is not growing. */
export function secondsLeft(p: Plot, now = Date.now()) {
  if (!p.crop || p.stage >= 2 || p.wateredAt == null) return null;
  return Math.max(0, Math.ceil(CROP_DEFS[p.crop].stageSec - (now - p.wateredAt) / 1000));
}

export function canFill(s: FarmState, w: Wish) {
  return Object.entries(w.need).every(([id, n]) => s.store[id as ItemId] >= (n ?? 0));
}

/** Wishes get a little bigger as the family fills more of them. */
export function newWish(s: FarmState, now = Date.now()): Wish {
  const level = s.wishesDone;
  const r = Math.random;
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const pool: Partial<Record<ItemId, number>>[] =
    level < 3
      ? [{ carrot: 2 }, { carrot: 4 }, { wheat: 3 }, { fish: 1 }, { carrot: 2, wheat: 3 }]
      : level < 8
        ? [{ carrot: 6 }, { wheat: 6 }, { berry: 3 }, { fish: 2 }, { carrot: 4, fish: 1 }, { pumpkin: 1 }, { wheat: 3, berry: 3 }]
        : [{ pumpkin: 2 }, { berry: 6 }, { fish: 3, carrot: 4 }, { goldfish: 1 }, { wheat: 9 }, { pumpkin: 1, berry: 3 }, { fish: 4 }];
  const need = { ...pick(pool) };
  const size = Object.entries(need).reduce((t, [id, n]) => t + (n ?? 0) * (id === 'pumpkin' || id === 'goldfish' ? 4 : id === 'berry' || id === 'fish' ? 2 : 1), 0);
  const used = new Set(s.wishes.map((w) => w.villager));
  const free = VILLAGERS.map((_, i) => i).filter((i) => !used.has(i));
  return {
    id: `${now.toString(36)}-${Math.floor(r() * 1e6).toString(36)}`,
    villager: free.length ? pick(free) : Math.floor(r() * VILLAGERS.length),
    need,
    hearts: size >= 8 ? 3 : size >= 4 ? 2 : 1,
  };
}

/** Check a loaded save and fill in anything missing, so old saves keep working. */
export function normalise(raw: unknown): FarmState | null {
  if (!raw || typeof raw !== 'object' || (raw as FarmState).v !== 1) return null;
  const base = freshFarm();
  const r = raw as Partial<FarmState>;
  const s: FarmState = {
    ...base,
    ...r,
    v: 1,
    plots: { ...base.plots },
    store: { ...base.store, ...(r.store ?? {}) },
    wishes: Array.isArray(r.wishes) && r.wishes.length ? r.wishes.filter((w) => w && w.need).slice(0, 3) : base.wishes,
  };
  // Only keep plots that still exist on the map
  for (const k of Object.keys(s.plots)) {
    const p = r.plots?.[k];
    const crop = p?.crop ?? null;
    if (p && (crop === null || crop in CROP_DEFS)) s.plots[k] = { crop, stage: crop ? (p.stage ?? 0) : 0, wateredAt: p.wateredAt ?? null };
    else if (r.plots) s.plots[k] = { crop: null, stage: 0, wateredAt: null };
  }
  if (!(s.seed in CROP_DEFS)) s.seed = 'carrot';
  return s;
}

// ---------- Farm actions ----------
// Small, pure changes to a farm. The store runs each one on this device straight
// away and, on a family farm, again inside a Firebase transaction on the shared copy.

export function plantOn(s: FarmState, x: number, y: number, crop: CropKind) {
  const p = s.plots[plotKey(x, y)];
  if (!p || p.crop) return false;
  p.crop = crop;
  p.stage = 0;
  p.wateredAt = null;
  return true;
}

export function waterOn(s: FarmState, x: number, y: number, now: number) {
  const p = s.plots[plotKey(x, y)];
  if (!p || !p.crop || p.stage >= 2 || p.wateredAt != null) return false;
  p.wateredAt = now;
  return true;
}

/** Returns how many items were harvested (0 if nothing was ripe). */
export function harvestOn(s: FarmState, x: number, y: number) {
  const p = s.plots[plotKey(x, y)];
  if (!p || !p.crop || p.stage !== 2) return 0;
  const n = CROP_DEFS[p.crop].yield;
  s.store[p.crop] += n;
  p.crop = null;
  p.stage = 0;
  p.wateredAt = null;
  return n;
}

export function fillWishOn(s: FarmState, id: string, now: number): Wish | null {
  const i = s.wishes.findIndex((w) => w.id === id);
  const w = s.wishes[i];
  if (!w || !canFill(s, w)) return null;
  for (const [item, n] of Object.entries(w.need)) s.store[item as ItemId] -= n ?? 0;
  s.hearts += w.hearts;
  s.wishesDone += 1;
  s.wishes.splice(i, 1);
  s.wishes.splice(i, 0, newWish(s, now));
  return w;
}

export function addItemOn(s: FarmState, id: ItemId, n: number) {
  s.store[id] += n;
  if (id === 'fish' || id === 'goldfish') s.fishCaught += n;
}

/** The part of the farm the whole family shares (seed choice and the watering can stay with each player). */
export function sharedOf(s: FarmState) {
  const { seed: _seed, water: _water, ...shared } = s;
  void _seed;
  void _water;
  return JSON.parse(JSON.stringify(shared)) as Omit<FarmState, 'seed' | 'water'>;
}

import { CropKind, CROP_DEFS, ITEM_IDS, ItemId } from './items';
import { VILLAGERS } from './villagers';
import { FIELD, MEADOW_FIELD, Unlocks } from '../world/map';
import { GREENHOUSE_SPEED, PROJECTS, ProjectId, projectDef } from './projects';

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
  /** Family projects: what has been given so far, and when each was finished. */
  projects: Partial<Record<ProjectId, ProjectState>>;
}

export interface ProjectState {
  got: Partial<Record<ItemId, number>>;
  /** When it was finished (ms since epoch). */
  done?: number;
}

export const WATER_MAX = 8;

export const plotKey = (x: number, y: number) => `${x},${y}`;

export function freshFarm(now = Date.now()): FarmState {
  const plots: Record<string, Plot> = {};
  for (const f of [FIELD, MEADOW_FIELD]) {
    for (let y = f.y; y < f.y + f.h; y++) {
      for (let x = f.x; x < f.x + f.w; x++) plots[plotKey(x, y)] = { crop: null, stage: 0, wateredAt: null };
    }
  }
  // A head start so the first thing a new player can do is harvest.
  for (const x of [3, 4, 5, 6]) plots[plotKey(x, 6)] = { crop: 'carrot', stage: 2, wateredAt: null };
  plots[plotKey(3, 7)] = { crop: 'wheat', stage: 1, wateredAt: null };
  plots[plotKey(4, 7)] = { crop: 'wheat', stage: 1, wateredAt: null };
  const store = Object.fromEntries(ITEM_IDS.map((id) => [id, 0])) as Record<ItemId, number>;
  const s: FarmState = { v: 1, plots, store, hearts: 0, wishes: [], wishesDone: 0, seed: 'carrot', water: WATER_MAX, fishCaught: 0, projects: {} };
  while (s.wishes.length < 3) s.wishes.push(newWish(s, now));
  return s;
}

/** Which parts of the farm are open, from the finished projects. */
export function unlocksOf(s: FarmState): Unlocks {
  return { bridge: !!s.projects.bridge?.done, greenhouse: !!s.projects.greenhouse?.done };
}

/** Growth time multiplier: the repaired greenhouse makes every crop grow faster. */
export const growSpeed = (s: FarmState) => (s.projects.greenhouse?.done ? GREENHOUSE_SPEED : 1);

/** Is this plot part of the farm the family can reach? (The meadow field opens with the bridge.) */
export function plotOpen(s: FarmState, x: number, y: number) {
  const m = MEADOW_FIELD;
  const inMeadow = x >= m.x && x < m.x + m.w && y >= m.y && y < m.y + m.h;
  return !inMeadow || !!s.projects.bridge?.done;
}

/** Move crops forward based on the clock. Returns true if anything changed. */
export function growAll(s: FarmState, now = Date.now()) {
  let changed = false;
  const speed = growSpeed(s);
  for (const p of Object.values(s.plots)) {
    if (!p.crop || p.stage >= 2 || p.wateredAt == null) continue;
    if (now - p.wateredAt >= CROP_DEFS[p.crop].stageSec * 1000 * speed) {
      p.stage = (p.stage + 1) as 1 | 2;
      p.wateredAt = null;
      changed = true;
    }
  }
  return changed;
}

/** Seconds until this plot's crop moves to its next stage, or null if it is not growing. */
export function secondsLeft(p: Plot, now = Date.now(), speed = 1) {
  if (!p.crop || p.stage >= 2 || p.wateredAt == null) return null;
  return Math.max(0, Math.ceil(CROP_DEFS[p.crop].stageSec * speed - (now - p.wateredAt) / 1000));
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
        ? [{ carrot: 6 }, { wheat: 6 }, { berry: 3 }, { fish: 2 }, { carrot: 4, fish: 1 }, { pumpkin: 1 }, { wheat: 3, berry: 3 }, { egg: 2 }, { bread: 1 }]
        : [{ pumpkin: 2 }, { berry: 6 }, { fish: 3, carrot: 4 }, { goldfish: 1 }, { wheat: 9 }, { pumpkin: 1, berry: 3 }, { fish: 4 }, { pie: 1 }, { stew: 1 }, { wool: 2 }, { soup: 1, egg: 2 }];
  const need = { ...pick(pool) };
  const worth: Partial<Record<ItemId, number>> = { pumpkin: 4, goldfish: 4, berry: 2, fish: 2, egg: 2, wool: 2, bread: 4, stew: 5, soup: 5, pie: 6 };
  const size = Object.entries(need).reduce((t, [id, n]) => t + (n ?? 0) * (worth[id as ItemId] ?? 1), 0);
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
  // Firebase drops empty objects and zeros, so rebuild projects carefully.
  const projects: FarmState['projects'] = {};
  const rp = (r.projects ?? {}) as Record<string, Partial<ProjectState> | undefined>;
  for (const def of PROJECTS) {
    const v = rp[def.id];
    if (!v) continue;
    const got: Partial<Record<ItemId, number>> = {};
    for (const [id, n] of Object.entries(v.got ?? {})) if (id in s.store && typeof n === 'number' && n > 0) got[id as ItemId] = n;
    projects[def.id] = typeof v.done === 'number' ? { got, done: v.done } : { got };
  }
  s.projects = projects;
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
  finishReadyOn(s, now);
  return w;
}

/** How many of `item` a project still needs. */
export function stillNeeds(s: FarmState, pid: ProjectId, item: ItemId) {
  const need = projectDef(pid)?.need[item] ?? 0;
  return Math.max(0, need - (s.projects[pid]?.got[item] ?? 0));
}

/** Are all a project's items in, and are there enough hearts? */
export function projectReady(s: FarmState, pid: ProjectId) {
  const def = projectDef(pid);
  if (!def) return false;
  return s.hearts >= def.hearts && Object.keys(def.need).every((id) => stillNeeds(s, pid, id as ItemId) === 0);
}

/** Finish every project that is ready. Returns the ones that finished just now. */
export function finishReadyOn(s: FarmState, now: number) {
  const done: ProjectId[] = [];
  for (const def of PROJECTS) {
    const p = s.projects[def.id];
    if (p && !p.done && projectReady(s, def.id)) {
      p.done = now;
      done.push(def.id);
    }
  }
  return done;
}

/** Give a project as many of `item` from the storehouse as it still needs. Returns how many were given. */
export function giveOn(s: FarmState, pid: ProjectId, item: ItemId, now: number) {
  if (!projectDef(pid) || s.projects[pid]?.done) return 0;
  const n = Math.min(s.store[item] ?? 0, stillNeeds(s, pid, item));
  if (n <= 0) return 0;
  const p = (s.projects[pid] ??= { got: {} });
  s.store[item] -= n;
  p.got[item] = (p.got[item] ?? 0) + n;
  finishReadyOn(s, now);
  return n;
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

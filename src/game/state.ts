import { CropKind, CROP_DEFS, ITEM_IDS, ItemId, OLD_MEALS, TreatKind, isTreat } from './items';
import { CATS, CatId, catDef, STARTER_CATS, MOOD_MAX, MOOD_STEP_MS, HAPPY, OKAY, PET_MS, GIFT_MS, GIFTS, GIFT_COUNT } from './cats';
import { Design, DECORATE, DESIGN_MAX, readDesigns } from './icing';
import { FIELD, MEADOW_FIELD, Unlocks } from '../world/map';
import { CourseId, COURSES, HorseId, HORSES } from './ride';
import { GREENHOUSE_SPEED, PROJECTS, ProjectId, projectDef, POST_PACE, PALACE_PACE } from './projects';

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

/** One cat's mood, shared by the family. The mood drops by the clock, like crops grow. */
export interface CatState {
  /** 0 Sulky to 4 Purring, as it was at `at`. */
  mood: number;
  /** When the mood was last set (ms since epoch). */
  at: number;
  /** When each farmer last petted this cat (by player id). */
  pets?: Record<string, number>;
  /** When its next gift is ready (it shows while the cat is happy). */
  gift?: number;
}

export interface FarmState {
  v: 1;
  plots: Record<string, Plot>;
  store: Record<ItemId, number>;
  /** The family's purrs: earned by caring for the cats, never spent. */
  purrs: number;
  cats: Partial<Record<CatId, CatState>>;
  seed: CropKind;
  water: number;
  fishCaught: number;
  /** Family projects: what has been given so far, and when each was finished. */
  projects: Partial<Record<ProjectId, ProjectState>>;
  /** The chickens' last meal, until its eggs are picked up. Left out while the trough is empty. */
  hens?: { at: number; n: number };
  /**
   * Eggs already found from the meal of this time. Kept beside `hens`, not in it: a phone still on 1.0.0
   * rebuilds `hens` from the parts it knows, which would bring found eggs back.
   */
  found?: { at: number; n: number };
  /** Each horse's last meal, and how many gifts of it the family already got (see GIFTS_MAX). */
  horses?: Partial<Record<HorseId, { at: number; got?: number }>>;
  /** Horse Jumps: the courses the family finished, and the golden horseshoes found on each (as bits). */
  courses?: Partial<Record<CourseId, { done?: number; shoes?: number }>>;
  /** The newest design in icing for each kind of treat (game/icing.ts). The next cat to get that treat sees it. */
  deco?: Partial<Record<TreatKind, Design>>;
  /** Treats baked since the plates were last washed (see WASH_EVERY). Older versions leave it alone. */
  dishes?: number;
}

/**
 * How corn is kept on the shared farm. A phone still on a version from before corn throws away crops and items
 * it does not know whenever it changes the farm, but leaves parts like this one alone.
 */
interface SavedCorn {
  n?: number;
  plots?: Record<string, { stage?: 0 | 1 | 2; wateredAt?: number | null }>;
}

export interface ProjectState {
  got: Partial<Record<ItemId, number>>;
  /** When it was finished (ms since epoch). */
  done?: number;
}

export const WATER_MAX = 8;

/** The chickens in the pen. They all eat, or none do: one corn each. */
export const HENS = 4;
/** Eggs a chicken lays in the pen for its corn. */
export const EGGS_EACH = 2;
/** Wool from the sheep when the last egg of a meal is found. */
export const HUNT_WOOL = 2;
/** How long after a meal the eggs are ready (ms). */
export const LAY_MS = 3 * 60 * 1000;

/** What a horse eats, and how long the family can ride it after that (ms). */
export const HORSE_CARROTS = 3;
export const RIDE_MS = 60 * 60 * 1000;
/** What a horse brings home from the first finished ride after a meal. */
export const RIDE_GIFT: Partial<Record<ItemId, number>> = { pebble: 1, berry: 2 };
/** One gift for each meal, and one more when the family finished a ride together. */
const GIFTS_MAX = 2;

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
  const s: FarmState = { v: 1, plots, store, purrs: 0, cats: {}, seed: 'carrot', water: WATER_MAX, fishCaught: 0, projects: {} };
  settleCats(s, now);
  return s;
}

/** Which parts of the farm are open, from the finished projects. */
export function unlocksOf(s: FarmState): Unlocks {
  const d = (id: ProjectId) => !!s.projects[id]?.done;
  return { bridge: d('bridge'), greenhouse: d('greenhouse'), post: d('post'), cushions: d('cushions'), fountain: d('fountain'), palace: d('palace') };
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

/** Check a loaded save and fill in anything missing, so old saves keep working. */
export function normalise(raw: unknown): FarmState | null {
  if (!raw || typeof raw !== 'object' || (raw as FarmState).v !== 1) return null;
  const base = freshFarm();
  const r = raw as Partial<FarmState>;
  const old = raw as { hearts?: number; wishes?: unknown; wishesDone?: unknown };
  const s: FarmState = {
    ...base,
    ...r,
    v: 1,
    plots: { ...base.plots },
    store: { ...base.store },
    // Hearts from the old villager wishes carry over as purrs
    purrs: typeof r.purrs === 'number' ? r.purrs : typeof old.hearts === 'number' ? old.hearts : 0,
    cats: {},
  };
  delete (s as { hearts?: unknown }).hearts;
  delete (s as { wishes?: unknown }).wishes;
  delete (s as { wishesDone?: unknown }).wishesDone;
  // Only items the game still knows; meals from the old kitchen become the nearest cat treat
  for (const [id, n] of Object.entries(r.store ?? {})) {
    if (typeof n !== 'number' || n <= 0) continue;
    const to = (id in s.store ? id : OLD_MEALS[id]) as ItemId | undefined;
    if (to) s.store[to] += n;
  }
  // Cats: Firebase drops zeros, so a sulky cat may come back without its mood
  const rc = (r.cats ?? {}) as Record<string, Partial<CatState> | undefined>;
  for (const def of CATS) {
    const c = rc[def.id];
    if (!c || typeof c.at !== 'number') continue;
    const cs: CatState = { mood: Math.max(0, Math.min(MOOD_MAX, Math.round(c.mood ?? 0))), at: c.at };
    if (c.pets && typeof c.pets === 'object') {
      const pets: Record<string, number> = {};
      for (const [k, t] of Object.entries(c.pets)) if (typeof t === 'number') pets[k] = t;
      if (Object.keys(pets).length) cs.pets = pets;
    }
    if (typeof c.gift === 'number') cs.gift = c.gift;
    s.cats[def.id] = cs;
  }
  settleCats(s, Date.now());
  const corn = (raw as { corn?: SavedCorn }).corn;
  delete (s as { corn?: unknown }).corn;
  if (typeof corn?.n === 'number' && corn.n > 0) s.store.corn += corn.n;
  const pancakes = (raw as { pancakes?: number }).pancakes;
  delete (s as { pancakes?: unknown }).pancakes;
  if (typeof pancakes === 'number' && pancakes > 0) s.store.pancake += pancakes;
  // The chickens' meal
  const hens = r.hens;
  delete s.hens;
  if (typeof hens?.at === 'number' && typeof hens.n === 'number' && hens.n > 0) s.hens = { at: hens.at, n: Math.min(HENS, hens.n) };
  const found = r.found;
  delete s.found;
  if (s.hens && found?.at === s.hens.at && typeof found.n === 'number') s.found = { at: found.at, n: found.n };
  // The horses' meals and the courses
  const horses: NonNullable<FarmState['horses']> = {};
  for (const { id } of HORSES) {
    const h = r.horses?.[id];
    if (typeof h?.at === 'number') horses[id] = typeof h.got === 'number' ? { at: h.at, got: h.got } : { at: h.at };
  }
  delete s.horses;
  if (Object.keys(horses).length) s.horses = horses;
  const courses: NonNullable<FarmState['courses']> = {};
  for (const { id } of COURSES) {
    const c = r.courses?.[id];
    if (!c) continue;
    courses[id] = { ...(typeof c.done === 'number' && { done: c.done }), ...(typeof c.shoes === 'number' && { shoes: c.shoes & 7 }) };
  }
  delete s.courses;
  if (Object.keys(courses).length) s.courses = courses;
  // Only keep plots that still exist on the map
  for (const k of Object.keys(s.plots)) {
    const p = r.plots?.[k];
    const crop = p?.crop ?? null;
    if (p && (crop === null || crop in CROP_DEFS)) s.plots[k] = { crop, stage: crop ? (p.stage ?? 0) : 0, wateredAt: p.wateredAt ?? null };
    else if (r.plots) s.plots[k] = { crop: null, stage: 0, wateredAt: null };
    const c = corn?.plots?.[k];
    if (c && !s.plots[k].crop) s.plots[k] = { crop: 'corn', stage: c.stage ?? 0, wateredAt: c.wateredAt ?? null };
  }
  if (!(s.seed in CROP_DEFS)) s.seed = 'carrot';
  // Firebase drops empty objects and zeros, so rebuild projects carefully.
  const projects: FarmState['projects'] = {};
  const rp = (r.projects ?? {}) as Record<string, Partial<ProjectState> | undefined>;
  for (const def of PROJECTS) {
    const v = rp[def.id];
    if (!v) continue;
    const got: Partial<Record<ItemId, number>> = {};
    for (const [raw, n] of Object.entries(v.got ?? {})) {
      const id = (raw in s.store ? raw : OLD_MEALS[raw]) as ItemId | undefined;
      if (id && typeof n === 'number' && n > 0) got[id] = (got[id] ?? 0) + n;
    }
    projects[def.id] = typeof v.done === 'number' ? { got, done: v.done } : { got };
  }
  s.projects = projects;
  s.deco = readDesigns(r.deco);
  if (!s.deco) delete s.deco;
  s.dishes = typeof r.dishes === 'number' && r.dishes > 0 ? Math.min(DISHES_MAX, Math.floor(r.dishes)) : 0;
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

// ---------- Chickens ----------

/** What the chickens are up to: waiting for corn, eating, or done, with eggs in the pen. */
export function hensNow(s: FarmState, now: number): 'hungry' | 'eating' | 'eggs' {
  if (!s.hens) return 'hungry';
  return now - s.hens.at >= LAY_MS ? 'eggs' : 'eating';
}

/** Put corn in the empty trough, one for each chicken. Returns how many (0 when there is not enough for all). */
export function feedHensOn(s: FarmState, now: number) {
  if (s.hens || s.store.corn < HENS) return 0;
  s.store.corn -= HENS;
  s.hens = { at: now, n: HENS };
  return HENS;
}

/** Eggs still to be found in the pen. */
export function eggsLeftOn(s: FarmState, now: number) {
  if (!s.hens || hensNow(s, now) !== 'eggs') return 0;
  return Math.max(0, s.hens.n * EGGS_EACH - (s.found?.at === s.hens.at ? s.found.n : 0));
}

/**
 * Put eggs found in the pen in the storehouse. They must come from the meal of time `at`, and never add up to
 * more than that meal gave, so players hunting at the same moment cannot double them. The last egg brings
 * the wool and empties the trough for the next meal.
 */
export function gatherEggsOn(s: FarmState, at: number, count: number, now: number) {
  const left = eggsLeftOn(s, now);
  if (s.hens?.at !== at || left <= 0 || count <= 0) return { egg: 0, wool: 0 };
  const egg = Math.min(left, count);
  const wool = egg === left ? HUNT_WOOL : 0;
  addItemOn(s, 'egg', egg);
  if (wool) {
    addItemOn(s, 'wool', wool);
    delete s.hens;
    delete s.found;
  } else s.found = { at, n: s.hens.n * EGGS_EACH - left + egg };
  return { egg, wool };
}

// ---------- Horses ----------

/** How long this horse can still be ridden (ms). 0: it is hungry. */
export function rideLeft(s: FarmState, id: HorseId, now: number) {
  const h = s.horses?.[id];
  return h ? Math.max(0, h.at + RIDE_MS - now) : 0;
}

/** Give a hungry horse its carrots. */
export function feedHorseOn(s: FarmState, id: HorseId, now: number) {
  if (rideLeft(s, id, now) > 0 || s.store.carrot < HORSE_CARROTS) return false;
  s.store.carrot -= HORSE_CARROTS;
  (s.horses ??= {})[id] = { at: now };
  return true;
}

/** The first course is always open, the others when the family finished the one before. */
export const courseOpen = (s: FarmState, i: number) => i === 0 || !!s.courses?.[COURSES[i - 1].id]?.done;

/** Someone reached the finish: remember it, with the horseshoes they found. */
export function courseDoneOn(s: FarmState, id: CourseId, shoes: number, now: number) {
  const c = ((s.courses ??= {})[id] ??= {});
  c.done ??= now;
  if (shoes) c.shoes = (c.shoes ?? 0) | shoes;
}

/**
 * The gift for a finished ride, up to `n` for the meal of time `fed`. Counted on the meal, so players who finish at
 * the same moment cannot double it. Returns how many gifts this ride brought.
 */
export function rideGiftOn(s: FarmState, id: HorseId, fed: number, n: number) {
  const h = s.horses?.[id];
  if (!h || h.at !== fed) return 0;
  const more = Math.max(0, Math.min(n, GIFTS_MAX) - (h.got ?? 0));
  if (!more) return 0;
  h.got = (h.got ?? 0) + more;
  for (const [item, k] of Object.entries(RIDE_GIFT)) addItemOn(s, item as ItemId, k * more);
  return more;
}

// ---------- Cats ----------

/** The cats living on this farm now. */
export function catsHere(s: FarmState): CatId[] {
  const ids: CatId[] = [...STARTER_CATS];
  if (s.projects.cushions?.done) ids.push('skaduwee');
  if (s.projects.fountain?.done) ids.push('hertog');
  return ids;
}

/** Every cat that lives here gets a mood. A cat that just moved in arrives happy. */
export function settleCats(s: FarmState, now: number) {
  for (const id of catsHere(s)) s.cats[id] ??= { mood: HAPPY, at: now };
}

/** How long one mood step lasts for this cat (ms). */
export function moodStep(s: FarmState, id: CatId) {
  const builds = (s.projects.post?.done ? POST_PACE : 1) * (s.projects.palace?.done ? PALACE_PACE : 1);
  return MOOD_STEP_MS * (catDef(id)?.pace ?? 1) * builds;
}

/** A cat's mood right now: 0 Sulky to 4 Purring. */
export function moodOf(s: FarmState, id: CatId, now: number) {
  const c = s.cats[id];
  if (!c) return HAPPY;
  const drop = Math.floor(Math.max(0, now - c.at) / moodStep(s, id));
  return Math.max(0, Math.min(MOOD_MAX, c.mood - drop));
}

function setMood(s: FarmState, id: CatId, mood: number, now: number) {
  const c = (s.cats[id] ??= { mood: HAPPY, at: now });
  c.mood = Math.max(0, Math.min(MOOD_MAX, mood));
  c.at = now;
  // A happy cat starts saving up a gift
  if (c.mood >= HAPPY && c.gift == null) c.gift = now + GIFT_MS;
}

/** Can this farmer pet this cat now? Returns ms to wait (0 = yes). */
export function petWait(s: FarmState, id: CatId, who: string, now: number) {
  const t = s.cats[id]?.pets?.[who];
  return t == null ? 0 : Math.max(0, t + PET_MS - now);
}

export type PetResult = { mood: number; purrs: number } | null;

/**
 * Pet a cat. Petting cheers a sad cat up to Okay (a shy cat, who loves it, up to Happy).
 * Petting a happy cat earns a purr. Each farmer can pet each cat once in a while.
 */
export function petOn(s: FarmState, id: CatId, who: string, now: number): PetResult {
  if (!catsHere(s).includes(id) || petWait(s, id, who, now) > 0) return null;
  const def = catDef(id)!;
  const before = moodOf(s, id, now);
  let purrs = 0;
  if (before >= HAPPY) purrs = 1;
  const top = def.personality === 'shy' ? HAPPY : OKAY;
  const lift = def.personality === 'shy' ? 2 : 1;
  const after = before < top ? Math.min(top, before + lift) : before;
  if (after !== before) setMood(s, id, after, now);
  const c = s.cats[id]!;
  c.pets = { ...(c.pets ?? {}), [who]: now };
  s.purrs += purrs;
  // More purrs can finish a build that was only waiting for them
  if (purrs) finishReadyOn(s, now);
  return { mood: after, purrs };
}

/** How many mood steps a treat gives this cat. */
export function treatLift(id: CatId, treat: TreatKind) {
  const def = catDef(id)!;
  const fav = def.fav === treat;
  if (def.personality === 'greedy') return fav ? 3 : 2;
  return fav ? 2 : 1;
}

export type FeedResult = { mood: number; purrs: number; fav: boolean; deco?: Design } | null;

/** Give a cat a treat from the storehouse. A favourite treat counts double. */
export function feedOn(s: FarmState, id: CatId, treat: TreatKind, now: number): FeedResult {
  if (!catsHere(s).includes(id) || !isTreat(treat) || (s.store[treat] ?? 0) <= 0) return null;
  const def = catDef(id)!;
  const fav = def.fav === treat;
  const before = moodOf(s, id, now);
  let after = Math.min(MOOD_MAX, before + treatLift(id, treat));
  // A proud cat only lets its favourite lift it above Okay
  if (def.personality === 'proud' && !fav) after = Math.max(before, Math.min(after, OKAY));
  s.store[treat] -= 1;
  // The decorated one goes first
  const deco = s.deco?.[treat];
  if (deco) delete s.deco![treat];
  setMood(s, id, after, now);
  const purrs = fav ? 2 : 1;
  s.purrs += purrs;
  finishReadyOn(s, now);
  return { mood: after, purrs, fav, ...(deco && { deco }) };
}

/** Put a design on a treat in the storehouse. An empty one takes the icing off again. */
export function decorateOn(s: FarmState, treat: TreatKind, design: Design) {
  if (!DECORATE.includes(treat) || (s.store[treat] ?? 0) <= 0 || design.s.length > DESIGN_MAX) return false;
  const deco = (s.deco ??= {});
  if (design.s) deco[treat] = design;
  else delete deco[treat];
  return true;
}

/** The cat café: one more purr for the family when every cat has its plate. */
export function cafeOn(s: FarmState, now: number) {
  s.purrs += 1;
  finishReadyOn(s, now);
}

// ---------- Washing up ----------

/** Every three bakes leave a pile of plates by the sink, and no more than two piles wait there. */
export const WASH_EVERY = 3;
const DISHES_MAX = WASH_EVERY * 2;
/** What can turn up under the plates: one of these for a clean pile. */
export const WASH_FINDS: ItemId[] = ['carrot', 'wheat', 'egg', 'berry'];

/** Something came out of the oven (or the pan): into the storehouse with it, and one more dirty dish. */
export function bakedOn(s: FarmState, treat: TreatKind, n: number) {
  addItemOn(s, treat, n);
  s.dishes = Math.min(DISHES_MAX, (s.dishes ?? 0) + 1);
}

/** How many piles of plates wait by the sink. Baking goes on all the same. */
export const pilesOf = (s: FarmState) => Math.floor((s.dishes ?? 0) / WASH_EVERY);

/** One pile is clean. Returns false when someone else just washed the last one. */
export function washOn(s: FarmState, find: ItemId) {
  if (pilesOf(s) < 1 || !WASH_FINDS.includes(find)) return false;
  s.dishes = (s.dishes ?? 0) - WASH_EVERY;
  addItemOn(s, find, 1);
  return true;
}

/** Is a gift waiting by this cat? */
export function giftReady(s: FarmState, id: CatId, now: number) {
  const g = s.cats[id]?.gift;
  return g != null && now >= g && moodOf(s, id, now) >= HAPPY;
}

/** What the waiting gift is (worked out from the cat and the time, so every device agrees). */
export function giftOf(s: FarmState, id: CatId): { item: ItemId; n: number } | null {
  const g = s.cats[id]?.gift;
  if (g == null) return null;
  let h = 0;
  for (const ch of `${id}:${g}`) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const item = GIFTS[h % GIFTS.length];
  return { item, n: GIFT_COUNT[item] ?? 1 };
}

/** Pick up a cat's gift: it goes into the storehouse. */
export function pickGiftOn(s: FarmState, id: CatId, now: number) {
  if (!giftReady(s, id, now)) return null;
  const g = giftOf(s, id)!;
  addItemOn(s, g.item, g.n);
  s.cats[id]!.gift = now + GIFT_MS;
  return g;
}

/** How many of `item` a project still needs. */
export function stillNeeds(s: FarmState, pid: ProjectId, item: ItemId) {
  const need = projectDef(pid)?.need[item] ?? 0;
  return Math.max(0, need - (s.projects[pid]?.got[item] ?? 0));
}

/** Are all a project's items in, and are there enough purrs? */
export function projectReady(s: FarmState, pid: ProjectId) {
  const def = projectDef(pid);
  if (!def) return false;
  return s.purrs >= def.purrs && Object.keys(def.need).every((id) => stillNeeds(s, pid, id as ItemId) === 0);
}

/** The build Lord Snorbaard wants next (they are done in order), or null when all are finished. */
export function currentBuild(s: FarmState): ProjectId | null {
  return PROJECTS.find((p) => !s.projects[p.id]?.done)?.id ?? null;
}

/** Finish every build that is ready. Returns the ones that finished just now. */
export function finishReadyOn(s: FarmState, now: number) {
  const done: ProjectId[] = [];
  for (const def of PROJECTS) {
    const p = s.projects[def.id];
    if (p && !p.done && projectReady(s, def.id)) {
      p.done = now;
      done.push(def.id);
    }
  }
  if (!done.length) return done;
  // A new cat moves in happy, and the palace throws a party: every cat purrs
  settleCats(s, now);
  if (done.includes('palace')) for (const id of catsHere(s)) setMood(s, id, MOOD_MAX, now);
  return done;
}

/** Give a project as many of `item` from the storehouse as it still needs. Returns how many were given. */
export function giveOn(s: FarmState, pid: ProjectId, item: ItemId, now: number) {
  if (!projectDef(pid) || s.projects[pid]?.done || currentBuild(s) !== pid) return 0;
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
  const out = JSON.parse(JSON.stringify(shared)) as Omit<FarmState, 'seed' | 'water'> & { corn?: SavedCorn; pancakes?: number };
  // Corn goes in its own part (see SavedCorn); normalise puts it back
  const plots: NonNullable<SavedCorn['plots']> = {};
  for (const [k, p] of Object.entries(out.plots)) {
    if (p.crop !== 'corn') continue;
    plots[k] = { stage: p.stage, wateredAt: p.wateredAt };
    out.plots[k] = { crop: null, stage: 0, wateredAt: null };
  }
  out.corn = { n: out.store.corn, plots };
  out.store.corn = 0;
  // Pancakes too, for a phone still on 1.5.0
  out.pancakes = out.store.pancake;
  out.store.pancake = 0;
  return out;
}

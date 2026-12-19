import Phaser from 'phaser';
import { CROP_DEFS, CropKind, ItemId, itemName, SEED_ORDER } from './items';
import { canFill, FarmState, freshFarm, growAll, newWish, normalise, Plot, plotKey, WATER_MAX } from './state';
import { STORAGE } from '../config';
import { VILLAGERS } from './villagers';

/**
 * The one place that changes the farm. Scenes call these actions and listen for
 * 'change'. Phase 1 saves on this device; Phase 2 swaps the save for the online farm.
 */
export type ActResult = { ok: boolean; msg: string; kind?: 'plant' | 'water' | 'harvest' | 'info' | 'empty' };

class Store extends Phaser.Events.EventEmitter {
  s: FarmState;
  private saveTimer = 0;

  constructor() {
    super();
    this.s = this.load();
    growAll(this.s);
  }

  private load(): FarmState {
    try {
      const raw = localStorage.getItem(STORAGE.farm);
      if (raw) return normalise(JSON.parse(raw)) ?? freshFarm();
    } catch {
      /* fall through to a fresh farm */
    }
    return freshFarm();
  }

  private changed() {
    this.emit('change', this.s);
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.save(), 400);
  }

  save() {
    try {
      localStorage.setItem(STORAGE.farm, JSON.stringify(this.s));
    } catch {
      /* storage blocked: progress lasts for this visit only */
    }
  }

  /** Call regularly: moves crops on by the clock. */
  tick() {
    if (growAll(this.s)) this.changed();
  }

  plot(x: number, y: number): Plot | undefined {
    return this.s.plots[plotKey(x, y)];
  }

  /** The one action a player takes on a field tile: plant, water or harvest, whichever fits. */
  usePlot(x: number, y: number): ActResult {
    const p = this.plot(x, y);
    if (!p) return { ok: false, msg: '' };
    growAll(this.s);
    if (!p.crop) {
      p.crop = this.s.seed;
      p.stage = 0;
      p.wateredAt = null;
      this.changed();
      return { ok: true, kind: 'plant', msg: `Planted ${CROP_DEFS[p.crop].name.toLowerCase()}` };
    }
    if (p.stage === 2) {
      const def = CROP_DEFS[p.crop];
      this.s.store[p.crop] += def.yield;
      const msg = `+${def.yield} ${itemName(p.crop, def.yield)}`;
      p.crop = null;
      p.stage = 0;
      p.wateredAt = null;
      this.changed();
      return { ok: true, kind: 'harvest', msg };
    }
    if (p.wateredAt == null) {
      if (this.s.water <= 0) return { ok: false, kind: 'empty', msg: 'The can is empty. Fill it at the well!' };
      this.s.water -= 1;
      p.wateredAt = Date.now();
      this.changed();
      return { ok: true, kind: 'water', msg: 'Watered' };
    }
    return { ok: false, kind: 'info', msg: 'Growing…' };
  }

  refillWater(): ActResult {
    const was = this.s.water;
    this.s.water = WATER_MAX;
    this.changed();
    return { ok: true, kind: 'water', msg: was >= WATER_MAX ? 'The can is already full' : 'Watering can filled' };
  }

  setSeed(seed: CropKind) {
    this.s.seed = seed;
    this.changed();
  }

  nextSeed() {
    const i = SEED_ORDER.indexOf(this.s.seed);
    this.setSeed(SEED_ORDER[(i + 1) % SEED_ORDER.length]);
  }

  addItem(id: ItemId, n: number) {
    this.s.store[id] += n;
    if (id === 'fish' || id === 'goldfish') this.s.fishCaught += n;
    this.changed();
  }

  /** Give a villager what they asked for. Returns their thank-you line, or null if not enough yet. */
  fillWish(id: string): { hearts: number; thanks: string } | null {
    const i = this.s.wishes.findIndex((w) => w.id === id);
    const w = this.s.wishes[i];
    if (!w || !canFill(this.s, w)) return null;
    for (const [item, n] of Object.entries(w.need)) this.s.store[item as ItemId] -= n ?? 0;
    this.s.hearts += w.hearts;
    this.s.wishesDone += 1;
    this.s.wishes.splice(i, 1);
    this.s.wishes.splice(i, 0, newWish(this.s));
    this.changed();
    return { hearts: w.hearts, thanks: VILLAGERS[w.villager].thanks };
  }

  anyWishReady() {
    return this.s.wishes.some((w) => canFill(this.s, w));
  }

  /** Start the farm over on this device. */
  reset() {
    this.s = freshFarm();
    this.changed();
  }
}

export const store = new Store();

// Save when the app is hidden or closed, so nothing is lost on a phone.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') store.save();
});

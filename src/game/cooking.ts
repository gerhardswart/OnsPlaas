/**
 * The baking that is going on: which recipe, and which step comes next. The cook carries it from place to
 * place through the kitchen, so it lives outside the scenes. Baking alone is kept on this device (so a closed
 * page never costs the ingredients); baking together is in the shared session (net/live.ts).
 */
import { STORAGE } from '../config';
import { LiveState, playerOrder } from '../net/live';
import { settings, Difficulty } from '../settings';
import { DECORATE } from './icing';
import { CookStep, isTreat, ItemId, itemName, Recipe, RECIPES, TreatKind } from './items';
import { store } from './store';

export type LiveCook = NonNullable<LiveState['cook']>;

interface Solo {
  /** The farm the ingredients came from. */
  farm: string;
  treat: string;
  /** A star or not for each step that is done. */
  won: boolean[];
}

/** What everyone in the kitchen can see of the baking now. */
export interface Baking {
  recipe: Recipe;
  /** The step to do next, and its number. */
  step: CookStep;
  at: number;
  /** Is this step this player's to do? */
  mine: boolean;
  /** Together: whose turn it is, and how far they are with this step (0 to 1). */
  who?: string;
  busy: number;
  live: LiveState | null;
}

const farmId = () => store.remote?.code ?? 'local';

function load(): Solo | null {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE.cooking) || 'null') as Solo | null;
    if (v && Array.isArray(v.won) && RECIPES.some((r) => r.treat === v.treat)) return v;
  } catch {
    /* ignore */
  }
  return null;
}

let solo: Solo | null = load();
/** What was being baked when the page was closed. */
const reopened = solo;
/** Whether each step of the baking together earned its star, as far as this player saw it. */
let liveWon: { id: string; step: number; stars: number; won: boolean[] } | null = null;

function save(s: Solo | null) {
  solo = s;
  try {
    if (s) localStorage.setItem(STORAGE.cooking, JSON.stringify(s));
    else localStorage.removeItem(STORAGE.cooking);
  } catch {
    /* ignore */
  }
}

const mySolo = () => (solo && solo.farm === farmId() ? solo : null);
const recipeOf = (treat: string) => RECIPES.find((r) => r.treat === treat)!;

/** Whose turn a step is: everyone in turn, skipping anyone who left. */
function whoFor(l: LiveState, cook: LiveCook) {
  const ids = (cook.order ?? []).filter((id) => l.players[id]);
  return ids.length ? ids[cook.step % ids.length] : l.host;
}

/** The baking together this player is in, once it has started. */
function liveCook() {
  const l = store.live;
  return l && l.game === 'kitchen' && l.phase === 'play' && l.cook && store.inLive() && store.now() >= (l.startAt ?? 0) ? { l, cook: l.cook } : null;
}

export const cooking = {
  /** The treat that just came out, when it can be decorated: Koekie waits for it at the decorating table. */
  fresh: null as TreatKind | null,

  /** Something came out of the oven: is there room for icing on it? */
  isOut(treat: ItemId) {
    this.fresh = isTreat(treat) && DECORATE.includes(treat) ? treat : null;
  },

  /** The treats in the storehouse that can be decorated. */
  decorable(): TreatKind[] {
    return DECORATE.filter((t) => store.s.store[t] > 0);
  },

  /** The treat to decorate first: the one just baked, or one without a design. */
  toDecorate(): TreatKind | null {
    const all = this.decorable();
    if (this.fresh && all.includes(this.fresh)) return this.fresh;
    return all.find((t) => !store.s.deco?.[t]) ?? all[0] ?? null;
  },

  /** The baking together whose result this player has seen. */
  seen: '',

  /** The baking this player is part of, or null. Together comes before something started alone. */
  now(): Baking | null {
    const t = liveCook();
    if (t) {
      const recipe = RECIPES[t.cook.r] ?? RECIPES[0];
      if (t.cook.step >= recipe.steps.length) return null; // the last cook is taking it out of the oven
      const who = whoFor(t.l, t.cook);
      return { recipe, step: recipe.steps[t.cook.step], at: t.cook.step, mine: who === store.remote?.uid, who, busy: t.cook.prog ?? 0, live: t.l };
    }
    const s = mySolo();
    if (!s) return null;
    const recipe = recipeOf(s.treat);
    return { recipe, step: recipe.steps[s.won.length], at: s.won.length, mine: true, busy: 0, live: null };
  },

  /** The stars so far, one entry per finished step. */
  won(): boolean[] {
    const t = liveCook();
    if (!t) return mySolo()?.won ?? [];
    const { step, stars } = t.cook;
    if (!liveWon || liveWon.id !== t.l.id) liveWon = { id: t.l.id, step: 0, stars: 0, won: [] };
    if (step > liveWon.step) {
      for (let i = liveWon.step; i < step; i++) liveWon.won[i] = i - liveWon.step < stars - liveWon.stars;
      liveWon.step = step;
      liveWon.stars = stars;
    }
    return liveWon.won;
  },

  get difficulty(): Difficulty {
    return liveCook()?.l.diff ?? settings.difficulty;
  },

  /** Take the ingredients and begin. */
  start(r: Recipe) {
    if (mySolo() || !store.takeIngredients(r)) return false;
    this.fresh = null;
    save({ farm: farmId(), treat: r.treat, won: [] });
    return true;
  },

  /** A step is done (baking alone). Returns true when it was the last one. */
  stepDone(star: boolean) {
    const s = mySolo();
    if (!s) return true;
    const won = [...s.won, star];
    if (won.length >= recipeOf(s.treat).steps.length) return true;
    save({ ...s, won });
    return false;
  },

  /** The treats come out: one, or two when every step earned its star. The caller puts them in the storehouse. */
  finish(perfect: boolean) {
    const s = mySolo();
    if (!s) return null;
    save(null);
    const r = recipeOf(s.treat);
    const n = perfect ? 2 : 1;
    store.event(`baked ${n} ${itemName(r.treat, n)}`);
    return { recipe: r, n };
  },

  /**
   * Out of the kitchen with something half done: there is no treat, and the ingredients are used up. Only when the
   * page was closed in the middle of it (a phone does that by itself) do they go back in the storehouse.
   */
  putAway(): 'used' | 'back' | null {
    const s = mySolo();
    if (!s) return null;
    save(null);
    if (s !== reopened) return 'used';
    store.putBack(recipeOf(s.treat));
    return 'back';
  },

  /** Walking out of a baking together: the others carry on. When the last one leaves it
   * is over and the ingredients are used up, unless every step was done: then it is a treat. */
  async leaveTogether(): Promise<'used' | null> {
    const t = liveCook();
    if (!t) return null;
    const r = RECIPES[t.cook.r] ?? RECIPES[0];
    const last = Object.keys(t.l.players).length === 1 && (await store.liveClaimReward());
    const ready = t.cook.step >= r.steps.length;
    if (last && ready) store.baked(r.treat, 1);
    await store.liveLeave();
    return last && !ready ? 'used' : null;
  },

  /** Hand the bowl to the next cook. Returns the session's cooking state after it, or null if it was already passed on. */
  async passOn(star: boolean): Promise<LiveCook | null> {
    const t = liveCook();
    const uid = store.remote?.uid ?? '';
    if (!t) return null;
    const step = t.cook.step;
    let after: LiveCook | null = null;
    const ok = await store.liveTx<LiveCook>('cook', (cur) => {
      if (!cur || cur.step !== step) return undefined;
      after = {
        ...cur,
        step: step + 1,
        stars: cur.stars + (star ? 1 : 0),
        prog: 0,
        needle: 0,
        zone: 0.35 + Math.random() * 0.45,
        by: { ...(cur.by ?? {}), [uid]: (cur.by?.[uid] ?? 0) + 1 },
      };
      return after;
    });
    return ok ? after : null;
  },

  /** The start of a baking together, added to the session when the host presses Start. */
  firstTurn(r: number): LiveCook {
    const l = store.live;
    return { r, step: 0, stars: 0, order: l ? playerOrder(l) : [], prog: 0, needle: 0, zone: 0.35 + Math.random() * 0.45 };
  },

  /** What a cook has in their hands, as shared with the family: "dish:2:1" is recipe 2 with one step done. */
  carried(): string | null {
    const b = this.now();
    return b?.mine ? `dish:${RECIPES.indexOf(b.recipe)}:${b.at}` : null;
  },
};

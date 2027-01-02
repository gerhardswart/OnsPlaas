import Phaser from 'phaser';
import type { MapId } from '../world/map';
import { WeaponKind, isWeapon, maxHearts } from './weapons';
import { CROP_DEFS, CropKind, ItemId, itemName, SEED_ORDER, ITEM_NAMES } from './items';
import {
  addItemOn,
  FarmState,
  petOn,
  feedOn,
  bakedOn,
  cafeOn,
  decorateOn,
  washOn,
  pickGiftOn,
  giftReady,
  moodOf,
  catsHere,
  freshFarm,
  growAll,
  harvestOn,
  normalise,
  plantOn,
  Plot,
  plotKey,
  sharedOf,
  WATER_MAX,
  waterOn,
  giveOn,
  unlocksOf,
  plotOpen,
  growSpeed,
  secondsLeft,
  hensNow,
  feedHensOn,
  eggsLeftOn,
  gatherEggsOn,
  LAY_MS,
  rideLeft,
  feedHorseOn,
  courseOpen,
  courseDoneOn,
  rideGiftOn,
  HORSE_CARROTS,
} from './state';
import { CourseId, courseOf, HorseId, horseName, HORSES } from './ride';
import { PROJECTS, ProjectId, projectDef } from './projects';
import { Recipe } from './items';
import { STORAGE } from '../config';
import { CatId, catDef, MOODS } from './cats';
import type { TreatKind } from './items';
import { Remote, FeedItem, Member, Me } from '../net/remote';
import { LiveGame, LiveState, parseLive } from '../net/live';
import { settings } from '../settings';
import { caredForCat, refreshReminder, setReminder } from '../reminders';
import { get, onDisconnect, remove, runTransaction, set, update } from 'firebase/database';

/**
 * The one place that changes the farm. Scenes call these actions and listen for
 * 'change'. On a family farm every action also runs on the shared copy in Firebase,
 * and changes made by family members flow back in through 'change'.
 */
export type ActResult = { ok: boolean; msg: string; kind?: 'plant' | 'water' | 'harvest' | 'info' | 'empty' };

type Op = (s: FarmState, now: number) => unknown;
/** Which map a family member is on (older copies of the game leave it out: the farm). */
export const mapOf = (m: Member): MapId => (m.pos?.m === 'woods' || m.pos?.m === 'palace' || m.pos?.m === 'kitchen' ? m.pos.m : 'farm');

export type Tool = 'seeds' | 'can' | 'scythe' | WeaponKind | null;

/** The emojis a farmer can show: friendly, and short enough for a bubble. */
export const EMOTES = ['👋', '😀', '😂', '❤️', '👍', '😮', '🎉', '😴'];
/** How long an emoji bubble stays up (ms). */
export const EMOTE_MS = 3500;

class Store extends Phaser.Events.EventEmitter {
  s: FarmState;
  remote: Remote | null = null;
  /** True once the shared farm has arrived from Firebase at least once. */
  synced = false;
  online = false;
  feed: FeedItem[] = [];
  members: Member[] = [];
  /** The family's live game session, if someone started one. */
  live: LiveState | null = null;
  /** True when Firebase refused the last game together: its rules need publishing again. */
  liveDenied = false;
  private saveTimer = 0;
  private pendingHarvest: Partial<Record<ItemId, number>> = {};
  private harvestTimer = 0;

  constructor() {
    super();
    this.s = this.loadLocal(STORAGE.farm);
    growAll(this.s);
  }

  /** This device's clock, corrected to the server's on a family farm. */
  now() {
    return Date.now() + (this.remote?.offset ?? 0);
  }

  get code() {
    return this.remote?.code ?? null;
  }

  // ---------- Saving ----------

  private cacheKey() {
    return this.remote ? `${STORAGE.farm}.${this.remote.code}` : STORAGE.farm;
  }

  private loadLocal(key: string): FarmState {
    try {
      const raw = localStorage.getItem(key);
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

  /** Save on this device (on a family farm this is a copy for opening quickly and playing offline). */
  save() {
    try {
      localStorage.setItem(this.cacheKey(), JSON.stringify(this.s));
    } catch {
      /* storage blocked: progress lasts for this visit only */
    }
  }

  // ---------- Family farm ----------

  /** Join a family farm and keep this device in step with it. */
  async goOnline(code: string, me: Me) {
    this.goLocal(false);
    const remote = await Remote.open(code);
    this.remote = remote;
    this.synced = false;
    const personal = { seed: this.s.seed, water: this.s.water };
    this.s = { ...this.loadLocal(this.cacheKey()), ...personal };
    growAll(this.s, this.now());
    this.changed();
    remote.setMe(me);
    void refreshReminder();
    remote.listen({
      farm: (raw) => {
        if (this.remote !== remote) return;
        const shared = normalise(raw);
        if (!shared) return;
        this.s = { ...shared, seed: this.s.seed, water: this.s.water };
        growAll(this.s, this.now());
        this.synced = true;
        this.changed();
      },
      feed: (items) => {
        this.feed = items;
        this.emit('feed', items);
      },
      members: (m) => {
        this.members = m;
        this.emit('feed', this.feed);
        this.emit('members', m);
      },
      live: (raw) => {
        this.live = parseLive(raw, this.now());
        this.emit('live', this.live);
      },
      connection: (on) => {
        this.online = on;
        this.emit('connection', on);
        // Coming back online: Firebase cleared our spot when we dropped, so share it again.
        if (on && this.wantPos) setTimeout(() => this.sendPos({ ...this.wantPos! }, true), 300);
        if (!on) this.lastPos = null;
      },
    });
  }

  /** Stop syncing and go back to this device's own farm. */
  goLocal(reload = true) {
    if (this.remote) {
      this.flushHarvestNote();
      void this.remote.leave();
    }
    this.remote = null;
    this.synced = false;
    this.online = false;
    this.feed = [];
    this.members = [];
    if (reload) {
      // Reminders belong to the family farm
      if (settings.reminder !== 'off') void setReminder('off');
      this.s = this.loadLocal(STORAGE.farm);
      growAll(this.s);
      this.changed();
    }
  }

  setMe(me: Me) {
    this.remote?.setMe(me);
  }

  private lastPos: { x: number; y: number; t?: string; m?: MapId; a?: string; h?: number } | null = null;
  private wantPos: { x: number; y: number; t?: string; m?: MapId; a?: string; h?: number } | null = null;
  private posTimer: ReturnType<typeof setTimeout> | undefined;
  private lastPosAt = 0;

  /**
   * Share where this player stands (in tiles) so the family sees them walk around.
   * Sent at most about three times a second, and only when it changed.
   */
  sendPos(pos: { x: number; y: number } | null, force = false) {
    if (!this.remote) return;
    const t = Date.now();
    // What the farmer holds goes along, so the family sees it in their hand too
    const held = this.carrying ?? (this.tool === 'seeds' ? `seeds:${this.s.seed}` : this.tool ?? undefined);
    const r: { x: number; y: number; t?: string; m?: MapId; a?: string; h?: number } | null = pos && { x: Math.round(pos.x * 100) / 100, y: Math.round(pos.y * 100) / 100 };
    if (r && held) r.t = held;
    // The latest attack goes along too, so the family sees the swing or the arrow
    if (r && this.atk && this.map === 'woods') r.a = this.atk;
    // Health too, so the family can see who needs help
    if (r && this.map === 'woods') r.h = this.health;
    // Which map they are on; left out on the farm, so older copies of the game still understand it
    if (r && this.map !== 'farm') r.m = this.map;
    const same = r && this.lastPos ? r.x === this.lastPos.x && r.y === this.lastPos.y && r.t === this.lastPos.t && r.m === this.lastPos.m && r.a === this.lastPos.a && r.h === this.lastPos.h : r === this.lastPos;
    this.wantPos = r;
    if (same) return;
    if (!force && r && t - this.lastPosAt < 330) {
      // Too soon: send the latest spot a moment later, so where they stop is always shared.
      this.posTimer ??= setTimeout(() => {
        this.posTimer = undefined;
        if (this.wantPos) this.sendPos(this.wantPos);
      }, 340);
      return;
    }
    if (!this.remote.setPos(r)) return;
    this.lastPos = r;
    this.lastPosAt = t;
  }

  private lastEmote = 0;

  /** Show an emoji above this farmer. Everyone on the farm sees it for a few seconds. */
  emote(e: string) {
    if (!EMOTES.includes(e)) return;
    const t = Date.now();
    if (t - this.lastEmote < 700) return;
    this.lastEmote = t;
    this.emit('emote', e);
    this.remote?.setEmote(e, this.now());
  }

  /** Family members on the farm right now, other than this player. */
  /** Family members (not this player) who are walking around right now, on any map. */
  othersAround() {
    const me = this.remote?.uid;
    return this.members.filter((m) => m.online && m.pos && m.uid !== me);
  }

  /** Family members on the same map as this player. */
  othersOnMap(map: MapId = this.map) {
    return this.othersAround().filter((m) => mapOf(m) === map);
  }

  /**
   * The map this player is on. Farm tools stay on the farm: going into the woods puts
   * the tool away, and coming home picks it up again.
   */
  map: MapId = 'farm';
  private farmTool: Tool = null;
  /** What a cook carries through the kitchen (see game/cooking.ts). It shows in their hands instead of a tool. */
  carrying: string | null = null;
  /** The weapon held last time in the woods: picked up again on the way back in. */
  private weapon: WeaponKind = 'sword';

  setMap(map: MapId) {
    if (this.map === map) return;
    // Weapons are only for the woods, and the kitchen needs free hands: farm tools wait outside both.
    // The palace is peaceful, so there they are simply carried along.
    if (this.map === 'woods' && isWeapon(this.tool)) this.weapon = this.tool;
    if (this.map === 'woods' || this.map === 'kitchen') this.tool = this.farmTool;
    if (map === 'woods' || map === 'kitchen') {
      this.farmTool = this.tool;
      this.tool = map === 'woods' ? this.weapon : null;
    }
    if (map === 'woods') this.health = this.maxHealth;
    this.map = map;
    this.changed();
  }

  /** This farmer's health in the woods (not saved: you always walk in with full hearts). */
  health = maxHearts(settings.difficulty);

  setHealth(n: number) {
    const h = Math.max(0, Math.min(this.maxHealth, Math.round(n)));
    if (h === this.health) return;
    this.health = h;
    // Only the screen changes: health is not part of the shared farm
    this.emit('change', this.s);
  }
  get maxHealth() {
    return maxHearts(settings.difficulty);
  }

  /** "s12:24.5:14.4": the 12th attack, a sword swing at that spot (in tiles). */
  private atk = '';
  private atkSeq = 0;

  /** Share an attack with the family: they see the swing or the arrow fly. */
  attack(kind: WeaponKind, tx: number, ty: number) {
    this.atk = `${kind === 'sword' ? 's' : 'b'}${++this.atkSeq}:${Math.round(tx * 100) / 100}:${Math.round(ty * 100) / 100}`;
    if (this.wantPos) this.sendPos({ x: this.wantPos.x, y: this.wantPos.y });
  }

  /** The farm to upload when someone starts a new family farm: this device's progress. */
  sharedSnapshot() {
    return sharedOf(this.s);
  }

  // ---------- Playing together live ----------

  private me() {
    const m = this.members.find((x) => x.uid === this.remote?.uid);
    return m ? { name: m.name, critter: m.critter, scarf: m.scarf } : { name: 'Farmer', critter: 0, scarf: 0 };
  }

  /** Is this player in the live session? */
  inLive() {
    const uid = this.remote?.uid;
    return !!(uid && this.live?.players[uid]);
  }

  isLiveHost() {
    return !!this.live && this.live.host === this.remote?.uid;
  }

  /**
   * Start a game together, or join the one already waiting for players.
   * Returns false when not on a family farm, or another game is already being played.
   */
  async liveCreate(game: LiveGame, extra: Partial<LiveState> = {}) {
    const r = this.remote;
    if (!r) return false;
    const now = this.now();
    const me = this.me();
    const uid = r.uid;
    let joined = false;
    let res;
    try {
      res = await runTransaction(r.path('live'), (cur) => {
      const live = parseLive(cur, now);
      if (live && live.phase !== 'done') {
        if (live.phase === 'lobby' && live.game === game) {
          joined = true;
          return undefined; // join it below instead
        }
        return undefined;
      }
      const l: LiveState = {
        id: `${now.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`,
        game,
        host: uid,
        hostName: me.name,
        phase: 'lobby',
        created: now,
        seed: Math.floor(Math.random() * 2 ** 31),
        diff: settings.difficulty,
        players: { [uid]: { ...me, at: now } },
        ...extra,
      };
      return l;
    });
    } catch (e) {
      // Offline, or the database rules on Firebase do not allow live games yet
      this.liveDenied = /permission/i.test(String(e));
      return false;
    }
    this.liveDenied = false;
    if (joined) return this.liveJoin();
    if (!res.committed) return false;
    void onDisconnect(r.path('live')).remove();
    r.post(`wants to play ${gameName(game)} together. Come and join!`);
    return true;
  }

  /** Join the session that is waiting for players. */
  async liveJoin() {
    const r = this.remote;
    if (!r || !this.live || this.live.phase !== 'lobby') return false;
    try {
      await set(r.path(`live/players/${r.uid}`), { ...this.me(), at: this.now() });
    } catch {
      return false;
    }
    void onDisconnect(r.path(`live/players/${r.uid}`)).remove();
    return true;
  }

  /** Leave the session. The host leaving a lobby (or a finished game) closes it for everyone. */
  async liveLeave() {
    const r = this.remote;
    const l = this.live;
    if (!r || !l) return;
    try {
      if (l.host === r.uid && l.phase !== 'play') {
        await onDisconnect(r.path('live')).cancel();
        await remove(r.path('live'));
      } else {
        await onDisconnect(r.path(`live/players/${r.uid}`)).cancel();
        await remove(r.path(`live/players/${r.uid}`));
        if (l.host === r.uid && l.phase === 'play') {
          // Hand the game to someone still playing, so it can finish
          const next = Object.keys(l.players).find((u) => u !== r.uid);
          if (next) await update(r.path('live'), { host: next });
          else await remove(r.path('live'));
          await onDisconnect(r.path('live')).cancel();
        }
      }
    } catch {
      /* offline: Firebase cleans up when we disconnect */
    }
  }

  /** Host: start the game after a 3 second countdown. */
  liveStart(extra: Partial<LiveState> = {}) {
    const r = this.remote;
    if (!r || !this.isLiveHost()) return;
    void update(r.path('live'), { phase: 'play', startAt: this.now() + 3500, ...extra });
  }

  /** Write a small piece of the live session (for example "grabs/12"). */
  liveSet(sub: string, value: unknown) {
    const r = this.remote;
    if (!r) return Promise.resolve();
    return set(r.path(`live/${sub}`), value).catch(() => {});
  }

  /** Write several pieces of the live session in one go. */
  liveUpdate(parts: Partial<LiveState>) {
    const r = this.remote;
    if (!r) return Promise.resolve();
    return update(r.path('live'), parts).catch(() => {});
  }

  /** Change a piece of the live session safely when several players write at once. */
  async liveTx<T>(sub: string, fn: (cur: T | null) => T | undefined) {
    const r = this.remote;
    if (!r) return false;
    try {
      const res = await runTransaction(r.path(`live/${sub}`), (cur) => fn(cur as T | null));
      return res.committed;
    } catch {
      return false;
    }
  }

  /** True for exactly one player: the first to call it puts the shared reward in the storehouse. */
  liveClaimReward() {
    return this.liveTx<boolean>('rewarded', (cur) => (cur ? undefined : true));
  }

  liveEnd(result: Record<string, number> = {}, extra: Partial<LiveState> = {}) {
    const r = this.remote;
    if (!r) return;
    void update(r.path('live'), { phase: 'done', result, ...extra });
  }

  /** Read the session straight from the database (used right after joining). */
  async liveFetch() {
    const r = this.remote;
    if (!r) return null;
    const snap = await get(r.path('live'));
    return parseLive(snap.val(), this.now());
  }

  /** Leave a note on the family noticeboard. */
  note(text: string) {
    this.remote?.post(text, 'note');
  }

  /**
   * Run an action here straight away, and on the shared farm too. If a family member
   * changed the same thing a moment earlier, Firebase re-runs it on their version.
   */
  private apply(op: Op) {
    const now = this.now();
    growAll(this.s, now);
    op(this.s, now);
    this.changed();
    if (this.remote) {
      void this.remote
        .transact((cur) => {
          const s = normalise(cur);
          if (!s) return;
          growAll(s, now);
          op(s, now);
          for (const k of Object.keys(cur)) delete cur[k];
          Object.assign(cur, sharedOf(s));
        })
        .catch(() => {
          /* offline or refused: the next update from Firebase puts the farm right */
        });
    }
  }

  // ---------- Actions ----------

  /** Call regularly: moves crops on by the clock (on this device's copy). */
  tick() {
    if (growAll(this.s, this.now())) this.changed();
    // Cats' moods drop, gifts and eggs appear and horses get hungry by the clock: redraw when that happens
    const sig = `${this.catSig()}|${this.hens()}|${HORSES.map((h) => (this.rideLeft(h.id) > 0 ? 1 : 0)).join('')}`;
    if (sig !== this.lastCatSig) {
      this.lastCatSig = sig;
      this.emit('change', this.s);
    }
  }

  private lastCatSig = '';
  private catSig() {
    const now = this.now();
    return this.cats()
      .map((id) => `${this.mood(id)}${giftReady(this.s, id, now) ? 'g' : ''}`)
      .join(',');
  }

  /** A field plot the family can reach (meadow plots only once the bridge is fixed). */
  plot(x: number, y: number): Plot | undefined {
    if (!plotOpen(this.s, x, y)) return undefined;
    return this.s.plots[plotKey(x, y)];
  }

  secondsLeft(x: number, y: number) {
    const p = this.plot(x, y);
    return p ? secondsLeft(p, this.now(), growSpeed(this.s)) : null;
  }

  unlocks() {
    return unlocksOf(this.s);
  }

  /** Post a line on the family noticeboard (only on a family farm). */
  event(text: string) {
    this.remote?.post(text);
  }

  /** Run an action and tell the family about any project it finished. */
  private applyAndCelebrate(op: Op, first?: () => void) {
    const before = new Set(PROJECTS.filter((p) => this.s.projects[p.id]?.done).map((p) => p.id));
    this.apply(op);
    first?.();
    const done = PROJECTS.filter((p) => this.s.projects[p.id]?.done && !before.has(p.id));
    for (const p of done) this.remote?.post(p.doneLine);
    if (done.length) this.emit('project-done', done.map((p) => p.id));
    return done;
  }

  /** Give a project as many of `item` from the storehouse as it still needs. Returns how many. */
  give(pid: ProjectId, item: ItemId): number {
    let given = 0;
    this.applyAndCelebrate(
      (s, now) => {
        const n = giveOn(s, pid, item, now);
        if (s === this.s) given = n;
      },
      () => given > 0 && this.remote?.post(`gave ${given} ${itemName(item, given)} to "${projectDef(pid)!.name}"`),
    );
    return given;
  }

  /** Does the storehouse hold everything this recipe needs? */
  canCook(r: Recipe) {
    return Object.entries(r.need).every(([id, n]) => this.s.store[id as ItemId] >= (n ?? 0));
  }

  /** Take a recipe's ingredients out of the storehouse. Returns false if something is missing. */
  takeIngredients(r: Recipe) {
    if (!this.canCook(r)) return false;
    this.apply((s) => {
      if (!Object.entries(r.need).every(([id, n]) => s.store[id as ItemId] >= (n ?? 0))) return;
      for (const [id, n] of Object.entries(r.need)) s.store[id as ItemId] -= n ?? 0;
    });
    return true;
  }

  /** Put several mini game rewards in the storehouse at once. */
  addItems(items: Partial<Record<ItemId, number>>) {
    const list = Object.entries(items).filter(([, n]) => (n ?? 0) > 0) as [ItemId, number][];
    if (!list.length) return;
    this.apply((s) => {
      for (const [id, n] of list) addItemOn(s, id, n);
    });
  }

  /** The one action a player takes on a field tile: plant, water or harvest, whichever fits. */
  usePlot(x: number, y: number): ActResult {
    const p = this.plot(x, y);
    if (!p) return { ok: false, msg: '' };
    growAll(this.s, this.now());
    if (!p.crop) {
      const crop = this.s.seed;
      this.apply((s) => plantOn(s, x, y, crop));
      return { ok: true, kind: 'plant', msg: `Planted ${CROP_DEFS[crop].name.toLowerCase()}` };
    }
    if (p.stage === 2) {
      const crop = p.crop;
      const n = CROP_DEFS[crop].yield;
      this.apply((s) => harvestOn(s, x, y));
      this.noteHarvest(crop, n);
      return { ok: true, kind: 'harvest', msg: `+${n} ${itemName(crop, n)}` };
    }
    if (p.wateredAt == null) {
      if (this.s.water <= 0) return { ok: false, kind: 'empty', msg: 'The can is empty. Fill it at the well!' };
      this.s.water -= 1;
      this.apply((s, now) => waterOn(s, x, y, now));
      return { ok: true, kind: 'water', msg: 'Watered' };
    }
    return { ok: false, kind: 'info', msg: 'Growing…' };
  }

  /** Fill the can. A tap on the well also puts the can in hand; walking past keeps the tool you hold. */
  refillWater(takeCan = true): ActResult {
    const was = this.s.water;
    this.s.water = WATER_MAX;
    if (takeCan) this.tool = 'can';
    this.changed();
    return { ok: true, kind: 'water', msg: was >= WATER_MAX ? 'The can is already full' : 'Watering can filled' };
  }

  /**
   * The one thing this player holds: the seed bag plants and the can waters as they
   * walk over the field. null means empty hands.
   */
  tool: Tool = null;

  setTool(t: Tool) {
    if (this.tool === t) return;
    this.tool = t;
    this.changed();
  }

  /**
   * Called when the farmer steps onto a field tile: plant with the seed bag on empty
   * soil, or water a thirsty crop with the can. Returns null when there is nothing to do.
   */
  walkOver(x: number, y: number): ActResult | null {
    const p = this.plot(x, y);
    if (!p) return null;
    growAll(this.s, this.now());
    if (this.tool === 'seeds' && !p.crop) return this.usePlot(x, y);
    if (this.tool === 'can' && p.crop && p.stage < 2 && p.wateredAt == null) return this.usePlot(x, y);
    if (this.tool === 'scythe' && p.crop && p.stage === 2) return this.usePlot(x, y);
    return null;
  }

  setSeed(seed: CropKind) {
    this.s.seed = seed;
    this.tool = 'seeds';
    this.changed();
  }

  nextSeed() {
    const i = SEED_ORDER.indexOf(this.s.seed);
    this.setSeed(SEED_ORDER[(i + 1) % SEED_ORDER.length]);
  }

  addItem(id: ItemId, n: number) {
    this.apply((s) => addItemOn(s, id, n));
    if (id === 'goldfish') this.remote?.post('caught a golden fish!');
  }

  /** Start the whole farm over (asked for with the farm code first). Everyone in the family sees the fresh farm. */
  resetFarm() {
    this.apply((s, now) => {
      const fresh = freshFarm(now);
      for (const k of Object.keys(s)) delete (s as unknown as Record<string, unknown>)[k];
      Object.assign(s, fresh);
    });
    this.remote?.post('started the family farm over. A fresh start!');
  }

  /** Who this player is, for remembering who petted a cat: the family id online, or "me". */
  playerKey() {
    return this.remote?.uid ?? 'me';
  }

  /** Pet a cat. Returns what happened, or null when this farmer petted it a moment ago. */
  pet(id: CatId) {
    const who = this.playerKey();
    let r: ReturnType<typeof petOn> = null;
    this.applyAndCelebrate((s, now) => {
      const res = petOn(s, id, who, now);
      if (s === this.s) r = res;
    });
    if (r) caredForCat();
    return r as ReturnType<typeof petOn>;
  }

  /** Keep a design in icing (game/icing.ts) on a treat in the storehouse. */
  decorate(treat: TreatKind, s: string) {
    const by = this.remote ? this.me().name : '';
    this.apply((f) => decorateOn(f, treat, { s, by }));
    if (s) this.event(`decorated a ${itemName(treat, 1)}`);
  }

  /** A recipe that never got going: its ingredients go back. (Not with addItems, which counts a fish as caught.) */
  putBack(r: Recipe) {
    this.apply((f) => {
      for (const [id, n] of Object.entries(r.need) as [ItemId, number][]) f.store[id] += n;
    });
  }

  /** A treat is ready. */
  baked(treat: TreatKind, n: number) {
    this.apply((f) => bakedOn(f, treat, n));
  }

  /** A pile of plates is clean. Returns false when it was washed already. */
  wash(find: ItemId) {
    let ok = false;
    this.apply((f) => {
      const done = washOn(f, find);
      if (f === this.s) ok = done;
    });
    if (ok) this.event(`washed the plates and found 1 ${itemName(find, 1)}`);
    return ok;
  }

  /** Every cat in the café has its plate. */
  cafeDone() {
    this.applyAndCelebrate((s, now) => cafeOn(s, now));
    this.event('gave every cat a plate in the cat café (+1 purr)');
  }

  /** Give a cat a treat from the storehouse. */
  feedCat(id: CatId, treat: TreatKind) {
    let r: ReturnType<typeof feedOn> = null;
    this.applyAndCelebrate((s, now) => {
      const res = feedOn(s, id, treat, now);
      if (s === this.s) r = res;
    });
    const res = r as ReturnType<typeof feedOn>;
    if (res) caredForCat();
    if (res) this.remote?.post(`gave ${catDef(id)!.name} ${res.fav ? 'its favourite, ' : 'a '}${itemName(treat, 1)} (${MOODS[res.mood]})`);
    return res;
  }

  /** Pick up the gift a happy cat left. */
  pickGift(id: CatId) {
    let g: ReturnType<typeof pickGiftOn> = null;
    this.apply((s, now) => {
      const res = pickGiftOn(s, id, now);
      if (s === this.s) g = res;
    });
    const res = g as ReturnType<typeof pickGiftOn>;
    if (res) this.remote?.post(`found a gift from ${catDef(id)!.name}: ${res.n} ${itemName(res.item, res.n)}`);
    return res;
  }

  /** What the chickens are up to now. */
  hens() {
    return hensNow(this.s, this.now());
  }

  /** Seconds until the eggs are ready (0 when the chickens are not eating). */
  eggSeconds() {
    return this.s.hens ? Math.max(0, Math.ceil((this.s.hens.at + LAY_MS - this.now()) / 1000)) : 0;
  }

  /** Give the chickens corn from the storehouse. Returns how many they got. */
  feedHens() {
    let n = 0;
    this.apply((s, now) => {
      const got = feedHensOn(s, now);
      if (s === this.s) n = got;
    });
    if (n) this.remote?.post(`fed the chickens ${n} corn`);
    return n;
  }

  /** Eggs still to be found in the pen. */
  eggsLeft() {
    return eggsLeftOn(this.s, this.now());
  }

  /** Put eggs found in the pen in the storehouse. Returns what the family got for them. */
  gatherEggs(meal: number, count: number) {
    let got = { egg: 0, wool: 0 };
    this.apply((s, now) => {
      const r = gatherEggsOn(s, meal, count, now);
      if (s === this.s) got = r;
    });
    return got;
  }

  /** How long this horse can still be ridden (ms), 0 when it is hungry. */
  rideLeft(id: HorseId) {
    return rideLeft(this.s, id, this.now());
  }

  /** Give a horse its carrots. Returns false when there are too few, or someone else just fed it. */
  feedHorse(id: HorseId) {
    let ok = false;
    this.apply((s, now) => {
      const fed = feedHorseOn(s, id, now);
      if (s === this.s) ok = fed;
    });
    if (ok) this.event(`fed ${horseName(id)} ${HORSE_CARROTS} carrots. Who wants to ride?`);
    return ok;
  }

  courseOpen(i: number) {
    return courseOpen(this.s, i);
  }

  /** Reached the finish of a course. */
  courseDone(id: CourseId, shoes: number, horse: HorseId) {
    this.apply((s, now) => courseDoneOn(s, id, shoes, now));
    this.event(`rode ${horseName(horse)} to the finish of ${courseOf(id)!.name}`);
  }

  /** The gift of a finished ride (2: the family finished together). Returns how many gifts it brought. */
  rideGift(horse: HorseId, fed: number, n: number) {
    let got = 0;
    this.apply((s) => {
      const k = rideGiftOn(s, horse, fed, n);
      if (s === this.s) got = k;
    });
    return got;
  }

  mood(id: CatId) {
    return moodOf(this.s, id, this.now());
  }

  cats() {
    return catsHere(this.s);
  }

  /** Harvests are gathered into one noticeboard line, sent after a short pause. */
  private noteHarvest(crop: ItemId, n: number) {
    if (!this.remote) return;
    this.pendingHarvest[crop] = (this.pendingHarvest[crop] ?? 0) + n;
    window.clearTimeout(this.harvestTimer);
    this.harvestTimer = window.setTimeout(() => this.flushHarvestNote(), 15000);
  }

  flushHarvestNote() {
    window.clearTimeout(this.harvestTimer);
    const parts = Object.entries(this.pendingHarvest).map(([id, n]) => `${n} ${n === 1 ? ITEM_NAMES[id as ItemId].one : ITEM_NAMES[id as ItemId].many}`);
    this.pendingHarvest = {};
    if (parts.length && this.remote) this.remote.post(`harvested ${parts.join(', ')}`);
  }
}

function gameName(g: LiveGame) {
  return { swap: 'Crop Swap', fishing: 'a fishing contest', eggs: 'Egg Hunt', kitchen: 'Kitchen Rush', cafe: 'Cat café', ride: 'Horse Jumps' }[g];
}

export const store = new Store();

// Save when the app is hidden or closed, so nothing is lost on a phone.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    store.save();
    store.flushHarvestNote();
  }
});

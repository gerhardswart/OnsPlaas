import {
  Database,
  ref,
  onValue,
  runTransaction,
  get,
  set,
  push,
  update,
  query,
  limitToLast,
  serverTimestamp,
  onDisconnect,
  Unsubscribe,
} from 'firebase/database';
import { connectFirebase } from './firebase';

/** One line on the family noticeboard. */
export interface FeedItem {
  id: string;
  uid: string;
  who: string;
  critter: number;
  scarf: number;
  text: string;
  kind: 'note' | 'event';
  at: number;
}

/** A family member who has played on this farm. */
export interface Member {
  uid: string;
  name: string;
  critter: number;
  scarf: number;
  online: boolean;
  lastSeen: number;
  /** Where they stand on the farm, in tiles, while they are on it. */
  pos?: { x: number; y: number; t?: string; m?: string; a?: string; h?: number } | null;
  /** The last emoji this farmer showed, and when (server time). */
  emote?: { e: string; at: number } | null;
}

export interface Me {
  name: string;
  critter: number;
  scarf: number;
}

/**
 * The connection to one family farm in Firebase Realtime Database:
 *   farms/{code}/farm      the shared farm (plots, storehouse, wishes, hearts)
 *   farms/{code}/feed      noticeboard lines
 *   farms/{code}/members   who plays here, and who is on the farm right now
 */
export class Remote {
  /** Server clock minus this device's clock, in ms, so crop timers agree on every device. */
  offset = 0;
  connected = false;
  private subs: Unsubscribe[] = [];

  private constructor(
    private db: Database,
    readonly uid: string,
    readonly code: string,
  ) {}

  static async open(code: string): Promise<Remote> {
    const { db, uid } = await connectFirebase();
    return new Remote(db, uid, code);
  }

  /** Does a farm with this code exist? */
  static async exists(code: string): Promise<boolean> {
    const { db } = await connectFirebase();
    const snap = await get(ref(db, `farms/${code}/farm/v`));
    return snap.exists();
  }

  /** Create a new family farm with this starting state. Fails if the code is taken. */
  static async create(code: string, farm: object): Promise<void> {
    const { db } = await connectFirebase();
    const r = await runTransaction(ref(db, `farms/${code}/farm`), (cur) => (cur === null ? farm : undefined), { applyLocally: false });
    if (!r.committed) throw new Error('code-taken');
  }

  /** A place inside this family's farm in the database. */
  path(p: string) {
    return ref(this.db, `farms/${this.code}/${p}`);
  }

  /** Start listening. Callbacks fire straight away with the current data, then on every change. */
  listen(handlers: {
    farm: (raw: unknown) => void;
    feed: (items: FeedItem[]) => void;
    members: (m: Member[]) => void;
    connection: (online: boolean) => void;
    live: (raw: unknown) => void;
  }) {
    this.subs.push(
      onValue(ref(this.db, '.info/serverTimeOffset'), (s) => {
        this.offset = Number(s.val()) || 0;
      }),
      onValue(ref(this.db, '.info/connected'), (s) => {
        this.connected = s.val() === true;
        handlers.connection(this.connected);
        if (this.connected) this.markPresent();
      }),
      onValue(this.path('farm'), (s) => handlers.farm(s.val())),
      onValue(this.path('live'), (s) => handlers.live(s.val())),
      onValue(query(this.path('feed'), limitToLast(30)), (s) => {
        const items: FeedItem[] = [];
        s.forEach((c) => {
          const v = c.val() as Omit<FeedItem, 'id'>;
          if (v && typeof v.text === 'string') items.push({ ...v, id: c.key! });
        });
        handlers.feed(items.reverse());
      }),
      onValue(this.path('members'), (s) => {
        const list: Member[] = [];
        s.forEach((c) => {
          const v = c.val() as Omit<Member, 'uid'>;
          if (v && typeof v.name === 'string') list.push({ ...v, uid: c.key!, online: !!v.online });
        });
        handlers.members(list);
      }),
    );
  }

  private me: Me | null = null;

  /** Tell the family who this device's player is. */
  setMe(me: Me) {
    this.me = me;
    if (this.connected) this.markPresent();
  }

  private markPresent() {
    if (!this.me) return;
    const r = this.path(`members/${this.uid}`);
    void update(r, { ...this.me, online: true, lastSeen: serverTimestamp() });
    void onDisconnect(r).update({ online: false, lastSeen: serverTimestamp(), pos: null });
  }

  /** Show an emoji above this player's farmer, for everyone on the farm. */
  setEmote(e: string, at: number) {
    if (!this.me || !this.connected) return;
    void set(this.path(`members/${this.uid}/emote`), { e, at }).catch(() => {});
  }

  /** Share where this player stands on the farm (in tiles), or null when they leave the farm. */
  setPos(pos: { x: number; y: number; t?: string; m?: string; a?: string; h?: number } | null) {
    if (!this.me || !this.connected) return false;
    void set(this.path(`members/${this.uid}/pos`), pos).catch(() => {});
    return true;
  }

  /**
   * Change the shared farm safely even when two people tap at once: Firebase runs
   * `fn` on the latest farm and retries if someone else changed it first.
   */
  transact(fn: (cur: Record<string, unknown>) => void) {
    return runTransaction(this.path('farm'), (cur) => {
      if (cur === null) return cur; // not loaded yet: Firebase retries with the real farm
      fn(cur);
      return cur;
    });
  }

  post(text: string, kind: FeedItem['kind'] = 'event') {
    if (!this.me) return;
    const item = { uid: this.uid, who: this.me.name, critter: this.me.critter, scarf: this.me.scarf, text: text.slice(0, 120), kind, at: serverTimestamp() };
    void push(this.path('feed'), item);
  }

  async leave() {
    try {
      await update(this.path(`members/${this.uid}`), { online: false, lastSeen: serverTimestamp() });
    } catch {
      /* ignore */
    }
    this.close();
  }

  close() {
    this.subs.forEach((u) => u());
    this.subs = [];
  }

  /** Write a whole farm (used once, when uploading this device's progress to a new family farm). */
  async replaceFarm(farm: object) {
    await set(this.path('farm'), farm);
  }
}

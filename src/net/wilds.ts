/**
 * The shared woods: one set of monsters for the whole family, kept at farms/{CODE}/wilds.
 *
 *   round      counts the rounds; a reset starts the next one with a new forest and new monsters
 *   hp/{id}    a monster's health once it has been hit (0 or less: beaten)
 *   pos/{id}   where each monster is: [x * 100, y * 100, mode] in tiles, from the host
 *   host       { uid, at }: the farmer whose device moves the monsters, and when it last said so
 *   clearedAt  server time when Christoffel was beaten
 *
 * Hits are small transactions on one monster's health, so two farmers hitting at once
 * both count and a monster can only be beaten once. Only the farmer whose hit beat it
 * puts its loot in the storehouse.
 */
import { onValue, runTransaction, set, onDisconnect, serverTimestamp, Unsubscribe } from 'firebase/database';
import type { Remote } from './remote';

export interface WildsState {
  round: number;
  hp: Record<string, number>;
  pos: Record<string, number[]>;
  host: { uid: string; at: number } | null;
  clearedAt: number | null;
}

/** A host that has not checked in for this long has left: someone else takes over. */
const HOST_STALE_MS = 5000;

export class WildsNet {
  state: WildsState = { round: 0, hp: {}, pos: {}, host: null, clearedAt: null };
  /** The database rules don't allow the woods yet: play with this device's own monsters. */
  denied = false;
  ready = false;
  onChange: (() => void) | null = null;
  private unsub: Unsubscribe | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(private r: Remote) {}

  get uid() {
    return this.r.uid;
  }

  /** The family's code: with the round, it decides what the forest looks like. */
  get code() {
    return this.r.code;
  }

  get isHost() {
    return !!this.state.host && this.state.host.uid === this.r.uid && this.now() - this.state.host.at < HOST_STALE_MS;
  }

  /** Server time, so every device agrees on how old things are. */
  now() {
    return Date.now() + this.r.offset;
  }

  start() {
    this.unsub = onValue(
      this.r.path('wilds'),
      (snap) => {
        const v = (snap.val() ?? {}) as Partial<WildsState>;
        const hp: Record<string, number> = {};
        for (const [k, n] of Object.entries(v.hp ?? {})) if (typeof n === 'number') hp[k] = n;
        const pos: Record<string, number[]> = {};
        for (const [k, p] of Object.entries(v.pos ?? {})) if (Array.isArray(p) && p.length >= 3) pos[k] = p.map(Number);
        const h = v.host as WildsState['host'] | undefined;
        this.state = {
          round: typeof v.round === 'number' ? v.round : 0,
          hp,
          pos,
          host: h && typeof h.uid === 'string' && typeof h.at === 'number' ? h : null,
          clearedAt: typeof v.clearedAt === 'number' ? v.clearedAt : null,
        };
        this.ready = true;
        this.onChange?.();
      },
      () => {
        this.denied = true;
        this.onChange?.();
      },
    );
    this.timer = setInterval(() => this.beat(), 1500);
    this.beat();
  }

  /** Check in as host, or take over when nobody (or a farmer who left) is moving the monsters. */
  private beat() {
    if (this.denied || !this.ready) return;
    const h = this.state.host;
    if (h && h.uid === this.r.uid) {
      void set(this.r.path('wilds/host/at'), this.now()).catch(() => {});
      return;
    }
    if (h && this.now() - h.at < HOST_STALE_MS) return;
    const uid = this.r.uid;
    const now = this.now();
    void runTransaction(this.r.path('wilds/host'), (cur: WildsState['host']) => {
      if (cur && cur.uid !== uid && now - cur.at < HOST_STALE_MS) return undefined;
      return { uid, at: now };
    })
      .then((res) => {
        if (res.committed) void onDisconnect(this.r.path('wilds/host')).remove();
      })
      .catch((e) => {
        if (/permission/i.test(String(e))) {
          this.denied = true;
          this.onChange?.();
        }
      });
  }

  /** The host shares where the monsters are. */
  sendPos(pos: Record<string, number[]>) {
    if (!this.isHost) return;
    void set(this.r.path('wilds/pos'), pos).catch(() => {});
  }

  /**
   * Hit a monster. Resolves with its new health, and whether this hit beat it;
   * null when it was already beaten (someone else got there first).
   */
  async damage(id: string, dmg: number, max: number): Promise<{ hp: number; beat: boolean } | null> {
    let before = max;
    try {
      const res = await runTransaction(this.r.path(`wilds/hp/${id}`), (cur: number | null) => {
        before = typeof cur === 'number' ? cur : max;
        if (before <= 0) return undefined;
        return before - dmg;
      });
      if (!res.committed) return null;
      const hp = Number(res.snapshot.val());
      return { hp, beat: before > 0 && hp <= 0 };
    } catch {
      return null;
    }
  }

  /** Christoffel is beaten: everyone in the woods celebrates and heads home. */
  clear() {
    void set(this.r.path('wilds/clearedAt'), serverTimestamp()).catch(() => {});
  }

  /** Start the next round, once (whoever gets there first; the rest change nothing). */
  reset(round: number) {
    void runTransaction(this.r.path('wilds'), (cur: Partial<WildsState> | null) => {
      if (cur && (cur.round ?? 0) !== round) return undefined;
      return { round: round + 1 };
    }).catch(() => {});
  }

  stop() {
    this.unsub?.();
    this.unsub = null;
    clearInterval(this.timer);
    this.onChange = null;
    if (this.state.host?.uid === this.r.uid && !this.denied) {
      void set(this.r.path('wilds/host'), null).catch(() => {});
      void onDisconnect(this.r.path('wilds/host')).cancel().catch(() => {});
    }
  }
}

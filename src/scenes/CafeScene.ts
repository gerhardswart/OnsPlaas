import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { Baked, freeze, resFor } from '../art/bake';
import { drawCat, drawPurrHeart } from '../art/cats';
import { drawPlate, drawTable, PLATE_BOX, TABLE_BOX } from '../art/dishes';
import { drawIcing, drawTop, TOP_BOX } from '../art/icing';
import { itemIcon } from '../art/icons';
import { DPR } from '../config';
import { button, text, u } from '../ui';
import { CatId, catDef } from '../game/cats';
import { Design, unpackDesign } from '../game/icing';
import { isTreat, TreatKind, TREATS } from '../game/items';
import { catsHere, FarmState } from '../game/state';
import { store } from '../game/store';
import { LiveState, playerOrder } from '../net/live';
import { settings, Difficulty } from '../settings';
import { sfx } from '../sfx';
import { card, introCard, leave, restartOnResize, Together, topBar } from './mini';

/**
 * `extra`: plates on the counter that nobody ordered. `peek`: seconds an order stays in sight (tap the cat to see it
 * again). `yawn`: seconds before a waiting cat yawns, which is all that ever happens.
 */
const LEVELS: Record<Difficulty, { extra: number; peek: number; yawn: number }> = {
  easy: { extra: 0, peek: Infinity, yawn: 14 },
  normal: { extra: 1, peek: Infinity, yawn: 11 },
  tricky: { extra: 2, peek: 5, yawn: 8 },
};

/** In place of a player's id, when the storehouse ran out before this cat had its treat. */
const NOBODY = '-';

interface Guest {
  id: CatId;
  treat: TreatKind;
  /** Who brought the plate ('' while it waits). */
  by: string;
  x: number;
  y: number;
  puss: Baked;
  /** What belongs to this cat on screen: its table, its plate, its bubble. */
  bits: Phaser.GameObjects.GameObject[];
  bubble: Phaser.GameObjects.Container | null;
  /** Seconds it has waited since its order was shown. */
  wait: number;
  /** Seconds left of shaking its head at a wrong plate. */
  no: number;
}

interface PlateOnTop {
  treat: TreatKind;
  g: Baked;
  x: number;
  y: number;
}

/** What each cat orders, only treats that are in the storehouse: its favourite if there is one. A cat without one stays home. */
export function takeOrders(s: FarmState): Record<string, TreatKind> {
  const left = Object.fromEntries(TREATS.map((t) => [t, s.store[t] ?? 0])) as Record<TreatKind, number>;
  const out: Record<string, TreatKind> = {};
  const cats = catsHere(s);
  for (const id of cats) {
    const fav = catDef(id)!.fav;
    if (left[fav] <= 0) continue;
    left[fav]--;
    out[id] = fav;
  }
  for (const id of cats) {
    if (out[id]) continue;
    const some = TREATS.filter((t) => left[t] > 0);
    if (!some.length) break;
    const t = some[Math.floor(Math.random() * some.length)];
    left[t]--;
    out[id] = t;
  }
  return out;
}

/**
 * The cat café: the farm's own cats order treats that were really baked. Drag each one the right plate (or tap the
 * plate, then the cat). It counts as an ordinary feeding, and one more purr when every cat on the farm has its plate.
 * Together everyone serves their own cats. Works in CSS pixels.
 */
export class CafeScene extends Phaser.Scene {
  private phase: 'ready' | 'serve' | 'result' = 'ready';
  private joining = false;
  private together: Together | null = null;
  private live: LiveState | null = null;
  private diff: Difficulty = 'normal';
  private ui: Phaser.GameObjects.GameObject[] = [];
  private back: Phaser.GameObjects.GameObject[] = [];
  private guests: Guest[] = [];
  private plates: PlateOnTop[] = [];
  private extras: TreatKind[] = [];
  /** The plate under the finger, or picked with a tap. */
  private held: { plate: PlateOnTop; id: number | null; moved: boolean } | null = null;
  private fx!: Phaser.GameObjects.Graphics;
  private ring!: Phaser.GameObjects.Graphics;
  private help!: Phaser.GameObjects.Text;
  private cs = 2;
  private t = 0;
  private checkT = 0;
  private busy = false;

  constructor() {
    super('Cafe');
  }

  init(data?: { join?: boolean }) {
    this.joining = !!data?.join;
  }

  private get me() {
    return store.remote?.uid ?? 'me';
  }

  create() {
    this.phase = 'ready';
    this.live = null;
    this.ui = [];
    this.back = [];
    this.guests = [];
    this.plates = [];
    this.extras = [];
    this.held = null;
    this.busy = false;
    this.diff = settings.difficulty;
    this.ring = this.add.graphics().setDepth(11);
    this.fx = this.add.graphics().setDepth(16);
    this.help = text(this, 0, 0, '', 20, hex(C.cream), 700).setDepth(30).setStroke('#6b3d22', u(5));
    this.together = new Together(this, 'cafe', 'Cat café', {
      onStart: (l) => {
        this.live = l;
        this.diff = l.diff;
        const orders = Object.fromEntries(Object.entries(l.cafe?.orders ?? {}).filter((e): e is [string, TreatKind] => !!catDef(e[0]) && isTreat(e[1])));
        this.open(orders);
        this.follow(l);
      },
      onLive: (l) => this.follow(l),
      onGone: () => this.phase !== 'result' && this.time.delayedCall(1800, () => leave(this)),
    });
    this.together.startExtra = () => ({ cafe: { orders: takeOrders(store.s) } });
    topBar(this, () => leave(this));
    this.furnish();
    restartOnResize(this, () => this.phase === 'ready' && !this.together?.active);
    const onResize = () => {
      if (this.phase !== 'serve') return;
      this.held = null;
      this.furnish();
      this.layout();
    };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.down(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.move(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.up(p));
    this.input.on('pointerupoutside', (p: Phaser.Input.Pointer) => this.up(p));
    this.input.keyboard?.on('keydown-ESC', () => leave(this));

    if (this.joining) void this.together.join();
    else
      this.ui = introCard(
        this,
        'Cat café',
        ['Your cats are hungry!', 'Bring each one the right plate.'],
        () => this.open(takeOrders(store.s)),
        'Open the café',
        () => {
          this.clearUi();
          void this.together!.host();
        },
      );
  }

  private clearUi() {
    this.ui.forEach((o) => o.destroy());
    this.ui = [];
  }

  /** The room: a wall, a floor and the striped awning. */
  private furnish() {
    const w = this.scale.width / DPR;
    const h = this.scale.height / DPR;
    this.back.forEach((o) => o.destroy());
    const g = this.add.graphics();
    const floor = h < 480 ? h * 0.36 : 190;
    g.fillStyle(C.wall, 1);
    g.fillRect(0, 0, w, floor);
    g.fillStyle(C.wallShade, 0.55);
    for (let y = 0, r = 0; y < floor - 20; y += 34, r++) for (let x = r % 2 ? -17 : 0; x < w; x += 34) g.fillRoundedRect(x + 1.5, y + 1.5, 31, 31, 4);
    g.fillStyle(C.woodDark, 1);
    g.fillRect(0, floor - 9, w, 9);
    for (let y = 0; floor + y * 60 < h; y++)
      for (let x = 0; x * 60 < w; x++) {
        g.fillStyle((x + y) % 2 ? 0xd7a66c : 0xdfb27b, 1);
        g.fillRect(x * 60, floor + y * 60, 60, 60);
      }
    const n = Math.ceil(w / 46);
    for (let i = 0; i < n; i++) {
      g.fillStyle(i % 2 ? C.cream : C.roof, 1);
      g.fillRoundedRect((i * w) / n, -14, w / n, h < 480 ? 24 : 92, 12);
    }
    this.back = [freeze(g, { x: 0, y: 0, w, h }, DPR).setArtScale(DPR).setDepth(-1)];
  }

  // ---------- Serving ----------

  private open(orders: Record<string, TreatKind>) {
    this.clearUi();
    this.phase = 'serve';
    this.guests = catsHere(store.s)
      .filter((id) => orders[id])
      .map((id) => ({ id, treat: orders[id], by: '', x: 0, y: 0, puss: new Baked(this).setDepth(3), bits: [], bubble: null, wait: Math.random() * 2, no: 0 }));
    if (!this.guests.length) return leave(this);
    const asked = new Set(this.guests.map((q) => q.treat));
    this.extras = Phaser.Utils.Array.Shuffle(TREATS.filter((t) => !asked.has(t) && store.s.store[t] > 0)).slice(0, LEVELS[this.diff].extra);
    this.help.setText('Bring each cat its plate!').setAlpha(1);
    this.tweens.add({ targets: this.help, alpha: 0, delay: 3800, duration: 500 });
    this.layout();
  }

  /** Together: which player brings this cat its plate. With more players than cats, some share one. */
  private mine(q: Guest) {
    const l = this.live;
    if (!l) return true;
    const ids = playerOrder(l);
    const me = ids.indexOf(this.me);
    const i = this.guests.indexOf(q);
    return i % ids.length === me || (me >= this.guests.length && me % this.guests.length === i);
  }

  private serverOf(q: Guest) {
    const l = this.live;
    if (!l) return '';
    const ids = playerOrder(l);
    return l.players[ids[this.guests.indexOf(q) % ids.length]]?.name ?? '';
  }

  /** Put the cats at their tables and the plates on the counter. */
  private layout() {
    const w = this.scale.width / DPR;
    const h = this.scale.height / DPR;
    const flat = w > h;
    const n = this.guests.length;
    // The counter at the bottom, with a plate for every cat to serve
    // A plate that is served leaves its place empty, so nothing else moves
    const treats = [...this.guests.filter((q) => this.mine(q)).map((q) => ({ treat: q.treat, gone: !!q.by })), ...this.extras.map((treat) => ({ treat, gone: false }))].sort((a, b) => a.treat.localeCompare(b.treat));
    const cols = Math.min(treats.length || 1, Math.max(3, Math.floor((w - 24) / 90)));
    const rows = Math.max(1, Math.ceil(treats.length / cols));
    const rh = flat && h < 480 ? 62 : 78;
    const ch = rows * rh + 24;
    const cy = h - ch - 8;
    const counter = this.add.graphics().setDepth(1);
    counter.fillStyle(C.woodDark, 1);
    counter.fillRoundedRect(u(8), u(cy + 8), u(w - 16), u(ch), u(20));
    counter.fillStyle(0xcf9a66, 1);
    counter.fillRoundedRect(u(8), u(cy), u(w - 16), u(ch - 4), u(20));
    this.back.slice(1).forEach((o) => o.destroy());
    this.back = [this.back[0], counter];

    const top = flat && h < 480 ? 30 : 96;
    const per = flat ? n : n > 3 || w < 340 ? 2 : Math.min(n, 2);
    const lines = Math.ceil(n / per);
    const cell = { w: Math.min((w - 16) / per, 250), h: (cy - top) / lines };
    this.cs = Phaser.Math.Clamp(Math.min(cell.w / 80, (cell.h - 26) / 48), 1.3, 3.1);
    this.guests.forEach((q, i) => {
      const line = Math.floor(i / per);
      const inLine = Math.min(per, n - line * per);
      q.x = w / 2 + ((i % per) - (inLine - 1) / 2) * cell.w - Math.min(18, cell.w * 0.08);
      q.y = top + cell.h * (line + 1) - Math.max(12 * this.cs, (cell.h - 46 * this.cs) / 2 + 8 * this.cs);
      this.seat(q);
    });

    this.plates.forEach((p) => p.g.destroy());
    const gap = Math.min(112, (w - 24) / cols);
    const ps = Math.min(rh / 78, gap / 100);
    this.plates = treats.flatMap(({ treat, gone }, i) => {
      if (gone) return [];
      const line = Math.floor(i / cols);
      const inLine = Math.min(cols, treats.length - line * cols);
      const x = w / 2 + ((i % cols) - (inLine - 1) / 2) * gap;
      const y = cy + 12 + rh * (line + 0.66);
      return [{ treat, x, y, g: new Baked(this, u(x), u(y)).setDepth(12).show(`plate:${treat}`, PLATE_BOX, resFor(DPR * ps), (g) => drawPlate(g, treat)).setArtScale(DPR * ps) }];
    });
    this.help.setPosition(u(w / 2 + (flat && h < 480 ? 50 : 0)), u(flat && h < 480 ? 37 : 86));
  }

  /** One cat at its table: waiting with its order in a bubble, or with its plate. */
  private seat(q: Guest) {
    q.bits.forEach((o) => o.destroy());
    q.bits = [];
    q.bubble = null;
    const s = this.cs;
    const mood = q.by ? 4 : Math.max(2, store.mood(q.id));
    q.puss.show(`cafecat:${q.id}:${mood}`, { x: -24, y: -42, w: 48, h: 50 }, resFor(DPR * s), (g) => drawCat(g, catDef(q.id)!.coat, 'sit', mood)).setArtScale(DPR * s);
    q.puss.setPosition(u(q.x), u(q.y));
    const ts = s * 0.46;
    const ty = q.y + 7 * s;
    q.bits.push(new Baked(this, u(q.x), u(ty)).setDepth(4).show('cafetable', TABLE_BOX, resFor(DPR * ts), drawTable).setArtScale(DPR * ts));
    if (q.by) {
      if (q.by !== NOBODY) q.bits.push(new Baked(this, u(q.x), u(ty - 1)).setDepth(5).show(`plate:${q.treat}`, PLATE_BOX, resFor(DPR), (g) => drawPlate(g, q.treat)).setArtScale(DPR * ts));
      return;
    }
    // The order
    const b = this.add.container(u(q.x + 23 * s), u(q.y - 32 * s)).setDepth(6);
    const r = Math.max(24, 12.5 * s);
    const g = this.add.graphics();
    const own = this.mine(q);
    g.fillStyle(0x000000, 0.12);
    g.fillRoundedRect(-u(r), -u(r - 3), u(r * 2), u(r * 2), u(r * 0.6));
    g.fillStyle(C.cream, own ? 1 : 0.75);
    g.fillRoundedRect(-u(r), -u(r), u(r * 2), u(r * 2), u(r * 0.6));
    g.fillTriangle(-u(r * 0.8), u(r * 0.4), -u(r * 0.1), u(r * 0.9), -u(r * 1.15), u(r * 1.25));
    b.add(g);
    if (own) b.add(itemIcon(this, q.treat, 0, 0, u(r * 1.5)).setName('order'));
    else b.add(text(this, 0, 0, this.serverOf(q), 12, hex(C.ink), 700).setWordWrapWidth(u(r * 2), true));
    if (own) b.add(text(this, 0, -u(2), '?', r * 1.1, hex(0x8a7a62), 700).setName('hidden').setVisible(false));
    q.bubble = b;
    q.bits.push(b);
  }

  // ---------- Finger and mouse ----------

  private plateAt(x: number, y: number) {
    let best: PlateOnTop | null = null;
    let bestD = 50;
    for (const p of this.plates) {
      const d = Math.hypot(p.x - x, (p.y - 12 - y) * 1.2);
      if (d < bestD) {
        best = p;
        bestD = d;
      }
    }
    return best;
  }

  private guestAt(x: number, y: number) {
    const s = this.cs;
    const reach = Math.max(46, 27 * s);
    let best: Guest | null = null;
    let bestD = reach;
    for (const q of this.guests) {
      const d = Math.hypot(q.x + 4 * s - x, (q.y - 12 * s - y) * 0.85);
      if (d < bestD) {
        best = q;
        bestD = d;
      }
    }
    return best;
  }

  private down(p: Phaser.Input.Pointer) {
    if (this.phase !== 'serve' || (this.held && this.held.id !== null)) return;
    const x = p.x / DPR;
    const y = p.y / DPR;
    const plate = this.plateAt(x, y);
    if (plate) {
      const again = this.held?.plate === plate;
      this.putBack();
      if (again) return;
      this.held = { plate, id: p.id, moved: false };
      sfx.tap();
      return;
    }
    const q = this.guestAt(x, y);
    if (!q) return this.putBack();
    if (this.held) return this.bring(q);
    q.wait = 0; // show the order again
  }

  private move(p: Phaser.Input.Pointer) {
    const h = this.held;
    if (!h || h.id !== p.id || !p.isDown) return;
    const x = p.x / DPR;
    const y = p.y / DPR;
    if (!h.moved && Math.hypot(x - h.plate.x, y - h.plate.y + 12) < 14 && Math.hypot(p.x - p.downX, p.y - p.downY) < u(8)) return;
    h.moved = true;
    // A little above the finger, so it can be seen
    h.plate.g.setPosition(p.x, p.y - u(p.wasTouch ? 26 : 0)).setDepth(20);
  }

  private up(p: Phaser.Input.Pointer) {
    const h = this.held;
    if (!h || h.id !== p.id) return;
    h.id = null;
    if (!h.moved) return; // tapped: now tap a cat
    const q = this.guestAt(p.x / DPR, h.plate.g.y / DPR) ?? this.guestAt(p.x / DPR, p.y / DPR);
    if (q) this.bring(q);
    else this.putBack();
  }

  private putBack() {
    const h = this.held;
    this.held = null;
    if (h) this.tweens.add({ targets: h.plate.g, x: u(h.plate.x), y: u(h.plate.y), duration: 220, ease: 'Quad.Out', onComplete: () => h.plate.g.active && h.plate.g.setDepth(12) });
  }

  /** The plate in hand goes to this cat. A wrong one goes back to the counter, and nothing is lost. */
  private bring(q: Guest) {
    const h = this.held;
    if (!h || q.by || this.busy || !this.mine(q)) return this.putBack();
    if (h.plate.treat !== q.treat) {
      sfx.nope();
      q.no = 0.7;
      q.wait = 0;
      return this.putBack();
    }
    void this.serve(q);
  }

  private async serve(q: Guest) {
    if (store.s.store[q.treat] <= 0) return this.swapOrder(q);
    if (this.live) {
      // With two players at one cat, only the first plate counts
      this.busy = true;
      const first = await store.liveTx<string>(`cafe/served/${q.id}`, (cur) => (cur ? undefined : this.me));
      this.busy = false;
      if (!this.scene.isActive() || this.phase !== 'serve') {
        if (first) store.feedCat(q.id, q.treat);
        return;
      }
      if (!first) return this.putBack();
    }
    const res = store.feedCat(q.id, q.treat);
    this.held = null;
    this.eats(q, this.me);
    if (res?.deco) this.showDesign(q, res.deco);
    sfx.meow();
    sfx.purr();
    this.after();
  }

  /** The cat has its plate. */
  private eats(q: Guest, by: string) {
    if (q.by) return;
    q.by = by;
    q.wait = 0;
    this.layout();
  }

  /** Someone gave the last of this treat away: the cat picks another one, or goes home when everything is eaten. */
  private swapOrder(q: Guest) {
    this.putBack();
    const left = (t: TreatKind) => store.s.store[t] - this.guests.filter((o) => !o.by && o !== q && o.treat === t).length;
    const t = TREATS.find((k) => left(k) > 0) ?? TREATS.find((k) => store.s.store[k] > 0);
    if (t) {
      q.treat = t;
      q.wait = 0;
      if (this.live) void store.liveSet(`cafe/orders/${q.id}`, t);
      this.extras = this.extras.filter((k) => k !== t);
      return this.layout();
    }
    if (this.live) void store.liveSet(`cafe/served/${q.id}`, NOBODY);
    this.eats(q, NOBODY);
    this.after();
  }

  private after() {
    if (this.phase !== 'serve' || this.guests.some((q) => !q.by)) return;
    if (!this.live) {
      if (this.full) store.cafeDone();
      return this.finish();
    }
    // Together: one of the players gives the family its extra purr, and the last plate closes the café for everyone
    void store.liveClaimReward().then((first) => {
      if (!first) return;
      if (this.full) store.cafeDone();
      const count: Record<string, number> = {};
      for (const q of this.guests) if (q.by !== NOBODY) count[q.by] = (count[q.by] ?? 0) + 1;
      store.liveEnd(count);
    });
  }

  /** Did every cat on the farm get a plate? */
  private get full() {
    return this.guests.length === catsHere(store.s).length && this.guests.every((q) => q.by && q.by !== NOBODY);
  }

  /** Together: what the others did. */
  private follow(l: LiveState) {
    if (this.phase === 'result') return;
    const players = Object.keys(this.live?.players ?? {}).join();
    this.live = l;
    let changed = players !== Object.keys(l.players).join();
    for (const q of this.guests) {
      const t = l.cafe?.orders?.[q.id];
      if (t && isTreat(t) && t !== q.treat && !q.by) {
        q.treat = t;
        changed = true;
      }
      const by = l.cafe?.served?.[q.id];
      if (by && by !== this.me && !q.by) {
        q.by = by;
        changed = true;
        sfx.meow();
      }
    }
    if (changed) {
      if (this.held) this.putBack();
      this.layout();
    }
    if (l.phase === 'done') this.finish();
    else this.after();
  }

  /** The cat admires what was drawn on its treat. */
  private showDesign(q: Guest, d: Design) {
    const k = 0.42 * DPR;
    const box = this.add.container(u(q.x), u(q.y - 20 * this.cs)).setDepth(25).setScale(0.2);
    const ice = this.add.graphics().setScale(k);
    drawIcing(ice, unpackDesign(d.s));
    box.add([new Baked(this).show(`top:${q.treat}`, TOP_BOX, resFor(k), (g) => drawTop(g, q.treat)).setArtScale(k), ice]);
    if (d.by) box.add(text(this, 0, u(64), `by ${d.by}`, 15, hex(C.cream), 700).setStroke('#3a2a1a', u(4)));
    this.tweens.add({ targets: box, scale: 1, duration: 260, ease: 'Back.Out' });
    this.tweens.add({ targets: box, alpha: 0, delay: 2000, duration: 400, onComplete: () => box.destroy() });
  }

  private finish() {
    if (this.phase === 'result') return;
    this.phase = 'result';
    this.putBack();
    const full = this.full;
    sfx.wish();
    // Leave a moment to see the last cat eat
    this.time.delayedCall(1900, () => {
      const W = this.scale.width;
      const H = this.scale.height;
      const w = Math.min(W - u(32), u(400));
      const h = u(232);
      const cy = H / 2 + u(20);
      card(this, W / 2, cy, w, h);
      text(this, W / 2, cy - h / 2 + u(36), full ? 'Every cat has its plate!' : 'The cats enjoyed it!', 22, hex(C.ink), 700).setDepth(41);
      const g = this.add.graphics().setDepth(41).setPosition(W / 2 - (full ? u(30) : 0), cy - u(20));
      drawPurrHeart(g, u(44));
      if (full) text(this, W / 2 + u(28), cy - u(22), '+1', 28, '#2e7d32', 700).setDepth(41);
      const more = catsHere(store.s).length - this.guests.filter((q) => q.by !== NOBODY).length;
      const note = full ? 'One extra purr for the family' : `Bake ${more} more ${more === 1 ? 'treat' : 'treats'}, then every cat can come`;
      text(this, W / 2, cy + u(30), note, 15, hex(0x5b4a36), 600).setDepth(41).setWordWrapWidth(w - u(36), true);
      button(this, W / 2, cy + h / 2 - u(40), 'Back to the kitchen', () => leave(this), { w: 220, size: 19, fill: C.roof }).setDepth(41);
    });
  }

  // ---------- Every frame ----------

  update(_t: number, ms: number) {
    if (this.phase === 'ready' || !this.guests.length) return;
    const dt = Math.min(ms / 1000, 0.05);
    this.t += dt;
    const L = LEVELS[this.diff];
    const s = this.cs;
    const g = this.fx.clear();
    for (const q of this.guests) {
      q.wait += dt;
      q.no = Math.max(0, q.no - dt);
      q.puss.setX(u(q.x + Math.sin(q.no * 28) * 3 * Math.min(1, q.no * 3)));
      if (q.by) {
        if (q.by === NOBODY) continue;
        for (let i = 0; i < 2; i++) {
          // Purring hearts float up
          const p = (this.t * 0.5 + i * 0.5) % 1;
          const hx = u(q.x + (18 + i * 7 + Math.sin(p * 6) * 2) * s);
          const hy = u(q.y - (20 + p * 22) * s);
          const r = u(3.1 * s * (0.6 + 0.4 * p));
          g.fillStyle(0xf07fb0, 1 - p);
          g.fillCircle(hx - r * 0.55, hy, r * 0.66);
          g.fillCircle(hx + r * 0.55, hy, r * 0.66);
          g.fillTriangle(hx - r * 1.15, hy + r * 0.25, hx + r * 1.15, hy + r * 0.25, hx, hy + r * 1.35);
        }
        continue;
      }
      const shown = q.wait < L.peek;
      (q.bubble?.getByName('order') as Phaser.GameObjects.Graphics | null)?.setVisible(shown);
      (q.bubble?.getByName('hidden') as Phaser.GameObjects.Text | null)?.setVisible(!shown);
      const y = q.wait % L.yawn;
      if (q.wait > L.yawn && y < 1.3) {
        // A big yawn
        const open = Math.sin((y / 1.3) * Math.PI);
        g.fillStyle(0x7a3340, 1);
        g.fillEllipse(u(q.x + 2 * s), u(q.y - 20.5 * s), u(5.5 * s * (0.6 + 0.4 * open)), u(6.5 * s * open));
        g.fillStyle(0xf2a0a8, 1);
        g.fillEllipse(u(q.x + 2 * s), u(q.y - (20.5 - 1.8 * open) * s), u(3.4 * s * open), u(2.4 * s * open));
      }
    }
    const r = this.ring.clear();
    const h = this.held;
    if (h && !h.moved) {
      r.lineStyle(u(4), C.white, 1);
      r.strokeEllipse(u(h.plate.x), u(h.plate.y), u(104), u(38));
    }
    // A treat that someone else gave away in the meantime
    this.checkT -= dt;
    if (this.checkT <= 0 && this.phase === 'serve') {
      this.checkT = 1;
      const q = this.guests.find((o) => !o.by && !this.busy && this.mine(o) && store.s.store[o.treat] <= 0);
      if (q) this.swapOrder(q);
    }
  }
}

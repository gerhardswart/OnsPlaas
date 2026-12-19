import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { text, u } from '../ui';
import { drawCrop } from '../art/world';
import { CropKind, ItemId } from '../game/items';
import { store } from '../game/store';
import { settings, Difficulty } from '../settings';
import { sfx, unlockAudio } from '../sfx';
import { topBar, introCard, rewardCard, leave, restartOnResize, describe, Together, togetherResult } from './mini';
import { LiveState, seeded } from '../net/live';

const LEVELS: Record<Difficulty, { cols: number; rows: number; every: number; life: number; crowEvery: number; crowWait: number }> = {
  easy: { cols: 3, rows: 3, every: 0.95, life: 2.8, crowEvery: 6, crowWait: 2 },
  normal: { cols: 3, rows: 4, every: 0.72, life: 2.0, crowEvery: 4, crowWait: 1.4 },
  tricky: { cols: 4, rows: 4, every: 0.52, life: 1.5, crowEvery: 2.8, crowWait: 1.05 },
};
const ROUND = 40;
const KINDS: [CropKind, number][] = [['carrot', 40], ['wheat', 30], ['berry', 20], ['pumpkin', 10]];

interface Cell {
  x: number;
  y: number;
  g: Phaser.GameObjects.Graphics;
  crop: CropKind | null;
  life: number;
  crow: number; // seconds until the crow takes the crop, or 0 when there is no crow
  sig: string;
  /** Together mode: the shared crop showing here. */
  spawn?: string;
}

/** Together mode: every device works out the same crops from the same seed. */
interface Spawn {
  id: string;
  t: number;
  cell: number;
  kind: CropKind;
  life: number;
  crowAt?: number;
}

/**
 * Harvest Rush: ripe crops pop out of the soil, tap them before they sink back.
 * Crows land on crops now and then: tap the crow to shoo it away.
 * Every 3 crops in the basket puts one in the family storehouse (at least one each).
 * Together, the whole family taps the same field and fills one family basket.
 */
export class HarvestRushScene extends Phaser.Scene {
  private phase: 'ready' | 'play' | 'result' = 'ready';
  private cells: Cell[] = [];
  private cell = 0;
  private time0 = 0;
  private spawnT = 0;
  private crowT = 0;
  private basket: Partial<Record<CropKind, number>> = {};
  private shooed = 0;
  private bar!: Phaser.GameObjects.Graphics;
  private soil!: Phaser.GameObjects.Graphics;
  private count!: Phaser.GameObjects.Text;
  private ui: Phaser.GameObjects.GameObject[] = [];
  private joining = false;
  private together: Together | null = null;
  private live: LiveState | null = null;
  private schedule: Spawn[] = [];
  private mine = new Set<string>();
  private shooedHere = new Set<string>();

  constructor() {
    super('HarvestRush');
  }

  init(data?: { join?: boolean }) {
    this.joining = !!data?.join;
  }

  private diff: Difficulty = 'normal';
  private get L() {
    return LEVELS[this.diff];
  }

  create() {
    this.phase = 'ready';
    this.basket = {};
    this.shooed = 0;
    this.live = null;
    this.mine = new Set();
    this.shooedHere = new Set();
    this.diff = settings.difficulty;
    const W = this.scale.width;
    const H = this.scale.height;
    const g = this.add.graphics();
    g.fillGradientStyle(0xbfe3f0, 0xbfe3f0, 0xe4f3e0, 0xe4f3e0, 1);
    g.fillRect(0, 0, W, H);
    g.fillStyle(C.grassA, 1);
    g.fillRect(0, u(126), W, H);
    g.fillStyle(C.grassB, 1);
    for (let i = 0; i < 40; i++) g.fillCircle((i * 97) % W, u(136) + ((i * 53) % Math.max(1, H - u(136))), u(10));
    this.soil = this.add.graphics();
    this.layout();

    this.bar = this.add.graphics().setDepth(20);
    this.count = text(this, W / 2, u(108), '', 18, hex(C.ink), 700).setDepth(20);
    topBar(this, () => this.finish(true), () => this.phase !== 'play' && !this.together?.active);
    restartOnResize(this, () => this.phase !== 'play' && !this.together?.active);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onTap(p.x, p.y));
    this.input.keyboard?.on('keydown-ESC', () => this.finish(true));

    this.together = new Together(this, 'harvest', 'Harvest Rush', {
      onStart: (l) => this.startTogether(l),
      onLive: (l) => (this.live = l),
      onGone: () => this.phase === 'ready' && this.showIntro(),
    });
    if (this.joining) void this.together.join();
    else this.showIntro();
  }

  /** Lay out the soil mounds for the current difficulty. */
  private layout() {
    this.cells.forEach((c) => c.g.destroy());
    this.cells = [];
    const W = this.scale.width;
    const H = this.scale.height;
    const L = this.L;
    const g = this.soil;
    g.clear();
    const top = u(140);
    const availW = W - u(32);
    const availH = H - top - u(30);
    this.cell = Math.min(availW / L.cols, availH / L.rows, u(150));
    const gx = (W - this.cell * L.cols) / 2;
    const gy = top + (availH - this.cell * L.rows) / 2;
    for (let r = 0; r < L.rows; r++) {
      for (let c = 0; c < L.cols; c++) {
        const x = gx + c * this.cell + this.cell / 2;
        const y = gy + r * this.cell + this.cell / 2;
        g.fillStyle(C.soilLine, 1);
        g.fillEllipse(x, y + this.cell * 0.22, this.cell * 0.78, this.cell * 0.34);
        g.fillStyle(C.soil, 1);
        g.fillEllipse(x, y + this.cell * 0.18, this.cell * 0.72, this.cell * 0.28);
        this.cells.push({ x, y, g: this.add.graphics(), crop: null, life: 0, crow: 0, sig: '' });
      }
    }
  }

  private showIntro() {
    this.ui.forEach((o) => o.destroy());
    this.ui = introCard(
      this,
      'Harvest Rush',
      ['Tap the crops as they pop up.', 'Tap a crow to shoo it away.', `You have ${ROUND} seconds.`],
      () => this.start(),
      'Start',
      () => {
        this.ui.forEach((o) => o.destroy());
        this.ui = [];
        void this.together!.host();
      },
    );
  }

  private start() {
    unlockAudio();
    this.ui.forEach((o) => o.destroy());
    this.ui = [];
    this.phase = 'play';
    this.time0 = this.time.now;
    this.spawnT = 0.3;
    this.crowT = this.L.crowEvery;
  }

  // ---------- Together ----------

  private startTogether(l: LiveState) {
    unlockAudio();
    this.live = l;
    if (l.diff !== this.diff) {
      this.diff = l.diff;
      this.layout();
    }
    this.schedule = makeSchedule(l.seed, this.L, this.cells.length);
    this.phase = 'play';
  }

  /** Seconds since the shared game started, by the server clock. */
  private elapsed() {
    return (store.now() - (this.live?.startAt ?? 0)) / 1000;
  }

  private updateTogether() {
    const el = this.elapsed();
    const l = this.live!;
    const grabs = l.grabs ?? {};
    const shoo = l.shoo ?? {};
    const wait = this.L.crowWait;
    for (const c of this.cells) {
      c.crop = null;
      c.crow = 0;
      c.spawn = undefined;
    }
    for (const s of this.schedule) {
      if (s.t > el) break;
      if (el >= s.t + s.life || grabs[s.id] || this.mine.has(s.id)) continue;
      const shooed = !!shoo[s.id] || this.shooedHere.has(s.id);
      if (s.crowAt != null && !shooed && el >= s.crowAt + wait) continue; // the crow took it
      const c = this.cells[s.cell];
      c.crop = s.kind;
      c.spawn = s.id;
      c.crow = s.crowAt != null && !shooed && el >= s.crowAt ? s.crowAt + wait - el : 0;
    }
    const uid = store.remote?.uid ?? '';
    const all = Object.values(grabs);
    const me = all.filter((g) => g === uid).length;
    this.count.setText(`Family basket: ${all.length} · You: ${me}`);
    this.drawBar(Math.max(0, 1 - el / ROUND));
    if (el >= ROUND) void this.finishTogether();
  }

  private async finishTogether() {
    if (this.phase === 'result') return;
    this.phase = 'result';
    for (const c of this.cells) c.crop = null;
    this.bar.clear();
    this.count.setText('');
    // Give late grabs a moment to arrive
    await new Promise((r) => setTimeout(r, 900));
    const l = store.live ?? this.live!;
    const grabs = l.grabs ?? {};
    const byKind: Partial<Record<CropKind, number>> = {};
    const scores: Record<string, number> = {};
    const kindOf = new Map(this.schedule.map((s) => [s.id, s.kind]));
    for (const [id, uid] of Object.entries(grabs)) {
      const k = kindOf.get(id);
      if (k) byKind[k] = (byKind[k] ?? 0) + 1;
      scores[uid] = (scores[uid] ?? 0) + 1;
    }
    const reward: Partial<Record<ItemId, number>> = {};
    for (const [k, n] of Object.entries(byKind) as [CropKind, number][]) if (n > 0) reward[k] = Math.ceil(n / 3);
    const first = await store.liveClaimReward();
    const total = Object.values(scores).reduce((t, n) => t + n, 0);
    if (first) {
      store.event(`and the family grabbed ${total} crops in Harvest Rush together (+${describe(reward)})`);
      store.liveEnd(scores);
    }
    if (!this.scene.isActive()) return;
    this.ui = togetherResult(this, l, 'Harvest Rush together!', scores, 'crops', reward, first);
  }

  // ---------- Tapping ----------

  private onTap(px: number, py: number) {
    if (this.phase !== 'play') return;
    const r = this.cell * 0.5;
    const c = this.cells.find((k) => Math.abs(px - k.x) < r && Math.abs(py - k.y) < r);
    if (!c || !c.crop) return;
    if (this.live) return this.tapTogether(c);
    if (c.crow > 0) {
      c.crow = 0;
      c.life = Math.max(c.life, 1);
      this.shooed++;
      sfx.shoo();
      this.puff(c.x, c.y - this.cell * 0.2, 'Shoo!');
      return;
    }
    this.basket[c.crop] = (this.basket[c.crop] ?? 0) + 1;
    sfx.harvest();
    this.puff(c.x, c.y - this.cell * 0.2, '+1');
    c.crop = null;
  }

  private tapTogether(c: Cell) {
    const id = c.spawn;
    if (!id) return;
    const uid = store.remote?.uid ?? '';
    if (c.crow > 0) {
      this.shooedHere.add(id);
      void store.liveSet(`shoo/${id}`, uid);
      sfx.shoo();
      this.puff(c.x, c.y - this.cell * 0.2, 'Shoo!');
      return;
    }
    this.mine.add(id);
    sfx.harvest();
    this.puff(c.x, c.y - this.cell * 0.2, '+1');
    void store.liveTx<string>(`grabs/${id}`, (cur) => (cur ? undefined : uid)).then((ok) => {
      if (!ok) this.mine.delete(id); // someone else was quicker: it still counts for the family
    });
  }

  private puff(x: number, y: number, msg: string) {
    const t = text(this, x, y, msg, 18, hex(C.cream), 700).setDepth(30);
    t.setStroke(hex(0x3a2a1a), u(4));
    this.tweens.add({ targets: t, y: y - u(40), alpha: 0, duration: 650, onComplete: () => t.destroy() });
  }

  private total() {
    return Object.values(this.basket).reduce((t, n) => t + (n ?? 0), 0);
  }

  update(time: number, dtMs: number) {
    const dt = Math.min(dtMs / 1000, 0.05);
    if (this.phase === 'play' && this.live) this.updateTogether();
    else if (this.phase === 'play') {
      const left = ROUND - (time - this.time0) / 1000;
      if (left <= 0) return this.finish(false);
      const L = this.L;
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnT = L.every * (0.7 + Math.random() * 0.6);
        const free = this.cells.filter((c) => !c.crop);
        if (free.length) {
          const c = free[Math.floor(Math.random() * free.length)];
          c.crop = pickKind(Math.random);
          c.life = L.life * (0.85 + Math.random() * 0.3);
          c.crow = 0;
          sfx.pop();
        }
      }
      this.crowT -= dt;
      if (this.crowT <= 0) {
        this.crowT = L.crowEvery * (0.7 + Math.random() * 0.6);
        const target = this.cells.filter((c) => c.crop && !c.crow);
        if (target.length) {
          const c = target[Math.floor(Math.random() * target.length)];
          c.crow = L.crowWait;
          c.life = Math.max(c.life, L.crowWait + 0.3);
          sfx.caw();
        }
      }
      for (const c of this.cells) {
        if (!c.crop) continue;
        if (c.crow > 0) {
          c.crow -= dt;
          if (c.crow <= 0) {
            // The crow flies off with it. No harm done: more crops are coming.
            this.puff(c.x, c.y - this.cell * 0.2, 'Caw!');
            c.crop = null;
            c.crow = 0;
            continue;
          }
        } else {
          c.life -= dt;
          if (c.life <= 0) c.crop = null;
        }
      }
      this.drawBar(left / ROUND);
      this.count.setText(`Basket: ${this.total()}`);
    }
    for (const c of this.cells) this.drawCell(c, time);
  }

  private drawBar(f: number) {
    const W = this.scale.width;
    const bw = Math.min(W - u(48), u(420));
    const g = this.bar;
    g.clear();
    g.fillStyle(0xe8e0cc, 1);
    g.fillRoundedRect(W / 2 - bw / 2, u(76), bw, u(14), u(7));
    g.fillStyle(f > 0.25 ? 0x3f9a4a : C.roof, 1);
    g.fillRoundedRect(W / 2 - bw / 2, u(76), Math.max(u(14), bw * f), u(14), u(7));
  }

  private drawCell(c: Cell, time: number) {
    const crowOn = c.crow > 0;
    const flap = crowOn ? Math.floor(time / 150) % 2 : 0;
    const sig = `${c.crop}|${crowOn}|${flap}|${c.spawn ?? ''}`;
    if (sig === c.sig) return;
    if (c.crop && !c.sig.startsWith(String(c.crop)) && this.live) sfx.pop();
    c.sig = sig;
    const g = c.g;
    g.clear();
    if (!c.crop) return;
    const s = (this.cell * 0.8) / 48;
    // Draw the ripe crop from the farm art, scaled up and centred on the mound
    g.setPosition(c.x - 24 * s, c.y - 30 * s).setScale(s);
    drawCrop(g, c.crop, 2);
    g.fillStyle(C.white, 0.95);
    g.fillCircle(40, 6, 2.5);
    g.fillStyle(C.gold, 1);
    g.fillCircle(44, 12, 2);
    if (crowOn) drawCrow(g, 24, 8, flap);
  }

  private finish(early: boolean) {
    if (this.phase === 'result' || this.phase === 'ready') return leave(this);
    if (this.live) return leave(this); // leaving a game together: the family keeps playing
    this.phase = 'result';
    for (const c of this.cells) c.crop = null;
    this.bar.clear();
    const reward: Partial<Record<ItemId, number>> = {};
    for (const [k, n] of Object.entries(this.basket) as [CropKind, number][]) if (n > 0) reward[k] = Math.ceil(n / 3);
    const n = this.total();
    if (n > 0) store.event(`grabbed ${n} crops in Harvest Rush (+${describe(reward)})`);
    const line = `You grabbed ${n} crops${this.shooed ? ` and shooed ${this.shooed} ${this.shooed === 1 ? 'crow' : 'crows'}` : ''}.`;
    this.ui = rewardCard(this, early ? 'Basket emptied' : "Time's up!", reward, { line, again: () => this.scene.restart() });
  }
}

function pickKind(rand: () => number): CropKind {
  let r = rand() * 100;
  for (const [k, w] of KINDS) {
    if ((r -= w) < 0) return k;
  }
  return 'carrot';
}

/** The whole round's crops and crows, the same on every device for the same seed. */
function makeSchedule(seed: number, L: (typeof LEVELS)[Difficulty], cells: number): Spawn[] {
  const rand = seeded(seed);
  const out: Spawn[] = [];
  const busyUntil = new Array(cells).fill(0);
  let t = 0.3;
  let n = 0;
  while (t < ROUND - 0.5) {
    const free = busyUntil.map((b, i) => (b <= t ? i : -1)).filter((i) => i >= 0);
    if (free.length) {
      const cell = free[Math.floor(rand() * free.length)];
      const life = L.life * (0.85 + rand() * 0.3);
      out.push({ id: `s${n++}`, t, cell, kind: pickKind(rand), life });
      busyUntil[cell] = t + life;
    }
    t += L.every * (0.7 + rand() * 0.6);
  }
  // Crows land on crops that will still be there long enough to be shooed
  let tc = L.crowEvery;
  while (tc < ROUND - 1) {
    const ok = out.filter((s) => s.crowAt == null && s.t <= tc && s.t + s.life >= tc + L.crowWait + 0.3);
    if (ok.length) ok[Math.floor(rand() * ok.length)].crowAt = tc;
    tc += L.crowEvery * (0.7 + rand() * 0.6);
  }
  return out;
}

/** A round little crow, drawn in a 48 box around (x, y). */
function drawCrow(g: Phaser.GameObjects.Graphics, x: number, y: number, flap: number) {
  g.fillStyle(0x2d2a33, 1);
  if (flap) {
    g.fillTriangle(x - 4, y, x - 20, y - 12, x - 10, y + 4);
    g.fillTriangle(x + 4, y, x + 20, y - 12, x + 10, y + 4);
  } else {
    g.fillTriangle(x - 4, y, x - 18, y + 8, x - 6, y + 8);
    g.fillTriangle(x + 4, y, x + 18, y + 8, x + 6, y + 8);
  }
  g.fillEllipse(x, y + 2, 18, 15);
  g.fillCircle(x + 6, y - 6, 6);
  g.fillStyle(C.gold, 1);
  g.fillTriangle(x + 10, y - 7, x + 17, y - 5, x + 10, y - 3);
  g.fillStyle(C.white, 1);
  g.fillCircle(x + 7, y - 7, 2);
  g.fillStyle(C.ink, 1);
  g.fillCircle(x + 7.5, y - 7, 1);
}

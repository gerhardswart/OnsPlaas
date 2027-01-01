import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { text, u } from '../ui';
import { drawCrop } from '../art/world';
import { baked, freeze, resFor } from '../art/bake';
import { CropKind, ItemId } from '../game/items';
import { store } from '../game/store';
import { settings, Difficulty } from '../settings';
import { sfx, music, unlockAudio } from '../sfx';
import { topBar, introCard, rewardCard, leave, restartOnResize, describe, Together, togetherResult } from './mini';
import { LiveState, playerOrder, seeded } from '../net/live';

/**
 * What can sit on the board. The four crops go to the storehouse; the flower, the
 * clover and the pebbles are only there to make the board trickier and give nothing.
 */
/** The crops on the board. Corn stays out of it: the family's shared scores list these four in order. */
type SwapCrop = Exclude<CropKind, 'corn'>;
type Piece = SwapCrop | 'flower' | 'clover' | 'pebble';
const PIECES: Piece[] = ['carrot', 'wheat', 'berry', 'pumpkin', 'flower', 'clover', 'pebble'];
const CROPS: SwapCrop[] = ['carrot', 'wheat', 'berry', 'pumpkin'];

const LEVELS: Record<Difficulty, { kinds: number; goals: number; each: number; moves: number }> = {
  easy: { kinds: 6, goals: 2, each: 25, moves: 15 },
  normal: { kinds: 7, goals: 3, each: 15, moves: 20 },
  tricky: { kinds: 7, goals: 3, each: 18, moves: 18 },
};

/** Every this many crops cleared puts one in the family storehouse (rounded up)... */
const PER_ITEM = 10;
/** ...up to this many of each crop, so a lucky chain does not flood the storehouse. */
const MAX_EACH = 4;
/** Filling the whole order adds this many of each crop in it. */
const ORDER_BONUS = 2;

/**
 * Special blocks made by big groups: a row blast, a column blast, a bomb that clears the
 * pieces around it, or the sun that clears one kind. They do not match themselves; they go
 * off when a group is cleared next to them, when tapped or swapped, or when another blast hits them.
 */
type Special = 'h' | 'v' | 'bomb' | 'sun' | null;
type G = Phaser.GameObjects.Graphics;

interface Tile {
  /** Index into PIECES, or -1 for a special block. */
  k: number;
  sp: Special;
  g: Phaser.GameObjects.Container;
}

interface Goal {
  crop: SwapCrop;
  need: number;
}

const COMBO_WORDS = ['', '', 'Mooi!', 'Lekker!', 'Uitstekend!'];

/**
 * Crop Swap: a board full of crops. Swap two pieces next to each other to make
 * a group of three or more of the same touching side by side (a row, an L, a square,
 * any shape), and fill the order before the moves run out. A group of four makes a
 * row or column blast, five or six makes a bomb, and seven or more makes a sun that
 * clears one kind. Special blocks go off when a group is cleared right next to them.
 * There is no losing: whatever was gathered goes to the family storehouse.
 * Together, the family fills one big order, each on their own board.
 */
export class CropSwapScene extends Phaser.Scene {
  private phase: 'ready' | 'play' | 'result' = 'ready';
  private n = 7;
  private cs = 0;
  private bx = 0;
  private by = 0;
  private grid: (Tile | null)[][] = [];
  private kinds = 5;
  private goals: Goal[] = [];
  private got: Record<SwapCrop, number> = { carrot: 0, wheat: 0, berry: 0, pumpkin: 0 };
  private moves = 0;
  private busy = false;
  private sel: { c: number; r: number } | null = null;
  private down: { c: number; r: number; x: number; y: number } | null = null;
  private selG!: Phaser.GameObjects.Graphics;
  private panel = { x: 0, y: 0, w: 0, h: 0, land: false };
  private panelObjs: Phaser.GameObjects.GameObject[] = [];
  private goalTexts: Phaser.GameObjects.Text[] = [];
  private movesText!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private ui: Phaser.GameObjects.GameObject[] = [];
  private idleAt = 0;
  private hinted = false;
  private diff: Difficulty = 'normal';
  private joining = false;
  private together: Together | null = null;
  private live: LiveState | null = null;
  private ended = false;
  /** Order crops already filled, so each plays its ding once. */
  private goalsDone = new Set<SwapCrop>();

  constructor() {
    super('CropSwap');
  }

  init(data?: { join?: boolean }) {
    this.joining = !!data?.join;
  }

  private get L() {
    return LEVELS[this.diff];
  }

  create() {
    this.phase = 'ready';
    this.grid = [];
    this.sel = null;
    this.down = null;
    this.busy = false;
    this.live = null;
    this.ended = false;
    this.ui = [];
    this.diff = settings.difficulty;
    this.got = { carrot: 0, wheat: 0, berry: 0, pumpkin: 0 };

    const W = this.scale.width;
    const H = this.scale.height;
    const sky = this.add.graphics();
    sky.fillStyle(0xbfe3f0, 1);
    sky.fillRect(0, 0, W, H);
    sky.fillStyle(C.grassA, 1);
    sky.fillRect(0, H * 0.35, W, H);
    sky.fillStyle(C.grassB, 1);
    for (let i = 0; i < 40; i++) sky.fillCircle((i * 97) % W, H * 0.35 + ((i * 53) % (H * 0.65)), u(10));
    freeze(sky, { x: 0, y: 0, w: W, h: H });

    // Lay out the order panel and the board: side by side in landscape, stacked in portrait
    const land = W > H * 1.15;
    const top = u(72);
    let area: { x: number; y: number; w: number; h: number };
    if (land) {
      this.panel = { x: u(12), y: top, w: u(180), h: H - top - u(12), land };
      area = { x: u(204), y: top, w: W - u(216), h: H - top - u(12) };
    } else {
      this.panel = { x: u(12), y: top, w: W - u(24), h: u(88), land };
      area = { x: u(10), y: top + u(98), w: W - u(20), h: H - top - u(98) - u(36) };
    }
    const fit = Math.min(area.w, area.h) - u(16);
    this.n = fit / 7 >= u(42) ? 7 : 6;
    this.cs = Math.floor(Math.min(fit / this.n, u(78)));
    this.bx = area.x + (area.w - this.cs * this.n) / 2;
    this.by = area.y + (area.h - this.cs * this.n) / 2;
    this.drawBoard();
    this.selG = this.add.graphics().setDepth(5);
    this.status = text(this, W / 2, land ? H - u(22) : H - u(20), '', 14, hex(C.ink), 700).setDepth(20);
    if (land) this.status.setPosition(this.panel.x + this.panel.w / 2, this.panel.y + this.panel.h - u(40)).setWordWrapWidth(this.panel.w - u(16), true);
    else this.status.setWordWrapWidth(W - u(24), true);

    this.setupRound(Math.random, 1);

    topBar(this, () => this.finish(true), () => this.phase !== 'play' && !this.together?.active);
    restartOnResize(this, () => this.phase !== 'play' && !this.together?.active);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', () => this.onUp());
    this.input.keyboard?.on('keydown-ESC', () => this.finish(true));
    this.events.once('shutdown', () => music.stop());

    this.together = new Together(this, 'swap', 'Crop Swap', {
      onStart: (l) => this.startTogether(l),
      onLive: (l) => this.onLive(l),
      onGone: () => this.phase === 'ready' && this.showIntro(),
    });
    if (this.joining) void this.together.join();
    else this.showIntro();
  }

  private showIntro() {
    this.ui.forEach((o) => o.destroy());
    this.ui = introCard(
      this,
      'Crop Swap',
      ['Swap two crops next to each other.', 'Join 3 or more the same, any shape.', 'Fill the order before the moves run out!', 'Big groups make blasts and bombs.'],
      () => this.start(),
      'Start',
      () => {
        this.ui.forEach((o) => o.destroy());
        this.ui = [];
        void this.together!.host();
      },
    );
  }

  /** Pick the order and fill a fresh board. `players` makes the order bigger for a family game. */
  private setupRound(rand: () => number, players: number) {
    const L = this.L;
    this.kinds = L.kinds;
    this.moves = L.moves;
    const pool = [...CROPS];
    this.goals = [];
    this.goalsDone = new Set();
    for (let i = 0; i < L.goals; i++) {
      const crop = pool.splice(Math.floor(rand() * pool.length), 1)[0];
      const scale = players > 1 ? Math.round(players * 0.8 * 10) / 10 : 1;
      this.goals.push({ crop, need: Math.round(L.each * scale) });
    }
    this.fillBoard();
    this.drawPanel();
  }

  private start() {
    unlockAudio();
    music.play('swap');
    this.ui.forEach((o) => o.destroy());
    this.ui = [];
    this.phase = 'play';
    this.idleAt = this.time.now;
  }

  // ---------- Drawing ----------

  private center(c: number, r: number) {
    return { x: this.bx + (c + 0.5) * this.cs, y: this.by + (r + 0.5) * this.cs };
  }

  private drawBoard() {
    const g = this.add.graphics().setDepth(1);
    const size = this.cs * this.n;
    const pad = u(8);
    g.fillStyle(0x000000, 0.18);
    g.fillRoundedRect(this.bx - pad, this.by - pad + u(5), size + pad * 2, size + pad * 2, u(16));
    g.fillStyle(C.woodDark, 1);
    g.fillRoundedRect(this.bx - pad, this.by - pad, size + pad * 2, size + pad * 2, u(16));
    g.fillStyle(C.wood, 1);
    g.fillRoundedRect(this.bx - pad + u(3), this.by - pad + u(3), size + pad * 2 - u(6), size + pad * 2 - u(6), u(14));
    for (let r = 0; r < this.n; r++) {
      for (let c = 0; c < this.n; c++) {
        g.fillStyle((r + c) % 2 ? C.wall : 0xf9ead0, 1);
        g.fillRect(this.bx + c * this.cs, this.by + r * this.cs, this.cs, this.cs);
      }
    }
    freeze(g, { x: this.bx - pad, y: this.by - pad, w: size + pad * 2, h: size + pad * 2 + u(5) });
  }

  /** The order card: moves left and how far along each crop is. */
  private drawPanel() {
    this.panelObjs.forEach((o) => o.destroy());
    this.panelObjs = [];
    this.goalTexts = [];
    const p = this.panel;
    const g = this.add.graphics().setDepth(10);
    g.fillStyle(0x000000, 0.15);
    g.fillRoundedRect(p.x, p.y + u(4), p.w, p.h, u(18));
    g.fillStyle(C.cream, 0.97);
    g.fillRoundedRect(p.x, p.y, p.w, p.h, u(18));
    this.panelObjs.push(g);
    const slots = this.goals.length + 1;
    const icon = u(40);
    if (p.land) {
      // Moves on top, then one row per crop
      const mx = p.x + p.w / 2;
      this.panelObjs.push(text(this, mx, p.y + u(22), 'Moves', 14, hex(0x8a7a62), 700).setDepth(11));
      this.movesText = text(this, mx, p.y + u(52), '', 30, hex(C.roof), 700).setDepth(11);
      this.panelObjs.push(this.movesText);
      this.panelObjs.push(text(this, mx, p.y + u(90), 'Order', 14, hex(0x8a7a62), 700).setDepth(11));
      this.goals.forEach((goal, i) => {
        const y = p.y + u(130) + i * u(54);
        this.panelObjs.push(this.pieceIcon(CROPS.indexOf(goal.crop), p.x + u(44), y, icon).setDepth(11));
        const t = text(this, p.x + u(80), y, '', 18, hex(C.ink), 700).setOrigin(0, 0.5).setDepth(11);
        this.goalTexts.push(t);
        this.panelObjs.push(t);
      });
    } else {
      const slot = p.w / slots;
      const mx = p.x + slot / 2;
      this.panelObjs.push(text(this, mx, p.y + u(22), 'Moves', 13, hex(0x8a7a62), 700).setDepth(11));
      this.movesText = text(this, mx, p.y + u(54), '', 28, hex(C.roof), 700).setDepth(11);
      this.panelObjs.push(this.movesText);
      this.goals.forEach((goal, i) => {
        const x = p.x + slot * (i + 1.5);
        this.panelObjs.push(this.pieceIcon(CROPS.indexOf(goal.crop), x, p.y + u(32), icon).setDepth(11));
        const t = text(this, x, p.y + u(68), '', 16, hex(C.ink), 700).setDepth(11);
        this.goalTexts.push(t);
        this.panelObjs.push(t);
      });
    }
    this.updatePanel();
  }

  /** The family's total for each crop in a game together, or this player's own. */
  private progress(): Record<SwapCrop, number> {
    const l = this.live;
    if (!l) return this.got;
    const me = store.remote?.uid ?? '';
    const out: Record<SwapCrop, number> = { ...this.got };
    for (const [uid, row] of Object.entries(l.swap ?? {})) {
      if (uid === me || !Array.isArray(row)) continue;
      CROPS.forEach((c, i) => (out[c] += Number(row[i]) || 0));
    }
    return out;
  }

  private updatePanel() {
    if (!this.movesText) return;
    this.movesText.setText(String(this.moves));
    const prog = this.progress();
    this.goals.forEach((goal, i) => {
      const n = prog[goal.crop];
      if (n >= goal.need && !this.goalsDone.has(goal.crop)) {
        this.goalsDone.add(goal.crop);
        if (this.phase === 'play') sfx.ding();
      }
      const t = this.goalTexts[i];
      if (!t) return;
      t.setText(n >= goal.need ? `${goal.need}/${goal.need} ✓` : `${n}/${goal.need}`);
      t.setColor(n >= goal.need ? '#2e7d32' : hex(C.ink));
    });
    if (this.live && this.phase === 'play') {
      const l = this.live;
      const me = store.remote?.uid ?? '';
      const line = playerOrder(l)
        .filter((id) => l.players[id])
        .map((id) => {
          const row = id === me ? CROPS.map((c) => this.got[c]) : l.swap?.[id] ?? [];
          return `${l.players[id].name} ${CROPS.reduce((t, _, i) => t + (Number(row[i]) || 0), 0)}`;
        })
        .join(' · ');
      const waiting = this.moves <= 0 && !this.busy ? 'Out of moves. Cheer on the family!\n' : '';
      this.status.setText(waiting + line);
    }
  }

  private goalsMet() {
    const prog = this.progress();
    return this.goals.every((g) => prog[g.crop] >= g.need);
  }

  /** A board piece drawn centred at (x, y), `size` wide. Returns a container. Pieces are baked once per kind and size. */
  private pieceIcon(k: number, x: number, y: number, size: number, sp: Special = null) {
    const c = this.add.container(x, y);
    if (sp) {
      const S = Math.round(size);
      c.add(baked(this, `swap:${sp}:${S}`, { x: -S * 0.7, y: -S * 0.7, w: S * 1.4, h: S * 1.4 }, 1, (g) => drawSpecial(g, sp, S)));
      return c;
    }
    const piece = PIECES[k];
    const s = size / 48;
    const art = baked(this, `swap:${piece}`, { x: -24, y: -24, w: 96, h: 96 }, resFor(s), (g) => {
      if (piece === 'flower') drawFlower(g);
      else if (piece === 'clover') drawClover(g);
      else if (piece === 'pebble') drawPebble(g);
      else drawCrop(g, piece, 2);
    });
    c.add(art.setArtScale(s).setPosition(-24 * s, -24 * s));
    return c;
  }

  private makeTile(k: number, sp: Special, c: number, r: number, fromRow = r): Tile {
    const p = this.center(c, fromRow);
    const g = this.pieceIcon(k, p.x, p.y, this.cs * 1.04, sp).setDepth(4);
    return { k, sp, g };
  }

  // ---------- The board ----------

  private randomKind() {
    return Math.floor(Math.random() * this.kinds);
  }

  /** A fresh board with no groups of three already made, and at least one move to make. */
  private fillBoard() {
    for (const row of this.grid) for (const t of row) t?.g.destroy();
    const n = this.n;
    let kinds: number[][] = [];
    for (let tries = 0; tries < 50; tries++) {
      kinds = Array.from({ length: n }, () => new Array(n).fill(-2));
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          // Pick a piece that does not join two or more of its kind
          const order = shuffled(range(0, this.kinds));
          kinds[r][c] = order[0];
          for (const k of order) {
            kinds[r][c] = k;
            if (groupAt(kinds, c, r).length < 3) break;
          }
        }
      }
      if (!groupsIn(kinds).length && findMove(kinds)) break;
    }
    this.grid = kinds.map((row, r) => row.map((k, c) => this.makeTile(k, null, c, r)));
  }

  private kindGrid(): number[][] {
    return this.grid.map((row) => row.map((t) => (t ? (t.sp ? -1 : t.k) : -2)));
  }

  private tileAt(key: number) {
    return this.grid[Math.floor(key / this.n)][key % this.n];
  }

  /** The pieces a special block clears when it goes off. */
  private blast(key: number, t: Tile): number[] {
    const n = this.n;
    const r = Math.floor(key / n);
    const c = key % n;
    const out: number[] = [];
    if (t.sp === 'h') for (let x = 0; x < n; x++) out.push(r * n + x);
    if (t.sp === 'v') for (let y = 0; y < n; y++) out.push(y * n + c);
    if (t.sp === 'bomb') {
      for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) if (x >= 0 && y >= 0 && x < n && y < n) out.push(y * n + x);
    }
    if (t.sp === 'sun') {
      const k = this.commonKind();
      for (let i = 0; i < n * n; i++) if (this.tileAt(i)?.k === k) out.push(i);
    }
    return out;
  }

  /** The piece there is most of, for a sun that goes off without a swap. */
  private commonKind() {
    const count = new Array(PIECES.length).fill(0);
    for (const row of this.grid) for (const t of row) if (t && t.k >= 0) count[t.k]++;
    return count.indexOf(Math.max(...count));
  }

  /** Grow a set of cleared cells with everything the special blocks inside it clear. */
  private spread(clear: Set<number>, keep = new Set<number>(), fired = new Set<number>()) {
    const queue = [...clear];
    while (queue.length) {
      const key = queue.shift()!;
      const t = this.tileAt(key);
      if (!t?.sp || fired.has(key)) continue;
      fired.add(key);
      this.flash(key, t.sp);
      for (const k of this.blast(key, t)) {
        if (clear.has(k) || keep.has(k)) continue;
        clear.add(k);
        queue.push(k);
      }
    }
  }

  /** A quick glow over what a special block clears. */
  private flash(key: number, sp: Special) {
    const n = this.n;
    const r = Math.floor(key / n);
    const c = key % n;
    const g = this.add.graphics().setDepth(6);
    g.fillStyle(C.fireLight, 0.55);
    if (sp === 'h') g.fillRect(this.bx, this.by + r * this.cs, this.cs * n, this.cs);
    if (sp === 'v') g.fillRect(this.bx + c * this.cs, this.by, this.cs, this.cs * n);
    if (sp === 'bomb') {
      const x0 = Math.max(0, c - 1);
      const y0 = Math.max(0, r - 1);
      const x1 = Math.min(n - 1, c + 1);
      const y1 = Math.min(n - 1, r + 1);
      g.fillRect(this.bx + x0 * this.cs, this.by + y0 * this.cs, (x1 - x0 + 1) * this.cs, (y1 - y0 + 1) * this.cs);
      this.cameras.main.shake(140, 0.004);
    }
    if (sp === 'sun') g.fillRect(this.bx, this.by, this.cs * n, this.cs * n);
    this.tweens.add({ targets: g, alpha: 0, duration: 450, onComplete: () => g.destroy() });
    if (sp === 'bomb') sfx.boom();
    else if (sp === 'sun') sfx.sun();
    else sfx.zap();
  }

  /** Pop the cleared pieces and count the crops. `chain` (with the biggest group) picks the match sound. */
  private async pop(clear: Set<number>, chain = 0, biggest = 0) {
    const waits: Promise<void>[] = [];
    for (const key of clear) {
      const t = this.tileAt(key);
      if (!t) continue;
      const piece = PIECES[t.k];
      if (t.k >= 0 && CROPS.includes(piece as SwapCrop)) this.got[piece as SwapCrop]++;
      this.grid[Math.floor(key / this.n)][key % this.n] = null;
      waits.push(this.tween({ targets: t.g, scale: 0, alpha: 0.4, duration: 180, ease: 'Back.easeIn' }).then(() => t.g.destroy()));
    }
    if (chain > 0) sfx.match(chain, biggest);
    else sfx.pop();
    await Promise.all(waits);
    this.updatePanel();
  }

  /** Let pieces fall into the gaps and drop new ones in from the top. */
  private async fall() {
    const n = this.n;
    const waits: Promise<void>[] = [];
    for (let c = 0; c < n; c++) {
      let w = n - 1;
      for (let r = n - 1; r >= 0; r--) {
        const t = this.grid[r][c];
        if (!t) continue;
        if (w !== r) {
          this.grid[w][c] = t;
          this.grid[r][c] = null;
          waits.push(this.drop(t, w, w - r));
        }
        w--;
      }
      const missing = w + 1;
      for (let r = w; r >= 0; r--) {
        const t = this.makeTile(this.randomKind(), null, c, r, r - missing);
        this.grid[r][c] = t;
        waits.push(this.drop(t, r, missing));
      }
    }
    await Promise.all(waits);
    if (waits.length) sfx.land();
  }

  private drop(t: Tile, row: number, dist: number) {
    return this.tween({ targets: t.g, y: this.by + (row + 0.5) * this.cs, duration: 120 + dist * 55, ease: 'Quad.easeIn' });
  }

  /** Clear groups again and again until the board settles. `swapped` says where a new special block should appear. */
  private async settle(swapped: number[] = []) {
    let combo = 0;
    for (;;) {
      const groups = groupsIn(this.kindGrid());
      if (!groups.length) break;
      combo++;
      const clear = new Set<number>();
      const make: { key: number; k: number; sp: Special }[] = [];
      const n = this.n;
      for (const cells of groups) {
        cells.forEach((k) => clear.add(k));
        // Bigger groups make better blocks: 4 makes a row or column blast, 5 or 6 a bomb, 7 or more a sun
        const cols = new Set(cells.map((k) => k % n)).size;
        const rows = new Set(cells.map((k) => Math.floor(k / n))).size;
        const size = cells.length;
        const sp: Special = size >= 7 ? 'sun' : size >= 5 ? 'bomb' : size === 4 ? (cols > rows ? 'h' : 'v') : null;
        if (!sp) continue;
        const free = cells.filter((k) => !this.tileAt(k)?.sp);
        const spot = free.find((k) => swapped.includes(k)) ?? free[Math.floor(free.length / 2)];
        if (spot == null) continue;
        make.push({ key: spot, k: -1, sp });
      }
      const keep = new Set(make.map((m) => m.key));
      keep.forEach((k) => clear.delete(k));
      // Special blocks right next to a cleared group go off too
      for (const cells of groups) {
        for (const key of cells) {
          const y = Math.floor(key / n);
          const x = key % n;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
            const nk = ny * n + nx;
            if (this.grid[ny][nx]?.sp && !keep.has(nk)) clear.add(nk);
          }
        }
      }
      // The piece that turns into a special block still counts towards the order
      for (const m of make) {
        const piece = PIECES[this.tileAt(m.key)!.k];
        if (CROPS.includes(piece as SwapCrop)) this.got[piece as SwapCrop]++;
      }
      this.spread(clear, keep);
      if (combo >= 2) this.cheer(combo);
      await this.pop(clear, combo, Math.max(...groups.map((g) => g.length)));
      for (const m of make) {
        this.tileAt(m.key)?.g.destroy();
        const r = Math.floor(m.key / this.n);
        const c = m.key % this.n;
        const t = this.makeTile(m.k, m.sp, c, r);
        this.grid[r][c] = t;
        t.g.setScale(0.3);
        void this.tween({ targets: t.g, scale: 1, duration: 260, ease: 'Back.easeOut' });
        sfx.made();
      }
      await this.fall();
      swapped = [];
    }
    if (!findMove(this.kindGrid()) && !this.grid.some((row) => row.some((t) => t?.sp))) await this.shuffle();
  }

  private cheer(combo: number) {
    const word = COMBO_WORDS[Math.min(combo, COMBO_WORDS.length - 1)];
    const p = this.center((this.n - 1) / 2, (this.n - 1) / 2);
    const t = text(this, p.x, p.y, word, 34, hex(C.cream), 700).setDepth(30);
    t.setStroke(hex(C.roof), u(7));
    t.setScale(0.5);
    this.tweens.add({ targets: t, scale: 1, duration: 200, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, alpha: 0, y: p.y - u(40), delay: 600, duration: 400, onComplete: () => t.destroy() });
  }

  /** No moves left on the board: mix the pieces up. */
  private async shuffle() {
    const p = this.center((this.n - 1) / 2, (this.n - 1) / 2);
    const t = text(this, p.x, p.y, 'Shuffle!', 30, hex(C.cream), 700).setDepth(30);
    sfx.shuffle();
    t.setStroke(hex(C.woodDark), u(6));
    this.tweens.add({ targets: t, alpha: 0, delay: 700, duration: 300, onComplete: () => t.destroy() });
    const all = this.grid.flat().filter((x): x is Tile => !!x);
    await Promise.all(all.map((x) => this.tween({ targets: x.g, scale: 0, duration: 200 })));
    this.fillBoard();
    const fresh = this.grid.flat().filter((x): x is Tile => !!x);
    fresh.forEach((x) => x.g.setScale(0));
    await Promise.all(fresh.map((x) => this.tween({ targets: x.g, scale: 1, duration: 220, ease: 'Back.easeOut' })));
  }

  private tween(cfg: Phaser.Types.Tweens.TweenBuilderConfig) {
    return new Promise<void>((resolve) => this.tweens.add({ ...cfg, onComplete: () => resolve() }));
  }

  // ---------- Touch ----------

  private cellAt(x: number, y: number) {
    const c = Math.floor((x - this.bx) / this.cs);
    const r = Math.floor((y - this.by) / this.cs);
    return c >= 0 && r >= 0 && c < this.n && r < this.n ? { c, r } : null;
  }

  private canAct() {
    return this.phase === 'play' && !this.busy && this.moves > 0;
  }

  private onDown(p: Phaser.Input.Pointer) {
    if (!this.canAct()) return;
    const cell = this.cellAt(p.x, p.y);
    this.down = cell ? { ...cell, x: p.x, y: p.y } : null;
  }

  private onMove(p: Phaser.Input.Pointer) {
    const d = this.down;
    if (!d || !p.isDown || !this.canAct()) return;
    const dx = p.x - d.x;
    const dy = p.y - d.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < this.cs * 0.4) return;
    this.down = null;
    const to = Math.abs(dx) > Math.abs(dy) ? { c: d.c + Math.sign(dx), r: d.r } : { c: d.c, r: d.r + Math.sign(dy) };
    if (to.c < 0 || to.r < 0 || to.c >= this.n || to.r >= this.n) return;
    this.select(null);
    void this.trySwap(d, to);
  }

  private onUp() {
    const d = this.down;
    this.down = null;
    if (!d || !this.canAct()) return;
    const s = this.sel;
    if (s && s.c === d.c && s.r === d.r) return this.select(null);
    if (s && Math.abs(s.c - d.c) + Math.abs(s.r - d.r) === 1) {
      this.select(null);
      return void this.trySwap(s, d);
    }
    // Tapping a special block sets it off
    if (this.grid[d.r][d.c]?.sp) {
      this.select(null);
      return void this.useHelper(d);
    }
    sfx.tap();
    this.select(d);
  }

  private select(cell: { c: number; r: number } | null) {
    if (this.sel) this.grid[this.sel.r][this.sel.c]?.g.setScale(1);
    this.sel = cell;
    this.selG.clear();
    if (!cell) return;
    this.grid[cell.r][cell.c]?.g.setScale(1.1);
    this.selG.lineStyle(u(4), C.roof, 1);
    this.selG.strokeRoundedRect(this.bx + cell.c * this.cs + u(2), this.by + cell.r * this.cs + u(2), this.cs - u(4), this.cs - u(4), u(10));
  }

  private place(t: Tile, c: number, r: number, ms = 160) {
    const p = this.center(c, r);
    return this.tween({ targets: t.g, x: p.x, y: p.y, duration: ms, ease: 'Quad.easeInOut' });
  }

  private async trySwap(a: { c: number; r: number }, b: { c: number; r: number }) {
    const ta = this.grid[a.r][a.c];
    const tb = this.grid[b.r][b.c];
    if (!ta || !tb) return;
    this.busy = true;
    this.touched();
    sfx.swap();
    const n = this.n;
    const ka = a.r * n + a.c;
    const kb = b.r * n + b.c;
    this.grid[a.r][a.c] = tb;
    this.grid[b.r][b.c] = ta;
    await Promise.all([this.place(ta, b.c, b.r), this.place(tb, a.c, a.r)]);

    if (ta.sp === 'sun' || tb.sp === 'sun') {
      // A sun swapped with a piece clears every piece of that kind (two suns clear the lot)
      this.useMove();
      const clear = new Set<number>([ka, kb]);
      const fired = new Set<number>();
      const sunKey = ta.sp === 'sun' ? kb : ka;
      const other = ta.sp === 'sun' ? tb : ta;
      fired.add(sunKey);
      this.flash(sunKey, 'sun');
      if (other.sp === 'sun') {
        fired.add(sunKey === ka ? kb : ka);
        for (let i = 0; i < n * n; i++) clear.add(i);
      } else {
        // With another special block, the sun takes the kind there is most of
        const kind = other.sp ? this.commonKind() : other.k;
        for (let i = 0; i < n * n; i++) if (this.tileAt(i)?.k === kind) clear.add(i);
      }
      this.spread(clear, new Set(), fired);
      await this.pop(clear);
      await this.fall();
      await this.settle();
    } else if (ta.sp || tb.sp) {
      // Swapping a special block sets it off where it lands (two together both go off)
      this.useMove();
      const clear = new Set<number>([ka, kb].filter((k) => this.tileAt(k)?.sp));
      this.spread(clear);
      await this.pop(clear);
      await this.fall();
      await this.settle();
    } else if (groupsIn(this.kindGrid()).length) {
      this.useMove();
      await this.settle([ka, kb]);
    } else {
      // No group made: swap back, no move used
      sfx.nope();
      this.grid[a.r][a.c] = ta;
      this.grid[b.r][b.c] = tb;
      await Promise.all([this.place(ta, a.c, a.r), this.place(tb, b.c, b.r)]);
    }
    this.afterTurn();
  }

  private async useHelper(cell: { c: number; r: number }) {
    this.busy = true;
    this.touched();
    this.useMove();
    const clear = new Set<number>([cell.r * this.n + cell.c]);
    this.spread(clear);
    await this.pop(clear);
    await this.fall();
    await this.settle();
    this.afterTurn();
  }

  private useMove() {
    this.moves = Math.max(0, this.moves - 1);
    this.updatePanel();
  }

  private touched() {
    this.idleAt = this.time.now;
    this.hinted = false;
  }

  /** After a move settles: share progress, and end the round when the order is in or the moves are gone. */
  private afterTurn() {
    if (!this.scene.isActive() || this.phase !== 'play') return;
    this.busy = false;
    this.touched();
    this.updatePanel();
    if (this.live) {
      const uid = store.remote?.uid;
      if (uid) void store.liveSet(`swap/${uid}`, [...CROPS.map((c) => this.got[c]), this.moves]);
      this.checkTogetherEnd();
      return;
    }
    if (this.goalsMet() || this.moves <= 0) this.finish(false);
  }

  update(time: number) {
    // A gentle wiggle on a possible move after a few quiet seconds
    if (this.phase !== 'play' || this.busy || this.hinted || this.moves <= 0 || time - this.idleAt < 6000) return;
    this.hinted = true;
    const m = findMove(this.kindGrid());
    if (!m) return;
    for (const [c, r] of m) {
      const t = this.grid[r][c];
      if (t && !(this.sel && this.sel.c === c && this.sel.r === r)) this.tweens.add({ targets: t.g, scale: 1.15, duration: 260, yoyo: true, repeat: 2 });
    }
  }

  // ---------- Rewards ----------

  /** One crop in the storehouse for every few cleared, and a bonus for filling the order. */
  private rewardFor(got: Record<SwapCrop, number>, met: boolean, players = 1) {
    const reward: Partial<Record<ItemId, number>> = {};
    for (const c of CROPS) if (got[c] > 0) reward[c] = Math.min(MAX_EACH * players, Math.ceil(got[c] / PER_ITEM));
    if (met) for (const g of this.goals) reward[g.crop] = (reward[g.crop] ?? 0) + ORDER_BONUS;
    return reward;
  }

  private finish(early: boolean) {
    if (this.phase !== 'play' || this.live) return leave(this); // leaving a game together: the family keeps playing
    if (early && this.busy) return;
    this.phase = 'result';
    this.select(null);
    const met = this.goalsMet();
    const reward = this.rewardFor(this.got, met);
    const total = CROPS.reduce((t, c) => t + this.got[c], 0);
    music.stop();
    met ? sfx.fanfare() : sfx.done();
    if (total > 0) store.event(`${met ? 'filled a Crop Swap order' : `gathered ${total} crops in Crop Swap`} (+${describe(reward)})`);
    const line = met
      ? `Order filled with ${this.moves} ${this.moves === 1 ? 'move' : 'moves'} to spare! Bonus crops added.`
      : `You gathered ${total} crops.`;
    this.ui = rewardCard(this, met ? 'Order filled!' : early ? 'Crop Swap over' : 'Out of moves', reward, { line, again: () => this.scene.restart() });
  }

  // ---------- Together ----------

  private startTogether(l: LiveState) {
    unlockAudio();
    music.play('swap');
    this.ui.forEach((o) => o.destroy());
    this.ui = [];
    this.live = l;
    this.diff = l.diff;
    this.got = { carrot: 0, wheat: 0, berry: 0, pumpkin: 0 };
    // Everyone rolls the same order from the shared seed; each gets their own board
    this.setupRound(seeded(l.seed), Math.max(1, playerOrder(l).length));
    this.phase = 'play';
    this.busy = false;
    this.touched();
    this.updatePanel();
  }

  private onLive(l: LiveState) {
    this.live = l;
    if (this.phase !== 'play') return;
    if (l.phase === 'done') {
      if (this.ended) return;
      this.ended = true;
      this.phase = 'result';
      this.select(null);
      this.status.setText('');
      music.stop();
      this.goalsMet() ? sfx.fanfare() : sfx.done();
      this.ui = togetherResult(this, l, this.goalsMet() ? 'Family order filled!' : 'Crop Swap together', l.result ?? {}, 'crops', l.reward ?? {}, false);
      return;
    }
    this.updatePanel();
    this.checkTogetherEnd();
  }

  /** The family game ends when the order is in, or when everyone is out of moves. */
  private checkTogetherEnd() {
    const l = this.live;
    if (!l || this.ended || this.phase !== 'play' || this.busy) return;
    const me = store.remote?.uid ?? '';
    const allOut = playerOrder(l)
      .filter((id) => l.players[id])
      .every((id) => (id === me ? this.moves <= 0 : Number(l.swap?.[id]?.[4] ?? 1) <= 0));
    if (this.goalsMet() || allOut) void this.endTogether();
  }

  private async endTogether() {
    this.ended = true;
    this.phase = 'result';
    this.select(null);
    this.status.setText('Counting the crops…');
    // Give the last moves a moment to arrive
    await new Promise((r) => setTimeout(r, 900));
    const l = store.live ?? this.live!;
    this.live = l;
    const got = this.progress();
    const met = this.goals.every((g) => got[g.crop] >= g.need);
    const reward = this.rewardFor(got, met, Math.max(1, playerOrder(l).length));
    const me = store.remote?.uid ?? '';
    const scores: Record<string, number> = {};
    for (const id of playerOrder(l)) {
      const row = id === me ? CROPS.map((c) => this.got[c]) : l.swap?.[id] ?? [];
      scores[id] = CROPS.reduce((t, _, i) => t + (Number(row[i]) || 0), 0);
    }
    const total = Object.values(scores).reduce((t, n) => t + n, 0);
    const first = await store.liveClaimReward();
    if (first) {
      store.event(`and the family ${met ? 'filled a big Crop Swap order' : `gathered ${total} crops in Crop Swap`} together (+${describe(reward)})`);
      store.liveEnd(scores, { reward });
    }
    if (!this.scene.isActive()) return;
    this.status.setText('');
    music.stop();
    met ? sfx.fanfare() : sfx.done();
    const shown = first ? reward : store.live?.reward ?? reward;
    this.ui = togetherResult(this, l, met ? 'Family order filled!' : 'Crop Swap together', scores, 'crops', shown, first);
  }
}

function range(a: number, b: number) {
  return Array.from({ length: b - a }, (_, i) => a + i);
}

/** The cells (as row * n + col) of the group of same pieces that touch side by side with (c, r). */
function groupAt(kinds: number[][], c: number, r: number): number[] {
  const k = kinds[r][c];
  const n = kinds.length;
  if (k < 0) return [];
  const seen = new Set<number>([r * n + c]);
  const stack = [r * n + c];
  while (stack.length) {
    const key = stack.pop()!;
    const y = Math.floor(key / n);
    const x = key % n;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n || kinds[ny][nx] !== k) continue;
      const nk = ny * n + nx;
      if (seen.has(nk)) continue;
      seen.add(nk);
      stack.push(nk);
    }
  }
  return [...seen];
}

/** Every group of 3 or more of the same piece touching side by side (any shape). */
function groupsIn(kinds: number[][]): number[][] {
  const n = kinds.length;
  const done = new Set<number>();
  const out: number[][] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (done.has(r * n + c) || kinds[r][c] < 0) continue;
      const g = groupAt(kinds, c, r);
      g.forEach((k) => done.add(k));
      if (g.length >= 3) out.push(g);
    }
  }
  return out;
}

function shuffled<T>(a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A swap that makes a group of three, as two [col, row] cells, or null when there is none. */
function findMove(kinds: number[][]): [number, number][] | null {
  const n = kinds.length;
  const swap = (c1: number, r1: number, c2: number, r2: number) => {
    const t = kinds[r1][c1];
    kinds[r1][c1] = kinds[r2][c2];
    kinds[r2][c2] = t;
  };
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      for (const [dc, dr] of [[1, 0], [0, 1]]) {
        const c2 = c + dc;
        const r2 = r + dr;
        if (c2 >= n || r2 >= n) continue;
        swap(c, r, c2, r2);
        const ok = groupAt(kinds, c, r).length >= 3 || groupAt(kinds, c2, r2).length >= 3;
        swap(c, r, c2, r2);
        if (ok) return [[c, r], [c2, r2]];
      }
    }
  }
  return null;
}

/** A pink field flower inside a 48 x 48 box. */
function drawFlower(g: Phaser.GameObjects.Graphics) {
  g.fillStyle(C.leaf, 1);
  g.fillRect(22.5, 28, 3, 14);
  g.fillEllipse(17, 38, 10, 5);
  g.fillStyle(C.flowerPink, 1);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.fillCircle(24 + Math.cos(a) * 8, 22 + Math.sin(a) * 8, 6.5);
  }
  g.fillStyle(0xf28fb0, 1);
  g.fillCircle(24, 22, 5.5);
  g.fillStyle(C.flowerYellow, 1);
  g.fillCircle(24, 22, 4.5);
}

/** A three-leaf clover inside a 48 x 48 box. */
function drawClover(g: Phaser.GameObjects.Graphics) {
  g.fillStyle(C.treeDark, 1);
  g.fillRect(23, 26, 3, 16);
  g.fillStyle(C.treeMid, 1);
  g.fillCircle(17, 20, 8);
  g.fillCircle(31, 20, 8);
  g.fillCircle(24, 30, 8);
  g.fillStyle(C.leafLight, 1);
  g.fillCircle(15, 18, 3);
  g.fillCircle(29, 18, 3);
  g.fillCircle(22, 28, 3);
}

/** A little pile of grey pebbles inside a 48 x 48 box. */
function drawPebble(g: Phaser.GameObjects.Graphics) {
  g.fillStyle(C.shadow, 0.12);
  g.fillEllipse(24, 37, 32, 8);
  g.fillStyle(C.rockDark, 1);
  g.fillEllipse(17, 30, 18, 14);
  g.fillEllipse(31, 31, 16, 12);
  g.fillStyle(C.rock, 1);
  g.fillEllipse(24, 22, 20, 16);
  g.fillStyle(C.rockLight, 1);
  g.fillEllipse(20, 18, 7, 4);
  g.fillEllipse(14, 27, 5, 3);
}

/** A special block (sun, bomb, row or column blast), drawn centred on (0, 0), `size` wide. */
function drawSpecial(g: G, sp: NonNullable<Special>, size: number) {
  if (sp === 'sun') {
    const r = size * 0.27;
    g.fillStyle(0xf7a823, 1);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const a1 = a - 0.18;
      const a2 = a + 0.18;
      g.fillTriangle(Math.cos(a1) * r, Math.sin(a1) * r, Math.cos(a2) * r, Math.sin(a2) * r, Math.cos(a) * r * 1.6, Math.sin(a) * r * 1.6);
    }
    g.fillStyle(C.gold, 1);
    g.fillCircle(0, 0, r);
    g.fillStyle(C.fireLight, 1);
    g.fillCircle(-r * 0.15, -r * 0.15, r * 0.7);
    g.fillStyle(C.white, 0.8);
    g.fillCircle(-r * 0.4, -r * 0.4, r * 0.2);
    return;
  }
  if (sp === 'bomb') {
    const r = size * 0.27;
    g.lineStyle(size * 0.06, C.trunk, 1);
    g.beginPath();
    g.moveTo(r * 0.5, -r * 0.8);
    g.lineTo(r * 0.9, -r * 1.3);
    g.strokePath();
    g.fillStyle(C.fire, 1);
    g.fillCircle(r * 0.95, -r * 1.4, size * 0.08);
    g.fillStyle(C.fireLight, 1);
    g.fillCircle(r * 0.95, -r * 1.4, size * 0.045);
    g.fillStyle(0x4a3f5c, 1);
    g.fillCircle(0, r * 0.15, r);
    g.fillStyle(0x6b5f80, 1);
    g.fillCircle(-r * 0.3, -r * 0.15, r * 0.4);
    g.fillStyle(C.white, 0.7);
    g.fillCircle(-r * 0.4, -r * 0.3, r * 0.15);
    return;
  }
  // A row or column blast: a gold badge with arrows pointing the way it clears
  const r = size * 0.3;
  g.fillStyle(C.gold, 0.35);
  g.fillCircle(0, 0, size * 0.44);
  g.fillStyle(0x4aa3d8, 1);
  g.fillCircle(0, 0, r);
  g.fillStyle(C.waterLight, 1);
  g.fillCircle(-r * 0.25, -r * 0.25, r * 0.45);
  const t = size * 0.16;
  const e = size * 0.47;
  const tri = (dx: number, dy: number) => {
    // An arrow head pointing out from the middle, at the edge of the cell
    const px = dx * e;
    const py = dy * e;
    const bx = dx * (e - t * 1.3);
    const by = dy * (e - t * 1.3);
    g.fillTriangle(px, py, bx - dy * t, by - dx * t, bx + dy * t, by + dx * t);
  };
  g.fillStyle(C.gold, 1);
  if (sp === 'h') {
    g.fillRect(-e + t, -size * 0.05, (e - t) * 2, size * 0.1);
    tri(-1, 0), tri(1, 0);
  } else {
    g.fillRect(-size * 0.05, -e + t, size * 0.1, (e - t) * 2);
    tri(0, -1), tri(0, 1);
  }
}

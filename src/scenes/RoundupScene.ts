import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { text, u } from '../ui';
import { headFor } from '../world/around';
import { CRITTERS, SCARVES, CritterSprite } from '../art/characters';
import { drawChicken, drawSheep } from '../art/world';
import { Baked, freeze, resFor } from '../art/bake';
import { loadLook } from '../save';
import { settings, Difficulty } from '../settings';
import { sfx, unlockAudio, ANIMAL_SOUNDS } from '../sfx';
import { topBar, introCard, rewardCard, leave, restartOnResize, Together, togetherResult } from './mini';
import { store } from '../game/store';
import { LiveState, playerOrder } from '../net/live';
import { Joystick } from '../joystick';

const LEVELS: Record<Difficulty, { chickens: number; sheep: number; gate: number; speed: number; jitter: number; home: number; par: number }> = {
  easy: { chickens: 3, sheep: 1, gate: 0.5, speed: 0.8, jitter: 0.2, home: 1.6, par: 60 },
  normal: { chickens: 4, sheep: 2, gate: 0.38, speed: 1, jitter: 0.3, home: 1.2, par: 50 },
  tricky: { chickens: 5, sheep: 3, gate: 0.3, speed: 1.15, jitter: 0.6, home: 0.8, par: 45 },
};

interface Beast {
  kind: 'chicken' | 'sheep';
  g: Baked;
  x: number;
  y: number;
  vx: number;
  vy: number;
  wait: number;
  penned: boolean;
  frameT: number;
  /** Together, on players who are not the host: where the host last saw it. */
  tx?: number;
  ty?: number;
}

/** Another farmer in the field, in a game together. */
interface Buddy {
  sprite: CritterSprite;
  label: Phaser.GameObjects.Text;
  x: number;
  y: number;
  tx: number;
  ty: number;
}

/** How often positions are shared in a game together (ms). */
const SEND_MS = 150;

/**
 * Animal Round-up: the chickens and sheep got out. Walk your farmer the way this player chose
 * (tap or drag to a spot, or the joystick circle; keys work too);
 * animals step away from the farmer, so walk around behind them and guide them
 * through the gate. Each chicken in the pen lays an egg, each sheep gives wool.
 */
export class RoundupScene extends Phaser.Scene {
  private phase: 'ready' | 'play' | 'result' = 'ready';
  private beasts: Beast[] = [];
  private farmer!: CritterSprite;
  private target: { x: number; y: number } | null = null;
  private stick!: Joystick;
  private keys?: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;
  private pen = { x: 0, y: 0, w: 0, h: 0, g0: 0, g1: 0 };
  private field = { x: 0, y: 0, w: 0, h: 0 };
  private t0 = 0;
  private status!: Phaser.GameObjects.Text;
  private ui: Phaser.GameObjects.GameObject[] = [];
  private bg: Phaser.GameObjects.Image | null = null;
  private joining = false;
  private together: Together | null = null;
  private live: LiveState | null = null;
  private diff: Difficulty = 'normal';
  private buddies = new Map<string, Buddy>();
  private sendT = 0;
  private lastSent = '';
  /** Together: this device moves the animals (the host does). */
  private simulating = false;
  private credit: Record<string, number> = {};

  constructor() {
    super('Roundup');
  }

  init(data?: { join?: boolean }) {
    this.joining = !!data?.join;
  }

  private get L() {
    return LEVELS[this.diff];
  }

  create() {
    this.phase = 'ready';
    this.beasts = [];
    this.target = null;
    this.live = null;
    this.simulating = false;
    this.credit = {};
    this.buddies = new Map();
    this.bg = null;
    this.diff = settings.difficulty;
    const W = this.scale.width;
    const H = this.scale.height;
    const L = this.L;
    this.field = { x: u(14), y: u(110), w: W - u(28), h: H - u(124) };
    const f = this.field;
    const pw = Math.min(f.w * 0.6, u(360));
    const ph = Math.min(f.h * 0.3, u(170));
    this.pen = { x: W / 2 - pw / 2, y: f.y + u(16), w: pw, h: ph, g0: W / 2 - (pw * L.gate) / 2, g1: W / 2 + (pw * L.gate) / 2 };
    const sky = this.add.graphics();
    sky.fillStyle(0xbfe3f0, 1);
    sky.fillRect(0, 0, W, H);
    freeze(sky, { x: 0, y: 0, w: W, h: H });
    this.drawField();

    const look = loadLook();
    this.farmer = new CritterSprite(this, W / 2, f.y + f.h - u(20), CRITTERS[look.critter], SCARVES[look.scarf], u(80));
    this.spawnBeasts(true);

    this.status = text(this, W / 2, u(90), '', 17, hex(C.ink), 700).setDepth(9000);
    topBar(this, () => this.finish(true), () => this.phase !== 'play' && !this.together?.active);
    restartOnResize(this, () => this.phase !== 'play' && !this.together?.active);
    // Walk the same way as on the farm: tap a spot, or the joystick circle (the player's choice)
    this.stick = new Joystick(this);
    this.input.on('pointerdown', (pt: Phaser.Input.Pointer) => {
      if (settings.walk !== 'stick') return this.walkTo(pt);
      if (this.phase === 'play' && this.input.hitTestPointer(pt).length === 0) this.stick.down(pt);
    });
    this.input.on('pointermove', (pt: Phaser.Input.Pointer) => {
      if (settings.walk === 'stick') this.stick.move(pt);
      else if (pt.isDown) this.walkTo(pt);
    });
    this.input.on('pointerup', (pt: Phaser.Input.Pointer) => this.stick.up(pt));
    this.input.on('pointerupoutside', (pt: Phaser.Input.Pointer) => this.stick.up(pt));
    this.keys = this.input.keyboard?.addKeys('up,down,left,right,w,a,s,d') as RoundupScene['keys'];
    this.input.keyboard?.on('keydown-ESC', () => this.finish(true));

    this.together = new Together(this, 'roundup', 'Animal Round-up', {
      onStart: (l) => this.startTogether(l),
      onLive: (l) => this.onLive(l),
      onGone: () => this.phase === 'ready' && this.showIntro(),
    });
    // The host shares the field shape and the pen, so everyone plays on the same field
    this.together.startExtra = () => ({ ar: this.field.w / this.field.h, pen: this.penToN() });
    if (this.joining) void this.together.join();
    else this.showIntro();
  }

  private showIntro() {
    this.ui.forEach((o) => o.destroy());
    this.ui = introCard(
      this,
      'Animal Round-up',
      ['The animals got out!', `${settings.walk === 'stick' ? 'Drag to walk' : 'Tap to walk'}. Animals step away from you.`, 'Walk behind them to steer them through the gate.'],
      () => this.start(),
      'Start',
      () => {
        this.ui.forEach((o) => o.destroy());
        this.ui = [];
        void this.together!.host();
      },
    );
  }

  /** Put the animals in the field (random spots below the pen), or just make them when `place` is false. */
  private spawnBeasts(place: boolean) {
    this.beasts.forEach((b) => b.g.destroy());
    this.beasts = [];
    const L = this.L;
    const f = this.field;
    const p = this.pen;
    for (let i = 0; i < L.chickens + L.sheep; i++) {
      const kind = i < L.chickens ? 'chicken' : 'sheep';
      const bx = f.x + u(30) + Math.random() * (f.w - u(60));
      const by = p.y + p.h + u(60) + Math.random() * Math.max(u(20), f.y + f.h - (p.y + p.h) - u(140));
      const g = new Baked(this);
      this.showBeast(g, kind, 0);
      g.setVisible(place);
      this.beasts.push({ kind, g, x: bx, y: by, vx: 0, vy: 0, wait: Math.random(), penned: false, frameT: Math.random() * 3 });
    }
  }

  /** Draw the grass field and the pen for the current field and pen boxes. */
  private drawField() {
    this.bg?.destroy();
    const g = this.add.graphics();
    const f = this.field;
    const W = this.scale.width;
    void W;
    g.fillStyle(C.grassA, 1);
    g.fillRoundedRect(f.x, f.y, f.w, f.h, u(18));
    g.fillStyle(C.grassB, 1);
    for (let i = 0; i < 50; i++) g.fillCircle(f.x + ((i * 89) % f.w), f.y + ((i * 47) % f.h), u(9));
    g.fillStyle(C.flowerPink, 1);
    for (let i = 0; i < 12; i++) g.fillCircle(f.x + ((i * 131) % f.w), f.y + ((i * 71) % f.h), u(3));

    // The pen at the top, with a gate in the middle of its bottom fence
    const p = this.pen;
    const gateX = (p.g0 + p.g1) / 2;
    g.fillStyle(C.straw, 1);
    g.fillRect(p.x, p.y, p.w, p.h);
    g.fillStyle(C.strawLine, 1);
    for (let i = 0; i < 20; i++) g.fillRect(p.x + ((i * 53) % p.w), p.y + ((i * 29) % p.h), u(14), u(2));
    const rail = (x0: number, y0: number, x1: number, y1: number) => {
      g.fillStyle(C.woodDark, 1);
      if (y0 === y1) {
        g.fillRect(x0, y0 - u(3), x1 - x0, u(5));
        g.fillRect(x0, y0 - u(12), x1 - x0, u(5));
        for (let x = x0; x <= x1; x += u(30)) g.fillRect(x - u(3), y0 - u(18), u(6), u(20));
      } else {
        g.fillRect(x0 - u(3), y0, u(6), y1 - y0);
      }
    };
    rail(p.x, p.y, p.x + p.w, p.y);
    rail(p.x, p.y, p.x, p.y + p.h);
    rail(p.x + p.w, p.y, p.x + p.w, p.y + p.h);
    rail(p.x, p.y + p.h, p.g0, p.y + p.h);
    rail(p.g1, p.y + p.h, p.x + p.w, p.y + p.h);
    // Gate posts and an arrow pointing in
    g.fillStyle(C.trunk, 1);
    g.fillRect(p.g0 - u(5), p.y + p.h - u(24), u(10), u(28));
    g.fillRect(p.g1 - u(5), p.y + p.h - u(24), u(10), u(28));
    g.fillStyle(C.cream, 0.8);
    g.fillTriangle(gateX - u(14), p.y + p.h + u(26), gateX + u(14), p.y + p.h + u(26), gateX, p.y + p.h + u(10));
    // Drawn once, kept as a picture: far cheaper to show every frame
    this.bg = freeze(g, { x: 0, y: 0, w: this.scale.width, h: this.scale.height });
  }

  // ---------- Together ----------

  /** A point in the field as whole numbers out of 1000, the same on every screen. */
  private toN(x: number, y: number) {
    const f = this.field;
    return [Math.round(((x - f.x) / f.w) * 1000), Math.round(((y - f.y) / f.h) * 1000)];
  }

  private fromN(nx: number, ny: number) {
    const f = this.field;
    return { x: f.x + (nx / 1000) * f.w, y: f.y + (ny / 1000) * f.h };
  }

  private penToN() {
    const p = this.pen;
    const f = this.field;
    const fx = (v: number) => Math.round(((v - f.x) / f.w) * 1000);
    const fy = (v: number) => Math.round(((v - f.y) / f.h) * 1000);
    return [fx(p.x), fy(p.y), Math.round((p.w / f.w) * 1000), Math.round((p.h / f.h) * 1000), fx(p.g0), fx(p.g1)];
  }

  private startTogether(l: LiveState) {
    unlockAudio();
    this.live = l;
    this.diff = l.diff;
    // Fit a field with the host's shape inside this screen, so positions match on every device
    const W = this.scale.width;
    const H = this.scale.height;
    const box = { x: u(14), y: u(110), w: W - u(28), h: H - u(124) };
    const ar = l.ar && l.ar > 0 ? l.ar : box.w / box.h;
    let fw = box.w;
    let fh = fw / ar;
    if (fh > box.h) {
      fh = box.h;
      fw = fh * ar;
    }
    this.field = { x: box.x + (box.w - fw) / 2, y: box.y + (box.h - fh) / 2, w: fw, h: fh };
    const pn = l.pen ?? this.penToN();
    const a = this.fromN(pn[0], pn[1]);
    const pw = (pn[2] / 1000) * fw;
    const ph = (pn[3] / 1000) * fh;
    this.pen = { x: a.x, y: a.y, w: pw, h: ph, g0: this.fromN(pn[4], 0).x, g1: this.fromN(pn[5], 0).x };
    this.drawField();
    this.simulating = this.together!.isHost;
    this.spawnBeasts(this.simulating);
    // Start side by side along the bottom of the field
    const ids = playerOrder(l);
    const me = store.remote?.uid ?? '';
    const i = Math.max(0, ids.indexOf(me));
    this.farmer.x = this.field.x + (this.field.w * (i + 1)) / (ids.length + 1);
    this.farmer.y = this.field.y + this.field.h - u(20);
    this.farmer.place();
    this.target = null;
    this.phase = 'play';
    this.t0 = this.time.now;
    if (this.simulating) this.sendHerd();
  }

  private onLive(l: LiveState) {
    this.live = l;
    if (this.phase === 'play' && !this.simulating && l.herd?.a) {
      l.herd.a.forEach((row, i) => {
        const b = this.beasts[i];
        if (!b) return;
        const pt = this.fromN(row[0], row[1]);
        if (!b.g.visible) {
          b.x = pt.x;
          b.y = pt.y;
          b.g.setVisible(true);
        }
        b.tx = pt.x;
        b.ty = pt.y;
        if (row[2] && !b.penned) this.penned(b);
      });
    }
    // The host left during the game: this device takes over moving the animals
    if (this.phase === 'play' && !this.simulating && this.together!.isHost) {
      this.simulating = true;
      this.credit = { ...(l.scores ?? {}) };
    }
    if (this.phase === 'play' && l.phase === 'done' && !this.simulating) {
      this.phase = 'result';
      this.target = null;
      this.status.setText('');
      this.ui = togetherResult(this, l, 'Everyone is home!', l.result ?? {}, 'animals', l.reward ?? {}, false);
    }
  }

  private sendHerd() {
    void store.liveSet('herd', { a: this.beasts.map((b) => [...this.toN(b.x, b.y), b.penned ? 1 : 0]) });
  }

  /** Other farmers in the field: add, move and remove them to match the session. */
  private updateBuddies(dt: number) {
    const l = this.live;
    if (!l) return;
    const me = store.remote?.uid;
    for (const [uid, b] of this.buddies) {
      if (!l.players[uid]) {
        b.sprite.destroy();
        b.label.destroy();
        this.buddies.delete(uid);
      }
    }
    for (const [uid, p] of Object.entries(l.players)) {
      if (uid === me) continue;
      const pos = l.pos?.[uid];
      if (!pos) continue;
      const pt = this.fromN(pos[0], pos[1]);
      let b = this.buddies.get(uid);
      if (!b) {
        const sprite = new CritterSprite(this, pt.x, pt.y, CRITTERS[p.critter] ?? CRITTERS[0], SCARVES[p.scarf] ?? SCARVES[0], u(80));
        const label = text(this, pt.x, pt.y - u(92), p.name, 13, hex(C.cream), 700);
        label.setStroke(hex(0x3a2a1a), u(4));
        b = { sprite, label, x: pt.x, y: pt.y, tx: pt.x, ty: pt.y };
        this.buddies.set(uid, b);
      }
      b.tx = pt.x;
      b.ty = pt.y;
      const k = 1 - Math.exp(-dt * 10);
      const { dx, dy } = this.follow(b.x, b.y, b.tx, b.ty, k);
      b.x += dx;
      b.y += dy;
      b.sprite.x = b.x;
      b.sprite.y = b.y;
      b.sprite.move(Math.abs(dx) > 0.3 ? dx : 0, Math.abs(dy) > 0.3 ? dy : 0, dt);
      b.label.setPosition(b.x, b.y - u(92)).setDepth(b.y + 1);
    }
  }

  /** Where every farmer is, for the animals to step away from. */
  private scarers() {
    const out: { uid: string; x: number; y: number }[] = [{ uid: store.remote?.uid ?? '', x: this.farmer.x, y: this.farmer.y }];
    for (const [uid, b] of this.buddies) out.push({ uid, x: b.x, y: b.y });
    return out;
  }

  private async finishTogether() {
    this.phase = 'result';
    this.target = null;
    this.status.setText('');
    this.sendHerd();
    const chickens = this.beasts.filter((b) => b.kind === 'chicken').length;
    const sheep = this.beasts.length - chickens;
    const secs = (this.time.now - this.t0) / 1000;
    const quick = secs <= this.L.par;
    const reward = { egg: chickens + (quick ? 1 : 0), wool: sheep };
    const l = store.live ?? this.live!;
    const first = await store.liveClaimReward();
    if (first) {
      store.event(`and the family rounded up every animal together in ${Math.round(secs)} seconds (+${reward.egg} eggs, +${reward.wool} wool)`);
      store.liveEnd(this.credit, { reward });
    }
    if (!this.scene.isActive()) return;
    this.ui = togetherResult(this, l, 'Everyone is home!', this.credit, 'animals', reward, first);
  }

  /** An animal just went into the pen: a little heart. */
  private penned(b: Beast) {
    b.penned = true;
    b.wait = 0.5;
    b.kind === 'chicken' && ANIMAL_SOUNDS ? sfx.cluck() : sfx.pop();
    const t = text(this, b.x, b.y - u(40), '♥', 26, hex(C.berry), 700).setDepth(9000);
    this.tweens.add({ targets: t, y: t.y - u(30), alpha: 0, duration: 800, onComplete: () => t.destroy() });
  }

  private start() {
    unlockAudio();
    this.ui.forEach((o) => o.destroy());
    this.ui = [];
    this.phase = 'play';
    this.t0 = this.time.now;
  }

  private walkTo(pt: Phaser.Input.Pointer) {
    if (this.phase !== 'play') return;
    this.target = { x: pt.x, y: pt.y };
  }

  private inPen(x: number, y: number, pad = 0) {
    const p = this.pen;
    return x > p.x + pad && x < p.x + p.w - pad && y > p.y + pad && y < p.y + p.h - pad;
  }

  /**
   * One smooth step (this share of the way) toward a spot shared by another device. When the line to it
   * runs through the fence, the step goes around the pen, or in by the gate.
   */
  private follow(x: number, y: number, tx: number, ty: number, k: number) {
    const p = this.pen;
    const far = Math.hypot(tx - x, ty - y) * k;
    const box = { x0: p.x, y0: p.y, x1: p.x + p.w, y1: p.y + p.h };
    let to = { x: tx, y: ty };
    if (!this.inPen(x, y)) {
      if (this.inPen(tx, ty)) {
        // Does the line to it cross the bottom fence within the gate? If not, line up with the gate first
        const at = y > box.y1 ? x + ((tx - x) * (box.y1 - y)) / (ty - y) : -1;
        if (at <= p.g0 || at >= p.g1) to = { x: (p.g0 + p.g1) / 2, y: box.y1 + u(12) };
      }
      // There is no room to walk above the pen, so only its bottom corners are ways around
      const low = [{ x: p.x - u(12), y: box.y1 + u(12) }, { x: box.x1 + u(12), y: box.y1 + u(12) }];
      if (!this.inPen(to.x, to.y)) to = headFor([box], low, x, y, to);
    }
    const d = Math.hypot(to.x - x, to.y - y) || 1;
    const step = Math.min(d, far);
    return { dx: ((to.x - x) / d) * step, dy: ((to.y - y) / d) * step };
  }

  /** Move a point, sliding along fences. Only the gate lets you into the pen. */
  private moveBlocked(x: number, y: number, dx: number, dy: number, canEnter: boolean) {
    const f = this.field;
    const p = this.pen;
    const clampX = (v: number) => Phaser.Math.Clamp(v, f.x + u(14), f.x + f.w - u(14));
    const clampY = (v: number) => Phaser.Math.Clamp(v, f.y + u(14), f.y + f.h - u(6));
    let nx = clampX(x + dx);
    let ny = clampY(y + dy);
    const wasIn = this.inPen(x, y);
    // In the gateway: on into the pen or back out, never sideways through the fence beside the gate
    if (wasIn) nx = Phaser.Math.Clamp(nx, p.g0 + u(6), p.g1 - u(6));
    const willIn = this.inPen(nx, ny, -u(8));
    if (!wasIn && willIn) {
      const throughGate = canEnter && y >= p.y + p.h - u(2) && nx > p.g0 + u(6) && nx < p.g1 - u(6);
      if (!throughGate) {
        // Slide: try each direction on its own
        if (!this.inPen(clampX(x + dx), y, -u(8))) ny = y;
        else if (!this.inPen(x, clampY(y + dy), -u(8))) nx = x;
        else (nx = x), (ny = y);
      }
    }
    return { x: nx, y: ny };
  }

  update(time: number, dtMs: number) {
    const dt = Math.min(dtMs / 1000, 0.05);
    const L = this.L;
    const together = !!this.live && this.phase !== 'ready';
    let fdx = 0;
    let fdy = 0;
    const k = this.keys;
    let kx = k ? (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0) : 0;
    let ky = k ? (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0) : 0;
    if (this.phase !== 'play') {
      kx = ky = 0;
      if (this.stick.active) this.stick.release();
    }
    const kl = Math.hypot(kx, ky);
    // Keys first, then the joystick: both walk the way they point (a gentle push on the stick walks slower)
    const push = kl ? { x: kx / kl, y: ky / kl } : this.stick.dir();
    if (push) {
      this.target = null;
      fdx = push.x * u(210) * dt;
      fdy = push.y * u(210) * dt;
      const m = this.moveBlocked(this.farmer.x, this.farmer.y, fdx, fdy, false);
      this.farmer.x = m.x;
      this.farmer.y = m.y;
    } else if (this.phase === 'play' && this.target) {
      const dx = this.target.x - this.farmer.x;
      const dy = this.target.y - this.farmer.y;
      const d = Math.hypot(dx, dy);
      if (d > u(4)) {
        const step = Math.min(d, u(210) * dt);
        fdx = (dx / d) * step;
        fdy = (dy / d) * step;
        const m = this.moveBlocked(this.farmer.x, this.farmer.y, fdx, fdy, false);
        this.farmer.x = m.x;
        this.farmer.y = m.y;
      } else this.target = null;
    }
    this.farmer.move(fdx, fdy, dt);
    this.stick.draw();

    let sendNow = false;
    if (together) {
      this.updateBuddies(dt);
      this.sendT -= dtMs;
      if (this.sendT <= 0) {
        this.sendT = SEND_MS;
        sendNow = true;
        const uid = store.remote?.uid;
        const pos = JSON.stringify(this.toN(this.farmer.x, this.farmer.y));
        if (uid && pos !== this.lastSent && this.phase === 'play') {
          this.lastSent = pos;
          void store.liveSet(`pos/${uid}`, JSON.parse(pos));
        }
      }
    }
    const scarers = together ? this.scarers() : [{ uid: '', x: this.farmer.x, y: this.farmer.y }];

    for (const b of this.beasts) {
      if (together && !this.simulating) {
        // The host moves the animals; follow smoothly
        if (b.tx != null && b.ty != null) {
          const k = 1 - Math.exp(-dt * 10);
          const { dx, dy } = this.follow(b.x, b.y, b.tx, b.ty, k);
          b.vx = dx * 60;
          b.vy = dy * 60;
          b.x += dx;
          b.y += dy;
        }
        this.drawBeast(b, dt);
        continue;
      }
      const speed = (b.kind === 'chicken' ? u(150) : u(115)) * L.speed;
      // Step away from the nearest farmer
      let near = scarers[0];
      let nd = Infinity;
      for (const s of scarers) {
        const d = Math.hypot(b.x - s.x, b.y - (s.y - u(20)));
        if (d < nd) (nd = d), (near = s);
      }
      const fx = b.x - near.x;
      const fy = b.y - (near.y - u(20));
      const fd = nd;
      const scare = b.kind === 'chicken' ? u(120) : u(135);
      if (b.penned) {
        // Safe and happy: potter about inside the pen
        b.wait -= dt;
        if (b.wait <= 0) {
          b.wait = 0.8 + Math.random() * 2;
          const a = Math.random() * Math.PI * 2;
          b.vx = Math.cos(a) * u(20);
          b.vy = Math.sin(a) * u(20);
        }
        const p = this.pen;
        b.x = Phaser.Math.Clamp(b.x + b.vx * dt, p.x + u(20), p.x + p.w - u(20));
        b.y = Phaser.Math.Clamp(b.y + b.vy * dt, p.y + u(26), p.y + p.h - u(14));
      } else if (this.phase === 'play' && fd < scare) {
        // Step away from the farmer, with a little wobble
        const k = (1 - fd / scare) * 0.6 + 0.4;
        b.vx = (fx / (fd || 1)) * speed * k + (Math.random() - 0.5) * speed * L.jitter;
        b.vy = (fy / (fd || 1)) * speed * k + (Math.random() - 0.5) * speed * L.jitter;
        // A herding instinct: scared animals drift a little towards the pen gate
        const p = this.pen;
        const gx = (p.g0 + p.g1) / 2 - b.x;
        const gy = p.y + p.h + u(10) - b.y;
        const gd = Math.hypot(gx, gy) || 1;
        if (b.y > p.y + p.h - u(4)) {
          b.vx += (gx / gd) * speed * 0.3 * L.home;
          b.vy += (gy / gd) * speed * 0.3 * L.home;
        }
        b.wait = 0.4;
      } else {
        b.wait -= dt;
        if (b.wait <= 0) {
          b.wait = 0.6 + Math.random() * 1.8;
          const still = Math.random() < 0.45;
          const a = Math.random() * Math.PI * 2;
          b.vx = still ? 0 : Math.cos(a) * speed * 0.25;
          b.vy = still ? 0 : Math.sin(a) * speed * 0.25;
        }
        b.vx *= 0.98;
        b.vy *= 0.98;
      }
      if (!b.penned) {
        // Near the gate the animals remember where home is and wander towards it
        const p = this.pen;
        const gx = (p.g0 + p.g1) / 2;
        const gy = p.y + p.h;
        let hx = 0;
        let hy = 0;
        const gd = Math.hypot(gx - b.x, gy + u(10) - b.y);
        if (b.y > gy - u(4) && gd < p.w * 0.9) {
          const inLine = b.x > p.g0 + u(8) && b.x < p.g1 - u(8);
          const pull = u(45) * L.home * (1 - gd / (p.w * 0.9) + 0.3);
          hx = inLine ? 0 : ((gx - b.x) / gd) * pull;
          hy = inLine ? -pull * 1.2 : ((gy + u(10) - b.y) / gd) * pull;
        }
        const m = this.moveBlocked(b.x, b.y, (b.vx + hx) * dt, (b.vy + hy) * dt, true);
        b.x = m.x;
        b.y = m.y;
        if (this.inPen(b.x, b.y, u(10))) {
          this.penned(b);
          if (together && near.uid) {
            // Whoever was nearest gets the thanks for this one
            this.credit[near.uid] = (this.credit[near.uid] ?? 0) + 1;
            void store.liveSet(`scores/${near.uid}`, this.credit[near.uid]);
          }
        }
      }
      this.drawBeast(b, dt);
    }
    if (together && this.simulating && sendNow && this.phase === 'play') this.sendHerd();

    if (this.phase === 'play') {
      const n = this.beasts.filter((b) => b.penned).length;
      const secs = Math.floor((time - this.t0) / 1000);
      this.status.setText(`In the pen: ${n} of ${this.beasts.length}   ·   ${secs}s`);
      if (n === this.beasts.length) {
        if (!together) this.finish(false);
        else if (this.simulating) void this.finishTogether();
      }
    }
  }

  private drawBeast(b: Beast, dt: number) {
      const moving = Math.abs(b.vx) + Math.abs(b.vy) > u(5);
      b.frameT += dt * (moving ? 8 : 0);
      const frame = Math.floor(b.frameT) % 2;
      const s = this.showBeast(b.g, b.kind, frame);
      const flip = b.vx < -u(2) ? -1 : b.vx > u(2) ? 1 : Math.sign(b.g.scaleX) || 1;
      b.g.setArtScale(s * flip, s);
      b.g.setPosition(b.x, b.y).setDepth(b.y);
  }

  /** Show a chicken or sheep walk frame (baked once per frame), and return the scale it is shown at. */
  private showBeast(g: Baked, kind: Beast['kind'], frame: number) {
    const s = u(kind === 'chicken' ? 1.9 : 1.7);
    g.show(`${kind}:${frame}`, { x: -48, y: -72, w: 96, h: 96 }, resFor(s), (gr) => (kind === 'chicken' ? drawChicken(gr, frame) : drawSheep(gr, frame)));
    return s;
  }

  private finish(early: boolean) {
    if (this.phase !== 'play' || this.live) return leave(this); // leaving a game together: the family keeps playing
    this.phase = 'result';
    this.target = null;
    this.status.setText('');
    const chickens = this.beasts.filter((b) => b.penned && b.kind === 'chicken').length;
    const sheep = this.beasts.filter((b) => b.penned && b.kind === 'sheep').length;
    const secs = (this.time.now - this.t0) / 1000;
    const quick = !early && secs <= this.L.par;
    const reward = { egg: chickens + (quick ? 1 : 0), wool: sheep };
    if (chickens + sheep > 0) store.event(`rounded up ${chickens} chickens and ${sheep} sheep (+${reward.egg} eggs, +${reward.wool} wool)`);
    const line = quick ? `All in, in ${Math.round(secs)} seconds! A bonus egg for quick work.` : early ? `${chickens + sheep} animals made it into the pen.` : `All in, in ${Math.round(secs)} seconds!`;
    this.ui = rewardCard(this, early ? 'Round-up over' : 'Everyone is home!', reward, { line, again: () => this.scene.restart() });
  }
}

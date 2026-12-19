import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { text, u } from '../ui';
import { CRITTERS, SCARVES, CritterSprite } from '../art/characters';
import { drawChicken, drawSheep } from '../art/world';
import { loadLook } from '../save';
import { settings, Difficulty } from '../settings';
import { sfx, unlockAudio } from '../sfx';
import { topBar, introCard, rewardCard, leave, restartOnResize } from './mini';
import { store } from '../game/store';

const LEVELS: Record<Difficulty, { chickens: number; sheep: number; gate: number; speed: number; jitter: number; home: number; par: number }> = {
  easy: { chickens: 3, sheep: 1, gate: 0.5, speed: 0.8, jitter: 0.2, home: 1.6, par: 60 },
  normal: { chickens: 4, sheep: 2, gate: 0.38, speed: 1, jitter: 0.3, home: 1.2, par: 50 },
  tricky: { chickens: 5, sheep: 3, gate: 0.3, speed: 1.15, jitter: 0.6, home: 0.8, par: 45 },
};

interface Beast {
  kind: 'chicken' | 'sheep';
  g: Phaser.GameObjects.Graphics;
  x: number;
  y: number;
  vx: number;
  vy: number;
  wait: number;
  penned: boolean;
  frameT: number;
}

/**
 * Animal Round-up: the chickens and sheep got out. Tap or drag to walk your farmer;
 * animals step away from the farmer, so walk around behind them and guide them
 * through the gate. Each chicken in the pen lays an egg, each sheep gives wool.
 */
export class RoundupScene extends Phaser.Scene {
  private phase: 'ready' | 'play' | 'result' = 'ready';
  private beasts: Beast[] = [];
  private farmer!: CritterSprite;
  private target: { x: number; y: number } | null = null;
  private pen = { x: 0, y: 0, w: 0, h: 0, g0: 0, g1: 0 };
  private field = { x: 0, y: 0, w: 0, h: 0 };
  private t0 = 0;
  private status!: Phaser.GameObjects.Text;
  private ui: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Roundup');
  }

  private get L() {
    return LEVELS[settings.difficulty];
  }

  create() {
    this.phase = 'ready';
    this.beasts = [];
    this.target = null;
    const W = this.scale.width;
    const H = this.scale.height;
    const L = this.L;
    this.field = { x: u(14), y: u(110), w: W - u(28), h: H - u(124) };
    const f = this.field;
    const g = this.add.graphics();
    g.fillStyle(0xbfe3f0, 1);
    g.fillRect(0, 0, W, H);
    g.fillStyle(C.grassA, 1);
    g.fillRoundedRect(f.x, f.y, f.w, f.h, u(18));
    g.fillStyle(C.grassB, 1);
    for (let i = 0; i < 50; i++) g.fillCircle(f.x + ((i * 89) % f.w), f.y + ((i * 47) % f.h), u(9));
    g.fillStyle(C.flowerPink, 1);
    for (let i = 0; i < 12; i++) g.fillCircle(f.x + ((i * 131) % f.w), f.y + ((i * 71) % f.h), u(3));

    // The pen at the top, with a gate in the middle of its bottom fence
    const pw = Math.min(f.w * 0.6, u(360));
    const ph = Math.min(f.h * 0.3, u(170));
    this.pen = { x: W / 2 - pw / 2, y: f.y + u(16), w: pw, h: ph, g0: W / 2 - (pw * L.gate) / 2, g1: W / 2 + (pw * L.gate) / 2 };
    const p = this.pen;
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
    g.fillTriangle(W / 2 - u(14), p.y + p.h + u(26), W / 2 + u(14), p.y + p.h + u(26), W / 2, p.y + p.h + u(10));

    const look = loadLook();
    this.farmer = new CritterSprite(this, W / 2, f.y + f.h - u(20), CRITTERS[look.critter], SCARVES[look.scarf], u(80));
    for (let i = 0; i < L.chickens + L.sheep; i++) {
      const kind = i < L.chickens ? 'chicken' : 'sheep';
      const bx = f.x + u(30) + Math.random() * (f.w - u(60));
      const by = p.y + p.h + u(60) + Math.random() * Math.max(u(20), f.y + f.h - (p.y + p.h) - u(140));
      this.beasts.push({ kind, g: this.add.graphics(), x: bx, y: by, vx: 0, vy: 0, wait: Math.random(), penned: false, frameT: Math.random() * 3 });
    }

    this.status = text(this, W / 2, u(90), '', 17, hex(C.ink), 700).setDepth(20);
    topBar(this, () => this.finish(true), () => this.phase !== 'play');
    restartOnResize(this, () => this.phase !== 'play');
    this.input.on('pointerdown', (pt: Phaser.Input.Pointer) => this.walkTo(pt));
    this.input.on('pointermove', (pt: Phaser.Input.Pointer) => pt.isDown && this.walkTo(pt));
    this.input.keyboard?.on('keydown-ESC', () => this.finish(true));
    this.ui = introCard(this, 'Animal Round-up', ['The animals got out!', 'Tap to walk. Animals step away from you.', 'Walk behind them to steer them through the gate.'], () => this.start());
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

  /** Move a point, sliding along fences. Only the gate lets you into the pen. */
  private moveBlocked(x: number, y: number, dx: number, dy: number, canEnter: boolean) {
    const f = this.field;
    const p = this.pen;
    const clampX = (v: number) => Phaser.Math.Clamp(v, f.x + u(14), f.x + f.w - u(14));
    const clampY = (v: number) => Phaser.Math.Clamp(v, f.y + u(14), f.y + f.h - u(6));
    let nx = clampX(x + dx);
    let ny = clampY(y + dy);
    const wasIn = this.inPen(x, y);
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
    let fdx = 0;
    let fdy = 0;
    if (this.phase === 'play' && this.target) {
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

    for (const b of this.beasts) {
      const speed = (b.kind === 'chicken' ? u(150) : u(115)) * L.speed;
      const fx = b.x - this.farmer.x;
      const fy = b.y - (this.farmer.y - u(20));
      const fd = Math.hypot(fx, fy);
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
          b.penned = true;
          b.wait = 0.5;
          b.kind === 'chicken' ? sfx.cluck() : sfx.pop();
          const t = text(this, b.x, b.y - u(40), '♥', 26, hex(C.berry), 700).setDepth(30);
          this.tweens.add({ targets: t, y: t.y - u(30), alpha: 0, duration: 800, onComplete: () => t.destroy() });
        }
      }
      const moving = Math.abs(b.vx) + Math.abs(b.vy) > u(5);
      b.frameT += dt * (moving ? 8 : 0);
      const frame = Math.floor(b.frameT) % 2;
      if (b.kind === 'chicken') drawChicken(b.g, frame);
      else drawSheep(b.g, frame);
      const s = u(b.kind === 'chicken' ? 1.9 : 1.7);
      const flip = b.vx < -u(2) ? -1 : b.vx > u(2) ? 1 : Math.sign(b.g.scaleX) || 1;
      b.g.setPosition(b.x, b.y).setScale(s * flip, s).setDepth(b.y);
    }

    if (this.phase === 'play') {
      const n = this.beasts.filter((b) => b.penned).length;
      const secs = Math.floor((time - this.t0) / 1000);
      this.status.setText(`In the pen: ${n} of ${this.beasts.length}   ·   ${secs}s`);
      if (n === this.beasts.length) this.finish(false);
    }
  }

  private finish(early: boolean) {
    if (this.phase !== 'play') return leave(this);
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

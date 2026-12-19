import Phaser from 'phaser';
import { TILE, FONT, DPR } from '../config';
import { C, hex } from '../art/palette';
import { drawMob, drawHpBar } from '../art/monsters';
import { Ground, isSolid, MAP_W, MAP_H } from '../world/map';
import { CAMP } from '../world/woods';
import { MobKind, MobDef, SPAWNS, BOSS_HOME, spawnCount, tuned } from '../game/monsters';
import { settings } from '../settings';

const T = TILE;

type Mode = 'sleep' | 'wander' | 'chase' | 'home' | 'flee' | 'rest' | 'lunge';

export interface Mob {
  id: string;
  kind: MobKind;
  def: MobDef;
  /** Feet position, in world units. */
  x: number;
  y: number;
  hx: number;
  hy: number;
  hp: number;
  mode: Mode;
  modeT: number;
  vx: number;
  vy: number;
  wait: number;
  bumpCd: number;
  hurtT: number;
  walkT: number;
  frame: number;
  sig: string;
  g: Phaser.GameObjects.Graphics;
  bar: Phaser.GameObjects.Graphics;
}

export interface MobHooks {
  /** A monster bumped the farmer. */
  bump(m: Mob): void;
  /** A monster was beaten (its leaves have already poofed). */
  beaten(m: Mob): void;
  /** Every small monster is beaten: Christoffel wakes up. */
  bossWakes(): void;
  /** Christoffel is beaten: the woods are clear. */
  cleared(): void;
}

/**
 * How the woods were left, kept while the game is open, so beaten monsters stay beaten
 * when you pop home to the farm and back. (Sharing it with the family comes next.)
 */
interface Round {
  dead: Set<string>;
  hp: Map<string, number>;
  bossAwake: boolean;
}
let round: Round | null = null;

const inCamp = (x: number, y: number) => {
  const tx = Math.floor(x / T);
  const ty = Math.floor(y / T);
  return tx >= CAMP.x && ty >= CAMP.y && tx < CAMP.x + CAMP.w && ty < CAMP.y + CAMP.h;
};

/** The monsters on this device's woods map: their behaviour, drawing and health. */
export class WoodsMonsters {
  mobs: Mob[] = [];
  private minions = 0;
  private spawnT = 0;
  private zzzT = 0;
  private over = false;

  constructor(
    private scene: Phaser.Scene,
    private ground: Ground[][],
    private hooks: MobHooks,
  ) {
    round ??= { dead: new Set(), hp: new Map(), bossAwake: false };
    SPAWNS.slice(0, spawnCount(settings.difficulty)).forEach((s, i) => {
      const id = `m${i}`;
      if (!round!.dead.has(id)) this.add(id, s.kind, s.x * T, s.y * T);
    });
    if (round.bossAwake) this.add('boss', 'christoffel', BOSS_HOME.x * T, BOSS_HOME.y * T, 'wander');
    else this.add('boss', 'christoffel', BOSS_HOME.x * T, BOSS_HOME.y * T, 'sleep');
  }

  /** A fresh round: every monster back, Christoffel asleep again. */
  static resetRound() {
    round = null;
  }

  private add(id: string, kind: MobKind, x: number, y: number, mode: Mode = kind === 'knorstomp' ? 'rest' : 'wander') {
    const def = tuned(kind, settings.difficulty);
    const m: Mob = {
      id,
      kind,
      def,
      x,
      y,
      hx: x,
      hy: y,
      hp: round!.hp.get(id) ?? def.hp,
      mode,
      modeT: 0,
      vx: 0,
      vy: 0,
      wait: Math.random() * 2,
      bumpCd: 0,
      hurtT: 0,
      walkT: 0,
      frame: 0,
      sig: '',
      g: this.scene.add.graphics(),
      bar: this.scene.add.graphics().setVisible(false),
    };
    if (m.hp < def.hp) m.bar.setVisible(true);
    this.mobs.push(m);
    this.draw(m, 0);
    return m;
  }

  /** The middle of a monster's body, where swings and arrows aim. */
  middle(m: Mob) {
    return { x: m.x, y: m.y - m.def.size * T * 0.45 };
  }

  /** The awake monster nearest to a spot, within a distance (world units). */
  nearest(x: number, y: number, range: number): Mob | null {
    let best: Mob | null = null;
    let bestD = range;
    for (const m of this.mobs) {
      if (m.mode === 'sleep') continue;
      const c = this.middle(m);
      // Big monsters can be hit from a little further away
      const d = Math.hypot(c.x - x, c.y - y) - m.def.size * T * 0.3;
      if (d <= bestD) {
        best = m;
        bestD = d;
      }
    }
    return best;
  }

  alive(m: Mob) {
    return this.mobs.includes(m);
  }

  /** A hit lands. Returns true if that beat the monster. */
  hit(m: Mob, dmg: number, fromX: number, fromY: number) {
    if (!this.alive(m) || this.over) return false;
    m.hp -= dmg;
    m.hurtT = 0.15;
    round!.hp.set(m.id, m.hp);
    m.bar.setVisible(true);
    if (m.kind !== 'christoffel') {
      const a = Math.atan2(m.y - fromY, m.x - fromX);
      this.tryMove(m, Math.cos(a) * T * 0.35, Math.sin(a) * T * 0.35);
    }
    if (m.mode === 'wander' || m.mode === 'rest' || m.mode === 'home') m.mode = 'chase';
    if (m.hp > 0) return false;
    this.poof(m);
    return true;
  }

  private poof(m: Mob) {
    this.mobs = this.mobs.filter((q) => q !== m);
    round!.dead.add(m.id);
    const c = this.middle(m);
    const cols = [C.leafLight, C.leaf, C.bush, C.wood, C.gold];
    const n = m.kind === 'christoffel' ? 30 : 12;
    for (let i = 0; i < n; i++) {
      const g = this.scene.add.graphics().setDepth(29000);
      g.fillStyle(cols[i % cols.length], 1);
      g.fillEllipse(0, 0, 9, 5);
      g.setPosition(c.x, c.y).setRotation(Math.random() * 3);
      const a = Math.random() * Math.PI * 2;
      const r = (m.kind === 'christoffel' ? 70 : 32) * (0.5 + Math.random());
      this.scene.tweens.add({
        targets: g,
        x: c.x + Math.cos(a) * r,
        y: c.y + Math.sin(a) * r * 0.7 + 14,
        rotation: g.rotation + 4,
        alpha: 0,
        duration: 600 + Math.random() * 400,
        onComplete: () => g.destroy(),
      });
    }
    m.g.destroy();
    m.bar.destroy();
    if (m.id.startsWith('x')) this.minions--;
    this.hooks.beaten(m);
    if (m.kind === 'christoffel') {
      this.over = true;
      for (const q of [...this.mobs]) this.poof(q);
      this.hooks.cleared();
      return;
    }
    // Every small monster beaten (helpers don't count): wake Christoffel
    const boss = this.mobs.find((q) => q.kind === 'christoffel');
    if (boss && boss.mode === 'sleep' && !this.mobs.some((q) => q.kind !== 'christoffel' && !q.id.startsWith('x'))) {
      round!.bossAwake = true;
      this.scene.time.delayedCall(900, () => {
        if (!this.alive(boss)) return;
        boss.mode = 'wander';
        this.notice(boss);
        this.hooks.bossWakes();
      });
    }
  }

  private notice(m: Mob) {
    const c = this.middle(m);
    const t = this.scene.add
      .text(c.x, c.y - m.def.size * T * 0.6, '!', { fontFamily: FONT, fontSize: m.kind === 'christoffel' ? '28px' : '18px', fontStyle: '700', color: '#ffe066', stroke: hex(0x3a2a1a), strokeThickness: 4, resolution: DPR * 2.5 })
      .setOrigin(0.5, 1)
      .setDepth(30000);
    this.scene.tweens.add({ targets: t, y: t.y - 10, alpha: { from: 1, to: 0 }, delay: 350, duration: 400, onComplete: () => t.destroy() });
  }

  /** Can a monster stand here? Not in walls, and never in the safe camp. */
  private free(x: number, y: number) {
    if (x < T || y < T || x > (MAP_W - 1) * T || y > (MAP_H - 1) * T) return false;
    if (inCamp(x, y)) return false;
    return !isSolid(this.ground, Math.floor(x / T), Math.floor((y - 4) / T));
  }

  private tryMove(m: Mob, dx: number, dy: number) {
    let moved = false;
    if (this.free(m.x + dx, m.y)) {
      m.x += dx;
      moved = true;
    }
    if (this.free(m.x, m.y + dy)) {
      m.y += dy;
      moved = true;
    }
    return moved;
  }

  private walk(m: Mob, tx: number, ty: number, speed: number, dt: number) {
    const dx = tx - m.x;
    const dy = ty - m.y;
    const d = Math.hypot(dx, dy);
    if (d < 2) return d;
    const step = Math.min(d, speed * T * dt);
    m.vx = dx / d;
    m.vy = dy / d;
    this.tryMove(m, m.vx * step, m.vy * step);
    m.walkT += dt * 6;
    return d;
  }

  /**
   * Move every monster. `player` is the farmer's feet; `safe` is true when monsters
   * should leave them alone (in the camp, or fainted).
   */
  update(dt: number, player: { x: number; y: number }, safe: boolean) {
    if (this.over) return;
    const pSafe = safe || inCamp(player.x, player.y);
    for (const m of [...this.mobs]) {
      m.bumpCd = Math.max(0, m.bumpCd - dt);
      m.hurtT = Math.max(0, m.hurtT - dt);
      m.modeT -= dt;
      const def = m.def;
      const d = Math.hypot(player.x - m.x, player.y - m.y);
      const fromHome = Math.hypot(m.x - m.hx, m.y - m.hy);
      let moving = false;

      if (m.mode === 'sleep') {
        this.draw(m, dt);
        continue;
      }
      const sees = !pSafe && d < def.notice * T;
      const tooFar = pSafe || d > (def.notice + 2) * T || fromHome > def.leash * T;

      switch (m.kind) {
        case 'knorstomp':
          // Sits still like a stump, lunges when you come close, then rests
          if (m.mode === 'lunge') {
            this.tryMove(m, m.vx * def.speed * T * dt, m.vy * def.speed * T * dt);
            moving = true;
            if (m.modeT <= 0) {
              m.mode = 'rest';
              m.modeT = 1.4;
            }
          } else if (m.mode === 'rest' || m.mode === 'chase' || m.mode === 'wander') {
            if (m.modeT <= 0 && sees) {
              this.notice(m);
              m.mode = 'lunge';
              m.modeT = 0.45;
              m.vx = (player.x - m.x) / (d || 1);
              m.vy = (player.y - m.y) / (d || 1);
            } else if (m.modeT <= 0 && fromHome > T * 0.3) m.mode = 'home';
            else m.mode = 'rest';
          } else if (m.mode === 'home') {
            moving = this.walk(m, m.hx, m.hy, def.speed * 0.25, dt) > 2;
            if (!moving) m.mode = 'rest';
            else if (sees && m.modeT <= 0) m.mode = 'rest';
          }
          break;

        case 'distelspringer':
          if (m.mode === 'flee') {
            this.tryMove(m, m.vx * def.speed * T * 0.8 * dt, m.vy * def.speed * T * 0.8 * dt);
            moving = true;
            if (m.modeT <= 0) m.mode = 'home';
            break;
          }
        // falls through: otherwise it chases like the others, but in quick bursts
        default:
          if (m.mode === 'wander') {
            if (sees) {
              this.notice(m);
              m.mode = 'chase';
              m.modeT = 0;
            } else {
              m.wait -= dt;
              if (m.wait <= 0) {
                m.wait = 1 + Math.random() * 2;
                const still = Math.random() < 0.4 || fromHome > T * 2.5;
                const a = fromHome > T * 2.5 ? Math.atan2(m.hy - m.y, m.hx - m.x) : Math.random() * Math.PI * 2;
                m.vx = still && fromHome <= T * 2.5 ? 0 : Math.cos(a);
                m.vy = still && fromHome <= T * 2.5 ? 0 : Math.sin(a);
              }
              if (m.vx || m.vy) {
                this.tryMove(m, m.vx * def.speed * 0.35 * T * dt, m.vy * def.speed * 0.35 * T * dt);
                m.walkT += dt * 4;
                moving = true;
              }
            }
          } else if (m.mode === 'chase') {
            if (tooFar) m.mode = 'home';
            else if (m.kind === 'distelspringer') {
              // Hop, pause, hop
              if (m.modeT <= -0.4) m.modeT = 0.5;
              if (m.modeT > 0) moving = this.walk(m, player.x, player.y, def.speed, dt) > 2;
            } else moving = this.walk(m, player.x, player.y, def.speed, dt) > 2;
            if (m.kind === 'christoffel') this.callHelpers(m, dt);
          } else if (m.mode === 'home') {
            moving = this.walk(m, m.hx, m.hy, def.speed * 0.7, dt) > 2;
            if (!moving) m.mode = 'wander';
            else if (sees && fromHome < def.leash * T * 0.7) m.mode = 'chase';
          }
      }

      // Bump the farmer
      if (!pSafe && m.bumpCd <= 0 && d < (def.size * 0.5 + 0.28) * T) {
        m.bumpCd = 1.1;
        this.hooks.bump(m);
        const a = Math.atan2(m.y - player.y, m.x - player.x);
        if (m.kind !== 'christoffel') this.tryMove(m, Math.cos(a) * T * 0.4, Math.sin(a) * T * 0.4);
        if (m.kind === 'distelspringer') {
          m.mode = 'flee';
          m.modeT = 1.5;
          m.vx = Math.cos(a);
          m.vy = Math.sin(a);
        }
        if (m.kind === 'knorstomp') {
          m.mode = 'rest';
          m.modeT = 1.4;
        }
      }
      if (!moving) m.walkT = 0;
      this.draw(m, dt);
    }
  }

  /** Christoffel calls little Doringbols to help, now and then. */
  private callHelpers(boss: Mob, dt: number) {
    this.spawnT -= dt;
    if (this.spawnT > 0 || this.minions >= 3) return;
    this.spawnT = 9;
    const a = Math.random() * Math.PI * 2;
    const x = boss.x + Math.cos(a) * T * 1.4;
    const y = boss.y + Math.sin(a) * T * 1.0;
    if (!this.free(x, y)) return;
    this.minions++;
    const m = this.add(`x${Date.now() % 100000}${this.minions}`, 'doringbol', x, y, 'chase');
    m.hx = boss.hx;
    m.hy = boss.hy;
    m.g.setScale(0.2);
    this.scene.tweens.add({ targets: m.g, scale: 1, duration: 300, ease: 'Back.Out' });
  }

  private draw(m: Mob, dt: number) {
    const frame = m.mode === 'sleep' ? 0 : Math.floor(m.walkT) % 2;
    const sig = `${frame}|${m.mode === 'sleep'}`;
    if (sig !== m.sig) {
      m.sig = sig;
      drawMob(m.g, m.kind, frame, m.mode === 'sleep');
    }
    if (Math.abs(m.vx) > 0.1 && m.mode !== 'sleep') m.g.scaleX = Math.sign(m.vx) * Math.abs(m.g.scaleX || 1);
    m.g.setPosition(m.x, m.y).setDepth(m.y).setAlpha(m.hurtT > 0 ? 0.45 : 1);
    if (m.bar.visible) {
      drawHpBar(m.bar, Math.max(0, m.hp / m.def.hp), m.kind === 'christoffel' ? 70 : 30);
      m.bar.setPosition(m.x, m.y - m.def.size * T - 10).setDepth(m.y + 1);
    }
    if (m.mode === 'sleep') {
      this.zzzT -= dt;
      if (this.zzzT <= 0) {
        this.zzzT = 1.2;
        const z = this.scene.add
          .text(m.x + 18, m.y - m.def.size * T, 'z', { fontFamily: FONT, fontSize: '16px', fontStyle: '700', color: hex(C.cream), stroke: hex(0x3a2a1a), strokeThickness: 3, resolution: DPR * 2.5 })
          .setDepth(30000);
        this.scene.tweens.add({ targets: z, x: z.x + 14, y: z.y - 26, alpha: 0, duration: 1600, onComplete: () => z.destroy() });
      }
    }
  }

  destroy() {
    for (const m of this.mobs) {
      m.g.destroy();
      m.bar.destroy();
    }
    this.mobs = [];
  }
}

import Phaser from 'phaser';
import { TILE, FONT, DPR } from '../config';
import { C, hex } from '../art/palette';
import { drawMob, drawHpBar } from '../art/monsters';
import { Baked, resFor } from '../art/bake';
import { Ground, isSolid, MAP_W, MAP_H } from '../world/map';
import { CAMP, seedOf } from '../world/woods';
import { MobKind, MobDef, Spawn, BOSS_HOME, rollSpawns, tuned } from '../game/monsters';
import { settings, Difficulty } from '../settings';
import { sfx } from '../sfx';
import type { WildsNet } from '../net/wilds';

const T = TILE;

type Mode = 'sleep' | 'wander' | 'chase' | 'home' | 'flee' | 'rest' | 'lunge';
/** Modes as numbers, for sharing positions in the database. */
const MODES: Mode[] = ['sleep', 'wander', 'chase', 'home', 'flee', 'rest', 'lunge'];

export interface Mob {
  id: string;
  kind: MobKind;
  def: MobDef;
  /** Feet position, in world units. */
  x: number;
  y: number;
  hx: number;
  hy: number;
  /** Where the host last put it (only used on devices that are not moving the monsters). */
  tx: number;
  ty: number;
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
  /** The monster: a container (so it can be scaled and flipped freely) holding its baked picture. */
  g: Phaser.GameObjects.Container;
  art: Baked;
  bar: Phaser.GameObjects.Graphics;
  /** The health shown on the bar, so it is only redrawn when it changes. */
  barHp: number;
}

/** A farmer in the woods the monsters can go after: feet position, and whether to leave them alone. */
export interface Farmer {
  x: number;
  y: number;
  safe: boolean;
}

export interface MobHooks {
  /** A round starts (or is joined): grow this forest into the shared ground, before the monsters come out. */
  forest(seed: number): void;
  /** A monster bumped this device's farmer. */
  bump(m: Mob): void;
  /** This farmer's hit beat a monster: put its loot in the storehouse. */
  beaten(m: Mob): void;
  /** Every small monster is beaten: Christoffel wakes up. */
  bossWakes(): void;
  /** Christoffel is beaten: the woods are clear. */
  cleared(): void;
}

/**
 * How the woods were left when playing on this device alone (or when the database
 * doesn't allow the shared woods yet): kept while the game is open.
 */
const local = { round: 0, hp: {} as Record<string, number>, salt: Math.random() };

/** The last shared round this device saw, so the right forest is usually drawn before the database answers. */
const seen = { code: '', round: 0 };

/** The forest to start with on entering: this family's latest known round, or this device's own. */
export function forestSeed(code: string | null) {
  if (!code) return seedOf(`${local.salt}:${local.round}`);
  return seedOf(`${code}:${seen.code === code ? seen.round : 0}`);
}

const inCamp = (x: number, y: number) => {
  const tx = Math.floor(x / T);
  const ty = Math.floor(y / T);
  return tx >= CAMP.x && ty >= CAMP.y && tx < CAMP.x + CAMP.w && ty < CAMP.y + CAMP.h;
};

/**
 * The monsters of the Forest. On a family farm they are shared: one device (the host)
 * moves them and shares their positions, every device shares its hits, and health
 * lives in the database. Alone, this device does everything itself.
 */
export class WoodsMonsters {
  mobs: Mob[] = [];
  private spawnT = 0;
  private zzzT = 0;
  private posT = 0;
  private over = false;
  private builtRound = -1;
  private seed = 0;
  private spawns: Spawn[] = [];
  private builtShared = false;
  private clearedSeen = false;

  constructor(
    private scene: Phaser.Scene,
    private ground: Ground[][],
    private hooks: MobHooks,
    private net: WildsNet | null,
  ) {
    if (net) net.onChange = () => this.sync();
    // On a family farm, wait for the shared woods before showing any monster
    if (!net || net.ready || net.denied) this.build();
  }

  /** Shared with the family right now? */
  get shared() {
    return !!this.net && !this.net.denied;
  }

  /** Is Christoffel up and about? */
  get bossAwake() {
    return this.mobs.some((m) => m.kind === 'christoffel' && m.mode !== 'sleep');
  }

  /** Does this device move the monsters? */
  get isHost() {
    return !this.shared || this.net!.isHost;
  }

  private get hp() {
    return this.shared ? this.net!.state.hp : local.hp;
  }

  private get round() {
    return this.shared ? this.net!.state.round : local.round;
  }

  /** Everyone shares one set of monsters, so the shared woods use Normal; alone, your own level. */
  private get diff(): Difficulty {
    return this.shared ? 'normal' : settings.difficulty;
  }

  /** Is this round's forest known? (On a family farm, once the database has answered.) */
  get ready() {
    return this.builtRound >= 0;
  }

  private smallAllBeaten() {
    return this.spawns.every((s) => (this.hp[s.id] ?? 1) <= 0);
  }

  /** Put out every monster that is still standing this round. */
  private build() {
    this.clear();
    this.over = false;
    this.builtRound = this.round;
    this.builtShared = this.shared;
    this.clearedSeen = false;
    if (this.shared) Object.assign(seen, { code: this.net!.code, round: this.round });
    this.seed = forestSeed(this.shared ? this.net!.code : null);
    this.hooks.forest(this.seed);
    this.spawns = rollSpawns(this.seed, this.ground, this.diff);
    const pos = this.shared ? this.net!.state.pos : {};
    for (const s of this.spawns) {
      if ((this.hp[s.id] ?? 1) <= 0) continue;
      const m = this.add(s.id, s.kind, s.x * T, s.y * T);
      this.placeFrom(m, pos[s.id]);
    }
    if ((this.hp.boss ?? 1) > 0) {
      const b = this.add('boss', 'christoffel', BOSS_HOME.x * T, BOSS_HOME.y * T, this.smallAllBeaten() ? 'wander' : 'sleep');
      this.placeFrom(b, pos.boss);
    }
    // Christoffel's helpers that are out right now
    for (const [id, p] of Object.entries(pos)) {
      if (id.startsWith('x') && (this.hp[id] ?? 1) > 0) this.placeFrom(this.addHelper(id, p[0] / 100 * T, p[1] / 100 * T), p);
    }
    if (this.shared) this.sync();
  }

  private placeFrom(m: Mob, p?: number[]) {
    if (!p) return;
    m.x = m.tx = (p[0] / 100) * T;
    m.y = m.ty = (p[1] / 100) * T;
    const mode = MODES[p[2]];
    if (mode && !(m.kind === 'christoffel' && m.mode === 'sleep' && mode !== 'sleep')) m.mode = mode;
  }

  private add(id: string, kind: MobKind, x: number, y: number, mode: Mode = kind === 'knorstomp' ? 'rest' : 'wander') {
    const def = tuned(kind, this.diff);
    const m: Mob = {
      id,
      kind,
      def,
      x,
      y,
      hx: x,
      hy: y,
      tx: x,
      ty: y,
      hp: this.hp[id] ?? def.hp,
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
      g: this.scene.add.container(x, y),
      art: new Baked(this.scene),
      bar: this.scene.add.graphics().setVisible(false),
      barHp: -1,
    };
    m.g.add(m.art);
    if (m.hp < def.hp) m.bar.setVisible(true);
    this.mobs.push(m);
    this.draw(m, 0);
    return m;
  }

  private addHelper(id: string, x: number, y: number) {
    const m = this.add(id, 'doringbol', x, y, 'chase');
    m.hx = BOSS_HOME.x * T;
    m.hy = BOSS_HOME.y * T;
    m.g.setScale(0.2);
    this.scene.tweens.add({ targets: m.g, scale: 1, duration: 300, ease: 'Back.Out' });
    return m;
  }

  /** The shared woods changed: health, positions, a new round, or Christoffel beaten. */
  private sync() {
    const net = this.net!;
    if (!net.ready && !net.denied) return;
    // First news, a new round, or the database turned us down: start over
    if (this.builtRound < 0 || net.state.round !== this.builtRound || this.shared !== this.builtShared) {
      if (!this.over) this.build();
      return;
    }
    if (!this.shared) return;
    const st = net.state;
    for (const m of [...this.mobs]) {
      const hp = st.hp[m.id];
      if (typeof hp === 'number' && hp !== m.hp) {
        if (hp < m.hp) {
          m.hurtT = 0.15;
          if (this.isHost && (m.mode === 'wander' || m.mode === 'rest' || m.mode === 'home')) m.mode = 'chase';
        }
        m.hp = hp;
        m.bar.setVisible(true);
      }
      // Beaten (by anyone): gone on every screen
      if (typeof hp === 'number' && hp <= 0) this.poof(m);
    }
    if (!this.isHost) {
      for (const m of [...this.mobs]) {
        const p = st.pos[m.id];
        if (p) {
          m.tx = (p[0] / 100) * T;
          m.ty = (p[1] / 100) * T;
          const mode = MODES[p[2]];
          if (mode && !(m.kind === 'christoffel' && m.mode === 'sleep')) m.mode = mode;
        } else if (m.id.startsWith('x')) {
          this.poof(m);
        }
      }
      for (const [id, p] of Object.entries(st.pos)) {
        if (id.startsWith('x') && (st.hp[id] ?? 1) > 0 && !this.mobs.some((q) => q.id === id)) this.addHelper(id, (p[0] / 100) * T, (p[1] / 100) * T);
      }
    }
    this.checkBoss();
    if (st.clearedAt && !this.clearedSeen) {
      this.clearedSeen = true;
      if (net.now() - st.clearedAt < 15000) {
        this.over = true;
        for (const q of [...this.mobs]) this.poof(q);
        this.hooks.cleared();
      } else {
        // Left over from a round nobody reset (everyone went home): start a fresh one
        net.reset(st.round);
      }
    }
  }

  /** Every small monster beaten: wake Christoffel (on every device in the woods). */
  private checkBoss() {
    const boss = this.mobs.find((q) => q.kind === 'christoffel');
    if (!boss || boss.mode !== 'sleep' || !this.smallAllBeaten()) return;
    boss.mode = 'wander';
    this.scene.time.delayedCall(600, () => {
      if (!this.alive(boss)) return;
      this.notice(boss);
      this.hooks.bossWakes();
    });
  }

  /** A fresh round: every monster back, Christoffel asleep again. */
  resetRound() {
    // The round that was just played, so two phones finishing together start only one new forest
    if (this.shared) this.net!.reset(this.builtRound);
    else {
      local.round++;
      local.hp = {};
    }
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
      if (m.mode === 'sleep' || m.hp <= 0) continue;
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

  /** This farmer's hit lands on a monster. */
  hit(m: Mob, dmg: number, fromX: number, fromY: number) {
    if (!this.alive(m) || this.over) return;
    m.hurtT = 0.15;
    m.bar.setVisible(true);
    if (m.kind !== 'christoffel' && this.isHost) {
      const a = Math.atan2(m.y - fromY, m.x - fromX);
      this.tryMove(m, Math.cos(a) * T * 0.35, Math.sin(a) * T * 0.35);
    }
    if (this.isHost && (m.mode === 'wander' || m.mode === 'rest' || m.mode === 'home')) m.mode = 'chase';

    if (this.shared) {
      // Show it straight away; the database says who beat it
      m.hp -= dmg;
      void this.net!.damage(m.id, dmg, m.def.hp).then((r) => {
        if (!r) {
          // Someone else beat it first
          if (this.alive(m) && (this.hp[m.id] ?? 1) <= 0) this.poof(m);
          return;
        }
        if (r.beat) {
          this.hooks.beaten(m);
          if (m.kind === 'christoffel') this.net!.clear();
        }
        if (this.alive(m)) {
          m.hp = r.hp;
          if (r.hp <= 0) this.poof(m);
        }
        this.checkBoss();
      });
      return;
    }

    m.hp -= dmg;
    local.hp[m.id] = m.hp;
    if (m.hp > 0) return;
    this.poof(m);
    this.hooks.beaten(m);
    if (m.kind === 'christoffel') {
      this.over = true;
      for (const q of [...this.mobs]) this.poof(q);
      this.hooks.cleared();
      return;
    }
    this.checkBoss();
  }

  /** Leaves fly and the monster is gone. */
  private poof(m: Mob) {
    if (!this.alive(m)) return;
    this.mobs = this.mobs.filter((q) => q !== m);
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
    sfx.poof();
  }

  private notice(m: Mob) {
    sfx.grr();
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
   * Move the monsters. `me` is this device's farmer; `others` are the family members in
   * the woods, so the host's monsters chase whoever is nearest.
   */
  update(dt: number, me: Farmer, others: Farmer[]) {
    if (this.over) return;
    const farmers = [me, ...others];
    const host = this.isHost;
    const meSafe = me.safe || inCamp(me.x, me.y);
    for (const m of [...this.mobs]) {
      m.bumpCd = Math.max(0, m.bumpCd - dt);
      m.hurtT = Math.max(0, m.hurtT - dt);
      if (host) this.think(m, dt, farmers, others);
      else this.follow(m, dt);
      // Bumping this device's farmer is worked out here, from what this screen shows
      const d = Math.hypot(me.x - m.x, me.y - m.y);
      if (!meSafe && m.mode !== 'sleep' && m.bumpCd <= 0 && d < (m.def.size * 0.5 + 0.28) * T) {
        m.bumpCd = 1.1;
        this.hooks.bump(m);
        if (host) this.bounce(m, me);
      }
      this.draw(m, dt);
    }
    if (host && this.shared) {
      this.posT -= dt;
      if (this.posT <= 0) {
        this.posT = 0.2;
        const pos: Record<string, number[]> = {};
        for (const m of this.mobs) pos[m.id] = [Math.round((m.x / T) * 100), Math.round((m.y / T) * 100), MODES.indexOf(m.mode)];
        this.net!.sendPos(pos);
      }
    }
  }

  /** Not the host: glide towards where the host says the monster is. */
  private follow(m: Mob, dt: number) {
    const dx = m.tx - m.x;
    const dy = m.ty - m.y;
    const d = Math.hypot(dx, dy);
    if (d > T * 4) {
      m.x = m.tx;
      m.y = m.ty;
      m.walkT = 0;
    } else if (d > 1.5) {
      const step = Math.min(d, Math.max(m.def.speed * 1.4, 2) * T * dt);
      m.x += (dx / d) * step;
      m.y += (dy / d) * step;
      m.vx = dx / d;
      m.walkT += dt * 6;
    } else m.walkT = 0;
  }

  /** A monster bumped a farmer: it backs off (and the quick ones run away for a moment). */
  private bounce(m: Mob, f: Farmer) {
    const a = Math.atan2(m.y - f.y, m.x - f.x);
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

  /** The host decides what a monster does: wander, notice the nearest farmer, chase, give up. */
  private think(m: Mob, dt: number, farmers: Farmer[], others: Farmer[]) {
    m.modeT -= dt;
    const def = m.def;
    if (m.mode === 'sleep') return;
    // The nearest farmer it may go after
    let target: Farmer | null = null;
    let d = Infinity;
    for (const f of farmers) {
      if (f.safe || inCamp(f.x, f.y)) continue;
      const fd = Math.hypot(f.x - m.x, f.y - m.y);
      if (fd < d) {
        d = fd;
        target = f;
      }
    }
    const fromHome = Math.hypot(m.x - m.hx, m.y - m.hy);
    const sees = !!target && d < def.notice * T;
    const tooFar = !target || d > (def.notice + 2) * T || fromHome > def.leash * T;
    let moving = false;

    // Other farmers bump into monsters too (their own devices take their hearts): the monster reacts
    for (const f of others) {
      if (f.safe || m.bumpCd > 0) continue;
      if (Math.hypot(f.x - m.x, f.y - m.y) < (def.size * 0.5 + 0.28) * T) {
        m.bumpCd = 1.1;
        this.bounce(m, f);
      }
    }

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
        } else if (m.mode === 'home') {
          moving = this.walk(m, m.hx, m.hy, def.speed * 0.25, dt) > 2;
          if (!moving) m.mode = 'rest';
        } else if (m.modeT <= 0 && sees && target) {
          this.notice(m);
          m.mode = 'lunge';
          m.modeT = 0.45;
          m.vx = (target.x - m.x) / (d || 1);
          m.vy = (target.y - m.y) / (d || 1);
        } else if (m.modeT <= 0 && fromHome > T * 0.3) m.mode = 'home';
        else m.mode = 'rest';
        break;

      case 'distelspringer':
        if (m.mode === 'flee') {
          this.tryMove(m, m.vx * def.speed * T * 0.8 * dt, m.vy * def.speed * T * 0.8 * dt);
          moving = true;
          if (m.modeT <= 0) m.mode = 'home';
          break;
        }
        moving = this.chaser(m, dt, target, d, sees, tooFar, fromHome);
        break;

      default:
        moving = this.chaser(m, dt, target, d, sees, tooFar, fromHome);
    }
    if (!moving) m.walkT = 0;
  }

  /** Wander near home, chase a farmer it notices, and go home when it gives up. */
  private chaser(m: Mob, dt: number, target: Farmer | null, d: number, sees: boolean, tooFar: boolean, fromHome: number) {
    const def = m.def;
    let moving = false;
    if (m.mode === 'wander' || m.mode === 'rest') {
      if (sees) {
        this.notice(m);
        m.mode = 'chase';
        m.modeT = 0;
        return false;
      }
      m.mode = 'wander';
      m.wait -= dt;
      if (m.wait <= 0) {
        m.wait = 1 + Math.random() * 2;
        const far = fromHome > T * 2.5;
        const still = !far && Math.random() < 0.4;
        const a = far ? Math.atan2(m.hy - m.y, m.hx - m.x) : Math.random() * Math.PI * 2;
        m.vx = still ? 0 : Math.cos(a);
        m.vy = still ? 0 : Math.sin(a);
      }
      if (m.vx || m.vy) {
        this.tryMove(m, m.vx * def.speed * 0.35 * T * dt, m.vy * def.speed * 0.35 * T * dt);
        m.walkT += dt * 4;
        moving = true;
      }
    } else if (m.mode === 'chase' && target) {
      if (tooFar) m.mode = 'home';
      else if (m.kind === 'distelspringer') {
        // Hop, pause, hop
        if (m.modeT <= -0.4) m.modeT = 0.5;
        if (m.modeT > 0) moving = this.walk(m, target.x, target.y, def.speed, dt) > 2;
      } else moving = this.walk(m, target.x, target.y, def.speed, dt) > 2;
      if (m.kind === 'christoffel') this.callHelpers(m, dt);
    } else {
      m.mode = 'home';
      moving = this.walk(m, m.hx, m.hy, def.speed * 0.7, dt) > 2;
      if (!moving) m.mode = 'wander';
      else if (sees && fromHome < def.leash * T * 0.7) m.mode = 'chase';
    }
    void d;
    return moving;
  }

  /** Christoffel calls little Doringbols to help, now and then (the host does). */
  private callHelpers(boss: Mob, dt: number) {
    this.spawnT -= dt;
    const helpers = this.mobs.filter((q) => q.id.startsWith('x')).length;
    if (this.spawnT > 0 || helpers >= 3) return;
    this.spawnT = 9;
    const a = Math.random() * Math.PI * 2;
    const x = boss.x + Math.cos(a) * T * 1.4;
    const y = boss.y + Math.sin(a) * T * 1.0;
    if (!this.free(x, y)) return;
    this.addHelper(`x${this.round}_${Math.floor(Math.random() * 1e6)}`, x, y);
  }

  private draw(m: Mob, dt: number) {
    const frame = m.mode === 'sleep' ? 0 : Math.floor(m.walkT) % 2;
    const sig = `${frame}|${m.mode === 'sleep'}`;
    if (sig !== m.sig) {
      m.sig = sig;
      const asleep = m.mode === 'sleep';
      const res = resFor(this.scene.cameras.main.zoom);
      m.art.show(`mob:${m.kind}:${frame}:${asleep}`, { x: -T * 2, y: -T * 3, w: T * 4, h: T * 3.5 }, res, (g) => drawMob(g, m.kind, frame, asleep));
    }
    if (Math.abs(m.vx) > 0.1 && m.mode !== 'sleep') m.g.scaleX = Math.sign(m.vx) * Math.abs(m.g.scaleX || 1);
    m.g.setPosition(m.x, m.y).setDepth(m.y).setAlpha(m.hurtT > 0 ? 0.45 : 1);
    if (m.bar.visible) {
      if (m.barHp !== m.hp) {
        m.barHp = m.hp;
        drawHpBar(m.bar, Math.max(0, m.hp / m.def.hp), m.kind === 'christoffel' ? 70 : 30);
      }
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

  private clear() {
    for (const m of this.mobs) {
      m.g.destroy();
      m.bar.destroy();
    }
    this.mobs = [];
  }

  destroy() {
    this.clear();
    if (this.net) this.net.onChange = null;
  }
}

import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { text, u } from '../ui';
import { CRITTERS, SCARVES, CritterSprite } from '../art/characters';
import { drawChicken, drawPenEgg, drawSheep } from '../art/world';
import { Baked, freeze, resFor } from '../art/bake';
import { loadLook } from '../save';
import { settings, Difficulty } from '../settings';
import { sfx, unlockAudio, ANIMAL_SOUNDS } from '../sfx';
import { topBar, introCard, rewardCard, leave, restartOnResize, Together, togetherResult } from './mini';
import { store } from '../game/store';
import { itemName } from '../game/items';
import { HENS } from '../game/state';
import { LiveState, playerOrder } from '../net/live';
import { Joystick } from '../joystick';

/**
 * How much the animals get in the way. `sit`: hens already on an egg at the start. `shoo`: seconds beside a
 * sitting hen before she hops off. `rest`: seconds before a hen that hopped off sits again. `nosy`: how often
 * a sheep comes after a farmer.
 */
const LEVELS: Record<Difficulty, { sheep: number; speed: number; sit: number; shoo: number; rest: number; nosy: number }> = {
  easy: { sheep: 1, speed: 0.75, sit: 2, shoo: 0.4, rest: 8, nosy: 0.3 },
  normal: { sheep: 2, speed: 1, sit: 3, shoo: 0.8, rest: 5, nosy: 0.6 },
  tricky: { sheep: 3, speed: 1.3, sit: 4, shoo: 1.3, rest: 3, nosy: 0.8 },
};

/** How fast a farmer walks in the pen (CSS pixels a second), with arms full of eggs. */
const WALK = 175;
/** Distances in CSS pixels: picking up an egg, worrying a hen, and walking into a sheep. */
const PICK = 30;
const NEAR_HEN = 62;
const BUMP = 38;
/** A farmer who was just bumped is left alone for this long (seconds). */
const BUMP_REST = 2.5;

interface Beast {
  kind: 'chicken' | 'sheep';
  g: Baked;
  x: number;
  y: number;
  /** Where it is walking to, or null while it stands. */
  to: { x: number; y: number } | null;
  /** Seconds to stand before it picks something new to do. */
  wait: number;
  /** A hen: the egg she is on her way to or sitting on, or -1. */
  egg: number;
  sitting: boolean;
  /** A sitting hen: how long a farmer has been beside her. A hen walking about: seconds until she may sit again.
   *  A sheep: how long it keeps following a farmer. */
  timer: number;
  /** In a hurry (shooed off, or a sheep walking away after a bump). */
  hurry: boolean;
  frameT: number;
  flip: number;
  /** Together, on players who are not the host: where the host last saw it. */
  tx: number;
  ty: number;
}

/** In a nest, picked up, or dropped on the straw (the numbers are what the host shares). */
const NEST = 0;
const TAKEN = 1;
const DROPPED = 2;

interface PenEgg {
  g: Baked;
  x: number;
  y: number;
  /** Where it is rolling to after a bump (or, when following the host, where the host has it). */
  tx: number;
  ty: number;
  state: number;
}

/** Another farmer in the pen, in a game together. */
interface Buddy {
  sprite: CritterSprite;
  label: Phaser.GameObjects.Text;
  x: number;
  y: number;
  tx: number;
  ty: number;
}

/** Lower in the pen is in front, but always under the cards and buttons (depth 40 and up). */
const depthAt = (y: number) => 1 + y / 500;

/** How often positions are shared in a game together (ms). */
const SEND_MS = 150;

/**
 * Egg Hunt: the chickens have eaten their corn and laid eggs all over the pen. Walk over an egg to pick it up.
 * Hens sit down on eggs and only hop off when a farmer comes close; walking into a sheep makes you drop an
 * egg, which rolls away unbroken. The eggs go to the storehouse at the end, each only once per meal
 * (see gatherEggsOn). Eggs nobody found stay in the pen for the next hunt.
 *
 * Together, the host's device moves the animals and decides who picks up and drops what.
 */
export class EggsScene extends Phaser.Scene {
  private phase: 'ready' | 'play' | 'result' = 'ready';
  private beasts: Beast[] = [];
  private eggs: PenEgg[] = [];
  private farmer!: CritterSprite;
  private target: { x: number; y: number } | null = null;
  private stick!: Joystick;
  private keys?: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;
  private field = { x: 0, y: 0, w: 0, h: 0 };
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
  /** Together: this device moves the animals (the host does). Alone it always does. */
  private simulating = true;
  /** How many eggs each farmer carries (the key is '' when playing alone). */
  private carry: Record<string, number> = {};
  private bumpRest: Record<string, number> = {};
  /** The chickens' meal these eggs came from. */
  private meal = 0;

  constructor() {
    super('Eggs');
  }

  init(data?: { join?: boolean }) {
    this.joining = !!data?.join;
  }

  private get L() {
    return LEVELS[this.diff];
  }

  private get myKey() {
    return this.live ? (store.remote?.uid ?? '') : '';
  }

  create() {
    this.phase = 'ready';
    this.beasts = [];
    this.eggs = [];
    this.ui = [];
    this.target = null;
    this.live = null;
    this.simulating = true;
    this.carry = {};
    this.bumpRest = {};
    this.buddies = new Map();
    this.bg = null;
    this.lastSent = '';
    this.diff = settings.difficulty;
    this.meal = store.s.hens?.at ?? 0;
    const W = this.scale.width;
    const H = this.scale.height;
    const grass = this.add.graphics();
    grass.fillStyle(C.grassA, 1);
    grass.fillRect(0, 0, W, H);
    freeze(grass, { x: 0, y: 0, w: W, h: H });
    this.field = this.room();
    this.drawPen();

    const look = loadLook();
    const f = this.field;
    this.farmer = new CritterSprite(this, W / 2, f.y + f.h - u(20), CRITTERS[look.critter], SCARVES[look.scarf], u(80));
    this.spawnBeasts(true);
    this.spawnEggs(store.eggsLeft(), true);

    this.status = text(this, W / 2, u(90), '', 19, hex(C.ink), 700).setDepth(9000);
    topBar(this, () => this.finish(true), () => this.phase === 'ready' && !this.together?.active);
    restartOnResize(this, () => this.phase === 'ready' && !this.together?.active);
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
    this.keys = this.input.keyboard?.addKeys('up,down,left,right,w,a,s,d') as EggsScene['keys'];
    this.input.keyboard?.on('keydown-ESC', () => this.finish(true));

    this.together = new Together(this, 'eggs', 'Egg Hunt', {
      onStart: (l) => this.startTogether(l),
      onLive: (l) => this.onLive(l),
      onGone: () => this.phase === 'ready' && this.showIntro(),
    });
    // The host shares the shape of the pen, so everyone plays in the same one
    this.together.startExtra = () => ({ ar: this.field.w / this.field.h, meal: this.meal });
    if (this.joining) void this.together.join();
    else this.showIntro();
  }

  private showIntro() {
    this.ui.forEach((o) => o.destroy());
    this.ui = [];
    // Someone else found the eggs first, or the game to join was already over
    if (store.hens() !== 'eggs') {
      this.time.delayedCall(1500, () => this.phase === 'ready' && leave(this));
      return;
    }
    this.ui = introCard(
      this,
      'Egg Hunt',
      [`Find the ${store.eggsLeft()} eggs in the pen!`, 'Walk up to a hen and she hops off.', 'Mind the sheep: a bump drops an egg.'],
      () => this.start(),
      'Start',
      () => {
        this.ui.forEach((o) => o.destroy());
        this.ui = [];
        void this.together!.host();
      },
    );
  }

  // ---------- Setting up the pen ----------

  /** The space on this screen for the pen. */
  private room() {
    return { x: u(18), y: u(124), w: this.scale.width - u(36), h: this.scale.height - u(146) };
  }

  private drawPen() {
    this.bg?.destroy();
    const g = this.add.graphics();
    const f = this.field;
    g.fillStyle(C.straw, 1);
    g.fillRect(f.x, f.y, f.w, f.h);
    g.fillStyle(C.strawLine, 1);
    const n = Math.round((f.w * f.h) / (u(1) * u(1)) / 3500);
    for (let i = 0; i < n; i++) {
      const a = (i * 0.618034) % 1;
      g.fillRect(f.x + u(8) + a * (f.w - u(36)), f.y + u(8) + ((i + 0.5) / n) * (f.h - u(20)), u(16), u(2));
    }
    const posts = Math.max(4, Math.round(f.w / u(60)));
    for (const y of [f.y, f.y + f.h]) {
      g.fillStyle(C.woodDark, 1);
      g.fillRect(f.x, y - u(4), f.w, u(5));
      g.fillRect(f.x, y - u(14), f.w, u(5));
      g.fillStyle(C.wood, 1);
      for (let i = 0; i <= posts; i++) g.fillRect(f.x + (i * f.w) / posts - u(4), y - u(20), u(8), u(24));
    }
    g.fillStyle(C.woodDark, 1);
    g.fillRect(f.x - u(3), f.y, u(6), f.h);
    g.fillRect(f.x + f.w - u(3), f.y, u(6), f.h);
    // Drawn once, kept as a picture: far cheaper to show every frame
    this.bg = freeze(g, { x: 0, y: 0, w: this.scale.width, h: this.scale.height });
    this.bg.setDepth(0);
  }

  private clampX(x: number, pad = 18) {
    const f = this.field;
    return Phaser.Math.Clamp(x, f.x + u(pad), f.x + f.w - u(pad));
  }

  private clampY(y: number) {
    const f = this.field;
    return Phaser.Math.Clamp(y, f.y + u(30), f.y + f.h - u(18));
  }

  private anySpot() {
    const f = this.field;
    return { x: this.clampX(f.x + Math.random() * f.w, 30), y: this.clampY(f.y + Math.random() * f.h) };
  }

  /** Put the animals in the pen, or just make them (hidden) when the host will say where they are. */
  private spawnBeasts(show: boolean) {
    this.beasts.forEach((b) => b.g.destroy());
    this.beasts = [];
    for (let i = 0; i < HENS + this.L.sheep; i++) {
      const kind = i < HENS ? 'chicken' : 'sheep';
      const at = this.anySpot();
      // Leave the farmers some room at the bottom to start
      at.x = this.clampX(at.x, 42);
      at.y = Math.min(at.y, this.field.y + this.field.h * 0.75);
      const b: Beast = {
        kind, g: new Baked(this), ...at, to: null, wait: Math.random() * 1.5, egg: -1, sitting: false,
        timer: 0, hurry: false, frameT: Math.random() * 3, flip: i % 2 ? 1 : -1, tx: at.x, ty: at.y,
      };
      this.drawBeast(b, 0, 0);
      b.g.setVisible(show);
      this.beasts.push(b);
    }
  }

  /** Lay the eggs around the pen, not too close together and not where the farmers start. */
  private spawnEggs(n: number, show: boolean) {
    this.eggs.forEach((e) => e.g.destroy());
    this.eggs = [];
    const f = this.field;
    for (let i = 0; i < n; i++) {
      let at = this.anySpot();
      // On a small screen the wish for space shrinks until there is a spot
      for (let apart = 110, tries = 0; tries < 60; tries++, apart *= 0.97) {
        const low = at.y > f.y + f.h - u(Math.min(90, apart));
        if (!low && this.eggs.every((e) => Math.hypot(e.x - at.x, e.y - at.y) > u(apart))) break;
        at = this.anySpot();
      }
      this.addEgg(at.x, at.y, NEST, show);
    }
    // Some hens are already sitting when the hunt starts
    this.beasts.filter((b) => b.kind === 'chicken').slice(0, Math.min(n, this.L.sit)).forEach((b, i) => {
      b.egg = i;
      b.sitting = true;
      b.x = this.eggs[i].x;
      b.y = this.eggs[i].y + u(3);
      b.to = null;
    });
  }

  private addEgg(x: number, y: number, state: number, show = true) {
    const e: PenEgg = { g: new Baked(this), x, y, tx: x, ty: y, state };
    this.drawEgg(e);
    if (!show) e.g.setVisible(false);
    this.eggs.push(e);
  }

  // ---------- Together ----------

  /** A point in the pen as whole numbers out of 1000, the same on every screen. */
  private toN(x: number, y: number) {
    const f = this.field;
    return [Math.round(((x - f.x) / f.w) * 1000), Math.round(((y - f.y) / f.h) * 1000)];
  }

  private fromN(nx: number, ny: number) {
    const f = this.field;
    return { x: f.x + (nx / 1000) * f.w, y: f.y + (ny / 1000) * f.h };
  }

  private startTogether(l: LiveState) {
    unlockAudio();
    this.live = l;
    this.diff = l.diff;
    this.meal = l.meal ?? this.meal;
    // Fit a pen with the host's shape inside this screen, so positions match on every device
    const box = this.room();
    const ar = l.ar && l.ar > 0 ? l.ar : box.w / box.h;
    let w = box.w;
    let h = w / ar;
    if (h > box.h) {
      h = box.h;
      w = h * ar;
    }
    this.field = { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
    this.drawPen();
    this.simulating = this.together!.isHost;
    this.carry = {};
    this.spawnBeasts(this.simulating);
    this.spawnEggs(this.simulating ? store.eggsLeft() : 0, true);
    // Start side by side along the bottom of the pen
    const ids = playerOrder(l);
    const i = Math.max(0, ids.indexOf(this.myKey));
    this.farmer.x = this.field.x + (this.field.w * (i + 1)) / (ids.length + 1);
    this.farmer.y = this.field.y + this.field.h - u(20);
    this.farmer.place();
    this.target = null;
    this.phase = 'play';
    if (this.simulating) this.sendPen();
    else if (l.herd) this.onLive(l);
  }

  private onLive(l: LiveState) {
    this.live = l;
    if (this.phase !== 'play' || this.simulating) return;
    (l.herd?.a ?? []).forEach((row, i) => {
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
      b.sitting = row[2] > 0;
      b.egg = row[2] - 1;
    });
    (l.herd?.e ?? []).forEach((row, i) => {
      const pt = this.fromN(row[0], row[1]);
      if (!this.eggs[i]) this.addEgg(pt.x, pt.y, row[2]);
      const e = this.eggs[i];
      if (row[2] === TAKEN && e.state !== TAKEN) this.sparkle(e.x, e.y);
      if (row[2] !== TAKEN && e.state === TAKEN) {
        // Dropped: it starts from where it was let go and rolls to its new spot
        const who = Object.keys(this.carry).find((uid) => (l.scores?.[uid] ?? 0) < this.carry[uid]);
        const at = who === this.myKey ? this.farmer : (who && this.buddies.get(who)) || pt;
        e.x = at.x;
        e.y = at.y;
      }
      e.tx = pt.x;
      e.ty = pt.y;
      e.state = row[2];
      this.drawEgg(e);
    });
    const was = this.carry[this.myKey] ?? 0;
    this.carry = { ...(l.scores ?? {}) };
    const have = this.carry[this.myKey] ?? 0;
    if (have > was) sfx.pop();
    else if (have < was) this.oops(this.farmer.x, this.farmer.y);

    if (l.phase === 'done') {
      this.phase = 'result';
      this.target = null;
      this.status.setText('');
      this.ui = togetherResult(this, l, 'All the eggs found!', l.result ?? {}, 'eggs', l.reward ?? {}, false);
      return;
    }
    // The host left during the game: this device takes over moving the animals
    if (this.together!.isHost && l.herd?.e) {
      this.simulating = true;
      for (const b of this.beasts) {
        b.to = null;
        b.timer = 0;
        if (!b.sitting) b.egg = -1;
      }
    }
  }

  /** Host: share the animals, the eggs and who carries how many, all in one go so they always agree. */
  private sendPen() {
    void store.liveUpdate({
      herd: {
        a: this.beasts.map((b) => [...this.toN(b.x, b.y), b.sitting ? b.egg + 1 : 0]),
        e: this.eggs.map((e) => [...this.toN(e.tx, e.ty), e.state]),
      },
      scores: this.carry,
    });
  }

  /** Other farmers in the pen: add, move and remove them to match the session. */
  private updateBuddies(dt: number) {
    const l = this.live;
    if (!l) return;
    for (const [uid, b] of this.buddies) {
      if (!l.players[uid]) {
        b.sprite.destroy();
        b.label.destroy();
        this.buddies.delete(uid);
      }
    }
    for (const [uid, p] of Object.entries(l.players)) {
      if (uid === this.myKey) continue;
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
      const dx = (b.tx - b.x) * k;
      const dy = (b.ty - b.y) * k;
      b.x += dx;
      b.y += dy;
      b.sprite.x = b.x;
      b.sprite.y = b.y;
      b.sprite.move(Math.abs(dx) > 0.3 ? dx : 0, Math.abs(dy) > 0.3 ? dy : 0, dt);
      b.label.setPosition(b.x, b.y - u(92)).setDepth(depthAt(b.y));
      b.sprite.g.setDepth(depthAt(b.y));
    }
  }

  /** Every farmer in the pen. */
  private farmers() {
    const out = [{ uid: this.myKey, x: this.farmer.x, y: this.farmer.y }];
    for (const [uid, b] of this.buddies) out.push({ uid, x: b.x, y: b.y });
    return out;
  }

  private async finishTogether() {
    this.phase = 'result';
    this.target = null;
    this.status.setText('');
    this.sendPen();
    const l = store.live ?? this.live!;
    const first = await store.liveClaimReward();
    let reward: { egg: number; wool: number } | undefined;
    if (first) {
      reward = store.gatherEggs(this.meal, this.eggs.length);
      if (reward.egg) store.event(`and the family found ${reward.egg} ${itemName('egg', reward.egg)} together in the pen${reward.wool ? ` (+${reward.wool} wool)` : ''}`);
      store.liveEnd(this.carry, { reward });
    }
    if (!this.scene.isActive()) return;
    this.ui = togetherResult(this, l, 'All the eggs found!', this.carry, 'eggs', reward ?? store.live?.reward ?? {}, false);
  }

  // ---------- Playing ----------

  private start() {
    unlockAudio();
    this.ui.forEach((o) => o.destroy());
    this.ui = [];
    this.phase = 'play';
  }

  private walkTo(pt: Phaser.Input.Pointer) {
    if (this.phase !== 'play') return;
    this.target = { x: this.clampX(pt.x), y: this.clampY(pt.y) };
  }

  /** A few little stars where an egg was picked up. */
  private sparkle(x: number, y: number) {
    const t = text(this, x, y - u(24), '+1', 20, hex(C.cream), 700).setDepth(9000);
    t.setStroke(hex(0x3a2a1a), u(5));
    this.tweens.add({ targets: t, y: t.y - u(30), alpha: 0, duration: 700, onComplete: () => t.destroy() });
  }

  private oops(x: number, y: number) {
    sfx.nope();
    const t = text(this, x, y - u(98), 'Oops!', 20, hex(C.cream), 700).setDepth(9000);
    t.setStroke(hex(0x3a2a1a), u(5));
    this.tweens.add({ targets: t, y: t.y - u(16), alpha: 0, delay: 500, duration: 500, onComplete: () => t.destroy() });
  }

  update(_time: number, dtMs: number) {
    const dt = Math.min(dtMs / 1000, 0.05);
    this.moveFarmer(dt);
    const playing = this.phase === 'play';
    let send = false;
    if (this.live && this.phase !== 'ready') {
      this.updateBuddies(dt);
      this.sendT -= dtMs;
      if (playing && this.sendT <= 0) {
        this.sendT = SEND_MS;
        send = true;
        const pos = JSON.stringify(this.toN(this.farmer.x, this.farmer.y));
        if (this.myKey && pos !== this.lastSent) {
          this.lastSent = pos;
          void store.liveSet(`pos/${this.myKey}`, JSON.parse(pos));
        }
      }
    }
    const farmers = this.farmers();
    for (const b of this.beasts) {
      const x0 = b.x;
      const y0 = b.y;
      if (!this.simulating) {
        const k = 1 - Math.exp(-dt * 10);
        b.x += (b.tx - b.x) * k;
        b.y += (b.ty - b.y) * k;
      } else if (b.kind === 'chicken') this.hen(b, dt, farmers);
      else this.sheep(b, dt, farmers);
      this.drawBeast(b, b.x - x0, dt, Math.hypot(b.x - x0, b.y - y0) > u(12) * dt);
    }
    for (const e of this.eggs) {
      if (e.state === TAKEN || (e.x === e.tx && e.y === e.ty)) continue;
      const d = Math.hypot(e.tx - e.x, e.ty - e.y);
      const k = d < u(1) ? 1 : 1 - Math.exp(-dt * 9);
      e.x += (e.tx - e.x) * k;
      e.y += (e.ty - e.y) * k;
      e.g.setAngle(d > u(4) ? e.g.angle + dt * 500 : 0);
      this.drawEgg(e);
    }
    if (!playing) return;
    if (this.simulating) this.pickAndBump(dt, farmers);
    const got = this.eggs.filter((e) => e.state === TAKEN).length;
    this.status.setText(this.eggs.length ? `Eggs: ${got} of ${this.eggs.length}` : '');
    if (!this.simulating) return;
    if (got === this.eggs.length) {
      if (this.live) void this.finishTogether();
      else this.finish(false);
    } else if (send) this.sendPen();
  }

  private moveFarmer(dt: number) {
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
    let dx = 0;
    let dy = 0;
    if (push) {
      this.target = null;
      dx = push.x * u(WALK) * dt;
      dy = push.y * u(WALK) * dt;
    } else if (this.phase === 'play' && this.target) {
      const tx = this.target.x - this.farmer.x;
      const ty = this.target.y - this.farmer.y;
      const d = Math.hypot(tx, ty);
      if (d > u(4)) {
        const step = Math.min(d, u(WALK) * dt);
        dx = (tx / d) * step;
        dy = (ty / d) * step;
      } else this.target = null;
    }
    this.farmer.x = this.clampX(this.farmer.x + dx);
    this.farmer.y = this.clampY(this.farmer.y + dy);
    this.farmer.move(dx, dy, dt);
    this.farmer.g.setDepth(depthAt(this.farmer.y));
    this.stick.draw();
  }

  /** Walk on toward `to`. True on arrival. */
  private stroll(b: Beast, speed: number, dt: number) {
    if (!b.to) return true;
    const dx = b.to.x - b.x;
    const dy = b.to.y - b.y;
    const d = Math.hypot(dx, dy);
    const step = u(speed) * (b.hurry ? 2.4 : 1) * dt;
    if (d <= step) {
      b.x = b.to.x;
      b.y = b.to.y;
      b.to = null;
      b.hurry = false;
      return true;
    }
    b.x += (dx / d) * step;
    b.y += (dy / d) * step;
    return false;
  }

  /** A spot this far away from someone, inside the pen. */
  private awayFrom(b: { x: number; y: number }, from: { x: number; y: number }, far: number) {
    let best = { x: b.x, y: b.y };
    let most = -1;
    const a0 = Math.atan2(b.y - from.y, b.x - from.x);
    for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 2, -2]) {
      const p = { x: this.clampX(b.x + Math.cos(a0 + turn) * u(far), 42), y: this.clampY(b.y + Math.sin(a0 + turn) * u(far)) };
      const d = Math.hypot(p.x - from.x, p.y - from.y);
      if (d > most + u(8)) (most = d), (best = p);
    }
    return best;
  }

  private nearest(x: number, y: number, farmers: { uid: string; x: number; y: number }[]) {
    let best = farmers[0];
    let d = Infinity;
    for (const f of farmers) {
      const fd = Math.hypot(f.x - x, f.y - y);
      if (fd < d) (d = fd), (best = f);
    }
    return { f: best, d };
  }

  /** A hen looks for an egg to sit on. She stays until a farmer has been beside her for a moment. */
  private hen(b: Beast, dt: number, farmers: { uid: string; x: number; y: number }[]) {
    const L = this.L;
    const egg = b.egg >= 0 ? this.eggs[b.egg] : null;
    const { f, d } = this.nearest(b.x, b.y, farmers);
    if (b.sitting) {
      if (this.phase !== 'play') return;
      b.timer = d < u(NEAR_HEN) ? b.timer + dt : Math.max(0, b.timer - dt);
      if (b.timer < L.shoo) return;
      // Up she goes
      if (ANIMAL_SOUNDS) sfx.cluck();
      b.sitting = false;
      b.egg = -1;
      b.timer = L.rest;
      b.hurry = true;
      b.to = this.awayFrom(b, f, 120);
      return;
    }
    b.timer -= dt;
    if (egg && (egg.state === TAKEN || d < u(NEAR_HEN))) {
      // Someone was quicker
      b.egg = -1;
      b.to = null;
      b.wait = 0.5;
    }
    if (b.to) {
      if (this.stroll(b, 55 * L.speed, dt)) {
        b.wait = 0.6 + Math.random() * 1.6;
        if (b.egg >= 0) {
          b.sitting = true;
          b.timer = 0;
        }
      }
      return;
    }
    b.wait -= dt;
    if (b.wait > 0) return;
    if (b.timer <= 0) {
      // The nearest egg nobody is at
      let best = -1;
      let most = Infinity;
      this.eggs.forEach((e, i) => {
        if (e.state === TAKEN || this.beasts.some((o) => o.egg === i) || this.nearest(e.x, e.y, farmers).d < u(NEAR_HEN + 30)) return;
        const ed = Math.hypot(e.x - b.x, e.y - b.y);
        if (ed < most) (most = ed), (best = i);
      });
      if (best >= 0) {
        b.egg = best;
        b.to = { x: this.eggs[best].tx, y: this.eggs[best].ty + u(3) };
        return;
      }
    }
    b.to = this.near(b, 110);
  }

  /** A sheep strolls about, and now and then comes to see what a farmer is doing. */
  private sheep(b: Beast, dt: number, farmers: { uid: string; x: number; y: number }[]) {
    const L = this.L;
    // Coming after a farmer: keep following for a moment (`timer`)
    b.timer -= dt;
    if (b.timer > 0 && !b.hurry) {
      const { f } = this.nearest(b.x, b.y, farmers);
      b.to = { x: this.clampX(f.x, 42), y: this.clampY(f.y) };
    }
    if (b.to) {
      if (this.stroll(b, 92 * L.speed, dt)) b.wait = 0.2 + Math.random() * 0.9;
      return;
    }
    b.wait -= dt;
    if (b.wait > 0) return;
    if (this.phase === 'play' && Math.random() < L.nosy) b.timer = 3;
    else b.to = this.near(b, 200);
  }

  private near(b: Beast, far: number) {
    const a = Math.random() * Math.PI * 2;
    const r = u(far) * (0.4 + Math.random() * 0.6);
    return { x: this.clampX(b.x + Math.cos(a) * r, 42), y: this.clampY(b.y + Math.sin(a) * r) };
  }

  /** Who walks over an egg gets it; who walks into a sheep drops one. */
  private pickAndBump(dt: number, farmers: { uid: string; x: number; y: number }[]) {
    for (const f of farmers) {
      const rest = (this.bumpRest[f.uid] = Math.max(0, (this.bumpRest[f.uid] ?? 0) - dt));
      this.eggs.forEach((e, i) => {
        // Not while it is still rolling, and not from under a hen
        if (e.state === TAKEN || e.x !== e.tx || e.y !== e.ty) return;
        if (Math.hypot(e.x - f.x, e.y - f.y) > u(PICK) || this.beasts.some((b) => b.sitting && b.egg === i)) return;
        e.state = TAKEN;
        this.drawEgg(e);
        this.sparkle(e.x, e.y);
        if (f.uid === this.myKey) sfx.pop();
        this.carry[f.uid] = (this.carry[f.uid] ?? 0) + 1;
      });
      if (rest > 0 || this.eggs.every((e) => e.state === TAKEN)) continue;
      const s = this.beasts.find((b) => b.kind === 'sheep' && !b.hurry && Math.hypot(b.x - f.x, b.y - f.y) < u(BUMP));
      if (!s) continue;
      this.bumpRest[f.uid] = BUMP_REST;
      s.to = this.awayFrom(s, f, 130);
      s.hurry = true;
      s.timer = 0;
      const e = (this.carry[f.uid] ?? 0) > 0 ? this.eggs.find((x) => x.state === TAKEN) : undefined;
      if (!e) continue;
      this.carry[f.uid] -= 1;
      const to = this.awayFrom(f, s, 85);
      e.state = DROPPED;
      e.x = f.x;
      e.y = f.y;
      e.tx = to.x;
      e.ty = to.y;
      this.drawEgg(e);
      if (f.uid === this.myKey) this.oops(f.x, f.y);
    }
  }

  private drawEgg(e: PenEgg) {
    const nest = e.state === NEST;
    e.g.show(`penegg:${nest ? 'nest' : 'bare'}`, { x: -24, y: -22, w: 48, h: 38 }, resFor(u(1)), (g) => drawPenEgg(g, nest));
    e.g.setArtScale(u(1)).setPosition(e.x, e.y).setDepth(depthAt(e.y - u(2))).setVisible(e.state !== TAKEN);
  }

  private drawBeast(b: Beast, dx: number, dt: number, moving = false) {
    b.frameT += moving ? dt * (b.hurry ? 14 : 8) : 0;
    const frame = b.sitting ? 0 : Math.floor(b.frameT) % 2;
    const hen = b.kind === 'chicken';
    const s = u(hen ? 1.9 : 2.1);
    b.g.show(`${b.kind}:${frame}`, { x: -48, y: -72, w: 96, h: 96 }, resFor(s), (gr) => (hen ? drawChicken(gr, frame) : drawSheep(gr, frame)));
    if (moving && Math.abs(dx) > u(8) * dt) b.flip = dx < 0 ? -1 : 1;
    b.g.setArtScale(s * b.flip, s);
    b.g.setPosition(b.x, b.y).setDepth(depthAt(b.y));
  }

  private finish(early: boolean) {
    // Leaving a game together: the family keeps playing
    if (this.phase !== 'play' || this.live) return leave(this);
    const have = this.carry[''] ?? 0;
    if (!have && early) return leave(this);
    this.phase = 'result';
    this.target = null;
    this.status.setText('');
    const reward = store.gatherEggs(this.meal, have);
    if (reward.egg) store.event(`found ${reward.egg} ${itemName('egg', reward.egg)} in the pen${reward.wool ? ` (+${reward.wool} wool)` : ''}`);
    const left = store.eggsLeft();
    const line =
      reward.egg < have
        ? 'The family was busy too: some eggs were already picked up.'
        : left
          ? `${left} ${itemName('egg', left)} still in the pen for next time.`
          : 'Feed the chickens again for more eggs.';
    this.ui = rewardCard(this, left ? 'Good hunting!' : 'All the eggs found!', reward, { line, noAdd: true });
  }
}

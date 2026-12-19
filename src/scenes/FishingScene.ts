import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { button, text, u } from '../ui';
import { CRITTERS, SCARVES, CritterSprite } from '../art/characters';
import { itemIcon } from '../art/icons';
import { loadLook } from '../save';
import { store } from '../game/store';
import { settings, saveSettings, Difficulty } from '../settings';
import { sfx, unlockAudio } from '../sfx';
import { canPlayTogether, Together, togetherResult } from './mini';
import { LiveState, playerOrder } from '../net/live';

/** A fishing contest together lasts two minutes. */
const CONTEST = 120;

type Phase = 'ready' | 'waiting' | 'bite' | 'reel' | 'result';

const LEVELS: Record<Difficulty, { zone: number; fishSpeed: number; biteWindow: number; drain: number; label: string }> = {
  easy: { zone: 0.38, fishSpeed: 0.35, biteWindow: 2.2, drain: 0.12, label: 'Easy' },
  normal: { zone: 0.28, fishSpeed: 0.55, biteWindow: 1.6, drain: 0.2, label: 'Normal' },
  tricky: { zone: 0.2, fishSpeed: 0.8, biteWindow: 1.1, drain: 0.28, label: 'Tricky' },
};
const ORDER: Difficulty[] = ['easy', 'normal', 'tricky'];

/**
 * Fishing mini game. Cast, wait for the splash, tap when the bobber dips,
 * then hold to keep the fish inside the green zone until the bar is full.
 * Nobody loses anything: a fish that gets away just means "try again".
 */
export class FishingScene extends Phaser.Scene {
  private phase: Phase = 'ready';
  private timer = 0;
  private holding = false;
  private bobber!: Phaser.GameObjects.Graphics;
  private line!: Phaser.GameObjects.Graphics;
  private meter!: Phaser.GameObjects.Graphics;
  private status!: Phaser.GameObjects.Text;
  private bang!: Phaser.GameObjects.Text;
  private ui: Phaser.GameObjects.GameObject[] = [];
  private zoneY = 0.5;
  private zoneV = 0;
  private fishY = 0.5;
  private fishTarget = 0.5;
  private fishTimer = 0;
  private progress = 0.3;
  private rod = { x: 0, y: 0 };
  private bob = { x: 0, y: 0 };
  private keyDown = false;
  private joining = false;
  private together: Together | null = null;
  /** The fishing contest the family is playing together, if any. */
  private contest: LiveState | null = null;
  private board!: Phaser.GameObjects.Text;
  private ended = false;

  constructor() {
    super('Fishing');
  }

  init(data?: { join?: boolean }) {
    this.joining = !!data?.join;
  }

  private get level() {
    return LEVELS[this.contest?.diff ?? settings.difficulty];
  }

  create() {
    this.phase = 'ready';
    this.ui = [];
    this.contest = null;
    this.ended = false;
    this.draw();
    this.input.on('pointerdown', () => {
      unlockAudio();
      this.holding = true;
      this.onPress();
    });
    this.input.on('pointerup', () => (this.holding = false));
    const kb = this.input.keyboard!;
    kb.on('keydown-SPACE', () => {
      if (this.keyDown) return;
      this.keyDown = true;
      this.holding = true;
      this.onPress();
    });
    kb.on('keyup-SPACE', () => {
      this.keyDown = false;
      this.holding = false;
    });
    kb.on('keydown-ESC', () => this.exit());
    const onResize = () => {
      if (!this.together?.active) this.scene.restart();
    };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));
  }

  private draw() {
    const W = this.scale.width;
    const H = this.scale.height;
    const g = this.add.graphics();
    g.fillGradientStyle(0x9fd3e8, 0x9fd3e8, 0xd7eef2, 0xd7eef2, 1);
    g.fillRect(0, 0, W, H * 0.24);
    g.fillStyle(C.treeDark, 1);
    for (let x = -u(20); x < W + u(40); x += u(46)) g.fillCircle(x, H * 0.22, u(34));
    g.fillStyle(C.treeMid, 1);
    for (let x = u(4); x < W + u(40); x += u(46)) g.fillCircle(x, H * 0.2, u(22));
    g.fillStyle(C.sand, 1);
    g.fillRect(0, H * 0.24, W, u(10));
    g.fillGradientStyle(0x6cc0e0, 0x6cc0e0, 0x3f93bd, 0x3f93bd, 1);
    g.fillRect(0, H * 0.24 + u(10), W, H);
    g.fillStyle(C.waterLight, 0.7);
    for (let i = 0; i < 14; i++) {
      const x = ((i * 137) % 100) / 100;
      const y = 0.32 + (((i * 61) % 100) / 100) * 0.6;
      g.fillRoundedRect(W * x, H * y, u(30), u(4), u(2));
    }
    g.fillStyle(C.leaf, 1);
    g.fillCircle(W * 0.18, H * 0.4, u(14));
    g.fillCircle(W * 0.8, H * 0.34, u(11));
    g.fillStyle(C.flowerPink, 1);
    g.fillCircle(W * 0.18, H * 0.4, u(4));

    // Dock and farmer
    const dockW = Math.min(W * 0.36, u(240));
    g.fillStyle(C.woodDark, 1);
    g.fillRect(0, H - u(96), dockW + u(6), u(100));
    g.fillStyle(C.wood, 1);
    for (let x = 0; x < dockW; x += u(30)) g.fillRect(x, H - u(92), u(27), u(96));
    const look = loadLook();
    const fx = dockW * 0.55;
    const fy = H - u(30);
    const farmer = new CritterSprite(this, fx, fy, CRITTERS[look.critter], SCARVES[look.scarf], u(110));
    farmer.face('up');
    farmer.place();
    // Rod
    this.rod = { x: fx + u(60), y: fy - u(150) };
    g.lineStyle(u(5), C.trunk, 1);
    g.lineBetween(fx + u(14), fy - u(50), this.rod.x, this.rod.y);

    this.line = this.add.graphics();
    this.bobber = this.add.graphics();
    this.meter = this.add.graphics();
    this.bob = { x: W * 0.56, y: H * 0.5 };

    this.status = text(this, W / 2, H * 0.3, '', 20, hex(C.cream), 700).setDepth(5);
    this.status.setStroke(hex(0x245a73), u(5));
    this.bang = text(this, 0, 0, '!', 54, hex(C.gold), 700).setDepth(6).setVisible(false);
    this.bang.setStroke(hex(C.ink), u(6));

    // Top bar
    button(this, u(12) + u(55), u(12) + u(25), 'Done', () => this.exit(), { w: 110, size: 16, fill: C.cream, color: hex(C.ink) }).setDepth(10);
    const diff = button(this, W - u(12) - u(75), u(12) + u(25), this.level.label, () => {
      settings.difficulty = ORDER[(ORDER.indexOf(settings.difficulty) + 1) % ORDER.length];
      saveSettings(settings);
      if ((this.phase === 'ready' || this.phase === 'result') && !this.together?.active) this.scene.restart();
    }, { w: 150, size: 16, fill: C.cream, color: hex(C.ink) }).setDepth(10);
    void diff;

    this.board = text(this, W / 2, u(96), '', 16, hex(C.ink), 700).setDepth(9);
    this.board.setBackgroundColor('#fff3c4').setPadding(u(10), u(5), u(10), u(5));
    this.board.setWordWrapWidth(W - u(32), true).setVisible(false);

    this.together = new Together(this, 'fishing', 'Fishing contest', {
      onStart: (l) => this.startContest(l),
      onLive: (l) => (this.contest = this.contest ? l : null),
      onGone: () => {
        if (this.phase === 'ready') this.toReady();
      },
    });
    if (this.joining) {
      this.status.setText('');
      void this.together.join();
    } else this.toReady();
  }

  // ---------- Fishing contest together ----------

  private startContest(l: LiveState) {
    unlockAudio();
    this.contest = l;
    this.board.setVisible(true);
    this.cast();
  }

  /** Seconds left in the contest, by the server clock. */
  private contestLeft() {
    return CONTEST - (store.now() - (this.contest?.startAt ?? 0)) / 1000;
  }

  private drawBoard() {
    const l = this.contest!;
    const left = Math.max(0, Math.ceil(this.contestLeft()));
    const scores = l.scores ?? {};
    const names = playerOrder(l)
      .filter((id) => l.players[id])
      .map((id) => `${l.players[id].name} ${scores[id] ?? 0}`)
      .join(' · ');
    const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    const msg = `${clock}  ·  ${names}`;
    if (this.board.text !== msg) this.board.setText(msg);
  }

  private async endContest() {
    if (this.ended) return;
    this.ended = true;
    this.phase = 'result';
    this.clearUi();
    this.meter.clear();
    this.line.clear();
    this.bobber.clear();
    this.bang.setVisible(false);
    this.board.setVisible(false);
    this.status.setText("Time's up! Counting the fish…");
    // Give the last catches a moment to arrive
    await new Promise((r) => setTimeout(r, 900));
    const l = store.live ?? this.contest!;
    const scores = { ...(l.scores ?? {}) };
    const total = Object.values(scores).reduce((t, n) => t + n, 0);
    // Everyone keeps their own fish; the family gets a bonus for the total
    const reward = { fish: total > 0 ? Math.max(1, Math.floor(total / 3)) : 0 };
    const first = await store.liveClaimReward();
    if (first) {
      store.event(`and the family caught ${total} ${total === 1 ? 'fish' : 'fish'} in a fishing contest together (+${reward.fish} bonus fish)`);
      store.liveEnd(scores);
    }
    if (!this.scene.isActive()) return;
    this.status.setText('');
    this.ui = togetherResult(this, l, 'Fishing contest!', scores, 'fish', reward, first);
  }

  private clearUi() {
    this.ui.forEach((o) => o.destroy());
    this.ui = [];
  }

  private toReady() {
    this.phase = 'ready';
    this.clearUi();
    this.bang.setVisible(false);
    this.meter.clear();
    this.line.clear();
    this.bobber.clear();
    this.status.setText('Tap Cast to throw your line');
    const W = this.scale.width;
    const H = this.scale.height;
    const b = button(this, W / 2 + u(40), H * 0.62, 'Cast', () => this.cast(), { w: 200, size: 24, fill: C.roof });
    this.ui.push(b);
    if (canPlayTogether()) {
      this.ui.push(
        button(this, W / 2 + u(40), H * 0.62 + u(70), 'Fishing contest', () => {
          unlockAudio();
          this.clearUi();
          this.status.setText('');
          void this.together!.host();
        }, { w: 220, size: 19, fill: 0x3f9a4a }),
      );
    }
  }

  private cast() {
    sfx.splash();
    this.clearUi();
    this.phase = 'waiting';
    this.timer = 1.6 + Math.random() * 2.8;
    this.status.setText('Wait for the bobber to dip…');
  }

  private onPress() {
    if (this.phase === 'waiting') {
      this.status.setText('Not yet… wait for the splash!');
    } else if (this.phase === 'bite') {
      this.startReel();
    }
  }

  private startReel() {
    this.phase = 'reel';
    this.bang.setVisible(false);
    this.zoneY = 0.5;
    this.zoneV = 0;
    this.fishY = 0.5;
    this.fishTarget = 0.5;
    this.progress = 0.3;
    this.status.setText('Hold to lift the green box. Keep the fish inside!');
  }

  private result(caught: boolean) {
    this.phase = 'result';
    this.meter.clear();
    this.clearUi();
    const W = this.scale.width;
    const H = this.scale.height;
    if (!caught) {
      sfx.away();
      this.status.setText('It got away! Fish are tricky. Try again?');
      this.ui.push(button(this, W / 2 + u(40), H * 0.62, 'Cast again', () => this.cast(), { w: 220, size: 22, fill: C.roof }));
      return;
    }
    const golden = Math.random() < (this.level === LEVELS.tricky ? 0.15 : 0.1);
    store.addItem(golden ? 'goldfish' : 'fish', 1);
    const uid = store.remote?.uid;
    if (this.contest && uid) void store.liveTx<number>(`scores/${uid}`, (n) => (n ?? 0) + 1);
    sfx.catch();
    this.status.setText(golden ? 'A golden fish! How rare!' : 'You caught a fish!');
    const card = this.add.graphics().setDepth(7);
    const cw = u(200);
    card.fillStyle(C.cream, 0.97);
    card.fillRoundedRect(W / 2 - cw / 2, H * 0.36, cw, u(130), u(20));
    const icon = itemIcon(this, golden ? 'goldfish' : 'fish', W / 2, H * 0.36 + u(52), u(90)).setDepth(8);
    const t = text(this, W / 2, H * 0.36 + u(108), '+1 to the storehouse', 14, hex(C.ink), 700).setDepth(8);
    const again = button(this, W / 2, H * 0.36 + u(175), 'Fish again', () => this.cast(), { w: 200, size: 20, fill: C.roof }).setDepth(8);
    this.ui.push(card, icon, t, again);
  }

  private exit() {
    this.scene.stop();
    this.scene.resume('Farm');
    this.scene.wake('UI');
  }

  update(time: number, dtMs: number) {
    const dt = Math.min(dtMs / 1000, 0.05);
    if (this.contest && !this.ended) {
      if (this.contestLeft() <= 0) void this.endContest();
      else this.drawBoard();
    }
    const H = this.scale.height;
    const W = this.scale.width;
    const t = time / 1000;

    // Bobber and line
    if (this.phase !== 'ready') {
      let by = this.bob.y + Math.sin(t * 2.4) * u(3);
      if (this.phase === 'bite') by += u(10) + Math.sin(t * 30) * u(4);
      if (this.phase === 'reel') by += Math.sin(t * 12) * u(6);
      this.line.clear();
      this.line.lineStyle(u(1.5), C.white, 0.8);
      this.line.lineBetween(this.rod.x, this.rod.y, this.bob.x, by);
      this.bobber.clear();
      this.bobber.fillStyle(0x245a73, 0.25);
      this.bobber.fillEllipse(this.bob.x, by + u(10), u(40), u(10));
      this.bobber.fillStyle(C.berry, 1);
      this.bobber.fillCircle(this.bob.x, by, u(10));
      this.bobber.fillStyle(C.white, 1);
      this.bobber.fillRect(this.bob.x - u(10), by, u(20), u(4));
      this.bobber.fillCircle(this.bob.x, by + u(6), u(6));
      if (this.phase === 'bite') this.bang.setPosition(this.bob.x, by - u(50)).setVisible(true);
    }

    if (this.phase === 'waiting') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.phase = 'bite';
        this.timer = this.level.biteWindow;
        sfx.bite();
        this.status.setText('Splash! Tap now!');
      }
    } else if (this.phase === 'bite') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.bang.setVisible(false);
        sfx.away();
        this.phase = 'waiting';
        this.timer = 1.5 + Math.random() * 2.5;
        this.status.setText('Missed that one. Wait for the next splash…');
      }
    } else if (this.phase === 'reel') {
      const L = this.level;
      // The fish darts to new spots now and then
      this.fishTimer -= dt;
      if (this.fishTimer <= 0) {
        this.fishTimer = 0.5 + Math.random() * 1.1;
        this.fishTarget = 0.08 + Math.random() * 0.84;
      }
      const d = this.fishTarget - this.fishY;
      this.fishY += Math.sign(d) * Math.min(Math.abs(d), L.fishSpeed * dt);
      // Holding lifts the zone, letting go lets it sink
      this.zoneV += (this.holding ? 2.6 : -2.2) * dt;
      this.zoneV = Phaser.Math.Clamp(this.zoneV, -1.2, 1.2);
      this.zoneY = Phaser.Math.Clamp(this.zoneY + this.zoneV * dt, L.zone / 2, 1 - L.zone / 2);
      if (this.zoneY <= L.zone / 2 || this.zoneY >= 1 - L.zone / 2) this.zoneV *= 0.3;
      const inside = Math.abs(this.fishY - this.zoneY) < L.zone / 2;
      this.progress += (inside ? 0.32 : -L.drain) * dt;
      if (this.progress >= 1) return this.result(true);
      if (this.progress <= 0) return this.result(false);
      this.drawMeter(W, H, L.zone, inside);
    }
  }

  private drawMeter(W: number, H: number, zone: number, inside: boolean) {
    const g = this.meter;
    const mh = H * 0.56;
    const mw = u(54);
    const mx = W - u(24) - mw;
    const my = H * 0.3;
    g.clear();
    g.fillStyle(0x000000, 0.2);
    g.fillRoundedRect(mx - u(6), my - u(6), mw + u(12) + u(26), mh + u(12), u(16));
    g.fillStyle(0x1f5f7d, 1);
    g.fillRoundedRect(mx, my, mw, mh, u(12));
    // Value 1 is the top of the meter
    const zy = my + (1 - this.zoneY - zone / 2) * mh;
    g.fillStyle(inside ? 0x7ed957 : 0x5fb84a, 0.9);
    g.fillRoundedRect(mx + u(4), zy, mw - u(8), zone * mh, u(10));
    const fy = my + (1 - this.fishY) * mh;
    g.fillStyle(0x7fb2d6, 1);
    g.fillEllipse(mx + mw / 2, fy, u(30), u(16));
    g.fillTriangle(mx + mw / 2 - u(22), fy - u(8), mx + mw / 2 - u(22), fy + u(8), mx + mw / 2 - u(12), fy);
    g.fillStyle(C.ink, 1);
    g.fillCircle(mx + mw / 2 + u(7), fy - u(2), u(2));
    // Progress bar beside it
    const px = mx + mw + u(8);
    g.fillStyle(0xe8e0cc, 1);
    g.fillRoundedRect(px, my, u(14), mh, u(7));
    g.fillStyle(C.gold, 1);
    const ph = Phaser.Math.Clamp(this.progress, 0, 1) * mh;
    g.fillRoundedRect(px, my + mh - ph, u(14), ph, u(7));
  }
}

import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { button, text, u } from '../ui';
import { Baked, freeze, resFor } from '../art/bake';
import { drawHorse, drawShoe, HORSE_BOX, HorsePose } from '../art/horse';
import { itemIcon } from '../art/icons';
import { drawTree } from '../art/world';
import { COURSES, HorseId, HORSES, horseName } from '../game/ride';
import { HORSE_CARROTS } from '../game/state';
import { itemName } from '../game/items';
import { store } from '../game/store';
import { sfx, unlockAudio } from '../sfx';
import { canPlayTogether, card, leave, restartOnResize, topBar } from './mini';

/**
 * At the horse pen: give a hungry horse its carrots, or pick a horse that has eaten and a course to ride it on
 * (see RideScene).
 */
export class StableScene extends Phaser.Scene {
  private objs: Phaser.GameObjects.GameObject[] = [];
  private horses = new Map<HorseId, Baked>();
  /** Horses with their head down, eating, until this time. */
  private eating = new Map<HorseId, number>();
  /** The horse a course is being picked for, and the course. */
  private horse: HorseId | null = null;
  private course = 0;
  private flash: Phaser.GameObjects.Text | null = null;
  private sig = '';
  private zoom = 1;

  constructor() {
    super('Stable');
  }

  init(data?: { horse?: HorseId; course?: number }) {
    this.horse = data?.horse && store.rideLeft(data.horse) > 0 ? data.horse : null;
    this.course = data?.course ?? this.newest();
  }

  /** The furthest course that is open. */
  private newest() {
    let i = 0;
    while (i + 1 < COURSES.length && store.courseOpen(i + 1)) i++;
    return i;
  }

  create() {
    this.objs = [];
    this.horses = new Map();
    this.eating = new Map();
    this.flash = null;
    this.sig = '';
    const W = this.scale.width;
    const H = this.scale.height;
    const g = this.add.graphics();
    g.fillStyle(C.grassA, 1);
    g.fillRect(0, 0, W, H);
    freeze(g, { x: 0, y: 0, w: W, h: H });
    topBar(this, () => leave(this));
    this.input.keyboard?.on('keydown-ESC', () => (this.horse ? this.pick(null) : leave(this)));
    restartOnResize(this, () => true);
    const on = () => this.refresh();
    store.on('change', on);
    store.on('connection', on);
    // The farm sleeps under this screen, so the clock is watched here
    this.time.addEvent({ delay: 2000, loop: true, callback: () => { store.tick(); this.refresh(); } });
    this.events.once('shutdown', () => {
      store.off('change', on);
      store.off('connection', on);
    });
    this.refresh();
  }

  private pick(h: HorseId | null) {
    sfx.tap();
    this.flash?.destroy();
    this.horse = h;
    this.refresh();
  }

  private mins(id: HorseId) {
    return Math.ceil(store.rideLeft(id) / 60000);
  }

  /** Draw it all again when something changed. */
  private refresh() {
    if (this.horse && store.rideLeft(this.horse) <= 0) this.horse = null;
    const s = store.s;
    const now = [this.horse, this.course, canPlayTogether(), s.store.carrot, ...HORSES.map((h) => this.mins(h.id)), ...COURSES.map((c, i) => `${store.courseOpen(i)}${s.courses?.[c.id]?.shoes ?? 0}`)].join('|');
    if (now === this.sig) return;
    this.sig = now;
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
    this.horses.clear();
    if (this.horse) this.courses(this.horse);
    else this.stalls();
  }

  // ---------- The horses ----------

  private stalls() {
    const W = this.scale.width;
    const H = this.scale.height;
    const wide = W > H;
    const top = u(74);
    const have = store.s.store.carrot;
    // How many carrots there are
    const count = text(this, W - u(26), u(37), String(have), 20, hex(C.ink), 700).setOrigin(1, 0.5);
    const pill = this.add.graphics();
    const pw = count.width + u(64);
    pill.fillStyle(C.cream, 0.97);
    pill.fillRoundedRect(W - u(12) - pw, u(14), pw, u(46), u(23));
    count.setDepth(1);
    this.objs.push(pill, count, itemIcon(this, 'carrot', W - u(12) - pw + u(26), u(37), u(30)));
    if (wide) this.objs.push(text(this, W / 2, u(37), 'The horses', 24, hex(C.ink), 700));

    const gap = u(10);
    const space = H - top - u(14);
    const n = HORSES.length;
    const bw = wide ? Math.min(u(330), (W - u(24) - gap * (n - 1)) / n) : Math.min(u(460), W - u(24));
    const bh = wide ? Math.min(u(380), space) : Math.min(u(230), (space - gap * (n - 1)) / n);
    const x0 = W / 2 - (wide ? bw * n + gap * (n - 1) : bw) / 2;
    const y0 = top + (space - (wide ? bh : bh * n + gap * (n - 1))) / 2;
    HORSES.forEach((h, i) => this.stall(h.id, x0 + (wide ? i * (bw + gap) : 0), y0 + (wide ? 0 : i * (bh + gap)), bw, bh, wide));
  }

  /** One horse behind its bit of fence, with the button to feed or ride it. */
  private stall(id: HorseId, x: number, y: number, w: number, h: number, tall: boolean) {
    const g = this.add.graphics();
    g.fillStyle(C.straw, 1);
    g.fillRoundedRect(x, y, w, h, u(20));
    g.fillStyle(C.strawLine, 1);
    for (let i = 0; i < 12; i++) g.fillRect(x + u(14) + ((i * 0.618) % 1) * (w - u(50)), y + u(12) + ((i + 0.5) / 12) * (h - u(30)), u(18), u(2.5));
    this.objs.push(g);

    const left = this.mins(id);
    const foot = tall ? u(66) : 0;
    const side = tall ? 0 : Math.min(u(170), w * 0.46);
    const artW = w - side;
    const artH = h - foot - u(tall ? 44 : 20);
    const k = Math.min(artW / 190, artH / 138);
    this.zoom = k;
    const b = new Baked(this, x + artW / 2 - 2 * k, y + h - foot - u(tall ? 16 : 14) - 4 * k);
    b.setArtScale(k);
    this.objs.push(b);
    this.horses.set(id, b);
    this.pose(id);

    // The fence in front
    const f = this.add.graphics();
    const fy = y + h - foot - u(6);
    f.fillStyle(C.woodDark, 1);
    f.fillRect(x, fy - u(24), artW, u(5));
    f.fillRect(x, fy - u(10), artW, u(5));
    f.fillStyle(C.wood, 1);
    for (let i = 0; i <= 3; i++) f.fillRoundedRect(x + u(6) + (i * (artW - u(21))) / 3, fy - u(32), u(9), u(36), u(4));
    this.objs.push(f);

    const cx = tall ? x + w / 2 : x + w - side / 2 - u(4);
    const by = tall ? y + h - u(38) : y + h * 0.66;
    const name = text(this, cx, tall ? y + u(24) : y + h * 0.24, horseName(id), 22, hex(C.ink), 700);
    const note = text(this, cx, tall ? y + u(48) : y + h * 0.24 + u(24), left ? `Ride: ${left} min` : 'Hungry', 15, left ? '#2e6b32' : '#8a4b2a', 700);
    this.objs.push(name, note);
    const bw = Math.min(150, (tall ? w / u(1) : side / u(1)) - 16);
    if (left) this.objs.push(button(this, cx, by, 'Ride', () => { unlockAudio(); this.pick(id); }, { w: bw, size: 21, fill: 0x3f9a4a }));
    else {
      const ok = store.s.store.carrot >= HORSE_CARROTS;
      const feed = button(this, cx, by, `Feed  ${HORSE_CARROTS}      `, () => this.feed(id), { w: bw, size: 20, fill: ok ? C.roof : 0xa89a83 });
      feed.add(itemIcon(this, 'carrot', u(38), 0, u(32)));
      this.objs.push(feed);
    }
  }

  private pose(id: HorseId) {
    const pose: HorsePose = (this.eating.get(id) ?? 0) > this.time.now ? 'eat' : 'stand';
    this.horses.get(id)?.show(`horse:${id}:${pose}`, HORSE_BOX, resFor(this.zoom), (g) => drawHorse(g, id, pose));
  }

  private feed(id: HorseId) {
    unlockAudio();
    const have = store.s.store.carrot;
    if (have < HORSE_CARROTS) {
      sfx.nope();
      const n = HORSE_CARROTS - have;
      return this.say(`You need ${n} more ${itemName('carrot', n)}. Plant carrot seeds in the field!`);
    }
    this.eating.set(id, this.time.now + 1600);
    if (!store.feedHorse(id)) return;
    sfx.plant();
    this.time.delayedCall(500, () => sfx.neigh());
    for (let t = 0; t < 1700; t += 200) this.time.delayedCall(t, () => this.pose(id));
    this.say(`Yum! Everyone can ride ${horseName(id)} for 1 hour.`);
  }

  private say(msg: string) {
    this.flash?.destroy();
    const t = text(this, this.scale.width / 2, this.scale.height - u(44), msg, 17, hex(C.cream), 700).setDepth(200);
    t.setStroke(hex(0x2f5d3a), u(5));
    t.setWordWrapWidth(this.scale.width - u(40), true);
    this.flash = t;
    this.tweens.add({ targets: t, alpha: 0, delay: 2600, duration: 500, onComplete: () => t.destroy() });
  }

  // ---------- The courses ----------

  private courses(horse: HorseId) {
    const W = this.scale.width;
    const H = this.scale.height;
    const tog = canPlayTogether();
    const w = Math.min(W - u(24), u(440));
    const space = H - u(80);
    const h = Math.min(u(390), space);
    const cy = u(70) + space / 2;
    const top = cy - h / 2;
    const head = Math.min(u(58), h * 0.17);
    const foot = Math.min(u(76), h * 0.24);
    const row = (h - head - foot) / COURSES.length;
    const title = text(this, W / 2, top + head * 0.55, 'Horse Jumps', 24, hex(C.ink), 700).setDepth(41);
    this.objs.push(card(this, W / 2, cy, w, h), title);
    this.objs.push(button(this, W / 2 + w / 2 - u(32), top + head * 0.55, '×', () => this.pick(null), { w: 48, size: 18, fill: 0xeadfc8, color: hex(C.ink) }).setDepth(42));
    COURSES.forEach((c, i) => {
      const open = store.courseOpen(i);
      const on = i === this.course;
      const x = W / 2 - w / 2 + u(14);
      const y = top + head + i * row + u(3);
      const rw = w - u(28);
      const rh = row - u(6);
      const mid = y + rh / 2;
      const g = this.add.graphics().setDepth(41);
      g.fillStyle(on ? C.white : 0xf3e8d0, 1);
      g.fillRoundedRect(x, y, rw, rh, u(14));
      if (on) {
        g.lineStyle(u(3), C.roof, 1);
        g.strokeRoundedRect(x, y, rw, rh, u(14));
      }
      const ph = Math.min(rh - u(12), u(48));
      const pw = ph * 1.25;
      const px = x + u(10);
      g.fillStyle([C.grassA, C.woodsDark, 0xe08fc0][i], open ? 1 : 0.5);
      g.fillRoundedRect(px, mid - ph / 2, pw, ph, u(9));
      this.objs.push(g);
      if (i === 0) this.objs.push(itemIcon(this, 'carrot', px + pw / 2, mid, ph * 0.8).setDepth(41));
      else if (i === 1) {
        const t = this.add.graphics({ x: px + pw / 2 - ph * 0.36, y: mid - ph * 0.3 }).setScale((ph * 0.72) / 48).setDepth(41);
        drawTree(t, 0.3);
        this.objs.push(t);
      } else {
        const m = (a: number, b: number) => [px + pw / 2 + a * ph, mid + b * ph] as const;
        g.fillStyle(C.gold, open ? 1 : 0.6);
        g.fillTriangle(...m(-0.34, 0.26), ...m(-0.34, -0.24), ...m(0, 0.14));
        g.fillTriangle(...m(0.34, 0.26), ...m(0.34, -0.24), ...m(0, 0.14));
        g.fillTriangle(...m(-0.28, 0.26), ...m(0.28, 0.26), ...m(0, -0.32));
      }
      this.objs.push(text(this, px + pw + u(12), mid, c.name, 19, open ? hex(C.ink) : '#7d705b', 700).setOrigin(0, 0.5).setDepth(41));
      const rx = x + rw - u(20);
      const got = store.s.courses?.[c.id]?.shoes ?? 0;
      if (open) for (let j = 0; j < 3; j++) drawShoe(g, rx - (2 - j) * u(27), mid, u(9), !!(got & (1 << j)));
      else {
        g.lineStyle(u(4), 0x7d705b, 1);
        g.beginPath();
        g.arc(rx - u(6), mid - u(4), u(7), Math.PI, 0);
        g.strokePath();
        g.fillStyle(0x7d705b, 1);
        g.fillRoundedRect(rx - u(17), mid - u(4), u(22), u(17), u(4));
      }
      const hit = this.add.zone(x + rw / 2, mid, rw, rh).setDepth(42).setInteractive({ useHandCursor: open });
      hit.on('pointerup', () => {
        unlockAudio();
        if (!open) {
          sfx.nope();
          return this.say(`Finish ${COURSES[i - 1].name} first`);
        }
        sfx.tap();
        this.course = i;
        this.refresh();
      });
      this.objs.push(hit);
    });
    const go = (host: boolean) => {
      unlockAudio();
      sfx.tap();
      this.scene.start('Ride', { horse, course: this.course, host });
    };
    const by = cy + h / 2 - foot / 2;
    if (tog) {
      const bw = (w / u(1) - 40) / 2;
      this.objs.push(button(this, W / 2 - w / 4 + u(3), by, 'Ride', () => go(false), { w: bw, size: 20, fill: 0x3f9a4a }).setDepth(42));
      this.objs.push(button(this, W / 2 + w / 4 - u(3), by, 'Play together', () => go(true), { w: bw, size: 17, fill: 0x2f86b0 }).setDepth(42));
    } else this.objs.push(button(this, W / 2, by, 'Ride', () => go(false), { w: 220, size: 21, fill: 0x3f9a4a }).setDepth(42));
  }
}

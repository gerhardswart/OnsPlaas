import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { button, text, u } from '../ui';
import { Baked, freeze, resFor } from '../art/bake';
import { CRITTERS, Critter, drawCritter, SCARVES } from '../art/characters';
import { drawHorse, drawHorseUp, drawShoe, GALLOP, HORSE_BOX, HORSE_UP_BOX, HorsePose, SEAT, SEAT_UP } from '../art/horse';
import {
  ARCH_BOX, CLOUD_BOX, drawArch, drawCloud, drawFlag, drawHills, drawLane, drawPrint, drawScenery, drawThing, FLAG_BOX, HILLS, LANE, LOOKS, PRINT_BOX, SCENERY, SCENERY_ALPHA, thingBox, thingKey,
} from '../art/ride';
import { ARCH_UP_BOX, drawArchUp, drawPrintUp, drawStretch, drawThingUp, landColor, PRINT_UP_BOX, SLANT, STRETCH, upBox, upKey } from '../art/rideUp';
import { itemIcon } from '../art/icons';
import { BEAT, Course, COURSES, WAGON_H, HorseId, HORSES, horseName, PACE, RideEvent, Runner, Thing } from '../game/ride';
import { RIDE_GIFT } from '../game/state';
import { ItemId } from '../game/items';
import { store } from '../game/store';
import { loadLook } from '../save';
import { Difficulty, settings } from '../settings';
import { audioContext, sfx, unlockAudio } from '../sfx';
import { LiveState, playerOrder } from '../net/live';
import { RideSong } from '../rideMusic';
import { card, leave, Together } from './mini';

export interface RideData {
  horse?: HorseId;
  course?: number;
  /** Start a game together on this horse and course, or join the one that is waiting. */
  host?: boolean;
  join?: boolean;
}

/** A farmer on a horse. */
class Rider {
  readonly c: Phaser.GameObjects.Container;
  private horse: Baked;
  private res: number;

  constructor(scene: Phaser.Scene, private id: HorseId, critter: Critter, private scarf: number, scale: number, private up: boolean) {
    this.res = resFor(scale);
    const box = { x: -12, y: -12, w: 120, h: 120 };
    const seat = up ? SEAT_UP : SEAT;
    const dir = up ? 'up' : 'side';
    const who = new Baked(scene, seat.x, seat.y).show(`rider:${dir}:${critter.kind}:${critter.body}:${scarf}`, box, this.res, (g) => drawCritter(g, critter, scarf, dir, 0));
    who.setArtScale(seat.scale);
    this.horse = new Baked(scene);
    this.c = scene.add.container(0, 0, up ? [this.horse, who] : [who, this.horse]).setScale(scale);
    this.pose('stand');
  }

  pose(p: HorsePose) {
    if (this.up) return void this.horse.show(`horse:up:${this.id}:${p}:${this.scarf}`, HORSE_UP_BOX, this.res, (g) => drawHorseUp(g, this.id, p, this.scarf));
    this.horse.show(`horse:${this.id}:${p}:${this.scarf}`, HORSE_BOX, this.res, (g) => drawHorse(g, this.id, p, this.scarf));
  }

  /** Legs for where it is: galloping on the ground, stretched out in the air. */
  show(beat: number, air: boolean) {
    this.pose(air ? 'jump' : Math.floor(beat * GALLOP) % GALLOP);
  }
}

/** Another farmer in a ride together. */
interface Buddy {
  r: Rider;
  label: Phaser.GameObjects.Text;
  beat: number;
  y: number;
  /** Upright: left (-1) or right (1) of the middle. */
  side: number;
  to: [number, number];
}

/** Something that stands along the lane. */
interface Shown {
  img: Baked;
  x: number;
  y: number;
  /** How far it reaches to each side. */
  half: number;
  thing?: Thing;
  /** Upright: how far beside the middle of the path. */
  side: number;
  /** Knocked over: seconds since. */
  fell?: number;
}

/** A layer of the view that repeats as the horse runs on. `slow` is how fast it goes by. */
interface Layer {
  imgs: Baked[];
  w: number;
  /** How wide one picture is on the screen. */
  px: number;
  slow: number;
}

type Phase = 'lobby' | 'ride' | 'bump' | 'back' | 'pause' | 'home' | 'result';

/** How often positions are shared in a ride together (ms). */
const SEND_MS = 180;
const DEPTH = { sky: 0, cloud: 1, hills: 2, scenery: 3, lane: 4, things: 6, buddy: 8, rider: 9, hud: 30, card: 40 };

/**
 * Horse Jumps: the horse runs by itself, and a tap anywhere makes it jump (holding jumps further). On Easy a bump
 * knocks the thing over and the ride goes on; otherwise the horse goes back to the last flag. Nobody can lose.
 * The running and jumping is in game/ride.ts; this scene shows it, plays the tune and brings home the gift.
 *
 * On an upright screen the horse runs up the screen, so the long side shows the way ahead; on a wide one it runs to the
 * right. The course and the jumping are the same.
 *
 * Together everyone rides on their own screen and sees the other horses, see-through, so nobody is in the way.
 */
export class RideScene extends Phaser.Scene {
  private data0: RideData = {};
  private phase: Phase = 'lobby';
  private course: Course = COURSES[0];
  private horse: HorseId = 'karamel';
  /** When the horse had its carrots: the gift belongs to that meal. */
  private fed = 0;
  private diff: Difficulty = 'normal';
  private run!: Runner;
  private rider: Rider | null = null;
  private song: RideSong | null = null;
  /** Screen pixels for one unit of the world, where the ground is, and how far from the left the horse runs. */
  private z = 1;
  private floor = 0;
  private lead = 130;
  private cam = 0;
  /** An upright screen: the horse runs up it. Otherwise it runs to the right. */
  private up = false;
  private shadow: Baked | null = null;
  private layers: Layer[] = [];
  private shown: Shown[] = [];
  private shoeImgs: Baked[] = [];
  private flagImgs = new Map<number, Baked>();
  private clouds: { img: Baked; x: number }[] = [];
  private view: Phaser.GameObjects.GameObject[] = [];
  private bar: Phaser.GameObjects.Graphics | null = null;
  private barBox = { x: 0, y: 0, w: 1, h: 1 };
  private hudShoes: Baked[] = [];
  private ui: Phaser.GameObjects.GameObject[] = [];
  private wait = 0;
  private from = 0;
  private finger: number | null = null;
  private together: Together | null = null;
  private live: LiveState | null = null;
  private buddies = new Map<string, Buddy>();
  private sendT = 0;
  private lastSent = '';
  private gifts = 0;

  constructor() {
    super('Ride');
  }

  init(data?: RideData) {
    this.data0 = data ?? {};
  }

  create() {
    const d = this.data0;
    this.phase = 'lobby';
    this.live = null;
    this.ui = [];
    this.view = [];
    this.layers = [];
    this.shown = [];
    this.shoeImgs = [];
    this.hudShoes = [];
    this.clouds = [];
    this.flagImgs = new Map();
    this.buddies = new Map();
    this.rider = null;
    this.bar = null;
    this.song = null;
    this.finger = null;
    this.lastSent = '';
    this.sendT = 0;
    this.gifts = 0;
    this.diff = settings.difficulty;
    const l = d.join ? store.live?.ride : undefined;
    this.course = COURSES[l?.course ?? d.course ?? 0] ?? COURSES[0];
    this.horse = d.horse ?? HORSES[l?.horse ?? 0]?.id ?? 'karamel';
    this.fed = store.s.horses?.[this.horse]?.at ?? 0;
    this.newRun();
    this.layout();

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      unlockAudio();
      if (this.input.hitTestPointer(p).length) return;
      this.finger = p.id;
      this.press();
    });
    const up = (p: Phaser.Input.Pointer) => {
      if (p.id !== this.finger) return;
      this.finger = null;
      this.run.release();
    };
    this.input.on('pointerup', up);
    this.input.on('pointerupoutside', up);
    const kb = this.input.keyboard;
    for (const k of ['SPACE', 'UP', 'W']) {
      kb?.on(`keydown-${k}`, (e: KeyboardEvent) => !e.repeat && this.press());
      kb?.on(`keyup-${k}`, () => this.run.release());
    }
    kb?.on('keydown-ESC', () => (this.phase === 'pause' ? this.goOn() : this.phase === 'lobby' || this.phase === 'result' ? this.quit() : this.pause()));
    const onResize = () => this.layout();
    this.scale.on('resize', onResize);
    // Switched to another app: wait here
    const onHide = () => this.pause();
    this.game.events.on('hidden', onHide);
    this.events.once('shutdown', () => {
      this.scale.off('resize', onResize);
      this.game.events.off('hidden', onHide);
      this.song?.stop();
    });

    this.together = new Together(this, 'ride', 'Horse Jumps', {
      onStart: (s) => this.startTogether(s),
      onLive: (s) => this.onLive(s),
      onGone: () => this.gone(),
    });
    if (d.join) void this.together.join();
    else if (d.host) void this.together.host({ ride: { course: COURSES.indexOf(this.course), horse: HORSES.findIndex((h) => h.id === this.horse), fed: this.fed } });
    else this.begin();
  }

  private newRun() {
    this.run = new Runner(this.course, this.diff, (e, i) => this.happened(e, i));
  }

  private get pace() {
    return PACE[this.diff];
  }

  /** Start riding from the beginning. */
  private begin() {
    this.clearUi();
    this.song?.stop();
    this.song = new RideSong(audioContext, this.course.id, this.course.bpm * this.pace, () => settings.music);
    this.phase = 'ride';
    this.layout();
    this.hint(this.course.name, 26, -0.3);
    this.hint('Tap to jump. Hold to jump far.', 19, 0);
    this.hint('Stay down under the leaves!', 19, 0.25);
  }

  private press() {
    if (this.phase === 'ride') this.run.press();
  }

  private clearUi() {
    this.ui.forEach((o) => o.destroy());
    this.ui = [];
  }

  // ---------- The view ----------

  /** Fit everything to the screen, also when a phone is turned halfway through a ride. */
  private layout() {
    const W = this.scale.width;
    const H = this.scale.height;
    const up = (this.up = H > W);
    this.z = up ? Math.min(W / 340, H / 640) : Math.min(W / 900, H / 430);
    this.lead = up ? (H * 0.14) / (SLANT * this.z) : Math.min(230, (W / this.z) * 0.24);
    this.floor = up ? H : H - Math.min(H * 0.2, 90 * this.z);
    this.view.forEach((o) => o.destroy());
    this.view = [];
    this.buddies.forEach((b) => (b.r.c.destroy(), b.label.destroy()));
    this.buddies.clear();
    const keep = <O extends Phaser.GameObjects.GameObject>(o: O) => (this.view.push(o), o);
    const { z } = this;
    const id = this.course.id;
    const res = resFor(z);
    this.shadow = null;
    this.layers = [];
    this.clouds = [];
    if (up) this.landUp(res, keep);
    else this.landWide(res, keep);

    // What stands along the lane
    this.shown = [];
    const put = (key: string, box: { x: number; y: number; w: number; h: number }, draw: (g: Phaser.GameObjects.Graphics) => void, x: number, y = 0, depth = DEPTH.things, thing?: Thing, side = 0) => {
      const img = keep(new Baked(this)).show(key, box, res, draw).setArtScale(z).setDepth(depth);
      this.shown.push({ img, x, y, half: up ? box.h * 1.5 + y : box.w, thing, side, fell: thing && this.run.knocked.has(thing) && thing.kind !== 'water' && thing.kind !== 'wagon' ? 9 : undefined });
      return img;
    };
    for (const t of this.course.things) {
      const lift = t.kind === 'branch' ? 0 : t.base;
      const mid = (t.x0 + t.x1) / 2;
      if (up) put(upKey(t, id), upBox(t), (g) => drawThingUp(g, t, id), mid, lift, DEPTH.things, t);
      else put(thingKey(t, id), thingBox(t), (g) => drawThing(g, t, id), mid, lift, lift ? DEPTH.things + 0.5 : DEPTH.things, t);
    }
    if (this.diff === 'easy') {
      for (const t of this.course.things) {
        if (t.tap == null) continue;
        // Jumping off a wagon starts on top of it
        const on = this.groundAt(t.tap * BEAT);
        if (up) put(`ride:print:up:${t.hold}`, PRINT_UP_BOX, (g) => drawPrintUp(g, t.hold), t.tap * BEAT, on, DEPTH.things + 0.6);
        else put(`ride:print:${t.hold}`, PRINT_BOX, (g) => drawPrint(g, t.hold), t.tap * BEAT, on ? on - 16 : -26, DEPTH.things + 0.6);
      }
    }
    this.flagImgs.clear();
    for (const f of this.run.flags) this.flagImgs.set(f, put(`ride:flag:${this.run.flag >= f}`, FLAG_BOX, (g) => drawFlag(g, this.run.flag >= f), f * BEAT, 0, DEPTH.things, undefined, up ? 112 : 0));
    if (up) put('ride:arch:up', ARCH_UP_BOX, drawArchUp, this.course.end * BEAT);
    else put('ride:arch', ARCH_BOX, drawArch, this.course.end * BEAT);
    this.shoeImgs = this.course.shoes.map((s, i) => {
      const img = put('ride:shoe', { x: -30, y: -30, w: 60, h: 60 }, (g) => drawShoe(g, 0, 0, 18), s.x, s.y, DEPTH.things + 1);
      if (this.run.shoes & (1 << i)) img.setAlpha(0);
      return img;
    });

    const me = loadLook();
    this.rider = new Rider(this, this.horse, CRITTERS[me.critter], SCARVES[me.scarf], z, up);
    keep(this.rider.c.setDepth(DEPTH.rider));
    this.hud(keep);
    if (this.live) this.meet();
    this.place(0);
    if (this.phase === 'pause') this.pauseCard();
    else if (this.phase === 'home') this.waiting();
    else if (this.phase === 'result') this.result();
  }

  /** The view from the side: sky, hills, trees and the lane. */
  private landWide(res: number, keep: <O extends Phaser.GameObjects.GameObject>(o: O) => O) {
    const W = this.scale.width;
    const H = this.scale.height;
    const { z, floor } = this;
    const id = this.course.id;
    const look = LOOKS[id];
    const sky = this.add.graphics();
    sky.fillStyle(look.sky, 1);
    sky.fillRect(0, 0, W, floor);
    if (id !== 'forest') {
      sky.fillStyle(0xffe9a3, 1);
      sky.fillCircle(W * 0.84, Math.max(u(100), floor * 0.24), 28 * z);
    }
    sky.fillStyle(look.soil, 1);
    sky.fillRect(0, floor, W, H - floor);
    keep(freeze(sky, { x: 0, y: 0, w: W, h: H }).setDepth(DEPTH.sky));

    const layer = (key: string, t: { w: number; box: { x: number; y: number; w: number; h: number } }, slow: number, depth: number, draw: (g: Phaser.GameObjects.Graphics) => void, alpha = 1) => {
      const imgs: Baked[] = [];
      // Whole pixels wide, so no line shows where two meet
      const px = Math.round(t.w * z);
      for (let i = 0; i < Math.ceil(W / (t.w * z)) + 1; i++) {
        imgs.push(keep(new Baked(this, 0, floor).show(`ride:${key}:${id}`, t.box, res, draw)).setDepth(depth).setAlpha(alpha));
        imgs[i].setArtScale(px / t.w, z);
      }
      return { imgs, w: t.w, px, slow };
    };
    this.layers = [
      layer('hills', HILLS, 0.15, DEPTH.hills, (g) => drawHills(g, id)),
      layer('scenery', SCENERY, 0.4, DEPTH.scenery, (g) => drawScenery(g, id), SCENERY_ALPHA),
      layer('lane', LANE, 1, DEPTH.lane, (g) => drawLane(g, id)),
    ];
    this.clouds = id === 'forest' ? [] : [0.15, 0.55, 0.95].map((x, i) => {
      const img = keep(new Baked(this, 0, floor * [0.3, 0.42, 0.26][i]).show('ride:cloud', CLOUD_BOX, res, drawCloud)).setArtScale(z * [1.1, 0.8, 0.95][i]);
      return { img: img.setDepth(DEPTH.cloud).setAlpha(0.85), x };
    });
  }

  /** Upright: the path and the land beside it, going down the screen. */
  private landUp(res: number, keep: <O extends Phaser.GameObjects.GameObject>(o: O) => O) {
    const W = this.scale.width;
    const H = this.scale.height;
    const { z } = this;
    const id = this.course.id;
    const g = this.add.graphics();
    g.fillStyle(landColor(id), 1);
    g.fillRect(0, 0, W, H);
    keep(freeze(g, { x: 0, y: 0, w: W, h: H }).setDepth(DEPTH.sky));
    const px = Math.round(STRETCH.box.h * z);
    const imgs: Baked[] = [];
    for (let i = 0; i < Math.ceil(H / px) + 1; i++) {
      imgs.push(keep(new Baked(this, W / 2, 0).show(`ride:stretch:${id}`, STRETCH.box, res, (q) => drawStretch(q, id))).setDepth(DEPTH.lane));
      imgs[i].setArtScale(z, px / STRETCH.box.h);
    }
    this.layers = [{ imgs, w: STRETCH.w, px, slow: 1 }];
    this.shadow = keep(new Baked(this)).show('ride:shadow', { x: -36, y: -12, w: 72, h: 24 }, res, (q) => q.fillStyle(C.shadow, 0.22).fillEllipse(0, 0, 66, 19)).setArtScale(z).setDepth(DEPTH.rider - 0.5);
  }

  private hud(keep: <O extends Phaser.GameObjects.GameObject>(o: O) => O) {
    const W = this.scale.width;
    const g = this.add.graphics();
    const y = u(36);
    g.fillStyle(C.cream, 0.97);
    g.fillCircle(u(36), y, u(24));
    g.fillStyle(C.ink, 1);
    g.fillRoundedRect(u(27), y - u(10), u(6), u(20), u(2));
    g.fillRoundedRect(u(39), y - u(10), u(6), u(20), u(2));
    const pw = u(100);
    g.fillStyle(C.cream, 0.97);
    g.fillRoundedRect(W - u(12) - pw, y - u(22), pw, u(44), u(22));
    this.barBox = { x: u(70), y: y - u(9), w: W - u(70) - pw - u(22), h: u(18) };
    const b = this.barBox;
    g.fillRoundedRect(b.x, b.y, b.w, b.h, b.h / 2);
    keep(freeze(g, { x: 0, y: 0, w: W, h: u(64) }).setDepth(DEPTH.hud));
    this.bar = keep(this.add.graphics()).setDepth(DEPTH.hud + 1);
    this.hudShoes = [0, 1, 2].map((i) => keep(new Baked(this, W - u(12) - pw / 2 + (i - 1) * u(28), y)).setDepth(DEPTH.hud + 1));
    this.showShoes();
    const hit = keep(this.add.zone(u(36), y, u(60), u(60)).setDepth(DEPTH.hud + 1)).setInteractive({ useHandCursor: true });
    hit.on('pointerup', () => (sfx.tap(), this.pause()));
  }

  private showShoes() {
    this.hudShoes.forEach((b, i) => {
      const got = !!(this.run.shoes & (1 << i));
      b.show(`ride:hudshoe:${got}`, { x: -14, y: -14, w: 28, h: 28 }, resFor(u(1)), (g) => drawShoe(g, 0, 0, 9, got)).setArtScale(u(1));
    });
  }

  /** Put everything where it is now. */
  private place(dt: number) {
    const W = this.scale.width;
    const H = this.scale.height;
    const { z, cam, up } = this;
    const sx = (x: number) => (x - cam) * z;
    const shownAt = (x: number, far: number) => (up ? x > -far * z && x < (H / z + far) * z : x > -far * z && x < W + far * z);
    for (const l of this.layers) {
      const off = (((cam * l.slow) % l.w) + l.w) % l.w;
      const x0 = Math.round((-off * l.px) / l.w);
      l.imgs.forEach((m, i) => (up ? m.setY(H - x0 - i * l.px) : m.setX(x0 + i * l.px)));
    }
    for (const c of this.clouds) {
      const span = W + 160 * z;
      c.img.x = ((((c.x * W - cam * z * 0.05) % span) + span) % span) - 80 * z;
    }
    const time = this.time.now;
    for (const s of this.shown) {
      const seen = shownAt(sx(s.x) * (up ? SLANT : 1), s.half);
      s.img.setVisible(seen);
      if (!seen) continue;
      const p = this.at(s.x, s.y);
      s.img.setPosition(p.x + s.side * z, p.y);
      if (up) s.img.setDepth(this.depthUp(s));
      if (s.fell != null) {
        // Knocked over: it tips and slides off the lane
        s.fell += dt;
        const k = Math.min(1, s.fell / 0.5);
        if (up) s.img.setAngle(k * 9).setAlpha(1 - k * 0.65);
        else s.img.setAngle(k * 80).setAlpha(1 - k * 0.5);
        s.img.x += k * (up ? 30 : 60) * z;
      }
    }
    this.shoeImgs.forEach((m, i) => (m.y += Math.sin(time / 260 + i) * 5 * z));
    const r = this.run;
    const c = this.rider?.c;
    if (c && this.phase !== 'bump') {
      const p = this.at(r.x, r.y);
      c.setPosition(p.x, p.y);
      if (this.phase === 'ride' || this.phase === 'home') this.rider!.show(r.beat, !r.grounded);
      if (up) c.setScale(z * (1 + r.y / 1100));
      else c.setAngle(r.grounded ? 0 : Phaser.Math.Clamp(-r.vy / 22, -11, 9));
    }
    const on = this.at(r.x, this.groundAt(r.x));
    this.shadow?.setPosition(on.x, on.y).setArtScale(z * (1 - Math.min(0.4, r.y / 500)));
    const b = this.barBox;
    this.bar?.clear();
    this.bar?.fillStyle(0x3f9a4a, 1);
    this.bar?.fillRoundedRect(b.x + u(3), b.y + u(3), Math.max(b.h - u(6), (b.w - u(6)) * Math.min(1, r.beat / this.course.end)), b.h - u(6), (b.h - u(6)) / 2);
    for (const f of r.flags) {
      this.bar?.fillStyle(r.flag >= f ? C.gold : C.woodDark, 1);
      this.bar?.fillRect(b.x + u(3) + ((b.w - u(6)) * f) / this.course.end - u(1.5), b.y + u(3), u(3), b.h - u(6));
    }
    for (const q of this.buddies.values()) {
      const seen = shownAt(sx(q.beat * BEAT) * (up ? SLANT : 1), 120 + (up ? 150 : 0));
      q.r.c.setVisible(seen);
      q.label.setVisible(seen);
      if (!seen) continue;
      q.r.show(q.beat, q.y > 2 && q.y !== 66);
      const p = this.at(q.beat * BEAT, q.y);
      // Upright the others ride beside you, so they don't hide the way ahead
      const x = p.x + (up ? q.side * 62 * z : 0);
      q.r.c.setPosition(x, p.y);
      q.label.setPosition(x, p.y - (up ? 176 : 138) * z);
    }
  }

  /** Where a spot on the course is on the screen: how far along, and how high above the ground. */
  private at(x: number, y: number) {
    const far = (x - this.cam) * this.z;
    return this.up ? { x: this.scale.width / 2, y: this.floor - far * SLANT - y * this.z } : { x: far, y: this.floor - y * this.z };
  }

  /** How high the ground is: on top of a wagon, or 0. */
  private groundAt(x: number) {
    return this.course.things.some((t) => t.kind === 'wagon' && x > t.x0 - 16 && x < t.x1 + 16) ? WAGON_H : 0;
  }

  /** Upright: what is nearer goes in front, and what the horse has passed is in front of the horse. */
  private depthUp(s: Shown) {
    const t = s.thing;
    const wagon = t?.base && t.kind !== 'branch' ? this.course.things.find((w) => w.kind === 'wagon' && s.x > w.x0 && s.x < w.x1) : t?.kind === 'wagon' ? t : undefined;
    const x = wagon ? wagon.x0 - (t === wagon ? 0 : 1) : s.x;
    const passed = this.run.x > (t?.kind === 'wagon' ? t.x1 + 20 : s.x + 10) && t?.kind !== 'water';
    return (passed ? DEPTH.rider + 1 : DEPTH.things) + (1 - x / (this.course.end * BEAT + 500)) * (t?.kind === 'water' ? 0 : 1.9);
  }

  /** A few words that float over the lane and fade. */
  private hint(msg: string, size: number, row: number) {
    const t = text(this, this.scale.width / 2, this.floor * (0.42 + row * 0.4), msg, size, hex(C.cream), 700).setDepth(DEPTH.hud);
    t.setStroke(hex(0x3a2a1a), u(6));
    t.setWordWrapWidth(this.scale.width - u(30), true);
    this.tweens.add({ targets: t, alpha: 0, delay: 2400, duration: 500, onComplete: () => t.destroy() });
  }

  private dust(x: number, y: number, color: number, n: number, far: number) {
    for (let i = 0; i < n; i++) {
      const r = (2.5 + Math.random() * 3) * this.z;
      const p = this.add.circle(x, y, r, color).setDepth(DEPTH.rider + 1);
      const a = -Math.PI * Math.random();
      this.tweens.add({ targets: p, x: x + Math.cos(a) * far * this.z, y: y + Math.sin(a) * far * 0.8 * this.z, alpha: 0, duration: 350 + Math.random() * 200, onComplete: () => p.destroy() });
    }
  }

  // ---------- Riding ----------

  private happened(e: RideEvent, i: number) {
    const c = this.rider!.c;
    switch (e) {
      case 'jump':
        return sfx.hop();
      case 'land':
        sfx.clop();
        return this.dust(c.x, c.y, 0xe9dcc0, 4, 26);
      case 'bounce':
        return sfx.boing();
      case 'shoe': {
        sfx.ding();
        const m = this.shoeImgs[i];
        this.dust(m.x, m.y, C.gold, 9, 60);
        m.setAlpha(0);
        return this.showShoes();
      }
      case 'flag':
        sfx.made();
        this.flagImgs.get(i)?.show('ride:flag:true', FLAG_BOX, resFor(this.z), (g) => drawFlag(g, true));
        return;
      case 'knock': {
        const t = this.course.things[i];
        if (t.kind === 'water') {
          sfx.splash();
          return this.dust(c.x, this.at(this.run.x, 0).y, C.waterLight, 12, 70);
        }
        if (t.kind === 'wagon') return sfx.clop();
        sfx.thud();
        const s = this.shown.find((q) => q.thing === t);
        if (s) s.fell = 0;
        return;
      }
      case 'splash':
        sfx.splash();
        this.dust(c.x, this.at(this.run.x, 0).y, C.waterLight, 14, 80);
        return this.bump();
      case 'bump':
        sfx.oof();
        this.dust(c.x + 40 * this.z, c.y - 40 * this.z, C.gold, 8, 60);
        return this.bump();
      case 'finish':
        return this.finish();
    }
  }

  /** Oops: a moment to see what happened, then back to the last flag. */
  private bump() {
    this.phase = 'bump';
    this.wait = 0.55;
    this.song?.stop();
    this.rider!.pose('stand');
    const c = this.rider!.c;
    this.tweens.add({ targets: c, angle: -10, ...(this.up ? { y: c.y + 20 * this.z } : { x: c.x - 26 * this.z }), duration: 130, yoyo: true });
    const t = text(this, c.x, c.y - 140 * this.z, 'Oops!', 22, hex(C.cream), 700).setDepth(DEPTH.hud);
    t.setStroke(hex(0x3a2a1a), u(5));
    this.tweens.add({ targets: t, y: t.y - u(18), alpha: 0, delay: 350, duration: 300, onComplete: () => t.destroy() });
  }

  update(_time: number, ms: number) {
    const dt = Math.min(ms / 1000, 0.1);
    const r = this.run;
    const beats = (dt * this.course.bpm * this.pace) / 60;
    if (this.phase === 'ride' || this.phase === 'home' || (this.phase === 'result' && r.x < this.cam + (this.up ? this.scale.height / SLANT : this.scale.width) / this.z + 120)) {
      r.run(beats);
      // Past the finish the horse runs on out of view
      if (this.phase === 'ride') {
        this.cam = r.x - this.lead;
        this.song?.tick(r.beat);
      }
      if (this.phase === 'result') this.rider?.show(r.beat, !r.grounded);
    } else if (this.phase === 'bump') {
      this.wait -= dt;
      if (this.wait <= 0) {
        this.phase = 'back';
        this.wait = 0;
        this.from = this.cam;
        r.back();
      }
    } else if (this.phase === 'back') {
      this.wait = Math.min(1, this.wait + dt / 0.5);
      const k = this.wait * this.wait * (3 - 2 * this.wait);
      this.cam = this.from + (r.x - this.lead - this.from) * k;
      if (this.wait >= 1) this.phase = 'ride';
    } else if (this.phase === 'lobby') this.cam = r.x - this.lead;
    if (this.live) this.share(ms, beats);
    this.place(dt);
  }

  private pause() {
    if (this.phase !== 'ride' && this.phase !== 'bump' && this.phase !== 'back') return;
    if (this.phase !== 'ride') {
      // Put the horse back at its flag first
      this.run.back();
      this.cam = this.run.x - this.lead;
    }
    this.phase = 'pause';
    this.run.release();
    this.song?.stop();
    this.pauseCard();
  }

  private pauseCard() {
    this.clearUi();
    const W = this.scale.width;
    const cy = this.scale.height / 2 + u(16);
    this.ui = [
      card(this, W / 2, cy, u(280), u(216)),
      text(this, W / 2, cy - u(76), 'Whoa!', 24, hex(C.ink), 700).setDepth(41),
      button(this, W / 2, cy - u(18), 'Go on', () => this.goOn(), { w: 210, size: 21, fill: 0x3f9a4a }).setDepth(41),
      button(this, W / 2, cy + u(50), 'Stop riding', () => this.quit(), { w: 210, size: 18, fill: 0xeadfc8, color: hex(C.ink) }).setDepth(41),
    ];
  }

  private goOn() {
    unlockAudio();
    sfx.tap();
    this.clearUi();
    this.phase = 'ride';
  }

  /** Back to the horses when riding alone, or to the farm. */
  private quit() {
    sfx.tap();
    if (this.data0.join || this.phase === 'result' || this.live) {
      // Home already, but not waiting for the others: take the gift for one along
      if (this.live && this.phase === 'home') store.rideGift(this.hostHorse, this.fed, 1);
      return leave(this);
    }
    this.scene.start('Stable', { horse: this.horse, course: COURSES.indexOf(this.course) });
  }

  // ---------- The finish ----------

  private finish() {
    this.song?.stop();
    sfx.fanfare();
    const c = this.rider!.c;
    for (const col of [C.gold, C.roof, C.water, C.flowerPink]) this.dust(c.x + 60 * this.z, c.y - 90 * this.z, col, 6, 120);
    store.courseDone(this.course.id, this.run.shoes, this.horse);
    if (this.live) {
      this.phase = 'home';
      this.waiting();
      void store.liveSet(`home/${this.myKey}`, true);
      return;
    }
    this.gifts = store.rideGift(this.horse, this.fed, 1);
    this.phase = 'result';
    this.time.delayedCall(700, () => this.phase === 'result' && this.result());
  }

  /** Together: home first, waiting for the rest of the family. */
  private waiting() {
    this.clearUi();
    const W = this.scale.width;
    const cy = this.scale.height * 0.4;
    this.ui = [
      card(this, W / 2, cy, Math.min(W - u(32), u(340)), u(150)),
      text(this, W / 2, cy - u(38), 'You are home!', 22, hex(C.ink), 700).setDepth(41),
      text(this, W / 2, cy - u(8), 'Waiting for the others…', 15, hex(0x5b4a36), 600).setDepth(41),
      button(this, W / 2, cy + u(38), 'Leave', () => this.quit(), { w: 140, size: 16, fill: 0xeadfc8, color: hex(C.ink) }).setDepth(41),
    ];
  }

  private result() {
    this.clearUi();
    const W = this.scale.width;
    const H = this.scale.height;
    const w = Math.min(W - u(28), u(400));
    const h = Math.min(u(330), H - u(20));
    const cy = Math.max(h / 2 + u(8), Math.min(H / 2 + u(20), H - h / 2 - u(12)));
    const top = cy - h / 2;
    const at = (k: number) => top + h * k;
    const mid = W / 2;
    this.ui = [card(this, mid, cy, w, h), text(this, mid, at(0.11), `${this.course.name}: home!`, 23, hex(C.ink), 700).setDepth(41)];
    const g = this.add.graphics().setDepth(41);
    for (let i = 0; i < 3; i++) drawShoe(g, mid + (i - 1) * u(52), at(0.27), u(17), !!(this.run.shoes & (1 << i)));
    this.ui.push(g);
    const line = (y: number, s: string, size = 15) => {
      const t = text(this, mid, y, s, size, hex(0x5b4a36), 600).setDepth(41);
      t.setWordWrapWidth(w - u(30), true);
      this.ui.push(t);
    };
    if (this.gifts) {
      const list = Object.entries(RIDE_GIFT) as [ItemId, number][];
      list.forEach(([id, n], i) => {
        const x = mid + (i - (list.length - 1) / 2) * u(120);
        this.ui.push(itemIcon(this, id, x - u(20), at(0.49), u(46)).setDepth(41));
        this.ui.push(text(this, x + u(24), at(0.49), `+${n * this.gifts}`, 20, '#2e7d32', 700).setDepth(41));
      });
      line(at(0.64), this.gifts > 1 ? 'Everyone finished: a double gift!' : `A gift from ${horseName(this.hostHorse)} for the storehouse`);
    } else line(at(0.53), `${horseName(this.hostHorse)} already gave its gift. Feed it again for the next one.`, 16);
    const next = COURSES.indexOf(this.course) + 1;
    const alone = !this.live && store.rideLeft(this.horse) > 0;
    const by = at(0.85);
    if (!alone) {
      this.ui.push(button(this, mid, by, 'Done', () => this.quit(), { w: 200, size: 20, fill: 0x3f9a4a }).setDepth(41));
      return;
    }
    const bw = (w / u(1) - 40) / 2;
    const go = (course: number) => this.scene.restart({ horse: this.horse, course });
    const more = next < COURSES.length;
    this.ui.push(button(this, mid - w / 4 + u(3), by, 'Ride again', () => (sfx.tap(), go(next - 1)), { w: bw, size: 17, fill: more ? 0xeadfc8 : 0x3f9a4a, color: more ? hex(C.ink) : hex(C.cream) }).setDepth(41));
    this.ui.push(button(this, mid + w / 4 - u(3), by, more ? 'Next course' : 'Done', () => (more ? (sfx.tap(), go(next)) : this.quit()), { w: bw, size: 17, fill: more ? 0x3f9a4a : 0xeadfc8, color: more ? hex(C.cream) : hex(C.ink) }).setDepth(41));
    const x = button(this, mid + w / 2 - u(28), top + u(28), '×', () => this.quit(), { w: 48, size: 18, fill: 0xeadfc8, color: hex(C.ink) }).setDepth(41);
    this.ui.push(x);
  }

  // ---------- Together ----------

  private get myKey() {
    return store.remote?.uid ?? '';
  }

  /** The horse that had the carrots: together that is the host's, and its gift is for everyone. */
  private get hostHorse(): HorseId {
    return HORSES[this.live?.ride?.horse ?? -1]?.id ?? this.horse;
  }

  private startTogether(l: LiveState) {
    unlockAudio();
    this.live = l;
    this.diff = l.diff;
    this.course = COURSES[l.ride?.course ?? 0] ?? COURSES[0];
    this.fed = l.ride?.fed ?? 0;
    this.horse = this.horseOf(l, this.myKey);
    this.newRun();
    this.begin();
  }

  /** Everyone gets another horse, as long as there are enough. */
  private horseOf(l: LiveState, uid: string) {
    const i = Math.max(0, playerOrder(l).indexOf(uid));
    return HORSES[((l.ride?.horse ?? 0) + i) % HORSES.length].id;
  }

  /** The other farmers and their horses. */
  private meet() {
    const l = this.live!;
    for (const [uid, b] of this.buddies) {
      if (l.players[uid]) continue;
      b.r.c.destroy();
      b.label.destroy();
      this.buddies.delete(uid);
    }
    for (const [uid, p] of Object.entries(l.players)) {
      if (uid === this.myKey) continue;
      const to = l.pos?.[uid] ?? [0, 0];
      let b = this.buddies.get(uid);
      if (!b) {
        const r = new Rider(this, this.horseOf(l, uid), CRITTERS[p.critter] ?? CRITTERS[0], SCARVES[p.scarf] ?? SCARVES[0], this.z * 0.95, this.up);
        r.c.setDepth(DEPTH.buddy).setAlpha(0.5);
        const label = text(this, 0, 0, p.name, 14, hex(C.cream), 700).setDepth(DEPTH.buddy);
        label.setStroke(hex(0x3a2a1a), u(4));
        b = { r, label, beat: to[0] / 100, y: to[1], side: this.buddies.size % 2 ? -1 : 1, to: [to[0] / 100, to[1]] };
        this.buddies.set(uid, b);
      }
      b.to = [to[0] / 100, to[1]];
    }
  }

  /** Share where this horse is, and move the others along between their messages. */
  private share(ms: number, beats: number) {
    const r = this.run;
    this.sendT -= ms;
    if (this.sendT <= 0 && this.myKey && this.phase !== 'result') {
      this.sendT = SEND_MS;
      const at = JSON.stringify([Math.round(Math.min(r.beat, this.course.end + 12) * 100), Math.round(r.y)]);
      if (at !== this.lastSent) {
        this.lastSent = at;
        void store.liveSet(`pos/${this.myKey}`, JSON.parse(at));
      }
    }
    const k = 1 - Math.exp(-ms / 110);
    for (const b of this.buddies.values()) {
      const off = b.to[0] - b.beat;
      // Close to where it was last seen it gallops on; after a bump it goes back to its flag
      if (off > -0.6 && off < 3) b.beat += Math.max(0, beats * (1 + off * 0.8));
      else b.beat += off * k;
      b.y += (b.to[1] - b.y) * k;
    }
  }

  private onLive(l: LiveState) {
    const before = this.live;
    this.live = l;
    if (this.phase === 'result') return;
    if (before) this.meet();
    if (l.phase === 'done') {
      if (this.phase !== 'home') return;
      this.gifts = l.result?.gifts ?? 0;
      this.phase = 'result';
      return this.result();
    }
    // The host looks out for the last one home
    const home = Object.keys(l.home ?? {});
    if (this.phase !== 'home' || !this.together!.isHost || !Object.keys(l.players).every((id) => l.home?.[id])) return;
    this.phase = 'result';
    this.gifts = store.rideGift(this.hostHorse, this.fed, home.length > 1 ? 2 : 1);
    store.liveEnd({ gifts: this.gifts });
    if (home.length > 1) store.event(`and the family all reached the finish of ${this.course.name} together`);
    this.result();
  }

  /** The game together could not start, or it ended. */
  private gone() {
    if (this.phase === 'result') return;
    if (this.phase === 'home') {
      // The others are gone: still a finished ride
      this.gifts = store.rideGift(this.hostHorse, this.fed, 1);
      this.phase = 'result';
      return this.result();
    }
    if (this.live) {
      // Halfway: just ride on alone
      this.live = null;
      this.buddies.forEach((b) => (b.r.c.destroy(), b.label.destroy()));
      this.buddies.clear();
      return;
    }
    this.time.delayedCall(1800, () => {
      if (this.phase === 'lobby') this.quit();
    });
  }
}

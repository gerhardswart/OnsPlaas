import Phaser from 'phaser';
import { TILE } from '../config';
import { Baked, bake } from '../art/bake';
import { drawCat, drawGift, drawSulkCloud, drawPurrHeart, drawMoodFace, CatPose } from '../art/cats';
import { CatId, catDef, CatDef } from '../game/cats';
import { isSolid, Ground } from '../world/map';
import { farmWalls, headFor, horsePenWalls, outOfPen, penWalls, PEN_CORNERS } from '../world/around';
import { store } from '../game/store';
import { giftReady } from '../game/state';
import { TREATS } from '../game/items';

const T = TILE;
const BOX = { x: -T, y: -T * 1.5, w: T * 2, h: T * 2 };
const WALK = T * 0.9;
const RUN = T * 1.7;
/** A cat that follows a farmer stops this far away, clear of the buttons beside other things, and comes along again from a bit farther. */
const FOLLOW_STOP = T * 2.6;
const FOLLOW_START = T * 3.2;
/** The pen and its fence, for a cat's paws (see `solidAt`). */
const PEN_WALLS = penWalls(8, 4, -4);
const HORSE_WALLS = horsePenWalls(8, 4, -4);
const ALL_WALLS = farmWalls(8, 4, -4);

interface CatView {
  id: CatId;
  def: CatDef;
  g: Baked;
  cloud: Baked;
  gift: Baked;
  /** The bubble over its head with the face for its mood. */
  face: Baked;
  x: number;
  y: number;
  /** Where it is walking to, or null while it rests. */
  to: { x: number; y: number } | null;
  speed: number;
  /** Seconds left resting before it picks a new spot. */
  rest: number;
  asleep: boolean;
  look: 1 | -1;
  walkT: number;
  heartT: number;
}

/** What the cats need to know about the farmer on this screen. */
export interface Watcher {
  x: number;
  y: number;
  /** Seconds since the farmer last moved. */
  still: number;
  /** Buttons are open beside something: a shy cat doesn't creep up now, and a following cat stays out from behind them. */
  busy: boolean;
}

/**
 * The farm cats walking around the farm. Each device moves its own copy of the cats (only their
 * moods are shared), and each cat behaves after its personality: lazy Mielie naps, curious
 * Vlekkie follows farmers, shy Skaduwee keeps away unless you stand still, and so on.
 */
export class FarmCats {
  private views: CatView[] = [];
  /** The cat a farmer is walking to or caring for: it waits for them. */
  held: CatId | null = null;
  /** The cat whose name and mood are shown beside it, so it needs no bubble of its own. */
  named: CatId | null = null;

  constructor(
    private scene: Phaser.Scene,
    private ground: Ground[][],
    private res: number,
  ) {
    this.sync();
  }

  /** Add cats that moved in (they appear at their favourite spot). */
  sync() {
    const here = store.cats();
    for (const id of here) {
      if (this.views.some((v) => v.id === id)) continue;
      const def = catDef(id)!;
      this.views.push({
        id,
        def,
        g: new Baked(this.scene),
        cloud: new Baked(this.scene),
        gift: new Baked(this.scene, (def.home.x + 0.55) * T, (def.home.y + 0.15) * T),
        face: new Baked(this.scene),
        x: def.home.x * T,
        y: def.home.y * T,
        to: null,
        speed: WALK,
        rest: Math.random() * 3,
        asleep: def.personality === 'lazy',
        look: Math.random() < 0.5 ? 1 : -1,
        walkT: 0,
        heartT: 1 + Math.random() * 2,
      });
    }
    for (const v of this.views.filter((x) => !here.includes(x.id))) this.drop(v);
    this.views = this.views.filter((v) => here.includes(v.id));
  }

  private drop(v: CatView) {
    v.g.destroy();
    v.cloud.destroy();
    v.gift.destroy();
    v.face.destroy();
  }

  destroy() {
    this.views.forEach((v) => this.drop(v));
    this.views = [];
  }

  /** The cat under this spot (world units), if any. Generous, so small fingers find it. */
  catAt(wx: number, wy: number): CatId | null {
    let best: CatView | null = null;
    let bd = T * 0.75;
    for (const v of this.views) {
      const d = Math.hypot(wx - v.x, wy - (v.y - T * 0.3));
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best?.id ?? null;
  }

  /** The waiting gift under this spot, if any. */
  giftAt(wx: number, wy: number): CatId | null {
    const now = store.now();
    for (const v of this.views) {
      if (!giftReady(store.s, v.id, now)) continue;
      if (Math.hypot(wx - v.gift.x, wy - (v.gift.y - T * 0.2)) < T * 0.6) return v.id;
    }
    return null;
  }

  /** The waiting gift close enough to this farmer to pick up by walking over it. */
  giftBy(x: number, y: number): CatId | null {
    const now = store.now();
    return this.views.find((v) => Math.hypot(x - v.gift.x, y - v.gift.y) < T * 0.6 && giftReady(store.s, v.id, now))?.id ?? null;
  }

  /** Where a cat's gift lies (world units). */
  giftSpot(id: CatId) {
    const d = catDef(id)!;
    return { x: (d.home.x + 0.55) * T, y: (d.home.y + 0.15) * T };
  }

  /** The cat in front of a farmer who just stopped: close by, and on the side they face. */
  facedBy(x: number, y: number, face: { x: number; y: number }): CatId | null {
    let best: CatId | null = null;
    let bd = T * 1.3;
    for (const v of this.views) {
      const d = Math.hypot(v.x - x, v.y - y);
      if (d >= bd || (d > 4 && ((v.x - x) * face.x + (v.y - y) * face.y) / d < 0.5)) continue;
      bd = d;
      best = v.id;
    }
    return best;
  }

  /** Does this cat come up to farmers by itself? Then being close doesn't mean the farmer wants it. */
  comesAlong(id: CatId) {
    return ['curious', 'greedy', 'shy'].includes(catDef(id)!.personality);
  }

  /** A shy cat that crept up to a farmer standing still. */
  creptUp(me: Omit<Watcher, 'busy'>): CatId | null {
    if (me.still < 2) return null;
    return this.views.find((v) => v.def.personality === 'shy' && !v.to && Math.hypot(v.x - me.x, v.y - me.y) < T * 1.7)?.id ?? null;
  }

  /** Where a cat is now (world units). */
  where(id: CatId) {
    const v = this.views.find((x) => x.id === id);
    return v ? { x: v.x, y: v.y } : null;
  }

  /** Make a cat stop and look at the farmer for a moment (after a pet or a treat). */
  /** Where a cat is now. */
  at(id: CatId) {
    return this.views.find((v) => v.id === id) ?? null;
  }

  greet(id: CatId, fx: number) {
    const v = this.views.find((x) => x.id === id);
    if (!v) return;
    v.to = null;
    v.asleep = false;
    v.rest = 3;
    v.look = fx < v.x ? -1 : 1;
    this.hearts(v, 3);
  }

  update(dt: number, time: number, me: Watcher) {
    const now = store.now();
    const anyTreat = TREATS.some((t) => store.s.store[t] > 0);
    for (const v of this.views) {
      const mood = store.mood(v.id);
      this.think(v, dt, mood, me, anyTreat);
      this.move(v, dt);
      // The picture: walking, sitting or asleep, with the face for its mood
      const pose: CatPose = v.to ? (Math.floor(v.walkT) % 2 ? 'walk1' : 'walk0') : v.asleep ? 'sleep' : 'sit';
      v.g.show(`farmcat:${v.id}:${pose}:${mood}`, BOX, this.res, (g) => drawCat(g, v.def.coat, pose, mood));
      v.g.setArtScale(v.look * 1.15, 1.15).setPosition(v.x, v.y).setDepth(v.y);
      // A sulky cat has a little cloud over its head
      const top = pose === 'sit' ? T * 0.85 : T * 0.6;
      if (mood === 0 && this.named !== v.id) {
        v.cloud.show('cat:cloud', { x: -12, y: -8, w: 24, h: 20 }, this.res, drawSulkCloud);
        v.cloud.setPosition(v.x, v.y - top + Math.sin(time / 400) * 2).setDepth(v.y + 1);
      } else v.cloud.hide();
      // Any other cat shows the face for its mood in a bubble
      if (mood > 0 && this.named !== v.id) {
        v.face.show(`cat:face:${mood}`, { x: -15, y: -36, w: 30, h: 38 }, this.res, (g) => drawMoodBubble(g, mood));
        v.face.setPosition(v.x, v.y - top - 4).setDepth(v.y + 1);
      } else v.face.hide();
      // A gift by its spot when it is happy
      if (giftReady(store.s, v.id, now)) {
        v.gift.show('cat:gift', { x: -10, y: -20, w: 20, h: 22 }, this.res, drawGift);
        v.gift.y = (v.def.home.y + 0.15) * T - Math.abs(Math.sin(time / 300)) * 2;
        v.gift.setDepth(v.gift.y);
      } else v.gift.hide();
      // A purring cat sends up little hearts
      if (mood === 4) {
        v.heartT -= dt;
        if (v.heartT <= 0) {
          v.heartT = 2.2 + Math.random() * 1.5;
          this.hearts(v, 1);
        }
      }
    }
  }

  private hearts(v: CatView, n: number) {
    const key = bake(this.scene, 'cat:heart', { x: -6, y: -6, w: 12, h: 12 }, this.res, (g) => drawPurrHeart(g, 8));
    for (let i = 0; i < n; i++) {
      const h = this.scene.add.image(v.x + (Math.random() - 0.5) * 10, v.y - T * 0.6, key).setDepth(v.y + 2).setScale(1 / (this.res || 1));
      this.scene.tweens.add({
        targets: h,
        y: h.y - T * 0.6,
        x: h.x + (Math.random() - 0.5) * 14,
        alpha: { from: 1, to: 0 },
        delay: i * 220,
        duration: 1300,
        onComplete: () => h.destroy(),
      });
    }
  }

  /** Decide where the cat goes next, after its personality. */
  private think(v: CatView, dt: number, mood: number, me: Watcher, anyTreat: boolean) {
    const p = v.def.personality;
    const home = { x: v.def.home.x * T, y: v.def.home.y * T };
    const dMe = Math.hypot(me.x - v.x, me.y - v.y);
    // Someone is coming to care for it: wait for them and look their way
    if (this.held === v.id) {
      v.to = null;
      v.asleep = false;
      v.rest = 1.5;
      if (Math.abs(me.x - v.x) > 4) v.look = me.x < v.x ? -1 : 1;
      return;
    }
    // A sulky cat sits where it is and grumbles until someone cheers it up
    if (mood === 0) {
      v.to = null;
      v.asleep = false;
      return;
    }
    // Following: curious cats follow farmers nearby, and a greedy cat follows when the family has treats
    const follows = (p === 'curious' && dMe < T * 6) || (p === 'greedy' && anyTreat && dMe < T * 4.5);
    if (follows) {
      v.asleep = false;
      if (me.busy && v.y > me.y + T * 0.3) {
        // The buttons are below the farmer: wait beside them instead
        const side = v.x < me.x ? -1 : 1;
        const x = [side, -side].map((s) => me.x + s * FOLLOW_STOP).find((tx) => !this.solidAt(tx, me.y));
        if (x != null) {
          v.to = { x, y: me.y };
          v.speed = RUN;
          return;
        }
      }
      if (dMe > (v.to ? FOLLOW_STOP : FOLLOW_START)) {
        const k = (FOLLOW_STOP - T * 0.1) / dMe;
        v.to = { x: me.x + (v.x - me.x) * k, y: me.y + (v.y - me.y) * k };
        v.speed = dMe > T * 4 ? RUN : WALK;
      } else if (v.to) {
        v.to = null;
        v.look = me.x < v.x ? -1 : 1;
        v.rest = 1.5;
      }
      return;
    }
    // A shy cat slips away from a farmer on the move, and creeps closer to one standing still
    if (p === 'shy' && dMe < T * 4) {
      v.asleep = false;
      if (me.still < 1.5 && dMe < T * 3) {
        const a = Math.atan2(v.y - me.y, v.x - me.x);
        const tx = v.x + Math.cos(a) * T * 2;
        const ty = v.y + Math.sin(a) * T * 2;
        if (!this.solidAt(tx, ty)) {
          v.to = { x: tx, y: ty };
          v.speed = RUN;
          return;
        }
      } else if (me.still > 2 && !me.busy && dMe > T * 1.6) {
        v.to = { x: me.x + (v.x < me.x ? -1 : 1) * T * 1.3, y: me.y };
        v.speed = WALK * 0.6;
        return;
      }
    }
    if (v.to) return;
    v.rest -= dt;
    if (v.rest > 0) return;
    // Rest is over: wander a little near its spot (lazy and proud cats mostly stay put)
    const roam = p === 'lazy' ? 1.2 : p === 'proud' ? 1 : p === 'shy' ? 1.6 : 2.6;
    const stay = p === 'lazy' ? 0.65 : p === 'proud' ? 0.5 : 0.25;
    if (Math.random() < stay) {
      v.rest = 3 + Math.random() * 5;
      v.asleep = p === 'lazy' || Math.random() < 0.25;
      return;
    }
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * roam * T;
      const tx = home.x + Math.cos(a) * r;
      const ty = home.y + Math.sin(a) * r * 0.7;
      if (this.solidAt(tx, ty)) continue;
      v.to = { x: tx, y: ty };
      v.speed = WALK;
      v.asleep = false;
      break;
    }
    v.rest = 2 + Math.random() * 4;
  }

  private move(v: CatView, dt: number) {
    if (!v.to) {
      v.walkT = 0;
      return;
    }
    const out = outOfPen(PEN_WALLS, v.to.x, v.to.y);
    const end = outOfPen(HORSE_WALLS, out.x, out.y);
    if (Math.hypot(end.x - v.x, end.y - v.y) < 2) {
      v.to = null;
      return;
    }
    // Straight there, or around the animal pen when it is in the way
    const to = headFor(ALL_WALLS, PEN_CORNERS, v.x, v.y, end);
    const dx = to.x - v.x;
    const dy = to.y - v.y;
    const d = Math.hypot(dx, dy) || 1;
    const step = Math.min(d, v.speed * dt);
    const nx = v.x + (dx / d) * step;
    const ny = v.y + (dy / d) * step;
    if (this.solidAt(nx, ny)) {
      // Something in the way: give up and rest here
      v.to = null;
      v.rest = 1 + Math.random() * 2;
      return;
    }
    v.x = nx;
    v.y = ny;
    if (Math.abs(dx) > 1) v.look = dx < 0 ? -1 : 1;
    v.walkT += dt * (v.speed > WALK ? 10 : 6);
  }

  private solidAt(x: number, y: number) {
    const ty = Math.floor((y - 4) / T);
    return [-8, 0, 8].some((ox) => isSolid(this.ground, Math.floor((x + ox) / T), ty));
  }
}

/** A little speech bubble with a mood face in it, its tip at (0, 0). */
function drawMoodBubble(g: Phaser.GameObjects.Graphics, mood: number) {
  g.fillStyle(0xfffaf0, 1);
  g.fillCircle(0, -20, 14);
  g.fillTriangle(-5, -8, 5, -8, 0, 0);
  drawMoodFace(g, 0, -20, 21, mood);
}

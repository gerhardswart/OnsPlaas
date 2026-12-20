import Phaser from 'phaser';
import { C } from './palette';
import { Baked, resFor } from './bake';

/**
 * Player characters: original animal-folk farmers, drawn from simple shapes.
 * Each one is drawn into a Graphics object inside a 96 x 96 box with the feet
 * at (48, 88). Callers scale the Graphics to the size they need.
 */

export type CritterKind = 'bunny' | 'fox' | 'hedgehog' | 'frog' | 'cat';
export type Dir = 'down' | 'up' | 'side';

export interface Critter {
  kind: CritterKind;
  name: string;
  body: number;
  belly: number;
  dark: number;
  accent: number;
}

export const CRITTERS: Critter[] = [
  { kind: 'bunny', name: 'Bunny', body: 0xf3e6d4, belly: 0xfffaf2, dark: 0xc9b49a, accent: 0xf4a9bb },
  { kind: 'fox', name: 'Fox', body: 0xe98a3f, belly: 0xfff4e4, dark: 0xb85f22, accent: 0x3a2a1a },
  { kind: 'hedgehog', name: 'Hedgehog', body: 0xe0bd92, belly: 0xf6e3c8, dark: 0x6b4a2f, accent: 0x5b3d27 },
  { kind: 'frog', name: 'Frog', body: 0x7cc35a, belly: 0xeaf7cf, dark: 0x4f8f37, accent: 0xeaf7cf },
  // New farmers go at the end: saved looks and other players refer to a farmer by its index.
  { kind: 'cat', name: 'Cat', body: 0xf2a04e, belly: 0xfff1dc, dark: 0xc96f28, accent: 0xf4a9bb },
];

/** Scarf colours (red, blue, yellow, purple, teal, pink, orange). Each player picks one so everyone can spot themselves on a shared farm. */
export const SCARVES = [0xe0533d, 0x3d7fe0, 0xe8b52f, 0x9a5ee0, 0x2fa58a, 0xf07fb0, 0xf5821f];
// New colours go at the end: saved looks and other players refer to a scarf by its index.

/** The box the art is drawn in, and where the feet are. */
export const BOX = 96;
export const FEET = { x: 48, y: 88 };

type G = Phaser.GameObjects.Graphics;

function spikes(g: G, cx: number, cy: number, rOut: number, rIn: number, n: number, from = 0, to = Math.PI * 2) {
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const a = from + ((to - from) * i) / n;
    const r = i % 2 ? rIn : rOut;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  pts.push({ x: cx, y: cy });
  g.fillPoints(pts as Phaser.Math.Vector2[], true);
}

/** A thick curved cat tail along a cubic curve [x0, y0, cx1, cy1, cx2, cy2, x1, y1], with a dark tip. */
function catTail(g: G, c: Critter, p: number[]) {
  const curve = new Phaser.Curves.CubicBezier(
    new Phaser.Math.Vector2(p[0], p[1]),
    new Phaser.Math.Vector2(p[2], p[3]),
    new Phaser.Math.Vector2(p[4], p[5]),
    new Phaser.Math.Vector2(p[6], p[7]),
  );
  const pts = curve.getPoints(16);
  g.fillStyle(c.body, 1);
  pts.forEach((q) => g.fillCircle(q.x, q.y, 5));
  g.fillStyle(c.dark, 1);
  g.fillCircle(p[6], p[7], 5.5);
}

/**
 * Draw one critter. `frame` 0 or 1 alternates the feet while walking.
 * 'side' faces right: flip the Graphics on x for left.
 */
export function drawCritter(g: G, c: Critter, scarf: number, dir: Dir, frame: number) {
  g.clear();
  const step = frame ? 4 : -4;
  const side = dir === 'side';
  const back = dir === 'up';

  // Shadow
  g.fillStyle(C.shadow, 0.18);
  g.fillEllipse(48, 88, 50, 14);

  // Feet
  g.fillStyle(c.dark, 1);
  if (side) {
    g.fillEllipse(42 + step, 84, 16, 10);
    g.fillEllipse(56 - step, 84, 16, 10);
  } else {
    g.fillEllipse(38, 84 + step / 2, 16, 10);
    g.fillEllipse(58, 84 - step / 2, 16, 10);
  }

  // Fox tail sits behind the body
  if (c.kind === 'fox' && !back) {
    g.fillStyle(c.body, 1);
    if (side) {
      g.fillEllipse(22, 64, 30, 16);
      g.fillStyle(c.belly, 1);
      g.fillEllipse(11, 62, 12, 10);
    } else {
      g.fillEllipse(72, 70, 22, 14);
      g.fillStyle(c.belly, 1);
      g.fillEllipse(80, 68, 9, 8);
    }
  }

  // Ginger cat tail curls up behind the body (it shows on the other side from behind)
  if (c.kind === 'cat') {
    if (back) catTail(g, c, [54, 84, 86, 86, 92, 56, 80, 44]);
    else if (side) catTail(g, c, [32, 76, 8, 78, 6, 48, 18, 38]);
    else catTail(g, c, [62, 80, 88, 82, 92, 54, 80, 44]);
  }

  // Hedgehog spikes behind head and body
  if (c.kind === 'hedgehog') {
    g.fillStyle(c.dark, 1);
    if (side) spikes(g, 42, 52, 36, 26, 22, Math.PI * 0.55, Math.PI * 1.85);
    else spikes(g, 48, 50, 36, 27, 24, Math.PI * 0.9, Math.PI * 2.1);
  }

  // Body
  g.fillStyle(c.body, 1);
  g.fillEllipse(48, 68, 44, 40);
  if (!back) {
    g.fillStyle(c.belly, 1);
    if (side) g.fillEllipse(56, 70, 18, 24);
    else g.fillEllipse(48, 72, 26, 24);
  }

  // Ginger cat stripes on the body
  if (c.kind === 'cat') {
    g.fillStyle(c.dark, 1);
    if (back) {
      for (const y of [64, 72, 80]) g.fillRoundedRect(36, y - 2, 24, 4, 2);
    } else if (side) {
      for (const y of [62, 70, 78]) g.fillRoundedRect(30, y - 2, 14, 4, 2);
    } else {
      for (const y of [64, 74]) {
        g.fillRoundedRect(27, y - 2, 9, 4, 2);
        g.fillRoundedRect(60, y - 2, 9, 4, 2);
      }
    }
  }

  // Scarf
  g.fillStyle(scarf, 1);
  g.fillEllipse(48, 53, 40, 12);
  if (!back) {
    g.fillRoundedRect(side ? 36 : 54, 52, 8, 14, 3);
  } else {
    g.fillRoundedRect(44, 52, 8, 12, 3);
  }

  // Ears
  if (c.kind === 'bunny') {
    const ears = side ? [43, 52] : [40, 56];
    ears.forEach((x, i) => {
      g.fillStyle(c.body, 1);
      g.fillEllipse(x, 15 + i * (side ? 2 : 0), 12, 32);
      if (!back) {
        g.fillStyle(c.accent, 1);
        g.fillEllipse(x, 16 + i * (side ? 2 : 0), 6, 22);
      }
    });
  }
  if (c.kind === 'fox') {
    g.fillStyle(c.body, 1);
    if (side) {
      g.fillTriangle(40, 30, 46, 6, 58, 26);
      g.fillStyle(c.accent, 1);
      g.fillTriangle(43, 16, 46, 6, 50, 14);
    } else {
      g.fillTriangle(30, 32, 33, 6, 47, 24);
      g.fillTriangle(66, 32, 63, 6, 49, 24);
      g.fillStyle(c.accent, 1);
      g.fillTriangle(31, 14, 33, 6, 37, 12);
      g.fillTriangle(65, 14, 63, 6, 59, 12);
    }
  }

  if (c.kind === 'cat') {
    g.fillStyle(c.body, 1);
    if (side) {
      g.fillTriangle(36, 28, 42, 6, 56, 24);
      if (!back) {
        g.fillStyle(c.accent, 1);
        g.fillTriangle(40, 23, 42, 12, 50, 21);
      }
    } else {
      g.fillTriangle(29, 32, 32, 13, 46, 24);
      g.fillTriangle(67, 32, 64, 13, 50, 24);
      if (!back) {
        g.fillStyle(c.accent, 1);
        g.fillTriangle(33, 27, 34, 18, 41, 24);
        g.fillTriangle(63, 27, 62, 18, 55, 24);
      }
    }
  }

  // Head
  const hx = side ? 50 : 48;
  g.fillStyle(c.body, 1);
  g.fillCircle(hx, 38, 19);

  // Ginger cat stripes on the forehead
  if (c.kind === 'cat') {
    g.fillStyle(c.dark, 1);
    for (const dx of [-6, 0, 6]) g.fillRoundedRect(hx + dx - 1.5, back ? 30 : 21, 3, 8, 1.5);
  }

  // Frog eye bumps
  if (c.kind === 'frog') {
    g.fillStyle(c.body, 1);
    if (side) g.fillCircle(55, 23, 9);
    else {
      g.fillCircle(39, 24, 9);
      g.fillCircle(57, 24, 9);
    }
  }

  if (back) return;

  // Face
  const eye = C.ink;
  if (side) {
    if (c.kind === 'fox' || c.kind === 'hedgehog' || c.kind === 'cat') {
      g.fillStyle(c.kind === 'hedgehog' ? 0xf0dcc0 : c.belly, 1);
      g.fillEllipse(62, 44, c.kind === 'cat' ? 14 : 18, c.kind === 'cat' ? 11 : 13);
    }
    if (c.kind === 'cat') {
      g.lineStyle(1.5, c.dark, 1);
      g.lineBetween(62, 46, 74, 44);
      g.lineBetween(62, 48, 74, 50);
    }
    if (c.kind === 'frog') {
      g.fillStyle(C.white, 1);
      g.fillCircle(56, 22, 6);
      g.fillStyle(eye, 1);
      g.fillCircle(58, 22, 3);
      g.lineStyle(2, eye, 1);
      g.beginPath();
      g.arc(60, 42, 7, 0.2, 1.6);
      g.strokePath();
    } else {
      g.fillStyle(eye, 1);
      g.fillCircle(58, 36, 3);
      g.fillStyle(c.kind === 'bunny' || c.kind === 'cat' ? 0xe5899e : eye, 1);
      g.fillCircle(c.kind === 'cat' ? 67 : 69, 42, 2.6);
    }
    g.fillStyle(0xf07882, 0.45);
    g.fillCircle(54, 45, 4);
    return;
  }

  if (c.kind === 'fox' || c.kind === 'hedgehog' || c.kind === 'cat') {
    g.fillStyle(c.kind === 'hedgehog' ? 0xf0dcc0 : c.belly, 1);
    g.fillEllipse(48, 46, c.kind === 'cat' ? 18 : 22, c.kind === 'cat' ? 12 : 14);
  }
  if (c.kind === 'cat') {
    g.lineStyle(1.5, c.dark, 1);
    g.lineBetween(40, 45, 28, 43);
    g.lineBetween(40, 47, 28, 49);
    g.lineBetween(56, 45, 68, 43);
    g.lineBetween(56, 47, 68, 49);
  }
  if (c.kind === 'frog') {
    g.fillStyle(C.white, 1);
    g.fillCircle(39, 23, 6);
    g.fillCircle(57, 23, 6);
    g.fillStyle(eye, 1);
    g.fillCircle(39, 24, 3);
    g.fillCircle(57, 24, 3);
    g.lineStyle(2, eye, 1);
    g.beginPath();
    g.arc(48, 40, 8, 0.35, Math.PI - 0.35);
    g.strokePath();
  } else {
    g.fillStyle(eye, 1);
    g.fillCircle(41, 37, 3);
    g.fillCircle(55, 37, 3);
    g.fillStyle(c.kind === 'bunny' || c.kind === 'cat' ? 0xe5899e : eye, 1);
    g.fillCircle(48, 43, c.kind === 'bunny' || c.kind === 'cat' ? 2.6 : 3);
  }
  g.fillStyle(0xf07882, 0.45);
  g.fillCircle(36, 44, 4);
  g.fillCircle(60, 44, 4);
}

/** The 96 box with room for ears, tails and spikes that reach past it. */
const CRITTER_BOX = { x: -16, y: -24, w: BOX + 32, h: BOX + 28 };

/**
 * A critter you can place in the world. Shows baked art (one texture per look, direction and walk frame,
 * shared by every critter that looks the same) and only switches it when the direction or frame changes.
 */
export class CritterSprite {
  readonly g: Baked;
  /** Texture pixels per art unit: enough for the size it is shown at, with the scene's camera zoom. */
  private res: number;
  private dir: Dir = 'down';
  private left = false;
  private frame = 0;
  private walkT = 0;
  private bob = 0;

  constructor(
    scene: Phaser.Scene,
    public x: number,
    public y: number,
    public critter: Critter,
    public scarf: number,
    /** On-screen width of the 96 box, in world units. */
    public size: number,
  ) {
    this.res = resFor((size / BOX) * scene.cameras.main.zoom);
    this.g = new Baked(scene);
    this.redraw();
    this.place();
  }

  setLook(critter: Critter, scarf: number) {
    this.critter = critter;
    this.scarf = scarf;
    this.redraw();
  }

  /** Update facing and walk animation from a movement vector (any length). */
  move(dx: number, dy: number, dtSec: number) {
    const moving = Math.abs(dx) + Math.abs(dy) > 0.001;
    let dir = this.dir;
    let left = this.left;
    if (moving) {
      if (Math.abs(dx) > Math.abs(dy)) {
        dir = 'side';
        left = dx < 0;
      } else dir = dy < 0 ? 'up' : 'down';
      this.walkT += dtSec * 8;
    } else this.walkT = 0;
    const frame = Math.floor(this.walkT) % 2;
    this.bob = moving ? Math.abs(Math.sin(this.walkT * Math.PI)) * 3 : 0;
    if (dir !== this.dir || left !== this.left || frame !== this.frame) {
      this.dir = dir;
      this.left = left;
      this.frame = frame;
      this.redraw();
    }
    this.place();
  }

  /** The direction the critter is looking, as a unit step. */
  get facing() {
    if (this.dir === 'side') return { x: this.left ? -1 : 1, y: 0 };
    return { x: 0, y: this.dir === 'up' ? -1 : 1 };
  }

  /** Turn to look toward a world point. */
  lookAt(px: number, py: number) {
    const dx = px - this.x;
    const dy = py - this.y;
    if (Math.abs(dx) > Math.abs(dy)) this.face('side', dx < 0);
    else this.face(dy < 0 ? 'up' : 'down');
    this.place();
  }

  face(dir: Dir, left = false) {
    this.dir = dir;
    this.left = left;
    this.redraw();
  }

  redraw() {
    const { critter: c, scarf, dir, frame } = this;
    this.g.show(`critter:${c.kind}:${c.body}:${c.belly}:${c.dark}:${c.accent}:${scarf}:${dir}:${frame}`, CRITTER_BOX, this.res, (g) => drawCritter(g, c, scarf, dir, frame));
  }

  place() {
    const s = this.size / BOX;
    const flip = this.dir === 'side' && this.left ? -1 : 1;
    this.g.setArtScale(s * flip, s);
    this.g.setPosition(this.x - FEET.x * s * flip, this.y - FEET.y * s - this.bob);
    this.g.setDepth(this.y);
  }

  destroy() {
    this.g.destroy();
  }
}

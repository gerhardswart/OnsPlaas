import Phaser from 'phaser';
import { C } from './art/palette';
import { u } from './ui';

/** The joystick circle, in CSS pixels: its size and the wiggle it ignores. */
const STICK_R = 54;
const STICK_DEAD = 8;

/**
 * A floating joystick for screens drawn without camera zoom (the mini games):
 * a finger or mouse goes down anywhere and the circle appears there; dragging pushes the knob.
 * Feed it the scene's pointer events, read `dir()` each frame and call `draw()`.
 */
export class Joystick {
  private s: { id: number; sx: number; sy: number; x: number; y: number; t0: number; moved: boolean } | null = null;
  private g: Phaser.GameObjects.Graphics;

  constructor(private scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(40000);
  }

  get active() {
    return !!this.s;
  }

  down(p: Phaser.Input.Pointer) {
    if (this.s) return;
    this.s = { id: p.id, sx: p.x, sy: p.y, x: p.x, y: p.y, t0: this.scene.time.now, moved: false };
  }

  move(p: Phaser.Input.Pointer) {
    const s = this.s;
    if (!s || p.id !== s.id) return;
    s.x = p.x;
    s.y = p.y;
    const dx = s.x - s.sx;
    const dy = s.y - s.sy;
    const d = Math.hypot(dx, dy);
    if (d > u(STICK_DEAD)) s.moved = true;
    // Pulled past the edge: the circle follows the finger
    const R = u(STICK_R);
    if (d > R) {
      s.sx += (dx / d) * (d - R);
      s.sy += (dy / d) * (d - R);
    }
  }

  up(p: Phaser.Input.Pointer) {
    if (this.s && p.id === this.s.id) this.release();
  }

  release() {
    this.s = null;
    this.g.clear();
  }

  /** Which way (and how hard, 0 to 1) the stick is pushed, or null when it is not held. */
  dir() {
    const s = this.s;
    if (!s || !s.moved) return null;
    const dx = s.x - s.sx;
    const dy = s.y - s.sy;
    const d = Math.hypot(dx, dy);
    const dead = u(STICK_DEAD);
    if (d <= dead) return { x: 0, y: 0 };
    // Most of the circle is full speed, so small hands do not have to stretch
    const pace = Math.min(1, (d - dead) / (u(STICK_R) * 0.6 - dead));
    return { x: (dx / d) * pace, y: (dy / d) * pace };
  }

  draw() {
    const g = this.g;
    g.clear();
    const s = this.s;
    if (!s || (!s.moved && this.scene.time.now - s.t0 < 120)) return;
    const R = u(STICK_R);
    let kx = s.x - s.sx;
    let ky = s.y - s.sy;
    const d = Math.hypot(kx, ky);
    if (d > R) {
      kx = (kx / d) * R;
      ky = (ky / d) * R;
    }
    g.fillStyle(C.ink, 0.22);
    g.fillCircle(s.sx, s.sy, R);
    g.lineStyle(u(3), C.cream, 0.85);
    g.strokeCircle(s.sx, s.sy, R);
    g.fillStyle(0x000000, 0.18);
    g.fillCircle(s.sx + kx, s.sy + ky + u(3), R * 0.45);
    g.fillStyle(C.cream, 0.95);
    g.fillCircle(s.sx + kx, s.sy + ky, R * 0.45);
  }
}

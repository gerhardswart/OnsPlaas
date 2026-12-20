import Phaser from 'phaser';
import { C } from './palette';
import type { CatCoat } from '../game/cats';

/**
 * The farm cats: small four-legged cats, feet at local (0, 0), facing right (flip for left).
 * Poses: walking (two frames), sitting and curled up asleep. The face shows the mood.
 * Bake these with art/bake.ts: each look is drawn once and shown as an Image.
 */
type G = Phaser.GameObjects.Graphics;
export type CatPose = 'walk0' | 'walk1' | 'sit' | 'sleep';

const PINK = 0xf4a9bb;

function tail(g: G, coat: CatCoat, p: number[], r = 2.6) {
  const curve = new Phaser.Curves.CubicBezier(
    new Phaser.Math.Vector2(p[0], p[1]),
    new Phaser.Math.Vector2(p[2], p[3]),
    new Phaser.Math.Vector2(p[4], p[5]),
    new Phaser.Math.Vector2(p[6], p[7]),
  );
  const pts = curve.getPoints(18);
  g.fillStyle(coat.body, 1);
  pts.forEach((q) => g.fillCircle(q.x, q.y, r));
  g.fillStyle(coat.pattern === 'plain' || coat.pattern === 'bib' ? coat.body : coat.dark, 1);
  pts.slice(-4).forEach((q) => g.fillCircle(q.x, q.y, r));
}

/** Ears and face on a head centred at (hx, hy) with radius r. `mood` 0 Sulky to 4 Purring. */
function head(g: G, coat: CatCoat, hx: number, hy: number, r: number, mood: number, asleep = false) {
  // Ears
  g.fillStyle(coat.pattern === 'patches' ? coat.dark : coat.body, 1);
  g.fillTriangle(hx - r * 0.95, hy - r * 0.35, hx - r * 0.75, hy - r * 1.45, hx - r * 0.1, hy - r * 0.85);
  g.fillStyle(coat.body, 1);
  g.fillTriangle(hx + r * 0.95, hy - r * 0.35, hx + r * 0.75, hy - r * 1.45, hx + r * 0.1, hy - r * 0.85);
  g.fillStyle(PINK, 1);
  g.fillTriangle(hx - r * 0.75, hy - r * 0.55, hx - r * 0.68, hy - r * 1.15, hx - r * 0.3, hy - r * 0.8);
  g.fillTriangle(hx + r * 0.75, hy - r * 0.55, hx + r * 0.68, hy - r * 1.15, hx + r * 0.3, hy - r * 0.8);
  // Head
  g.fillStyle(coat.body, 1);
  g.fillCircle(hx, hy, r);
  if (coat.pattern === 'tabby') {
    g.fillStyle(coat.dark, 1);
    g.fillRect(hx - r * 0.08, hy - r * 0.95, r * 0.16, r * 0.45);
    g.fillRect(hx - r * 0.42, hy - r * 0.85, r * 0.14, r * 0.35);
    g.fillRect(hx + r * 0.28, hy - r * 0.85, r * 0.14, r * 0.35);
  }
  if (coat.pattern === 'patches') {
    g.fillStyle(coat.dark, 1);
    g.fillEllipse(hx - r * 0.45, hy - r * 0.45, r * 0.9, r * 0.75);
  }
  // Muzzle
  g.fillStyle(coat.belly, 1);
  g.fillEllipse(hx, hy + r * 0.38, r * 1.05, r * 0.7);
  g.fillStyle(PINK, 1);
  g.fillTriangle(hx - r * 0.14, hy + r * 0.12, hx + r * 0.14, hy + r * 0.12, hx, hy + r * 0.3);
  const ex = r * 0.42;
  const ey = hy - r * 0.08;
  if (asleep || mood === 4) {
    // Closed, content eyes
    g.lineStyle(Math.max(1, r * 0.14), C.ink, 1);
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.arc(hx + sx * ex, ey + (asleep ? -r * 0.05 : r * 0.1), r * 0.2, Math.PI * 1.1, Math.PI * 1.9, false);
      g.strokePath();
    }
  } else if (mood === 0) {
    // Grumpy: flat eyes under frowning brows
    g.fillStyle(C.ink, 1);
    for (const sx of [-1, 1]) g.fillRoundedRect(hx + sx * ex - r * 0.2, ey - r * 0.02, r * 0.4, r * 0.15, r * 0.07);
    g.lineStyle(Math.max(1, r * 0.11), C.ink, 1);
    g.lineBetween(hx - ex - r * 0.22, ey - r * 0.38, hx - ex + r * 0.2, ey - r * 0.22);
    g.lineBetween(hx + ex + r * 0.22, ey - r * 0.38, hx + ex - r * 0.2, ey - r * 0.22);
  } else {
    g.fillStyle(coat.eye, 1);
    for (const sx of [-1, 1]) g.fillEllipse(hx + sx * ex, ey, r * 0.36, r * (mood === 1 ? 0.28 : 0.42));
    g.fillStyle(C.ink, 1);
    for (const sx of [-1, 1]) g.fillEllipse(hx + sx * ex, ey, r * 0.14, r * (mood === 1 ? 0.24 : 0.36));
    if (mood >= 3) {
      g.fillStyle(C.white, 1);
      for (const sx of [-1, 1]) g.fillCircle(hx + sx * ex + r * 0.07, ey - r * 0.1, r * 0.07);
    }
  }
  if (mood >= 3 && !asleep) {
    g.fillStyle(PINK, 0.55);
    g.fillCircle(hx - r * 0.7, hy + r * 0.3, r * 0.17);
    g.fillCircle(hx + r * 0.7, hy + r * 0.3, r * 0.17);
  }
  // Whiskers
  g.lineStyle(Math.max(0.6, r * 0.06), C.ink, 0.35);
  for (const sx of [-1, 1]) {
    g.lineBetween(hx + sx * r * 0.35, hy + r * 0.38, hx + sx * r * 1.25, hy + r * 0.25);
    g.lineBetween(hx + sx * r * 0.35, hy + r * 0.48, hx + sx * r * 1.25, hy + r * 0.55);
  }
}

/** One cat. Mood 0 Sulky to 4 Purring changes the face; a sulky cat curls up tight. */
export function drawCat(g: G, coat: CatCoat, pose: CatPose, mood: number) {
  g.fillStyle(C.shadow, 0.16);
  g.fillEllipse(0, 0, pose === 'sit' ? 22 : 32, 6);
  if (pose === 'sleep') {
    tail(g, coat, [-12, -3, -16, 4, 6, 6, 13, 0], 2.4);
    g.fillStyle(coat.body, 1);
    g.fillEllipse(-1, -7, 30, 15);
    if (coat.pattern === 'tabby') {
      g.fillStyle(coat.dark, 1);
      for (const x of [-9, -3, 3]) g.fillRoundedRect(x, -14, 3, 7, 1.5);
    }
    if (coat.pattern === 'patches') {
      g.fillStyle(coat.dark, 1);
      g.fillEllipse(-6, -9, 11, 8);
    }
    head(g, coat, 9, -9, 7, mood, true);
    return;
  }
  if (pose === 'sit') {
    tail(g, coat, [-6, -2, -2, 3, 9, 3, 12, -2], 2.5);
    g.fillStyle(coat.body, 1);
    g.fillEllipse(-1, -11, 18, 22);
    g.fillStyle(coat.pattern === 'bib' ? C.white : coat.belly, 1);
    g.fillEllipse(2, -10, 9, coat.pattern === 'bib' ? 15 : 12);
    if (coat.pattern === 'tabby') {
      g.fillStyle(coat.dark, 1);
      for (const y of [-16, -11, -6]) g.fillRoundedRect(-9, y, 6, 2.6, 1.3);
    }
    if (coat.pattern === 'patches') {
      g.fillStyle(coat.dark, 1);
      g.fillEllipse(-5, -6, 9, 10);
    }
    // Front paws
    g.fillStyle(coat.pattern === 'patches' || coat.pattern === 'bib' ? C.white : coat.body, 1);
    g.fillEllipse(0, -1.5, 6, 4);
    g.fillEllipse(6, -1.5, 6, 4);
    head(g, coat, 2, -25, 8.5, mood);
    return;
  }
  // Walking, facing right
  const f = pose === 'walk1' ? 1 : 0;
  tail(g, coat, [-12, -14, -18, -18, -20, -28, -15, -33], 2.6);
  const legC = coat.pattern === 'tabby' ? coat.dark : coat.pattern === 'plain' ? coat.dark : C.white;
  g.fillStyle(legC, 1);
  for (const [x, ph] of [[-10, 0], [-5, 1], [6, 1], [11, 0]] as const) {
    const up = ph === f ? 1.6 : 0;
    g.fillRoundedRect(x - 2, -9 - up, 4.4, 9, 2);
  }
  g.fillStyle(coat.body, 1);
  g.fillEllipse(0, -13, 28, 13);
  g.fillStyle(coat.pattern === 'bib' ? C.white : coat.belly, 1);
  g.fillEllipse(2, -9.5, 18, 5);
  if (coat.pattern === 'bib') g.fillEllipse(10, -13, 8, 10);
  if (coat.pattern === 'tabby') {
    g.fillStyle(coat.dark, 1);
    for (const x of [-9, -4, 1]) g.fillRoundedRect(x, -19.5, 3, 7, 1.5);
  }
  if (coat.pattern === 'patches') {
    g.fillStyle(coat.dark, 1);
    g.fillEllipse(-5, -15, 11, 8);
    g.fillEllipse(5, -17, 6, 4);
  }
  head(g, coat, 13, -21, 7.5, mood);
}

/** A little parcel with a bow: a cat's gift, waiting to be picked up. Bottom at (0, 0). */
export function drawGift(g: G) {
  g.fillStyle(C.shadow, 0.16);
  g.fillEllipse(0, 0, 18, 5);
  g.fillStyle(0x6a8fd8, 1);
  g.fillRoundedRect(-7, -12, 14, 12, 2);
  g.fillStyle(0x87a9ec, 1);
  g.fillRoundedRect(-8, -14, 16, 4, 2);
  g.fillStyle(C.gold, 1);
  g.fillRect(-1.5, -14, 3, 14);
  g.fillCircle(-3, -16, 2.6);
  g.fillCircle(3, -16, 2.6);
}

/** A small grey cloud over a sulky cat's head. Middle at (0, 0). */
export function drawSulkCloud(g: G) {
  g.fillStyle(0x8f97a3, 0.95);
  g.fillCircle(-5, 0, 4.5);
  g.fillCircle(1, -2.5, 5.5);
  g.fillCircle(6, 0.5, 4);
  g.fillRoundedRect(-9, -0.5, 18, 5, 2.5);
  g.fillStyle(0x5db4d8, 1);
  g.fillCircle(-3, 8, 1.2);
  g.fillCircle(3, 9.5, 1.2);
}

/** A purring heart, for floating up from a happy cat. Middle at (0, 0). */
export function drawPurrHeart(g: G, size = 8, color = 0xf07fb0) {
  const s = size / 8;
  g.fillStyle(color, 1);
  g.fillCircle(-2 * s, -1 * s, 2.4 * s);
  g.fillCircle(2 * s, -1 * s, 2.4 * s);
  g.fillTriangle(-4.3 * s, -0.2 * s, 4.3 * s, -0.2 * s, 0, 4 * s);
}

/** A paw print: the purrs counter. Middle at (cx, cy), `size` across. */
export function drawPaw(g: G, cx: number, cy: number, size: number, color = 0xf07fb0) {
  const s = size / 24;
  g.fillStyle(color, 1);
  g.fillEllipse(cx, cy + 4 * s, 13 * s, 11 * s);
  for (const [x, y] of [[-7.5, -3], [-2.6, -7.5], [2.6, -7.5], [7.5, -3]] as const) g.fillEllipse(cx + x * s, cy + y * s, 5.2 * s, 6.4 * s);
}

/** A mood face in a circle: grumpy to beaming. Middle at (cx, cy). */
export function drawMoodFace(g: G, cx: number, cy: number, size: number, mood: number) {
  const r = size / 2;
  const fill = [0xb9c0ca, 0xe8d6a8, 0xf6dd7a, 0xf8c24d, 0xf7a64a][mood] ?? 0xf6dd7a;
  g.fillStyle(fill, 1);
  g.fillCircle(cx, cy, r);
  g.fillStyle(C.ink, 1);
  if (mood === 4) {
    g.lineStyle(Math.max(1.2, r * 0.12), C.ink, 1);
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.arc(cx + sx * r * 0.36, cy - r * 0.08, r * 0.17, Math.PI * 1.1, Math.PI * 1.9, false);
      g.strokePath();
    }
  } else {
    for (const sx of [-1, 1]) g.fillEllipse(cx + sx * r * 0.36, cy - r * 0.15, r * 0.2, mood === 0 ? r * 0.1 : r * 0.26);
  }
  g.lineStyle(Math.max(1.2, r * 0.12), C.ink, 1);
  g.beginPath();
  if (mood <= 1) g.arc(cx, cy + r * (mood === 0 ? 0.62 : 0.55), r * 0.3, Math.PI * 1.2, Math.PI * 1.8, false);
  else if (mood === 2) {
    g.moveTo(cx - r * 0.25, cy + r * 0.35);
    g.lineTo(cx + r * 0.25, cy + r * 0.35);
  } else g.arc(cx, cy + r * 0.12, r * (mood === 4 ? 0.36 : 0.3), Math.PI * 0.15, Math.PI * 0.85, false);
  g.strokePath();
}

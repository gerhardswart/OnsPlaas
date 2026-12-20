import Phaser from 'phaser';
import { C } from './palette';
import { TILE } from '../config';

/**
 * Lord Snorbaard, the Cat Lord, and the things the family builds for him and his cats.
 * Each is drawn with local (0, 0) at the top-left tile corner of its prop (like drawProp).
 */
type G = Phaser.GameObjects.Graphics;
const T = TILE;
const V = (x: number, y: number) => ({ x, y }) as Phaser.Math.Vector2;

const VELVET = 0x8e3b8f;
const VELVET_DARK = 0x6c2a6e;
const FUR = 0xe9e4f0;
const FUR_SHADE = 0xc9c1d6;

/** Lord Snorbaard: a big, fluffy, very grand cat with a crown and a splendid moustache, on a velvet cushion. 2 x 2 tiles. */
export function drawCatLord(g: G) {
  const w = 2 * T;
  const cx = w / 2;
  // Velvet cushion with gold tassels
  g.fillStyle(VELVET_DARK, 1);
  g.fillRoundedRect(T * 0.12, T * 1.42, w - T * 0.24, T * 0.5, 14);
  g.fillStyle(VELVET, 1);
  g.fillRoundedRect(T * 0.12, T * 1.32, w - T * 0.24, T * 0.46, 14);
  g.fillStyle(C.gold, 1);
  for (const x of [T * 0.16, w - T * 0.16]) {
    g.fillCircle(x, T * 1.42, 4);
    g.fillTriangle(x - 4, T * 1.48, x + 4, T * 1.48, x, T * 1.72);
  }
  g.lineStyle(2, C.gold, 0.9);
  g.strokeRoundedRect(T * 0.2, T * 1.38, w - T * 0.4, T * 0.34, 10);
  // Big fluffy tail curling round the front
  g.fillStyle(FUR_SHADE, 1);
  g.fillEllipse(cx + T * 0.55, T * 1.38, T * 0.8, T * 0.32);
  g.fillStyle(FUR, 1);
  g.fillEllipse(cx + T * 0.55, T * 1.33, T * 0.74, T * 0.26);
  // Body: a round, fluffy cloud of fur
  g.fillStyle(FUR_SHADE, 1);
  g.fillEllipse(cx, T * 1.0, T * 1.2, T * 0.95);
  g.fillStyle(FUR, 1);
  g.fillEllipse(cx, T * 0.96, T * 1.1, T * 0.88);
  for (const [x, y, r] of [[-0.48, 0.78, 0.2], [0.48, 0.78, 0.2], [-0.52, 1.1, 0.18], [0.52, 1.1, 0.18]] as const) g.fillCircle(cx + x * T, y * T, r * T);
  // A royal sash
  g.fillStyle(0x3d7fe0, 1);
  g.fillPoints([V(cx - T * 0.45, T * 0.62), V(cx - T * 0.32, T * 0.55), V(cx + T * 0.42, T * 1.25), V(cx + T * 0.28, T * 1.32)], true);
  g.fillStyle(C.gold, 1);
  g.fillCircle(cx + T * 0.12, T * 1.02, 5);
  // Front paws
  g.fillStyle(FUR, 1);
  g.fillEllipse(cx - T * 0.22, T * 1.38, T * 0.3, T * 0.18);
  g.fillEllipse(cx + T * 0.12, T * 1.38, T * 0.3, T * 0.18);
  // Head with ears
  const hy = T * 0.34;
  const r = T * 0.42;
  g.fillStyle(FUR, 1);
  g.fillTriangle(cx - r * 0.95, hy - r * 0.2, cx - r * 0.7, hy - r * 1.25, cx - r * 0.1, hy - r * 0.8);
  g.fillTriangle(cx + r * 0.95, hy - r * 0.2, cx + r * 0.7, hy - r * 1.25, cx + r * 0.1, hy - r * 0.8);
  g.fillStyle(0xf4a9bb, 1);
  g.fillTriangle(cx - r * 0.75, hy - r * 0.45, cx - r * 0.65, hy - r * 0.98, cx - r * 0.32, hy - r * 0.72);
  g.fillTriangle(cx + r * 0.75, hy - r * 0.45, cx + r * 0.65, hy - r * 0.98, cx + r * 0.32, hy - r * 0.72);
  g.fillStyle(FUR_SHADE, 1);
  g.fillEllipse(cx, hy + 3, r * 2.25, r * 1.9);
  g.fillStyle(FUR, 1);
  g.fillEllipse(cx, hy, r * 2.15, r * 1.85);
  // Grand, sleepy eyes
  g.fillStyle(0x6aa84f, 1);
  for (const sx of [-1, 1]) g.fillEllipse(cx + sx * r * 0.42, hy - r * 0.12, r * 0.4, r * 0.3);
  g.fillStyle(C.ink, 1);
  for (const sx of [-1, 1]) g.fillEllipse(cx + sx * r * 0.42, hy - r * 0.08, r * 0.14, r * 0.24);
  g.fillStyle(FUR, 1);
  for (const sx of [-1, 1]) g.fillRect(cx + sx * r * 0.42 - r * 0.24, hy - r * 0.32, r * 0.48, r * 0.16);
  g.lineStyle(2, C.ink, 0.8);
  for (const sx of [-1, 1]) g.lineBetween(cx + sx * r * 0.2, hy - r * 0.17, cx + sx * r * 0.64, hy - r * 0.17);
  // Nose and the splendid moustache (snorbaard)
  g.fillStyle(0xf4a9bb, 1);
  g.fillTriangle(cx - 3.5, hy + r * 0.2, cx + 3.5, hy + r * 0.2, cx, hy + r * 0.36);
  g.fillStyle(0x8a8296, 1);
  for (const sx of [-1, 1]) {
    g.fillEllipse(cx + sx * r * 0.34, hy + r * 0.48, r * 0.62, r * 0.24);
    g.fillCircle(cx + sx * r * 0.7, hy + r * 0.36, r * 0.13);
  }
  g.fillStyle(FUR, 1);
  for (const sx of [-1, 1]) g.fillCircle(cx + sx * r * 0.72, hy + r * 0.33, r * 0.06);
  // Crown
  g.fillStyle(0xd9a21f, 1);
  g.fillRect(cx - r * 0.55, hy - r * 1.02, r * 1.1, r * 0.32);
  g.fillStyle(C.gold, 1);
  g.fillPoints([V(cx - r * 0.55, hy - r * 0.78), V(cx - r * 0.6, hy - r * 1.42), V(cx - r * 0.28, hy - r * 1.08), V(cx, hy - r * 1.55), V(cx + r * 0.28, hy - r * 1.08), V(cx + r * 0.6, hy - r * 1.42), V(cx + r * 0.55, hy - r * 0.78)], true);
  g.fillStyle(C.berry, 1);
  g.fillCircle(cx, hy - r * 0.92, 3);
  g.fillStyle(0x3d7fe0, 1);
  g.fillCircle(cx - r * 0.32, hy - r * 0.9, 2.2);
  g.fillCircle(cx + r * 0.32, hy - r * 0.9, 2.2);
}

/** A scratching post wrapped in rope, with a ball on a string. 1 x 1 tile. */
export function drawScratchPost(g: G) {
  g.fillStyle(0xc9a46a, 1);
  g.fillRoundedRect(T * 0.12, T * 0.72, T * 0.76, T * 0.22, 5);
  g.fillStyle(0xe0c08a, 1);
  g.fillRoundedRect(T * 0.12, T * 0.68, T * 0.76, T * 0.16, 5);
  g.fillStyle(0xd8b47a, 1);
  g.fillRect(T * 0.36, -T * 0.25, T * 0.28, T * 1.0);
  g.lineStyle(2, 0xb08a52, 1);
  for (let y = -T * 0.2; y < T * 0.7; y += 5) g.lineBetween(T * 0.36, y, T * 0.64, y + 3);
  g.fillStyle(0xc9a46a, 1);
  g.fillRoundedRect(T * 0.08, -T * 0.38, T * 0.84, T * 0.16, 5);
  g.fillStyle(0xe0c08a, 1);
  g.fillRoundedRect(T * 0.08, -T * 0.42, T * 0.84, T * 0.12, 5);
  g.lineStyle(1.5, C.ink, 0.5);
  g.lineBetween(T * 0.8, -T * 0.28, T * 0.82, T * 0.18);
  g.fillStyle(C.berry, 1);
  g.fillCircle(T * 0.82, T * 0.24, 5);
  g.fillStyle(C.white, 0.6);
  g.fillCircle(T * 0.8, T * 0.22, 1.5);
}

/** A soft pile of round cushions. 2 x 1 tiles. */
export function drawCushions(g: G) {
  const cushion = (x: number, y: number, rw: number, rh: number, c: number, d: number) => {
    g.fillStyle(d, 1);
    g.fillEllipse(x, y + 3, rw, rh);
    g.fillStyle(c, 1);
    g.fillEllipse(x, y, rw, rh);
    g.fillStyle(d, 1);
    g.fillCircle(x, y, 2.5);
    g.fillStyle(C.white, 0.35);
    g.fillEllipse(x - rw * 0.2, y - rh * 0.22, rw * 0.3, rh * 0.18);
  };
  cushion(T * 0.55, T * 0.72, T * 0.95, T * 0.42, 0xf4a9bb, 0xd98aa0);
  cushion(T * 1.45, T * 0.74, T * 0.95, T * 0.42, 0x8fc1ea, 0x6aa0cf);
  cushion(T * 1.0, T * 0.4, T * 0.9, T * 0.4, 0xf6dd7a, 0xd9bd55);
  cushion(T * 1.0, T * 0.08, T * 0.6, T * 0.3, 0xb9a3d9, 0x9a82c0);
}

/** A round stone fountain with a fish spouting water. 2 x 2 tiles. */
export function drawFountain(g: G) {
  const w = 2 * T;
  g.fillStyle(C.rockDark, 1);
  g.fillEllipse(w / 2, T * 1.3, w * 0.94, T * 1.05);
  g.fillStyle(C.rock, 1);
  g.fillEllipse(w / 2, T * 1.22, w * 0.94, T * 0.98);
  g.fillStyle(C.water, 1);
  g.fillEllipse(w / 2, T * 1.2, w * 0.74, T * 0.7);
  g.fillStyle(C.waterLight, 1);
  g.fillEllipse(w / 2 - T * 0.25, T * 1.12, T * 0.4, T * 0.12);
  g.fillEllipse(w / 2 + T * 0.3, T * 1.32, T * 0.3, T * 0.1);
  // The middle column and the fish on top
  g.fillStyle(C.rockLight, 1);
  g.fillRoundedRect(w / 2 - T * 0.14, T * 0.5, T * 0.28, T * 0.7, 5);
  g.fillStyle(C.rock, 1);
  g.fillEllipse(w / 2, T * 0.5, T * 0.5, T * 0.16);
  g.fillStyle(C.gold, 1);
  g.fillEllipse(w / 2, T * 0.28, T * 0.42, T * 0.26);
  g.fillTriangle(w / 2 - T * 0.18, T * 0.28, w / 2 - T * 0.38, T * 0.14, w / 2 - T * 0.38, T * 0.42);
  g.fillStyle(C.ink, 1);
  g.fillCircle(w / 2 + T * 0.1, T * 0.24, 1.8);
  // Water arcs
  g.lineStyle(3, C.waterLight, 0.9);
  for (const sx of [-1, 1]) {
    g.beginPath();
    g.moveTo(w / 2 + T * 0.18, T * 0.2);
    for (let i = 1; i <= 10; i++) {
      const t = i / 10;
      g.lineTo(w / 2 + sx * T * 0.6 * t + (sx > 0 ? T * 0.18 : 0) * (1 - t), T * 0.2 - Math.sin(t * Math.PI) * T * 0.25 + t * T * 0.75);
    }
    g.strokePath();
  }
}

/** Lord Snorbaard's palace: pink walls, two towers with gold flags and a door shaped like a cat's head. 3 x 2 tiles. */
export function drawPalace(g: G) {
  const w = 3 * T;
  const h = 2 * T;
  const WALL = 0xf6c9d4;
  const SHADE = 0xe4a9b9;
  const ROOF = 0x8e3b8f;
  // Main hall
  g.fillStyle(WALL, 1);
  g.fillRect(T * 0.55, T * 0.15, w - T * 1.1, h - T * 0.2);
  g.fillStyle(SHADE, 1);
  g.fillRect(T * 0.55, h - T * 0.25, w - T * 1.1, T * 0.2);
  // Battlements
  for (let x = T * 0.55; x < w - T * 0.6; x += T * 0.32) g.fillRect(x, T * 0.02, T * 0.18, T * 0.18);
  // Towers
  for (const tx of [T * 0.05, w - T * 0.75]) {
    g.fillStyle(WALL, 1);
    g.fillRect(tx, -T * 0.25, T * 0.7, h + T * 0.2);
    g.fillStyle(SHADE, 1);
    g.fillRect(tx, h - T * 0.25, T * 0.7, T * 0.2);
    g.fillStyle(ROOF, 1);
    g.fillTriangle(tx - T * 0.08, -T * 0.25, tx + T * 0.78, -T * 0.25, tx + T * 0.35, -T * 1.05);
    g.fillStyle(C.trunk, 1);
    g.fillRect(tx + T * 0.34, -T * 1.4, 2, T * 0.38);
    g.fillStyle(C.gold, 1);
    g.fillTriangle(tx + T * 0.36, -T * 1.4, tx + T * 0.36, -T * 1.2, tx + T * 0.62, -T * 1.3);
    // Round window
    g.fillStyle(C.window, 1);
    g.fillCircle(tx + T * 0.35, T * 0.35, T * 0.13);
    g.lineStyle(2, C.white, 1);
    g.strokeCircle(tx + T * 0.35, T * 0.35, T * 0.13);
  }
  // Door shaped like a cat's head
  const dx = w / 2;
  const dy = h - T * 0.55;
  g.fillStyle(ROOF, 1);
  g.fillTriangle(dx - T * 0.34, dy - T * 0.1, dx - T * 0.3, dy - T * 0.55, dx - T * 0.08, dy - T * 0.32);
  g.fillTriangle(dx + T * 0.34, dy - T * 0.1, dx + T * 0.3, dy - T * 0.55, dx + T * 0.08, dy - T * 0.32);
  g.fillCircle(dx, dy, T * 0.36);
  g.fillRect(dx - T * 0.36, dy, T * 0.72, h - dy - T * 0.05);
  g.fillStyle(C.gold, 1);
  g.fillCircle(dx + T * 0.2, dy + T * 0.3, 2.5);
  // Paw print banners
  for (const bx of [T * 1.0, w - T * 1.0]) {
    g.fillStyle(0x3d7fe0, 1);
    g.fillRect(bx - T * 0.13, T * 0.3, T * 0.26, T * 0.45);
    g.fillTriangle(bx - T * 0.13, T * 0.75, bx + T * 0.13, T * 0.75, bx, T * 0.66);
    g.fillStyle(C.cream, 1);
    g.fillEllipse(bx, T * 0.56, 7, 6);
    for (const [px, py] of [[-4, -4], [-1.4, -6.5], [1.4, -6.5], [4, -4]] as const) g.fillCircle(bx + px, T * 0.56 + py, 1.6);
  }
}

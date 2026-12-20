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

const P_WALL = 0xf6c9d4;
const P_SHADE = 0xe4a9b9;
const P_ROOF = 0x8e3b8f;
const P_ROOF_DARK = 0x6c2a6e;
const BANNER = 0x3d7fe0;

/** A pointed purple roof with a gold flag on top, over a tower from x to x + tw, whose top is at y. */
function towerRoof(g: G, x: number, tw: number, y: number, tall: number) {
  const cx = x + tw / 2;
  g.fillStyle(P_ROOF_DARK, 1);
  g.fillTriangle(x - T * 0.12, y, x + tw + T * 0.12, y, cx, y - tall);
  g.fillStyle(P_ROOF, 1);
  g.fillTriangle(x - T * 0.12, y, cx, y, cx, y - tall);
  g.fillStyle(C.trunk, 1);
  g.fillRect(cx - 1, y - tall - T * 0.34, 2, T * 0.36);
  g.fillStyle(C.gold, 1);
  g.fillTriangle(cx + 1, y - tall - T * 0.34, cx + 1, y - tall - T * 0.14, cx + T * 0.3, y - tall - T * 0.24);
}

/** A round-topped window with a white frame. */
function archWindow(g: G, x: number, y: number, ww: number, wh: number) {
  g.fillStyle(C.white, 1);
  g.fillCircle(x, y, ww / 2 + 2);
  g.fillRect(x - ww / 2 - 2, y, ww + 4, wh + 2);
  g.fillStyle(C.window, 1);
  g.fillCircle(x, y, ww / 2);
  g.fillRect(x - ww / 2, y, ww, wh);
  g.fillStyle(C.white, 0.6);
  g.fillRect(x - 1, y - ww / 2, 2, wh + ww / 2);
}

/** A blue banner with a cream paw print. */
function pawBanner(g: G, x: number, y: number, s: number) {
  g.fillStyle(BANNER, 1);
  g.fillRect(x - s * 0.5, y, s, s * 1.7);
  g.fillTriangle(x - s * 0.5, y + s * 1.7, x + s * 0.5, y + s * 1.7, x, y + s * 1.35);
  g.fillStyle(C.gold, 1);
  g.fillRect(x - s * 0.6, y - 2, s * 1.2, 3);
  g.fillStyle(C.cream, 1);
  g.fillEllipse(x, y + s * 0.95, s * 0.5, s * 0.4);
  for (const [px, py] of [[-0.28, -0.26], [-0.1, -0.42], [0.1, -0.42], [0.28, -0.26]] as const) g.fillCircle(x + px * s, y + s * 0.95 + py * s, s * 0.1);
}

/**
 * Lord Snorbaard's palace, the heart of Die Paleis: pink walls, a tall middle tower and two side towers
 * with purple roofs and gold flags, a door shaped like a cat's head, paw banners and party bunting.
 * Drawn to fill its prop (11 x 5 tiles), with the roofs reaching above it.
 */
export function drawPalace(g: G, w = 11 * T, h = 5 * T) {
  const cx = w / 2;
  const sideW = T * 1.9;
  const midW = T * 3.2;
  // Main hall between the towers
  const hallTop = T * 1.3;
  g.fillStyle(P_WALL, 1);
  g.fillRect(sideW - 4, hallTop, w - sideW * 2 + 8, h - hallTop - T * 0.1);
  g.fillStyle(P_SHADE, 1);
  g.fillRect(sideW - 4, h - T * 0.4, w - sideW * 2 + 8, T * 0.3);
  for (let x = sideW; x < w - sideW - T * 0.1; x += T * 0.42) g.fillRect(x, hallTop - T * 0.2, T * 0.24, T * 0.22);
  // Windows along the hall
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const wx = cx + side * (midW / 2 + T * 0.62 + i * T * 1.05);
      archWindow(g, wx, hallTop + T * 0.95, T * 0.4, T * 0.7);
      archWindow(g, wx, hallTop + T * 2.35, T * 0.4, T * 0.6);
    }
  }
  // Side towers
  for (const tx of [T * 0.15, w - T * 0.15 - sideW]) {
    const top = T * 0.55;
    g.fillStyle(P_WALL, 1);
    g.fillRect(tx, top, sideW, h - top - T * 0.1);
    g.fillStyle(P_SHADE, 1);
    g.fillRect(tx, h - T * 0.4, sideW, T * 0.3);
    g.fillRect(tx + sideW - T * 0.25, top, T * 0.25, h - top - T * 0.4);
    towerRoof(g, tx, sideW, top, T * 1.15);
    g.fillStyle(C.window, 1);
    g.fillCircle(tx + sideW / 2, top + T * 0.75, T * 0.26);
    g.lineStyle(3, C.white, 1);
    g.strokeCircle(tx + sideW / 2, top + T * 0.75, T * 0.26);
    archWindow(g, tx + sideW / 2, top + T * 2.1, T * 0.42, T * 0.75);
  }
  // The tall middle tower with the door
  const mx = cx - midW / 2;
  const mTop = T * 0.25;
  g.fillStyle(P_WALL, 1);
  g.fillRect(mx, mTop, midW, h - mTop - T * 0.1);
  g.fillStyle(P_SHADE, 1);
  g.fillRect(mx, h - T * 0.4, midW, T * 0.3);
  g.fillRect(mx + midW - T * 0.28, mTop, T * 0.28, h - mTop - T * 0.4);
  towerRoof(g, mx, midW, mTop, T * 1.05);
  // A big round window with Lord Snorbaard's gold crown in it
  const wy = mTop + T * 0.9;
  g.fillStyle(C.window, 1);
  g.fillCircle(cx, wy, T * 0.48);
  g.lineStyle(4, C.white, 1);
  g.strokeCircle(cx, wy, T * 0.48);
  g.fillStyle(C.gold, 1);
  g.fillRect(cx - T * 0.26, wy, T * 0.52, T * 0.16);
  g.fillTriangle(cx - T * 0.26, wy, cx - T * 0.26, wy - T * 0.24, cx - T * 0.1, wy);
  g.fillTriangle(cx - T * 0.12, wy, cx, wy - T * 0.3, cx + T * 0.12, wy);
  g.fillTriangle(cx + T * 0.1, wy, cx + T * 0.26, wy - T * 0.24, cx + T * 0.26, wy);
  // Door shaped like a cat's head, with steps in front
  const dr = T * 0.62;
  const dy = h - T * 1.25;
  g.fillStyle(C.cream, 1);
  g.fillRect(cx - dr - T * 0.3, h - T * 0.3, (dr + T * 0.3) * 2, T * 0.3);
  g.fillStyle(P_ROOF_DARK, 1);
  g.fillTriangle(cx - dr * 0.95, dy - dr * 0.1, cx - dr * 0.85, dy - dr * 1.45, cx - dr * 0.2, dy - dr * 0.85);
  g.fillTriangle(cx + dr * 0.95, dy - dr * 0.1, cx + dr * 0.85, dy - dr * 1.45, cx + dr * 0.2, dy - dr * 0.85);
  g.fillCircle(cx, dy, dr);
  g.fillRect(cx - dr, dy, dr * 2, h - T * 0.3 - dy);
  g.fillStyle(P_ROOF, 1);
  g.fillCircle(cx, dy, dr - 5);
  g.fillRect(cx - dr + 5, dy, dr * 2 - 10, h - T * 0.3 - dy);
  g.fillStyle(C.gold, 1);
  g.fillCircle(cx + dr * 0.5, dy + dr * 0.75, 3.5);
  g.fillCircle(cx - dr * 0.5, dy + dr * 0.75, 3.5);
  // Paw banners beside the door
  pawBanner(g, cx - midW / 2 - T * 0.05, T * 1.55, T * 0.42);
  pawBanner(g, cx + midW / 2 + T * 0.05, T * 1.55, T * 0.42);
  // Party bunting from tower to tower
  const cols = [C.flowerPink, C.gold, BANNER, C.cream, 0x7cc95a];
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? T * 0.15 + sideW : w - T * 0.15 - sideW;
    const x1 = side < 0 ? mx : mx + midW;
    const y0 = hallTop - T * 0.45;
    const n = 6;
    g.lineStyle(1.5, C.trunk, 0.8);
    g.beginPath();
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + Math.sin(t * Math.PI) * T * 0.35;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokePath();
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + Math.sin(t * Math.PI) * T * 0.35;
      g.fillStyle(cols[(i + (side > 0 ? 2 : 0)) % cols.length], 1);
      g.fillTriangle(x - T * 0.12, y, x + T * 0.12, y, x, y + T * 0.26);
    }
  }
}

/** The palace before it is built: a stone floor, scaffolding, a half-built pink wall, crates and a sign. */
export function drawPalaceSite(g: G, w = 11 * T, h = 5 * T) {
  // Stone foundation
  g.fillStyle(C.rockDark, 1);
  g.fillRoundedRect(T * 0.2, T * 1.2, w - T * 0.4, h - T * 1.3, 8);
  g.fillStyle(C.rockLight, 1);
  g.fillRoundedRect(T * 0.3, T * 1.25, w - T * 0.6, h - T * 1.5, 6);
  g.lineStyle(1.5, C.rock, 1);
  for (let y = T * 1.85; y < h - T * 0.3; y += T * 0.6) g.lineBetween(T * 0.35, y, w - T * 0.35, y);
  // A few rows of pink wall already up
  g.fillStyle(P_WALL, 1);
  g.fillRect(T * 0.6, T * 1.6, T * 3.4, T * 1.0);
  g.fillRect(w - T * 3.6, T * 2.0, T * 3.0, T * 0.6);
  g.fillStyle(P_SHADE, 1);
  g.fillRect(T * 0.6, T * 2.42, T * 3.4, T * 0.18);
  g.fillRect(w - T * 3.6, T * 2.42, T * 3.0, T * 0.18);
  g.lineStyle(1, P_SHADE, 1);
  for (let x = T * 0.6; x < T * 4; x += T * 0.5) g.lineBetween(x, T * 1.6, x, T * 2.4);
  // Wooden scaffolding
  g.fillStyle(C.woodDark, 1);
  for (const x of [T * 0.7, T * 2.2, T * 3.7, w - T * 3.5, w - T * 2.0, w - T * 0.8]) g.fillRect(x, T * 0.3, 5, T * 2.4);
  g.fillStyle(C.wood, 1);
  g.fillRect(T * 0.55, T * 0.9, T * 3.4, 6);
  g.fillRect(w - T * 3.65, T * 1.2, T * 3.0, 6);
  g.lineStyle(3, C.woodDark, 1);
  g.lineBetween(T * 0.75, T * 2.6, T * 2.2, T * 0.95);
  g.lineBetween(w - T * 3.45, T * 2.6, w - T * 2.0, T * 1.25);
  // Crates and a pile of bricks
  for (const [x, y] of [[T * 4.6, h - T * 1.4], [T * 5.4, h - T * 1.25], [T * 5.0, h - T * 1.95]] as const) {
    g.fillStyle(C.wood, 1);
    g.fillRect(x, y, T * 0.7, T * 0.6);
    g.lineStyle(2, C.woodDark, 1);
    g.strokeRect(x, y, T * 0.7, T * 0.6);
    g.lineBetween(x, y, x + T * 0.7, y + T * 0.6);
  }
  g.fillStyle(P_SHADE, 1);
  for (let i = 0; i < 6; i++) g.fillRect(T * 7.2 + (i % 3) * T * 0.36 + (i > 2 ? T * 0.18 : 0), h - T * 0.8 - (i > 2 ? T * 0.22 : 0), T * 0.32, T * 0.2);
  // A sign with a gold paw: "the Cat Lord's palace goes here"
  const sx = w / 2;
  g.fillStyle(C.trunk, 1);
  g.fillRect(sx - 3, h - T * 1.4, 6, T * 1.1);
  g.fillStyle(C.wood, 1);
  g.fillRoundedRect(sx - T * 0.7, h - T * 2.1, T * 1.4, T * 0.8, 6);
  g.fillStyle(C.woodDark, 1);
  g.fillRoundedRect(sx - T * 0.62, h - T * 2.02, T * 1.24, T * 0.64, 4);
  g.fillStyle(C.gold, 1);
  g.fillEllipse(sx, h - T * 1.6, T * 0.3, T * 0.24);
  for (const [px, py] of [[-0.16, -0.15], [-0.06, -0.24], [0.06, -0.24], [0.16, -0.15]] as const) g.fillCircle(sx + px * T, h - T * 1.6 + py * T, T * 0.055);
}

/** A golden statue of a proud sitting cat on a stone plinth. 1 x 1 tile, reaching up above it. */
export function drawCatStatue(g: G) {
  const cx = T / 2;
  g.fillStyle(C.rockDark, 1);
  g.fillRect(T * 0.14, T * 0.55, T * 0.72, T * 0.42);
  g.fillStyle(C.rockLight, 1);
  g.fillRect(T * 0.1, T * 0.5, T * 0.8, T * 0.12);
  g.fillRect(T * 0.18, T * 0.62, T * 0.64, T * 0.3);
  const GOLD_DARK = 0xc99a22;
  // Tail
  g.lineStyle(5, GOLD_DARK, 1);
  g.beginPath();
  g.arc(cx + T * 0.18, T * 0.36, T * 0.16, Math.PI * 0.5, Math.PI * 1.6, true);
  g.strokePath();
  // Body and head
  g.fillStyle(GOLD_DARK, 1);
  g.fillEllipse(cx, T * 0.3, T * 0.42, T * 0.44);
  g.fillStyle(C.gold, 1);
  g.fillEllipse(cx - 2, T * 0.28, T * 0.36, T * 0.4);
  g.fillCircle(cx, -T * 0.06, T * 0.18);
  g.fillTriangle(cx - T * 0.17, -T * 0.08, cx - T * 0.13, -T * 0.3, cx - T * 0.03, -T * 0.18);
  g.fillTriangle(cx + T * 0.17, -T * 0.08, cx + T * 0.13, -T * 0.3, cx + T * 0.03, -T * 0.18);
  // A shine, closed proud eyes and a little crown
  g.fillStyle(C.white, 0.7);
  g.fillCircle(cx - T * 0.08, -T * 0.12, 2);
  g.fillEllipse(cx - T * 0.1, T * 0.22, 3, 8);
  g.lineStyle(1.5, GOLD_DARK, 1);
  g.lineBetween(cx - T * 0.1, -T * 0.05, cx - T * 0.04, -T * 0.05);
  g.lineBetween(cx + T * 0.04, -T * 0.05, cx + T * 0.1, -T * 0.05);
}

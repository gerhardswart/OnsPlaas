import Phaser from 'phaser';
import { C } from './palette';
import type { HorseId } from '../game/ride';

type G = Phaser.GameObjects.Graphics;

interface Coat {
  body: number;
  dark: number;
  mane: number;
  nose: number;
  sock: number;
}

const COATS: Record<HorseId, Coat> = {
  karamel: { body: 0xc98648, dark: 0xa86a34, mane: 0xf6e3bd, nose: 0xefc79a, sock: 0xfff4e0 },
  sneeu: { body: 0xf4efe6, dark: 0xd6cdbf, mane: 0xa9a3b5, nose: 0xf3c3b8, sock: 0xe3dacb },
  storm: { body: 0x5c5568, dark: 0x464052, mane: 0x2c2836, nose: 0x8d8598, sock: 0xf4efe6 },
};

/** A number from 0 to 7 is a step of the gallop. */
export type HorsePose = 'stand' | 'eat' | 'walk0' | 'walk1' | 'jump' | number;
export const GALLOP = 8;
/** Around the whole horse, feet at (0, 0). */
export const HORSE_BOX = { x: -92, y: -128, w: 192, h: 144 };
/** Where a farmer of the usual 96 box sits, and how big, behind the horse's back. */
export const SEAT = { x: -40, y: -109, scale: 0.72 };

const pts = (p: number[][]) => p.map(([x, y]) => ({ x, y })) as Phaser.Math.Vector2[];

function limb(g: G, p: number[][], w: number, col: number) {
  g.fillStyle(col, 1);
  g.lineStyle(w, col, 1);
  p.forEach(([x, y], i) => {
    g.fillCircle(x, y, w / 2);
    if (i) g.lineBetween(p[i - 1][0], p[i - 1][1], x, y);
  });
}

/** Hip, knee and hoof of the four legs: the two on the far side first. */
function legs(pose: HorsePose): number[][][] {
  const hips = [-20, 24, -28, 16];
  if (typeof pose === 'number') {
    // Back legs push together, front legs reach together, with the far side a little ahead
    return hips.map((x, i) => {
      const a = (pose / GALLOP) * Math.PI * 2 + [0.7, Math.PI + 0.9, 0, Math.PI + 0.2][i];
      const swing = Math.sin(a) * 0.85;
      const bend = Math.max(0, Math.cos(a)) * 1.1 + 0.1;
      const kx = x + Math.sin(swing) * 17;
      const ky = -36 + Math.cos(swing) * 17;
      const low = swing - bend;
      return [[x, -36], [kx, ky], [kx + Math.sin(low) * 17, Math.min(-4, ky + Math.cos(low) * 17)]];
    });
  }
  if (pose === 'jump') {
    return [[[-22, -36], [-40, -28], [-58, -20]], [[24, -38], [42, -40], [40, -24]], [[-26, -36], [-46, -22], [-62, -8]], [[20, -36], [40, -32], [36, -16]]];
  }
  const s = pose === 'walk0' ? 7 : pose === 'walk1' ? -7 : 0;
  return hips.map((x, i) => [[x, -34], [x + (i === 1 || i === 2 ? s : -s) - (i % 2 ? -1 : 2), -4]]);
}

/** A horse seen from the side, facing right, with its feet at (0, 0). `saddle` is the colour of its blanket, if it has one. */
export function drawHorse(g: G, id: HorseId, pose: HorsePose, saddle?: number) {
  const c = COATS[id];
  const fast = typeof pose === 'number' || pose === 'jump';
  if (!fast) {
    g.fillStyle(C.shadow, 0.16);
    g.fillEllipse(2, 0, 88, 14);
  }
  legs(pose).forEach((l, i) => {
    const far = i < 2;
    limb(g, l, 12, far ? c.dark : c.body);
    const [x, y] = l[l.length - 1];
    const [u, v] = l[l.length - 2];
    const k = fast ? 0.5 : 0.35;
    if (!far) limb(g, [[x + (u - x) * k, y + (v - y) * k], [x, y]], 12, c.sock);
    g.fillStyle(0x4a3a30, 1);
    g.fillRoundedRect(x - 7, y - 1, 15, 7, 3);
  });
  // Tail
  const wave = typeof pose === 'number' ? Math.sin((pose / GALLOP) * Math.PI * 2) * 5 : 0;
  const tail = fast ? [[-40, -56], [-56, -60 + wave * 0.5], [-70, -54 + wave], [-82, -44 + wave * 1.6]] : [[-40, -54], [-52, -46], [-54, -32], [-50, -20]];
  tail.forEach((p, i) => limb(g, i ? [tail[i - 1], p] : [p], 15 - i * 2, c.mane));
  // Body and neck
  g.fillStyle(c.body, 1);
  g.fillRoundedRect(-44, -66, 82, 40, 20);
  const eat = pose === 'eat';
  const hx = eat ? 62 : 54;
  const hy = eat ? -48 : -92;
  g.fillPoints(pts(eat ? [[12, -64], [30, -68], [66, -58], [52, -36], [30, -34]] : [[8, -60], [34, -100], [60, -88], [38, -38]]), true);
  // Ears and head
  g.fillStyle(c.dark, 1);
  g.fillTriangle(hx - 14, hy - 8, hx - 1, hy - 12, hx - 9, hy - 30);
  g.fillStyle(c.body, 1);
  g.fillTriangle(hx - 6, hy - 8, hx + 7, hy - 9, hx + 2, hy - 29);
  g.fillCircle(hx, hy, 17);
  g.fillPoints(pts([[hx - 2, hy - 17], [hx + 26, hy - 4], [hx + 24, hy + 17], [hx - 4, hy + 17]]), true);
  g.fillStyle(c.nose, 1);
  g.fillEllipse(hx + 23, hy + 7, 24, 23);
  g.fillStyle(C.ink, 1);
  g.fillCircle(hx + 27, hy + 2, 2);
  g.fillCircle(hx + 7, hy - 4, 4.2);
  g.fillStyle(C.white, 1);
  g.fillCircle(hx + 8.4, hy - 5.6, 1.5);
  g.lineStyle(2, C.ink, 0.6);
  g.beginPath();
  g.arc(hx + 24, hy + 9, 6, 0.3, 1.7);
  g.strokePath();
  g.fillStyle(0xf08a80, 0.45);
  g.fillCircle(hx + 4, hy + 8, 4.5);
  // Mane
  g.fillStyle(c.mane, 1);
  const mane = eat ? [[hx - 4, hy - 17, 8], [44, -66, 9], [30, -70, 9], [17, -68, 8]] : [[hx - 2, hy - 17, 8], [38, -102, 9], [28, -92, 9], [20, -80, 9], [12, -69, 8]];
  for (const [x, y, r] of mane) g.fillCircle(x, y, r);
  if (saddle == null) return;
  g.fillStyle(saddle, 1);
  g.fillRoundedRect(-24, -68, 38, 26, 7);
  g.fillStyle(C.gold, 1);
  g.fillRect(-24, -47, 38, 3);
  g.lineStyle(3, saddle, 1);
  g.lineBetween(10, -64, hx + 12, hy + 8);
  g.lineBetween(hx + 12, hy - 11, hx + 13, hy + 16);
}

/** Around the horse seen from behind, and where its farmer sits on it. */
export const HORSE_UP_BOX = { x: -52, y: -186, w: 104, h: 198 };
export const SEAT_UP = { x: -41, y: -143, scale: 0.85 };

/** The same horse seen from behind, running up the screen, with its back feet at (0, 0). */
export function drawHorseUp(g: G, id: HorseId, pose: HorsePose, saddle: number) {
  const c = COATS[id];
  const a = typeof pose === 'number' ? (pose / GALLOP) * Math.PI * 2 : 0;
  const run = typeof pose === 'number';
  const air = pose === 'jump';
  const bob = run ? Math.sin(a) * 3 : 0;
  const hoof = (x: number, y: number) => {
    g.fillStyle(0x4a3a30, 1);
    g.fillRoundedRect(x - 7, y - 7, 14, 8, 3);
  };
  // Front legs, further on, then the back legs
  for (const s of [-1, 1]) {
    const y = air ? -60 : -24 + (run ? Math.sin(a + Math.PI + s * 0.4) * 11 : 0);
    limb(g, [[s * 15, -66], [s * (air ? 22 : 16), y - 6]], 11, c.dark);
    hoof(s * (air ? 22 : 16), y);
  }
  for (const s of [-1, 1]) {
    const y = air ? 8 : run ? Math.min(0, Math.sin(a + s * 0.4) * 13 - 4) : 0;
    const x = s * (air ? 15 : 19);
    limb(g, [[s * 17, -42], [x, y - 18]], 14, c.dark);
    limb(g, [[x, y - 18], [x, y - 8]], 13, c.sock);
    hoof(x, y);
  }
  const at = (y: number) => y + bob;
  // Neck and head, looking ahead
  g.fillStyle(c.dark, 1);
  g.fillTriangle(-19, at(-156), -4, at(-164), -15, at(-183));
  g.fillTriangle(19, at(-156), 4, at(-164), 15, at(-183));
  g.fillRoundedRect(-19, at(-168), 38, 94, 17);
  g.fillStyle(c.body, 1);
  g.fillRoundedRect(-15, at(-168), 30, 40, 14);
  g.fillStyle(c.mane, 1);
  for (let i = 0; i < 7; i++) g.fillCircle(i < 2 ? 0 : -14, at(-166 + i * 12), 8);
  // Back and rump
  g.fillStyle(c.body, 1);
  g.fillRoundedRect(-29, at(-98), 58, 72, 27);
  g.fillStyle(c.dark, 0.35);
  g.fillEllipse(0, at(-34), 44, 14);
  g.fillStyle(saddle, 1);
  g.fillRoundedRect(-32, at(-88), 64, 32, 9);
  g.fillStyle(C.gold, 1);
  g.fillRect(-32, at(-62), 64, 4);
  // A shade around the farmer, so a white rabbit shows on a white horse
  g.fillStyle(C.shadow, 0.2);
  g.fillRoundedRect(-19, -142, 38, 54, 12);
  // Tail
  const w = run ? Math.sin(a) * 7 : 0;
  const tail = air ? [[0, -50], [5, -36], [10, -20], [8, -4]] : [[0, -50], [w * 0.4, -38], [w * 0.8, -25], [w, -12]];
  tail.forEach((q, i) => limb(g, i ? [tail[i - 1], q].map(([x, y]) => [x, at(y)]) : [[q[0], at(q[1])]], 15 - i * 2, c.mane));
}

/** A golden horseshoe, or the grey place for one that is not found yet. */
export function drawShoe(g: G, x: number, y: number, r: number, got = true) {
  const arc = (w: number, col: number, dy = 0) => {
    g.lineStyle(w, col, 1);
    g.beginPath();
    g.arc(x, y + dy, r, 2.25, 7.17);
    g.strokePath();
  };
  if (!got) return arc(r * 0.45, 0xd9cba8);
  arc(r * 0.52, 0xb98a1c, r * 0.1);
  arc(r * 0.4, C.gold);
  g.fillStyle(0x8a6510, 1);
  for (const a of [2.6, 3.4, 4.2, 5.2, 6, 6.8]) g.fillCircle(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.09);
}

/** The horses' long trough by their fence, two tiles wide, with carrots in it after a meal. */
export function drawHorseTrough(g: G, full: boolean) {
  const T = 48;
  g.fillStyle(C.shadow, 0.16);
  g.fillEllipse(T, T - 3, T * 1.95, T * 0.3);
  g.fillStyle(C.trunk, 1);
  g.fillRect(T * 0.24, T * 0.72, 5, T * 0.24);
  g.fillRect(T * 1.66, T * 0.72, 5, T * 0.24);
  g.fillStyle(C.woodDark, 1);
  g.fillRoundedRect(T * 0.1, T * 0.42, T * 1.8, T * 0.2, 4);
  if (full) {
    for (let i = 0; i < 6; i++) {
      const x = T * (0.3 + i * 0.27);
      g.fillStyle(C.leaf, 1);
      g.fillTriangle(x - 7, T * 0.4, x - 1, T * 0.34, x, T * 0.48);
      g.fillStyle(C.carrot, 1);
      g.fillTriangle(x - 3, T * 0.4, x + 2, T * 0.58, x + 13, T * 0.5);
    }
  }
  g.fillStyle(C.wood, 1);
  g.fillRoundedRect(T * 0.1, T * 0.56, T * 1.8, T * 0.26, 4);
  g.fillStyle(C.woodDark, 1);
  g.fillRect(T * 0.14, T * 0.68, T * 1.72, 2);
}

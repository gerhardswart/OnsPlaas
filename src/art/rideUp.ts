import Phaser from 'phaser';
import { C } from './palette';
import { drawTree } from './world';
import { low } from './ride';
import type { CourseId, Thing } from '../game/ride';

/**
 * Horse Jumps on an upright screen: the horse runs up the screen and is seen from behind, and everything lies across
 * the path. Things stand with the middle of their footprint on the path at (0, 0). What is further on is higher up.
 */
type G = Phaser.GameObjects.Graphics;

/** How much shorter the way ahead looks than it is, because we look down on it at an angle. */
export const SLANT = 0.7;
/** Half the width of the path. */
const P = 95;

const LAND: Record<CourseId, { a: number; b: number; path: number; edge: number }> = {
  farm: { a: C.grassA, b: C.grassB, path: C.path, edge: C.pathDot },
  forest: { a: C.woodsA, b: C.woodsB, path: 0xa98259, edge: 0x8f6b46 },
  palace: { a: 0xb9dca4, b: 0xb1d69b, path: 0xf1dccb, edge: 0xdfbfb4 },
};
export const landColor = (id: CourseId) => LAND[id].a;

/** One stretch of the path and the land beside it, which fits onto itself. Its bottom is at 0. */
export const STRETCH = { w: 600, box: { x: -360, y: -420, w: 720, h: 420 } };
export function drawStretch(g: G, id: CourseId) {
  const l = LAND[id];
  const H = STRETCH.box.h;
  g.fillStyle(l.a, 1);
  g.fillRect(-360, -H, 720, H);
  g.fillStyle(l.b, 1);
  for (let y = 0; y < 6; y++) for (let x = 0; x < 10; x++) if ((x + y) % 2) g.fillRect(-360 + x * 72, -H + y * 70, 72, 70);
  g.fillStyle(l.edge, 1);
  g.fillRect(-P - 7, -H, 2 * P + 14, H);
  g.fillStyle(l.path, 1);
  g.fillRect(-P, -H, 2 * P, H);
  g.fillStyle(l.edge, 0.7);
  for (let i = 0; i < 9; i++) g.fillEllipse(-76 + ((i * 61) % 153), -H + 22 + i * 46, 13, 5);
  const trees = id === 'forest'
    ? [[-205, 20], [128, 60], [-150, 130], [196, 165], [-214, 225], [118, 270], [-158, 325], [190, 370]]
    : [[-180, 40], [128, 150], [-168, 270], [140, 350]];
  // One stretch up and down as well, so a tree at the edge goes on in the next picture
  for (const up of [-H, 0, H]) {
    trees.forEach(([x, y], i) => {
      if (id === 'palace' && i % 2) {
        const [a, b] = [x + 22, -H + up + y + 50];
        g.fillStyle(C.treeDark, 1);
        g.fillRoundedRect(a - 24, b - 30, 62, 32, 10);
        g.fillStyle(C.treeMid, 1);
        g.fillRoundedRect(a - 24, b - 32, 62, 25, 10);
        g.fillStyle(C.flowerPink, 1);
        for (const [p, q] of [[-12, -22], [4, -16], [22, -24]]) g.fillCircle(a + p, b + q, 4);
        return;
      }
      g.save();
      g.translateCanvas(x, -H + up + y);
      g.scaleCanvas(1.6, 1.6);
      drawTree(g, id === 'farm' ? (i * 0.35) % 1 : (i % 3) * 0.28);
      g.restore();
    });
  }
}

const half = (t: Thing) => ((t.x1 - t.x0) / 2) * SLANT;
export const upBox = (t: Thing) => ({ x: -130, y: -half(t) - t.h - 62 - (t.kind === 'branch' ? t.base : 0), w: 260, h: half(t) * 2 + t.h + 80 + (t.kind === 'branch' ? t.base : 0) });
export const upKey = (t: Thing, id: CourseId) => `ride:up:${t.kind}:${Math.round(t.x1 - t.x0)}:${id}`;

function shade(g: G, y: number, h: number) {
  g.fillStyle(C.shadow, 0.14);
  g.fillEllipse(0, y, 2 * P + 10, h);
}

function rowOfLow(g: G, id: CourseId, y: number) {
  g.save();
  g.translateCanvas(0, y);
  if (id === 'forest') {
    // One long log across the path
    g.fillStyle(C.trunk, 1);
    g.fillRoundedRect(-P - 4, -40, 2 * P + 8, 40, 16);
    g.fillStyle(0x94633c, 1);
    g.fillRoundedRect(-P - 4, -40, 2 * P - 6, 14, 7);
    g.fillStyle(0xe0b98a, 1);
    g.fillEllipse(P - 4, -20, 20, 38);
    g.lineStyle(2, 0xb98a5a, 1);
    g.strokeEllipse(P - 4, -20, 11, 22);
    g.fillStyle(C.moss, 1);
    g.fillEllipse(-50, -39, 34, 10);
    g.fillEllipse(22, -38, 22, 8);
  } else for (const x of [-63, 0, 63]) low(g, id, x);
  g.restore();
}

export function drawThingUp(g: G, t: Thing, id: CourseId) {
  const d = half(t);
  switch (t.kind) {
    case 'fence':
    case 'tall': {
      const tall = t.kind === 'tall';
      const rows = tall ? 4 : 3;
      shade(g, 2, 14);
      g.fillStyle(C.woodDark, 1);
      for (const x of [-P + 2, -32, 26, P - 8]) g.fillRoundedRect(x, -t.h - 9, 7, t.h + 9, 3);
      const n = 12;
      const w = (2 * P + 6) / n;
      for (let r = 0; r < rows; r++) {
        for (let i = 0; i < n; i++) {
          g.fillStyle((i + (tall ? r : 0)) % 2 ? C.white : tall ? 0x8a5bb0 : C.roof, 1);
          g.fillRect(-P - 3 + i * w, -t.h + r * 15, w, 9);
        }
      }
      break;
    }
    case 'bale':
      shade(g, 2, 14);
      rowOfLow(g, id, 4);
      break;
    case 'bales':
      shade(g, d * 0.5 + 2, 14);
      rowOfLow(g, id, -d * 0.5);
      rowOfLow(g, id, d * 0.5 + 4);
      break;
    case 'water':
      g.fillStyle(C.sand, 1);
      g.fillRoundedRect(-P - 12, -d - 7, 2 * P + 24, d * 2 + 14, 13);
      g.fillStyle(C.water, 1);
      g.fillRoundedRect(-P - 5, -d, 2 * P + 10, d * 2, 10);
      g.fillStyle(C.waterLight, 1);
      for (let y = -d + 14, i = 0; y < d - 8; y += 20, i++) {
        g.fillRoundedRect(-78 + ((i * 47) % 60), y, 30, 4, 2);
        g.fillRoundedRect(18 + ((i * 31) % 40), y + 8, 24, 4, 2);
      }
      break;
    case 'wagon': {
      const w = 2 * P - 6;
      const top = -d - t.h;
      g.fillStyle(C.shadow, 0.16);
      g.fillRoundedRect(-w / 2 - 12, -d + 4, w + 24, d * 2 + 6, 12);
      // Wheels stick out on both sides
      const n = Math.max(2, Math.round((t.x1 - t.x0) / 170));
      for (let i = 0; i < n; i++) {
        const y = -d + 12 + ((2 * d - 30) * i) / (n - 1);
        for (const s of [-1, 1]) {
          g.fillStyle(C.trunk, 1);
          g.fillRoundedRect(s * (w / 2 + 2) - 7, y - 18, 14, 38, 6);
        }
      }
      // The straw on top, and the end we see
      g.fillStyle(C.wood, 1);
      g.fillRoundedRect(-w / 2, top, w, 2 * d + 20, 8);
      g.fillStyle(C.straw, 1);
      g.fillRoundedRect(-w / 2 + 8, top + 6, w - 16, 2 * d + 6, 8);
      g.fillStyle(C.strawLine, 1);
      for (let y = top + 18, i = 0; y < d - t.h; y += 17, i++) {
        g.fillRect(-70 + ((i * 53) % 70), y, 22, 3);
        g.fillRect(6 + ((i * 37) % 50), y + 7, 22, 3);
      }
      g.fillStyle(C.woodDark, 1);
      g.fillRoundedRect(-w / 2, d - t.h, w, t.h - 12, 6);
      g.fillStyle(C.wood, 1);
      g.fillRoundedRect(-w / 2, d - t.h, w, t.h - 32, 6);
      g.fillStyle(C.woodDark, 1);
      g.fillRect(-w / 2 + 6, d - t.h + 15, w - 12, 3);
      for (const s of [-1, 1]) {
        g.fillStyle(C.trunk, 1);
        g.fillRoundedRect(s * (w / 2 - 20) - 8, d - 32, 16, 34, 7);
      }
      break;
    }
    case 'mushroom':
      shade(g, 2, 16);
      for (const x of [-64, 0, 64]) {
        g.fillStyle(C.cream, 1);
        g.fillRoundedRect(x - 11, -22, 22, 24, 6);
        g.fillStyle(C.cap, 1);
        g.fillEllipse(x, -24, 64, 34);
        g.fillStyle(C.white, 0.9);
        g.fillEllipse(x - 15, -26, 12, 8);
        g.fillEllipse(x + 8, -33, 13, 7);
        g.fillEllipse(x + 19, -20, 9, 6);
      }
      break;
    case 'branch': {
      const y = -t.base;
      shade(g, 0, 26);
      g.fillStyle(C.trunk, 1);
      for (const x of [-P - 16, P + 4]) g.fillRoundedRect(x, y - 26, 12, t.base + 28, 5);
      g.fillRoundedRect(-P - 18, y - 24, 2 * P + 36, 12, 6);
      leaves(g, [-98, -72, -46, -20, 6, 32, 58, 84, 102], y - 16);
      break;
    }
  }
}

/** A row of leaves with a few flowers, hanging down to just under `y`. */
export function leaves(g: G, xs: number[], y: number) {
  g.fillStyle(C.treeDark, 1);
  xs.forEach((x, i) => g.fillCircle(x, y + 2 + (i % 2) * 4, 17));
  g.fillStyle(C.treeMid, 1);
  xs.forEach((x, i) => g.fillCircle(x - 2, y - 4 + (i % 2) * 4, 13));
  g.fillStyle(C.flowerYellow, 1);
  xs.forEach((x, i) => i % 2 && g.fillCircle(x + 3, y + 4, 4));
}

export const ARCH_UP_BOX = { x: -130, y: -226, w: 260, h: 232 };
export function drawArchUp(g: G) {
  g.fillStyle(C.wood, 1);
  g.fillRoundedRect(-P - 18, -212, 11, 214, 4);
  g.fillRoundedRect(P + 7, -212, 11, 214, 4);
  const n = 14;
  const w = (2 * P + 20) / n;
  for (let y = 0; y < 2; y++) {
    for (let i = 0; i < n; i++) {
      g.fillStyle((i + y) % 2 ? C.cream : C.ink, 1);
      g.fillRect(-P - 10 + i * w, -210 + y * 15, w + 0.5, 15);
    }
  }
  const cols = [C.roof, C.gold, C.water, C.flowerPink, C.leaf];
  for (let i = 0; i < 9; i++) {
    g.fillStyle(cols[i % 5], 1);
    g.fillTriangle(-P - 4 + i * 22, -179, -P + 16 + i * 22, -179, -P + 6 + i * 22, -159);
  }
  g.fillStyle(C.gold, 1);
  g.fillCircle(-P - 12, -215, 8);
  g.fillCircle(P + 12, -215, 8);
}

export const PRINT_UP_BOX = { x: -20, y: -150, w: 40, h: 170 };
/** Easy: a hoof print where to tap, with a line as long as to hold. */
export function drawPrintUp(g: G, hold: boolean) {
  if (hold) {
    g.fillStyle(C.white, 0.6);
    g.fillRoundedRect(-4, -136, 8, 120, 4);
  }
  g.lineStyle(6, C.white, 1);
  g.beginPath();
  g.arc(0, 0, 12, 2.3, 7.1);
  g.strokePath();
}

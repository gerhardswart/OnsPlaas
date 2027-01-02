import Phaser from 'phaser';
import { C } from './palette';
import { drawTree } from './world';
import { drawPalace } from './catBuilds';
import { leaves } from './rideUp';
import type { CourseId, Thing } from '../game/ride';

/** Everything along the way in Horse Jumps. Things stand with the middle of their bottom at (0, 0). */
type G = Phaser.GameObjects.Graphics;

interface Look {
  sky: number;
  far: number;
  near: number;
  top: number;
  soil: number;
}

export const LOOKS: Record<CourseId, Look> = {
  farm: { sky: 0xbfe6f5, far: 0xb1dda6, near: 0xa2d28f, top: C.grassDark, soil: C.soil },
  forest: { sky: 0xbfe0c4, far: 0x98c48f, near: 0x86b184, top: C.woodsDark, soil: 0x6b4a2e },
  palace: { sky: 0xffe0d0, far: 0xf0d2dd, near: 0xe2c2d6, top: 0xd9c9b0, soil: 0xb59f86 },
};

/** One stretch of the far hills, which fits onto itself. Its bottom is at 0. */
export const HILLS = { w: 420, box: { x: 0, y: -160, w: 420, h: 162 } };
export function drawHills(g: G, id: CourseId) {
  g.fillStyle(LOOKS[id].far, 1);
  for (const x of [0, 210, 420]) g.fillEllipse(x, 0, 330, 300);
}

/** One stretch of what stands behind the lane, softened with the colour of the sky so the jumps stand out. */
export const SCENERY = { w: 960, box: { x: 0, y: -230, w: 960, h: 232 } };
export function drawScenery(g: G, id: CourseId) {
  const at = (x: number, y: number, k: number, draw: () => void) => {
    g.save();
    g.translateCanvas(x, y);
    g.scaleCanvas(k, k);
    draw();
    g.restore();
  };
  g.fillStyle(LOOKS[id].near, 1);
  for (const x of [0, 240, 480, 720, 960]) g.fillEllipse(x, 4, 330, id === 'forest' ? 110 : 140);
  if (id === 'farm') {
    at(430, 0, 1.15, () => {
      g.fillStyle(C.roof, 1);
      g.fillRect(-36, -52, 72, 52);
      g.fillStyle(C.roofDark, 1);
      g.fillTriangle(-44, -50, 44, -50, 0, -84);
      g.fillStyle(C.cream, 1);
      g.fillRect(-13, -30, 26, 30);
      g.lineStyle(3, C.roof, 1);
      g.lineBetween(-13, -30, 13, 0);
      g.lineBetween(13, -30, -13, 0);
    });
    for (const [x, v] of [[90, 0.9], [260, 0.2], [610, 0.7], [800, 0.3]]) at(x, -62, 1.3, () => drawTree(g, v));
  } else if (id === 'forest') {
    // One more on each side, so the row goes on into the next picture
    for (let i = -1; i <= 15; i++) at(8 + i * 64, -92 - ((i + 3) % 3) * 8, 1.7, () => drawTree(g, ((i + 3) % 3) * 0.28));
  } else {
    at(250, -148, 0.6, () => drawPalace(g));
    for (const x of [60, 680, 820]) at(x, -60, 1.25, () => drawTree(g, 0.1));
  }
  // The wash only goes over what is drawn: a see-through layer would show as a box against the sky
}
export const SCENERY_ALPHA = 0.6;

/** One stretch of the lane. Its top is at 0. */
export const LANE = { w: 300, box: { x: 0, y: 0, w: 300, h: 110 } };
export function drawLane(g: G, id: CourseId) {
  const l = LOOKS[id];
  g.fillStyle(l.soil, 1);
  g.fillRect(0, 0, 300, 110);
  g.fillStyle(l.top, 1);
  g.fillRect(0, 0, 300, 13);
  g.fillStyle(0x000000, 0.08);
  for (let i = 0; i < 6; i++) g.fillRoundedRect(i * 50 + (i % 3) * 9, 30 + (i % 4) * 18, 20, 5, 2.5);
}

export const CLOUD_BOX = { x: -40, y: -28, w: 80, h: 42 };
export function drawCloud(g: G) {
  g.fillStyle(C.white, 1);
  g.fillEllipse(0, 0, 70, 22);
  g.fillCircle(-10, -9, 14);
  g.fillCircle(10, -7, 11);
}

/** The space one thing takes up, with room for its edges. */
export const thingBox = (t: Thing) => t.kind === 'branch' ? { x: -60, y: -t.base - 60, w: 120, h: t.base + 70 } : ({ x: -(t.x1 - t.x0) / 2 - 20, y: -t.h - 30, w: t.x1 - t.x0 + 40, h: t.h + 72 });
export const thingKey = (t: Thing, id: CourseId) => `ride:${t.kind}:${Math.round(t.x1 - t.x0)}:${id}`;

/** What stands low: a bale of hay, a log or a clipped hedge. */
export function low(g: G, id: CourseId, x: number) {
  if (id === 'farm') {
    g.fillStyle(C.strawLine, 1);
    g.fillRoundedRect(x - 28, -40, 56, 40, 8);
    g.fillStyle(C.straw, 1);
    g.fillRoundedRect(x - 28, -40, 56, 33, 8);
    g.fillStyle(C.strawLine, 1);
    for (const [a, b] of [[-20, -32], [4, -26], [-10, -18], [10, -14]]) g.fillRect(x + a, b, 13, 2);
    g.fillStyle(C.roof, 1);
    g.fillRect(x - 14, -40, 4, 40);
    g.fillRect(x + 10, -40, 4, 40);
  } else if (id === 'forest') {
    g.fillStyle(C.trunk, 1);
    g.fillRoundedRect(x - 27, -38, 54, 38, 14);
    g.fillStyle(0x94633c, 1);
    g.fillRoundedRect(x - 27, -38, 54, 11, 6);
    g.fillStyle(0xe0b98a, 1);
    g.fillEllipse(x + 18, -19, 20, 34);
    g.lineStyle(2, 0xb98a5a, 1);
    g.strokeEllipse(x + 18, -19, 11, 20);
    g.fillStyle(C.moss, 1);
    g.fillEllipse(x - 12, -37, 22, 9);
  } else {
    g.fillStyle(C.treeDark, 1);
    g.fillRoundedRect(x - 28, -40, 56, 40, 10);
    g.fillStyle(C.treeMid, 1);
    g.fillRoundedRect(x - 28, -40, 56, 29, 10);
    for (const [a, b] of [[-16, -28], [2, -32], [17, -24], [-4, -18]]) {
      g.fillStyle(C.flowerPink, 1);
      g.fillCircle(x + a, b, 4);
      g.fillStyle(C.gold, 1);
      g.fillCircle(x + a, b, 1.6);
    }
  }
}

export function drawThing(g: G, t: Thing, id: CourseId) {
  const w = t.x1 - t.x0;
  switch (t.kind) {
    case 'fence':
      g.fillStyle(C.wood, 1);
      for (const x of [-15, 11]) g.fillRoundedRect(x, -54, 6, 54, 3);
      for (let r = 0; r < 3; r++) {
        for (let i = 0; i < 4; i++) {
          g.fillStyle(i % 2 ? C.white : C.roof, 1);
          g.fillRect(-21 + i * 10.5, -46 + r * 15, 10.5, 8);
        }
      }
      break;
    case 'tall':
      g.fillStyle(C.wood, 1);
      for (const x of [-15, 9]) g.fillRoundedRect(x, -66, 6, 66, 3);
      for (let r = 0; r < 4; r++) {
        for (let i = 0; i < 4; i++) {
          g.fillStyle((i + r) % 2 ? C.white : 0x8a5bb0, 1);
          g.fillRect(-20 + i * 10, -58 + r * 15, 10, 8);
        }
      }
      break;
    case 'branch':
      g.fillStyle(C.trunk, 1);
      g.fillRoundedRect(-5, -t.base - 24, 10, t.base + 24, 4);
      leaves(g, [-32, -10, 12, 34], -t.base - 16);
      break;
    case 'bale':
      low(g, id, 0);
      break;
    case 'bales':
      low(g, id, -28);
      low(g, id, 28);
      break;
    case 'water':
      g.fillStyle(C.sand, 1);
      g.fillRoundedRect(-w / 2 - 6, -2, w + 12, 40, 10);
      g.fillStyle(C.water, 1);
      g.fillRoundedRect(-w / 2, 2, w, 34, 8);
      g.fillStyle(C.waterLight, 1);
      for (let x = -w / 2 + 16, i = 0; x < w / 2 - 34; x += 42, i++) g.fillRoundedRect(x, 9 + (i % 3) * 8, 26, 3, 1.5);
      break;
    case 'wagon': {
      g.fillStyle(C.straw, 1);
      g.fillRoundedRect(-w / 2 + 2, -t.h, w - 4, 34, 10);
      g.fillStyle(C.strawLine, 1);
      for (let i = 16, n = 0; i < w - 26; i += 26, n++) g.fillRect(-w / 2 + i, -t.h + 7 + (n % 3) * 5, 13, 2);
      g.fillStyle(C.wood, 1);
      g.fillRoundedRect(-w / 2, -44, w, 24, 5);
      g.fillStyle(C.woodDark, 1);
      g.fillRect(-w / 2 + 4, -33, w - 8, 3);
      const n = Math.max(2, Math.round(w / 170));
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 30 + ((w - 60) * i) / (n - 1);
        g.fillStyle(C.trunk, 1);
        g.fillCircle(x, -16, 16);
        g.fillStyle(C.wood, 1);
        g.fillCircle(x, -16, 11);
        g.fillStyle(C.trunk, 1);
        g.fillCircle(x, -16, 4);
      }
      break;
    }
    case 'mushroom':
      g.fillStyle(C.cream, 1);
      g.fillRoundedRect(-11, -24, 22, 24, 6);
      g.fillStyle(C.cap, 1);
      g.fillEllipse(0, -24, 66, 28);
      g.fillStyle(C.white, 0.9);
      g.fillEllipse(-16, -26, 12, 7);
      g.fillEllipse(8, -31, 13, 6);
      g.fillEllipse(20, -21, 9, 5);
  }
}

export const FLAG_BOX = { x: -6, y: -82, w: 52, h: 86 };
/** A flag that saves your place: white until you pass it, then green. */
export function drawFlag(g: G, passed: boolean) {
  g.fillStyle(C.woodDark, 1);
  g.fillRoundedRect(-3, -78, 6, 78, 3);
  g.fillStyle(passed ? 0x3f9a4a : C.cream, 1);
  g.fillTriangle(3, -76, 40, -62, 3, -46);
}

export const ARCH_BOX = { x: -84, y: -206, w: 168, h: 210 };
/** The finish: two posts with a cloth and bunting between them. */
export function drawArch(g: G) {
  g.fillStyle(C.wood, 1);
  g.fillRoundedRect(-76, -190, 10, 190, 4);
  g.fillRoundedRect(66, -190, 10, 190, 4);
  for (let y = 0; y < 2; y++) {
    for (let i = 0; i < 10; i++) {
      g.fillStyle((i + y) % 2 ? C.cream : C.ink, 1);
      g.fillRect(-70 + i * 14, -190 + y * 14, 14, 14);
    }
  }
  const cols = [C.roof, C.gold, C.water, C.flowerPink, C.leaf, C.gold, C.roof];
  cols.forEach((c, i) => {
    g.fillStyle(c, 1);
    g.fillTriangle(-66 + i * 19, -160, -50 + i * 19, -160, -58 + i * 19, -142);
  });
  g.fillStyle(C.gold, 1);
  g.fillCircle(-71, -194, 8);
  g.fillCircle(71, -194, 8);
}

export const PRINT_BOX = { x: -16, y: -16, w: 210, h: 32 };
/** Easy: a hoof print where to tap, with a line behind it as long as to hold. */
export function drawPrint(g: G, hold: boolean) {
  if (hold) {
    g.fillStyle(C.white, 0.55);
    g.fillRoundedRect(14, -3.5, 150, 7, 3.5);
  }
  g.lineStyle(5, C.white, 0.95);
  g.beginPath();
  g.arc(0, 0, 10, 2.3, 7.1);
  g.strokePath();
}

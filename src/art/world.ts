import Phaser from 'phaser';
import { drawCatLord, drawScratchPost, drawCushions, drawFountain, drawPalace, drawPalaceSite, drawCatStatue } from './catBuilds';
import { C } from './palette';
import { drawCan, drawScythe } from './icons';
import { TILE } from '../config';
import { Ground, MAP_H, MAP_W, POND, PEN, RIVER_X, BRIDGE, Prop, hash } from '../world/map';
import { CAMP } from '../world/woods';
import { PALACE, COURT, POOLS } from '../world/palace';

type G = Phaser.GameObjects.Graphics;
const T = TILE;

/** Draw the whole ground layer (grass, soil, paths, water) into one Graphics. */
export function drawGround(g: G, ground: Ground[][]) {
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const c = ground[y][x];
      const X = x * T;
      const Y = y * T;
      const h = hash(x, y);
      g.fillStyle(c === 'm' ? C.meadow : (x + y) % 2 ? C.grassA : C.grassB, 1);
      g.fillRect(X, Y, T, T);

      if (c === '.' || c === 'T') {
        if (h > 0.55) {
          g.fillStyle(C.grassDark, 1);
          g.fillTriangle(X + T * h - 2, Y + T * 0.7, X + T * h, Y + T * 0.52, X + T * h + 2, Y + T * 0.7);
          g.fillTriangle(X + T * h + 4, Y + T * 0.72, X + T * h + 7, Y + T * 0.56, X + T * h + 9, Y + T * 0.72);
        }
      }
      if (c === 'f' || c === 'm') {
        const cols = [C.white, C.flowerPink, C.flowerYellow];
        for (let i = 0; i < (c === 'm' ? 3 : 2); i++) {
          const a = hash(x + i * 7, y + i * 3);
          g.fillStyle(cols[(i + Math.floor(h * 9)) % 3], 1);
          g.fillCircle(X + T * (0.15 + a * 0.7), Y + T * (0.2 + hash(y, x + i) * 0.65), 2.6);
        }
      }
      if (c === 'P') {
        g.fillStyle(C.soil, 1);
        g.fillRoundedRect(X + 1, Y + 1, T - 2, T - 2, 6);
        g.fillStyle(C.soilLine, 1);
        for (let i = 1; i < 4; i++) g.fillRect(X + T * 0.14, Y + (T * i) / 4 - 1, T * 0.72, 2);
      }
      if (c === '=') {
        g.fillStyle(C.path, 1);
        g.fillRect(X, Y, T, T);
        g.fillStyle(C.pathDot, 1);
        g.fillCircle(X + T * h, Y + T * 0.3, 2.2);
        g.fillCircle(X + T * 0.7, Y + T * hash(x + 1, y), 1.8);
      }
      if (c === 'N') {
        g.fillStyle(C.straw, 1);
        g.fillRect(X, Y, T, T);
        g.fillStyle(C.strawLine, 1);
        for (let i = 0; i < 3; i++) {
          const a = hash(x + i, y);
          g.fillRect(X + T * a * 0.7, Y + T * (0.2 + i * 0.28), T * 0.25, 1.5);
        }
      }
      if (c === 'r' || c === 'b') {
        g.fillStyle(C.water, 1);
        g.fillRect(X + 4, Y, T - 8, T);
        g.fillStyle(C.sand, 1);
        g.fillRect(X, Y, 4, T);
        g.fillRect(X + T - 4, Y, 4, T);
        g.fillStyle(C.waterLight, 1);
        g.fillRoundedRect(X + T * 0.25, Y + T * (0.2 + h * 0.4), T * 0.3, 3, 1.5);
      }
    }
  }

  // Pond as one rounded shape with a sandy edge
  const px = POND.x * T, py = POND.y * T, pw = POND.w * T, ph = POND.h * T;
  g.fillStyle(C.sand, 1);
  g.fillRoundedRect(px - 4, py - 4, pw + 8, ph + 8, T * 0.9);
  g.fillStyle(C.water, 1);
  g.fillRoundedRect(px + 4, py + 4, pw - 8, ph - 8, T * 0.75);
  g.fillStyle(C.waterLight, 1);
  for (let i = 0; i < 6; i++) {
    g.fillRoundedRect(px + T * (0.6 + hash(i, 3) * 3.2), py + T * (0.6 + hash(3, i) * 2.6), T * 0.45, 3, 1.5);
  }
  // Lily pads
  g.fillStyle(C.leaf, 1);
  g.fillCircle(px + T * 0.9, py + ph - T * 0.9, 7);
  g.fillCircle(px + pw - T * 1.1, py + T * 0.9, 6);
  g.fillStyle(C.flowerPink, 1);
  g.fillCircle(px + T * 0.95, py + ph - T * 0.95, 2.5);

  const bx = BRIDGE.x * T, by = BRIDGE.y * T;
  if (ground[BRIDGE.y][BRIDGE.x] !== 'b') {
    // The fixed bridge: river underneath, sturdy planks and rails on top
    g.fillStyle(C.water, 1);
    g.fillRect(bx + 4, by, T - 8, T);
    g.fillStyle(C.woodDark, 1);
    g.fillRect(bx - 6, by + 2, T + 12, T - 4);
    g.fillStyle(C.wood, 1);
    for (let i = 0; i < 5; i++) g.fillRect(bx - 4 + i * ((T + 8) / 5), by + 5, (T + 8) / 5 - 2, T - 10);
    g.fillStyle(C.trunk, 1);
    g.fillRect(bx - 6, by + 1, T + 12, 4);
    g.fillRect(bx - 6, by + T - 5, T + 12, 4);
    return;
  }
  // Broken bridge planks
  g.fillStyle(C.wood, 1);
  g.fillRect(bx - 4, by + 10, 14, T - 20);
  g.fillRect(bx + T - 10, by + 10, 14, T - 20);
  g.fillStyle(C.woodDark, 1);
  g.fillRect(bx - 4, by + 8, 16, 3);
  g.fillRect(bx + T - 12, by + T - 11, 16, 3);
  void RIVER_X;
}

/** Fence around the back and sides of the animal pen (or the horse pen), with a closed gate at the top right. */
export function drawPenFence(g: G, p = PEN) {
  const x0 = p.x * T, y0 = p.y * T, x1 = (p.x + p.w) * T, y1 = (p.y + p.h) * T;
  g.fillStyle(C.woodDark, 1);
  const rail = (ax: number, ay: number, bx: number, by: number) => {
    if (ay === by) {
      g.fillRect(ax, ay - 8, bx - ax, 3);
      g.fillRect(ax, ay - 16, bx - ax, 3);
    } else {
      g.fillRect(ax - 1.5, ay - 12, 3, by - ay);
    }
  };
  const gate0 = x1 - T * 1.6, gate1 = x1 - T * 0.6;
  rail(x0, y0, gate0, y0);
  rail(gate1, y0, x1, y0);
  rail(x0, y0, x0, y1);
  rail(x1, y0, x1, y1);
  g.fillStyle(C.wood, 1);
  const post = (x: number, y: number) => g.fillRoundedRect(x - 3, y - 22, 6, 22, 2);
  for (let x = x0; x <= x1 + 1; x += T) {
    if (x > gate0 + 1 && x < gate1 - 1) continue;
    post(x, y0);
  }
  // The gate: lighter planks with a slanted brace, shut so nobody gets in or out
  g.fillRect(gate0, y0 - 9, gate1 - gate0, 4);
  g.fillRect(gate0, y0 - 18, gate1 - gate0, 4);
  g.lineStyle(3, C.wood, 1);
  g.lineBetween(gate0 + 4, y0 - 7, gate1 - 4, y0 - 16);
  post(gate0, y0);
  post(gate1, y0);
  for (let y = y0 + T; y < y1; y += T) {
    post(x0, y);
    post(x1, y);
  }
}

/** The front of the pen's fence, apart from the rest so it is drawn in front of the animals. */
export function drawPenFront(g: G, p = PEN) {
  const x0 = p.x * T, x1 = (p.x + p.w) * T, y1 = (p.y + p.h) * T;
  g.fillStyle(C.woodDark, 1);
  g.fillRect(x0, y1 - 8, x1 - x0, 3);
  g.fillRect(x0, y1 - 16, x1 - x0, 3);
  g.fillStyle(C.wood, 1);
  for (let x = x0; x <= x1 + 1; x += T) g.fillRoundedRect(x - 3, y1 - 22, 6, 22, 2);
}

/** A tree whose trunk base is at local (T/2, T). */
export function drawTree(g: G, variant: number) {
  g.fillStyle(C.shadow, 0.16);
  g.fillEllipse(T / 2, T - 4, T * 0.8, T * 0.22);
  g.fillStyle(C.trunk, 1);
  g.fillRoundedRect(T * 0.42, T * 0.45, T * 0.16, T * 0.52, 3);
  const r = T * (0.38 + variant * 0.06);
  g.fillStyle(C.treeDark, 1);
  g.fillCircle(T / 2, T * 0.3, r);
  g.fillCircle(T * 0.25, T * 0.42, r * 0.7);
  g.fillCircle(T * 0.75, T * 0.42, r * 0.7);
  g.fillStyle(C.treeMid, 1);
  g.fillCircle(T * 0.42, T * 0.22, r * 0.72);
  g.fillStyle(C.treeLight, 1);
  g.fillCircle(T * 0.36, T * 0.12, r * 0.28);
  if (variant > 0.6) {
    g.fillStyle(C.berry, 1);
    g.fillCircle(T * 0.62, T * 0.34, 3);
    g.fillCircle(T * 0.3, T * 0.44, 3);
    g.fillCircle(T * 0.55, T * 0.08, 3);
  }
}

/** Draw a building or prop with local (0,0) at its top-left tile corner. */
export function drawProp(g: G, p: Prop, repaired = false) {
  const w = p.w * T, h = p.h * T;
  g.fillStyle(C.shadow, 0.16);
  g.fillEllipse(w / 2, h - 2, w * 0.95, T * 0.4);
  switch (p.kind) {
    case 'house': {
      // walls
      g.fillStyle(C.wall, 1);
      g.fillRect(T * 0.15, T * 1.1, w - T * 0.3, h - T * 1.15);
      g.fillStyle(C.wallShade, 1);
      g.fillRect(T * 0.15, h - T * 0.25, w - T * 0.3, T * 0.2);
      // chimney
      g.fillStyle(0x9c6b5a, 1);
      g.fillRect(w - T * 1.4, -T * 0.1, T * 0.45, T * 0.8);
      // roof
      g.fillStyle(C.roof, 1);
      g.fillPoints(
        [
          { x: -T * 0.1, y: T * 1.3 },
          { x: T * 0.55, y: T * 0.15 },
          { x: w - T * 0.55, y: T * 0.15 },
          { x: w + T * 0.1, y: T * 1.3 },
        ] as Phaser.Math.Vector2[],
        true,
      );
      g.fillStyle(C.roofDark, 1);
      for (let i = 1; i < 4; i++) g.fillRect(T * 0.2 + i * 2, T * 0.15 + i * T * 0.28, w - T * 0.4 - i * 4, 2);
      // windows
      for (const wx of [T * 0.5, w - T * 1.4]) {
        g.fillStyle(C.white, 1);
        g.fillRoundedRect(wx - 3, T * 1.6 - 3, T * 0.9 + 6, T * 0.75 + 6, 5);
        g.fillStyle(C.window, 1);
        g.fillRoundedRect(wx, T * 1.6, T * 0.9, T * 0.75, 4);
        g.fillStyle(C.white, 1);
        g.fillRect(wx + T * 0.43, T * 1.6, 3, T * 0.75);
        g.fillStyle(C.flowerPink, 1);
        g.fillRect(wx - 2, T * 2.4, T * 0.9 + 4, 6);
        g.fillStyle(C.leaf, 1);
        g.fillCircle(wx + 6, T * 2.4, 4);
        g.fillCircle(wx + T * 0.8, T * 2.4, 4);
      }
      // door
      g.fillStyle(C.woodDark, 1);
      g.fillRoundedRect(w / 2 - T * 0.35, h - T * 1.25, T * 0.7, T * 1.05, { tl: 14, tr: 14, bl: 0, br: 0 });
      g.fillStyle(C.gold, 1);
      g.fillCircle(w / 2 + T * 0.2, h - T * 0.7, 2.5);
      // pot sign
      g.fillStyle(C.ink, 1);
      g.fillEllipse(w / 2, h - T * 1.45, 18, 10);
      g.fillRect(w / 2 - 12, h - T * 1.5, 24, 3);
      break;
    }
    case 'shed': {
      g.fillStyle(C.wood, 1);
      g.fillRect(T * 0.1, T * 0.6, w - T * 0.2, h - T * 0.65);
      g.fillStyle(C.woodDark, 1);
      for (let i = 1; i < 5; i++) g.fillRect(T * 0.1 + (i * (w - T * 0.2)) / 5, T * 0.7, 2, h - T * 0.8);
      g.fillStyle(C.roof, 1);
      g.fillPoints(
        [
          { x: 0, y: T * 0.75 },
          { x: T * 0.3, y: T * 0.1 },
          { x: w - T * 0.3, y: T * 0.1 },
          { x: w, y: T * 0.75 },
        ] as Phaser.Math.Vector2[],
        true,
      );
      g.fillStyle(C.woodDark, 1);
      g.fillRect(w / 2 - T * 0.3, h - T * 0.95, T * 0.6, T * 0.9);
      // a can and a scythe on the wall, and a seed sack by the door
      drawCan(g, T * 0.42, h - T * 0.62, 24);
      drawScythe(g, w - T * 0.38, h - T * 0.62, 32);
      g.fillStyle(0xe9d3a1, 1);
      g.fillEllipse(T * 0.42, h - T * 0.2, T * 0.36, T * 0.38);
      g.fillStyle(C.leaf, 1);
      g.fillCircle(T * 0.42, h - T * 0.2, 4);
      break;
    }
    case 'greenhouse': {
      // overgrown, broken glasshouse waiting for a family project
      g.fillStyle(C.woodDark, 1);
      g.fillRect(T * 0.1, T * 0.9, w - T * 0.2, h - T * 0.95);
      g.fillStyle(C.glass, 0.85);
      g.fillRect(T * 0.18, T * 0.98, w - T * 0.36, h - T * 1.1);
      g.fillStyle(C.glass, 1);
      g.fillPoints(
        [
          { x: 0, y: T * 1.0 },
          { x: w / 2, y: T * 0.05 },
          { x: w, y: T * 1.0 },
        ] as Phaser.Math.Vector2[],
        true,
      );
      g.lineStyle(3, C.woodDark, 1);
      for (let i = 1; i < 4; i++) g.lineBetween((i * w) / 4, T * 0.98, (i * w) / 4, h - T * 0.12);
      g.lineBetween(0, T * 1.0, w / 2, T * 0.05);
      g.lineBetween(w, T * 1.0, w / 2, T * 0.05);
      g.lineBetween(T * 0.18, h * 0.55, w - T * 0.18, h * 0.55);
      if (repaired) {
        // Clean glass, with rows of seedlings inside and a little sparkle
        g.fillStyle(C.soil, 1);
        g.fillRect(T * 0.3, h - T * 0.75, w - T * 0.6, T * 0.35);
        g.fillStyle(C.leafLight, 1);
        for (let x = T * 0.45; x < w - T * 0.4; x += T * 0.32) {
          g.fillEllipse(x - 3, h - T * 0.8, 7, 4);
          g.fillEllipse(x + 3, h - T * 0.84, 7, 4);
        }
        g.fillStyle(C.flowerPink, 1);
        g.fillCircle(T * 0.8, h * 0.5, 5);
        g.fillStyle(C.flowerYellow, 1);
        g.fillCircle(w - T * 0.9, h * 0.48, 5);
        g.fillStyle(C.white, 0.9);
        g.fillCircle(w * 0.35, T * 0.55, 3);
        g.fillCircle(w * 0.7, T * 1.4, 2.5);
        break;
      }
      // broken panes
      g.fillStyle(C.grassDark, 1);
      g.fillTriangle(T * 1.05, T * 1.1, T * 1.9, T * 1.1, T * 1.2, T * 1.9);
      g.fillTriangle(w - T * 0.9, h * 0.6, w - T * 0.3, h * 0.6, w - T * 0.3, h - T * 0.4);
      // vines
      g.fillStyle(C.treeMid, 1);
      for (let i = 0; i < 9; i++) g.fillCircle(T * 0.2 + hash(i, 1) * (w - T * 0.4), T * 0.9 + hash(1, i) * (h - T), 6 + hash(i, i) * 6);
      g.fillStyle(C.treeDark, 1);
      for (let i = 0; i < 5; i++) g.fillCircle(T * 0.2 + hash(i, 5) * (w - T * 0.4), h - T * 0.2 - hash(5, i) * T, 7);
      break;
    }
    case 'board': {
      g.fillStyle(C.trunk, 1);
      g.fillRect(T * 0.15, T * 0.2, 5, T * 0.78);
      g.fillRect(T * 0.85 - 5, T * 0.2, 5, T * 0.78);
      g.fillStyle(C.wood, 1);
      g.fillRoundedRect(T * 0.04, T * 0.08, T * 0.92, T * 0.6, 5);
      g.fillStyle(C.white, 1);
      g.fillRect(T * 0.14, T * 0.16, T * 0.28, T * 0.3);
      g.fillRect(T * 0.52, T * 0.2, T * 0.3, T * 0.24);
      g.fillStyle(0xfff3b0, 1);
      g.fillRect(T * 0.3, T * 0.4, T * 0.3, T * 0.22);
      g.fillStyle(C.roof, 1);
      g.fillCircle(T * 0.28, T * 0.17, 2.5);
      g.fillCircle(T * 0.67, T * 0.21, 2.5);
      g.fillCircle(T * 0.45, T * 0.41, 2.5);
      break;
    }
    case 'bell': {
      g.fillStyle(C.trunk, 1);
      g.fillRect(T * 0.12, T * 0.05, 5, T * 0.93);
      g.fillRect(T * 0.88 - 5, T * 0.05, 5, T * 0.93);
      g.fillRect(T * 0.08, T * 0.02, T * 0.84, 6);
      g.fillStyle(C.gold, 1);
      g.fillEllipse(T * 0.5, T * 0.32, T * 0.38, T * 0.42);
      g.fillRect(T * 0.29, T * 0.36, T * 0.42, T * 0.12);
      g.fillStyle(0xc99a20, 1);
      g.fillCircle(T * 0.5, T * 0.52, 4);
      g.fillStyle(C.white, 0.6);
      g.fillCircle(T * 0.42, T * 0.26, 3);
      break;
    }
    case 'well': {
      g.fillStyle(0xa9a39a, 1);
      g.fillEllipse(T * 0.5, T * 0.72, T * 0.8, T * 0.42);
      g.fillStyle(0x8c867d, 1);
      g.fillRect(T * 0.1, T * 0.55, T * 0.8, T * 0.2);
      g.fillStyle(C.water, 1);
      g.fillEllipse(T * 0.5, T * 0.58, T * 0.58, T * 0.22);
      g.fillStyle(C.trunk, 1);
      g.fillRect(T * 0.12, T * 0.05, 4, T * 0.55);
      g.fillRect(T * 0.88 - 4, T * 0.05, 4, T * 0.55);
      g.fillStyle(C.roof, 1);
      g.fillTriangle(0, T * 0.12, T * 0.5, -T * 0.2, T, T * 0.12);
      break;
    }
    case 'post': {
      // A signpost whose arrow points the way out of this map: left, right, up (to the palace) or down
      const way = p.to === 'palace' ? 'up' : p.to === 'farm' && p.y > MAP_H / 2 + 3 ? 'down' : p.x < MAP_W / 2 ? 'left' : 'right';
      g.fillStyle(C.trunk, 1);
      g.fillRect(T * 0.46, T * 0.3, 5, T * 0.68);
      g.fillStyle(C.wood, 1);
      if (way === 'left') g.fillTriangle(-T * 0.08, T * 0.35, T * 0.12, T * 0.12, T * 0.12, T * 0.58);
      else if (way === 'right') g.fillTriangle(T * 1.08, T * 0.35, T * 0.88, T * 0.12, T * 0.88, T * 0.58);
      else if (way === 'up') g.fillTriangle(T * 0.2, T * 0.17, T * 0.8, T * 0.17, T * 0.5, -T * 0.12);
      else g.fillTriangle(T * 0.25, T * 0.53, T * 0.75, T * 0.53, T * 0.5, T * 0.78);
      g.fillRoundedRect(T * 0.1, T * 0.15, T * 0.8, T * 0.4, 4);
      g.fillStyle(C.woodDark, 1);
      g.fillRect(T * 0.24, T * 0.29, T * 0.52, 3);
      g.fillRect(T * 0.3, T * 0.39, T * 0.4, 3);
      break;
    }
    case 'campfire': {
      g.fillStyle(C.rockDark, 1);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        g.fillCircle(T / 2 + Math.cos(a) * T * 0.32, T * 0.7 + Math.sin(a) * T * 0.16, T * 0.09);
      }
      g.fillStyle(C.trunk, 1);
      g.fillRoundedRect(T * 0.22, T * 0.62, T * 0.56, T * 0.1, 3);
      g.fillStyle(C.fire, 1);
      g.fillTriangle(T * 0.28, T * 0.66, T * 0.5, T * 0.12, T * 0.72, T * 0.66);
      g.fillStyle(C.fireLight, 1);
      g.fillTriangle(T * 0.38, T * 0.66, T * 0.5, T * 0.34, T * 0.62, T * 0.66);
      break;
    }
    case 'dummy': {
      // A straw practice dummy on a post, with a painted target on its belly
      g.fillStyle(C.trunk, 1);
      g.fillRect(T * 0.46, T * 0.3, 5, T * 0.68);
      g.fillRect(T * 0.14, T * 0.36, T * 0.72, 4);
      g.fillStyle(C.straw, 1);
      g.fillEllipse(T / 2, T * 0.55, T * 0.42, T * 0.42);
      g.fillCircle(T / 2, T * 0.14, T * 0.15);
      g.fillStyle(C.strawLine, 1);
      g.fillRect(T * 0.32, T * 0.48, T * 0.36, 2);
      g.fillStyle(C.roof, 1);
      g.fillCircle(T / 2, T * 0.58, T * 0.11);
      g.fillStyle(C.cream, 1);
      g.fillCircle(T / 2, T * 0.58, T * 0.06);
      g.fillStyle(C.roof, 1);
      g.fillCircle(T / 2, T * 0.58, T * 0.025);
      break;
    }
    case 'stump': {
      g.fillStyle(C.trunk, 1);
      g.fillRoundedRect(T * 0.2, T * 0.4, T * 0.6, T * 0.5, 6);
      g.fillStyle(C.wood, 1);
      g.fillEllipse(T / 2, T * 0.42, T * 0.6, T * 0.24);
      g.fillStyle(C.woodDark, 1);
      g.fillEllipse(T / 2, T * 0.42, T * 0.3, T * 0.1);
      break;
    }
    case 'cave': {
      // A rocky hill with a dark doorway at the bottom
      g.fillStyle(C.rockDark, 1);
      g.fillEllipse(w / 2, h * 0.62, w * 1.02, h * 0.95);
      g.fillStyle(C.rock, 1);
      g.fillEllipse(w / 2, h * 0.55, w * 0.92, h * 0.82);
      g.fillStyle(C.rockLight, 1);
      g.fillEllipse(w * 0.35, h * 0.32, w * 0.3, h * 0.18);
      g.fillStyle(C.bushLight, 1);
      g.fillCircle(w * 0.18, h * 0.3, T * 0.25);
      g.fillCircle(w * 0.82, h * 0.42, T * 0.3);
      g.fillStyle(C.caveDark, 1);
      g.fillEllipse(w / 2, h * 0.88, T * 1.5, T * 1.3);
      g.fillRect(w / 2 - T * 0.75, h * 0.88, T * 1.5, h * 0.12);
      break;
    }
    case 'sign': {
      g.fillStyle(C.trunk, 1);
      g.fillRect(T * 0.46, T * 0.3, 5, T * 0.68);
      g.fillStyle(C.wood, 1);
      g.fillRoundedRect(T * 0.05, T * 0.15, T * 0.9, T * 0.4, 4);
      g.fillStyle(C.woodDark, 1);
      g.fillTriangle(T * 0.7, T * 0.25, T * 0.85, T * 0.35, T * 0.7, T * 0.45);
      g.fillRect(T * 0.2, T * 0.33, T * 0.5, 3);
      break;
    }
    case 'catlord':
      return drawCatLord(g);
    case 'scratchpost':
      return drawScratchPost(g);
    case 'cushions':
      return drawCushions(g);
    case 'fountain':
      return drawFountain(g);
    case 'palace':
      return drawPalace(g, w, h);
    case 'palacesite':
      return drawPalaceSite(g, w, h);
    case 'catstatue':
      return drawCatStatue(g);
  }
}

/** Draw the ground of the Forest: woods floor, the camp's grass, moss, paths, bushes and rocks. */
export function drawWoodsGround(g: G, ground: Ground[][]) {
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const c = ground[y][x];
      const X = x * T;
      const Y = y * T;
      const h = hash(x, y);
      // Under a prop ('#'), use the floor around it: grass in the camp, woods floor elsewhere
      const grass = c === '.' || (c === '#' && x >= CAMP.x && y >= CAMP.y && x < CAMP.x + CAMP.w && y < CAMP.y + CAMP.h);
      const floor = grass ? ((x + y) % 2 ? C.grassA : C.grassB) : c === 'M' ? C.moss : (x + y) % 2 ? C.woodsA : C.woodsB;
      g.fillStyle(floor, 1);
      g.fillRect(X, Y, T, T);
      if ((c === 'D' || c === 'T') && h > 0.5) {
        g.fillStyle(C.woodsDark, 1);
        g.fillTriangle(X + T * h - 2, Y + T * 0.7, X + T * h, Y + T * 0.5, X + T * h + 2, Y + T * 0.7);
        g.fillCircle(X + T * (1 - h) * 0.8 + 4, Y + T * 0.3, 2);
      }
      if (c === '.' && h < 0.15) {
        g.fillStyle(C.flowerYellow, 1);
        g.fillCircle(X + T * (0.2 + h * 3), Y + T * 0.6, 2.4);
      }
      if (c === 'M') {
        g.fillStyle(C.mossDark, 1);
        g.fillCircle(X + T * h, Y + T * 0.75, 3);
        if (h > 0.45) {
          // Little mushrooms
          const mx = X + T * (0.2 + hash(y, x) * 0.6);
          const my = Y + T * (0.35 + h * 0.4);
          g.fillStyle(C.cream, 1);
          g.fillRect(mx - 1.5, my - 1, 3, 6);
          g.fillStyle(C.cap, 1);
          g.fillEllipse(mx, my - 1, 10, 6);
          g.fillStyle(C.white, 1);
          g.fillCircle(mx - 2, my - 2, 1.1);
        }
      }
      if (c === '=') {
        g.fillStyle(C.path, 1);
        g.fillRect(X, Y, T, T);
        g.fillStyle(C.pathDot, 1);
        g.fillCircle(X + T * h, Y + T * 0.3, 2.2);
        g.fillCircle(X + T * 0.7, Y + T * hash(x + 1, y), 1.8);
      }
      if (c === 'B') {
        g.fillStyle(C.shadow, 0.16);
        g.fillEllipse(X + T / 2, Y + T * 0.86, T * 0.9, T * 0.24);
        g.fillStyle(C.bush, 1);
        g.fillCircle(X + T * 0.3, Y + T * 0.58, T * 0.27);
        g.fillCircle(X + T * 0.7, Y + T * 0.58, T * 0.27);
        g.fillCircle(X + T * 0.5, Y + T * 0.42, T * 0.3);
        g.fillStyle(C.bushLight, 1);
        g.fillCircle(X + T * 0.42, Y + T * 0.34, T * 0.12);
        if (h > 0.08) {
          // Thorny bramble berries
          g.fillStyle(C.berry, 1);
          g.fillCircle(X + T * 0.66, Y + T * 0.5, 2.5);
          g.fillCircle(X + T * 0.3, Y + T * 0.62, 2.5);
        }
      }
      if (c === 'R') {
        g.fillStyle(C.shadow, 0.16);
        g.fillEllipse(X + T / 2, Y + T * 0.84, T * 0.86, T * 0.22);
        g.fillStyle(C.rockDark, 1);
        g.fillEllipse(X + T / 2, Y + T * 0.6, T * 0.8, T * 0.58);
        g.fillStyle(C.rock, 1);
        g.fillEllipse(X + T * 0.46, Y + T * 0.54, T * 0.66, T * 0.44);
        g.fillStyle(C.rockLight, 1);
        g.fillEllipse(X + T * 0.38, Y + T * 0.44, T * 0.22, T * 0.1);
        g.fillStyle(C.moss, 1);
        g.fillEllipse(X + T * 0.62, Y + T * 0.38, T * 0.2, T * 0.08);
      }
    }
  }
}

/** Draw the ground of Die Paleis: lawns and flowers, the stone courtyard, the royal carpet, hedges and lily pools. */
export function drawPalaceGround(g: G, ground: Ground[][]) {
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const c = ground[y][x];
      const X = x * T;
      const Y = y * T;
      const h = hash(x + 40, y);
      const stone = c === 'S' || (c === '#' && y <= PALACE.y + PALACE.h + 3 && x >= COURT.x && x < COURT.x + COURT.w);
      // Neatly mown stripes on the lawn
      g.fillStyle(x % 2 ? C.grassA : C.meadow, 1);
      g.fillRect(X, Y, T, T);
      if (stone) {
        g.fillStyle(STONE, 1);
        g.fillRect(X, Y, T, T);
        g.lineStyle(1.5, STONE_LINE, 1);
        g.strokeRect(X + 1, Y + 1, T - 2, T - 2);
        if (h < 0.3) {
          g.fillStyle(STONE_LINE, 0.6);
          g.fillCircle(X + T * (0.3 + h), Y + T * 0.6, 1.8);
        }
      }
      if (c === 'f') {
        const cols = [C.white, C.flowerPink, C.flowerYellow, 0xd6a8f0];
        for (let i = 0; i < 3; i++) {
          const a = hash(x + i * 7, y + i * 3 + 40);
          g.fillStyle(cols[(i + Math.floor(h * 9)) % 4], 1);
          g.fillCircle(X + T * (0.15 + a * 0.7), Y + T * (0.2 + hash(y + 40, x + i) * 0.65), 2.8);
        }
      }
      if (c === 'K') {
        // Velvet carpet with gold edges and little gold paws down the middle
        g.fillStyle(STONE, 1);
        g.fillRect(X, Y, T, T);
        g.fillStyle(CARPET, 1);
        g.fillRect(X + T * 0.1, Y, T * 0.8, T);
        g.fillStyle(C.gold, 1);
        g.fillRect(X + T * 0.1, Y, 3, T);
        g.fillRect(X + T * 0.9 - 3, Y, 3, T);
        if (y % 2 === 0) {
          g.fillStyle(CARPET_LIGHT, 1);
          g.fillEllipse(X + T / 2, Y + T * 0.58, T * 0.22, T * 0.17);
          for (const [px, py] of [[-0.12, -0.12], [-0.04, -0.2], [0.04, -0.2], [0.12, -0.12]] as const) g.fillCircle(X + T * (0.5 + px), Y + T * (0.58 + py), 2);
        }
      }
      if (c === 'H') {
        // A neatly trimmed hedge block
        g.fillStyle(C.shadow, 0.16);
        g.fillRect(X, Y + T * 0.78, T, T * 0.2);
        g.fillStyle(C.bush, 1);
        g.fillRoundedRect(X - 1, Y + T * 0.12, T + 2, T * 0.76, 6);
        g.fillStyle(C.bushLight, 1);
        g.fillRoundedRect(X - 1, Y + T * 0.12, T + 2, T * 0.3, 6);
        g.fillStyle(C.treeLight, 1);
        g.fillCircle(X + T * (0.2 + h * 0.6), Y + T * 0.26, 2.5);
      }
    }
  }
  // Lily pools: round, with a stone rim
  for (const p of POOLS) {
    const px = p.x * T, py = p.y * T, pw = p.w * T, ph = p.h * T;
    g.fillStyle(STONE_LINE, 1);
    g.fillRoundedRect(px - 5, py - 5, pw + 10, ph + 10, T * 0.8);
    g.fillStyle(STONE, 1);
    g.fillRoundedRect(px - 2, py - 2, pw + 4, ph + 4, T * 0.75);
    g.fillStyle(C.water, 1);
    g.fillRoundedRect(px + 5, py + 5, pw - 10, ph - 10, T * 0.6);
    g.fillStyle(C.waterLight, 1);
    for (let i = 0; i < 4; i++) g.fillRoundedRect(px + T * (0.6 + hash(i, p.x) * (p.w - 1.6)), py + T * (0.5 + hash(p.x, i) * (p.h - 1.2)), T * 0.45, 3, 1.5);
    g.fillStyle(C.leaf, 1);
    g.fillCircle(px + T * 0.9, py + ph - T * 0.8, 7);
    g.fillCircle(px + pw - T * 1.0, py + T * 0.8, 6);
    g.fillStyle(C.flowerPink, 1);
    g.fillCircle(px + T * 0.95, py + ph - T * 0.85, 2.5);
  }
}

const STONE = 0xeee2cc;
const STONE_LINE = 0xd8c8a8;
const CARPET = 0xb8455a;
const CARPET_LIGHT = 0xd8697c;

export type CropKind = 'carrot' | 'berry' | 'pumpkin' | 'wheat' | 'corn';
export const CROPS: CropKind[] = ['carrot', 'berry', 'pumpkin', 'wheat', 'corn'];

/** A crop in a field tile. Local (0,0) is the tile's top-left. Stage 0 seed, 1 sprout, 2 ripe. */
export function drawCrop(g: G, kind: CropKind, stage: number, wet = false) {
  if (wet) {
    g.fillStyle(C.soilWet, 0.5);
    g.fillRoundedRect(3, 3, T - 6, T - 6, 6);
  }
  const cx = T / 2, cy = T / 2;
  if (stage === 0) {
    g.fillStyle(0x6b4523, 1);
    g.fillCircle(cx - 7, cy, 2.5);
    g.fillCircle(cx + 6, cy - 4, 2.5);
    g.fillCircle(cx + 1, cy + 7, 2.5);
    return;
  }
  if (stage === 1) {
    g.fillStyle(C.leaf, 1);
    g.fillRect(cx - 1.5, cy - 2, 3, 12);
    g.fillEllipse(cx - 6, cy - 2, 12, 7);
    g.fillEllipse(cx + 6, cy - 4, 12, 7);
    return;
  }
  switch (kind) {
    case 'carrot':
      g.fillStyle(C.leaf, 1);
      g.fillEllipse(cx - 5, cy - 12, 7, 16);
      g.fillEllipse(cx + 5, cy - 12, 7, 16);
      g.fillStyle(C.leafLight, 1);
      g.fillEllipse(cx, cy - 14, 7, 18);
      g.fillStyle(C.carrot, 1);
      g.fillTriangle(cx - 9, cy - 4, cx + 9, cy - 4, cx, cy + 16);
      g.fillStyle(0xd46f17, 1);
      g.fillRect(cx - 5, cy + 1, 6, 2);
      g.fillRect(cx - 1, cy + 7, 5, 2);
      break;
    case 'berry':
      g.fillStyle(C.treeDark, 1);
      g.fillCircle(cx, cy + 2, 15);
      g.fillStyle(C.treeMid, 1);
      g.fillCircle(cx - 4, cy - 2, 10);
      g.fillStyle(C.berry, 1);
      for (const [a, b] of [[-8, -2], [6, -6], [8, 6], [-4, 9], [1, 1]]) g.fillCircle(cx + a, cy + b, 3.4);
      g.fillStyle(C.white, 0.7);
      g.fillCircle(cx + 5, cy - 7, 1.2);
      break;
    case 'pumpkin':
      g.fillStyle(C.leaf, 1);
      g.fillEllipse(cx - 12, cy + 8, 14, 9);
      g.fillStyle(C.pumpkin, 1);
      g.fillEllipse(cx, cy + 4, 34, 26);
      g.fillStyle(C.pumpkinDark, 1);
      g.fillEllipse(cx - 7, cy + 4, 6, 24);
      g.fillEllipse(cx + 7, cy + 4, 6, 24);
      g.fillStyle(0x5b7a2a, 1);
      g.fillRoundedRect(cx - 2, cy - 14, 5, 8, 2);
      break;
    case 'corn':
      g.fillStyle(C.treeMid, 1);
      g.fillRect(cx - 2, cy - 18, 4, 34);
      g.fillStyle(C.leaf, 1);
      g.fillTriangle(cx, cy + 12, cx - 18, cy - 6, cx, cy + 3);
      g.fillTriangle(cx, cy + 12, cx + 18, cy - 6, cx, cy + 3);
      g.fillStyle(C.wheatDark, 1);
      g.fillTriangle(cx, cy - 14, cx - 6, cy - 23, cx - 1, cy - 23);
      g.fillTriangle(cx, cy - 14, cx + 6, cy - 23, cx + 1, cy - 23);
      drawCob(g, cx - 7, cy - 3, 21);
      drawCob(g, cx + 7, cy + 2, 21);
      break;
    case 'wheat':
      for (const dx of [-9, -3, 3, 9]) {
        g.fillStyle(C.wheatDark, 1);
        g.fillRect(cx + dx - 1, cy - 6, 2, 20);
        g.fillStyle(C.wheat, 1);
        g.fillEllipse(cx + dx, cy - 10, 6, 14);
      }
      break;
  }
}

/** One corn cob in its leaves, centred at (cx, cy), about `size` tall. */
export function drawCob(g: G, cx: number, cy: number, size: number) {
  const s = size / 40;
  g.fillStyle(C.corn, 1);
  g.fillEllipse(cx, cy - 4 * s, 15 * s, 31 * s);
  g.fillStyle(C.cornDark, 1);
  for (let r = 0; r < 5; r++) for (const dx of [-4, 0, 4]) g.fillCircle(cx + dx * s, cy + (-14 + r * 5 + (dx ? 1.5 : 0)) * s, 1.1 * s);
  g.fillStyle(C.leaf, 1);
  g.fillTriangle(cx - 12 * s, cy - 6 * s, cx + 1 * s, cy + 18 * s, cx - 5 * s, cy + 18 * s);
  g.fillTriangle(cx + 12 * s, cy - 6 * s, cx - 1 * s, cy + 18 * s, cx + 5 * s, cy + 18 * s);
  g.fillStyle(C.leafLight, 1);
  g.fillEllipse(cx, cy + 13 * s, 13 * s, 12 * s);
}

/** The chickens' trough (left) and nest (right), two tiles wide. */
export function drawTrough(g: G, state: 'hungry' | 'eating' | 'eggs', eggs: number) {
  g.fillStyle(C.shadow, 0.16);
  g.fillEllipse(T, T - 3, T * 1.95, T * 0.3);
  // Wooden trough
  g.fillStyle(C.trunk, 1);
  g.fillRect(T * 0.14, T * 0.72, 5, T * 0.24);
  g.fillRect(T * 0.8, T * 0.72, 5, T * 0.24);
  g.fillStyle(C.woodDark, 1);
  g.fillRoundedRect(T * 0.06, T * 0.42, T * 0.92, T * 0.2, 4);
  if (state === 'eating') {
    g.fillStyle(C.cornDark, 1);
    g.fillEllipse(T * 0.52, T * 0.5, T * 0.78, T * 0.24);
    g.fillStyle(C.corn, 1);
    for (let i = 0; i < 14; i++) g.fillCircle(T * (0.2 + (i % 7) * 0.107), T * (0.43 + (i > 6 ? 0.08 : 0) + (i % 2) * 0.03), 3);
  }
  g.fillStyle(C.wood, 1);
  g.fillRoundedRect(T * 0.06, T * 0.56, T * 0.92, T * 0.26, 4);
  g.fillStyle(C.woodDark, 1);
  g.fillRect(T * 0.1, T * 0.68, T * 0.84, 2);
  // Straw nest
  g.fillStyle(C.woodDark, 1);
  g.fillEllipse(T * 1.5, T * 0.72, T * 0.86, T * 0.42);
  g.fillStyle(C.strawLine, 1);
  g.fillEllipse(T * 1.5, T * 0.66, T * 0.86, T * 0.4);
  g.fillStyle(C.straw, 1);
  g.fillEllipse(T * 1.5, T * 0.62, T * 0.66, T * 0.24);
  if (state !== 'eggs') return;
  for (let i = 0; i < eggs; i++) {
    const x = T * 1.5 + (i - (eggs - 1) / 2) * T * 0.16;
    const y = T * (i % 2 ? 0.5 : 0.56);
    g.fillStyle(C.strawLine, 1);
    g.fillEllipse(x, y, 12, 15);
    g.fillStyle(i % 2 ? 0xf3dcc0 : 0xfffaf0, 1);
    g.fillEllipse(x, y, 10, 13);
  }
}

/** An egg lying in the pen, in its little straw nest or bare on the ground, resting at local (0, 0). */
export function drawPenEgg(g: G, nest: boolean) {
  if (nest) {
    g.fillStyle(C.strawLine, 1);
    g.fillEllipse(0, 4, 40, 18);
    g.fillStyle(C.woodDark, 0.5);
    g.fillEllipse(0, 4, 30, 11);
  }
  g.fillStyle(C.strawLine, 1);
  g.fillEllipse(0, -4, 19, 24);
  g.fillStyle(0xfffaf0, 1);
  g.fillEllipse(0, -4, 16, 21);
}

/** Chicken, feet at local (0,0). Faces right; flip for left. */
export function drawChicken(g: G, frame: number) {
  g.clear();
  g.fillStyle(C.shadow, 0.15);
  g.fillEllipse(0, 0, 18, 5);
  g.fillStyle(0xf0a030, 1);
  g.fillRect(-3 + frame, -5, 2, 5);
  g.fillRect(2 - frame, -5, 2, 5);
  g.fillStyle(C.white, 1);
  g.fillEllipse(-1, -10, 18, 13);
  g.fillCircle(6, -17, 6);
  g.fillStyle(0xe8e0d0, 1);
  g.fillEllipse(-3, -10, 9, 6);
  g.fillStyle(C.berry, 1);
  g.fillCircle(6, -23, 2.6);
  g.fillCircle(9, -14, 1.8);
  g.fillStyle(0xf0a030, 1);
  g.fillTriangle(11, -18, 15, -16, 11, -15);
  g.fillStyle(C.ink, 1);
  g.fillCircle(8, -18, 1.4);
}

/** Sheep, feet at local (0,0). Faces right; flip for left. */
export function drawSheep(g: G, frame: number) {
  g.clear();
  g.fillStyle(C.shadow, 0.16);
  g.fillEllipse(0, 0, 32, 7);
  g.fillStyle(0x4a3a30, 1);
  for (const [x, f] of [[-9, 1], [-4, 0], [5, 1], [10, 0]]) g.fillRect(x, -8 + (f === frame ? -1 : 0), 3, 8);
  g.fillStyle(0xfdf8f0, 1);
  for (const [x, y, r] of [[-8, -14, 8], [0, -17, 9], [8, -14, 8], [-3, -10, 8], [5, -10, 8]]) g.fillCircle(x, y, r);
  g.fillStyle(0x4a3a30, 1);
  g.fillEllipse(15, -16, 11, 12);
  g.fillEllipse(12, -21, 7, 4);
  g.fillStyle(C.white, 1);
  g.fillCircle(17, -17, 1.8);
}

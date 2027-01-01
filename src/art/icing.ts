import Phaser from 'phaser';
import { C } from './palette';
import { BERRY, Stroke } from '../game/icing';
import type { TreatKind } from '../game/items';

/** Treats seen from above, ready for icing. The middle is at (0, 0) and they fit a circle of 100. */
type G = Phaser.GameObjects.Graphics;

/** Icing colours: cream, pink, blue and yellow. */
export const ICING = [0xfffaf0, 0xf07fb0, 0x4aa3cf, 0xffd531];
export const TOP_BOX = { x: -124, y: -124, w: 248, h: 252 };

/** The treat on its plate. */
export function drawTop(g: G, treat: TreatKind) {
  g.fillStyle(C.shadow, 0.13);
  g.fillCircle(0, 5, 122);
  g.fillStyle(C.white, 1);
  g.fillCircle(0, 0, 122);
  g.fillStyle(0xe4edf2, 1);
  g.fillCircle(0, 0, 108);
  if (treat === 'biscuit') {
    for (const [c, dy] of [[0xb5702f, 5], [0xe0a85e, 0]] as const) {
      g.fillStyle(c, 1);
      g.fillEllipse(14, dy, 160, 110);
      g.fillPoints([[-30, 0], [-82, -50], [-94, -44], [-84, 0], [-94, 44], [-82, 50]].map(([x, y]) => ({ x, y: y + dy })) as Phaser.Math.Vector2[], true);
    }
    g.fillStyle(0xeebd78, 1);
    g.fillEllipse(14, -3, 136, 86);
    g.fillStyle(0x8a5524, 1);
    g.fillCircle(68, -12, 6);
    return;
  }
  if (treat === 'tart') {
    g.fillStyle(0xb5702f, 1);
    g.fillCircle(0, 4, 99);
    g.fillStyle(0xe3a85c, 1);
    for (let i = 0; i < 24; i++) g.fillCircle(Math.cos((i / 12) * Math.PI) * 88, Math.sin((i / 12) * Math.PI) * 88, 13);
    g.fillCircle(0, 0, 90);
    g.fillStyle(0xc92a42, 1);
    g.fillCircle(0, 0, 79);
    g.fillStyle(0xe2566a, 1);
    g.fillCircle(0, -1, 76);
    return;
  }
  if (treat === 'pancake') {
    g.fillStyle(0xb9792f, 1);
    g.fillCircle(0, 5, 94);
    g.fillStyle(0xecba6c, 1);
    g.fillCircle(0, 0, 94);
    g.fillStyle(0xd99c4a, 1);
    g.fillCircle(0, 0, 80);
    g.fillStyle(0xe2aa58, 1);
    g.fillCircle(-4, -4, 66);
    return;
  }
  // The golden fish cake
  g.fillStyle(0xc9921c, 1);
  g.fillCircle(0, 5, 94);
  g.fillStyle(C.gold, 1);
  g.fillCircle(0, 0, 94);
  g.fillStyle(0xf7d566, 1);
  g.fillCircle(0, -1, 84);
}

/** The icing and berries on it. */
export function drawIcing(g: G, strokes: Stroke[]) {
  for (const s of strokes) {
    if (s.c === BERRY) {
      for (const p of s.pts) {
        const x = p.x * 100;
        const y = p.y * 100;
        g.fillStyle(0xa81c34, 1);
        g.fillCircle(x, y + 1.5, 9);
        g.fillStyle(0xd92a45, 1);
        g.fillCircle(x, y, 8.6);
        g.fillStyle(C.white, 0.75);
        g.fillCircle(x - 3, y - 3, 2.4);
      }
      continue;
    }
    const line = (dy: number, w: number, color: number, alpha: number) => {
      g.fillStyle(color, alpha);
      g.lineStyle(w, color, alpha);
      s.pts.forEach((p, i) => {
        if (i) g.lineBetween(s.pts[i - 1].x * 100, s.pts[i - 1].y * 100 + dy, p.x * 100, p.y * 100 + dy);
        g.fillCircle(p.x * 100, p.y * 100 + dy, w / 2);
      });
    };
    // A darker edge under it makes the icing look thick
    line(1.6, 9, Phaser.Display.Color.IntegerToColor(ICING[s.c]).darken(22).color, 1);
    line(0, 8, ICING[s.c], 1);
  }
}

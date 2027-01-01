/**
 * Designs in icing on a cat treat. A design is kept with the farm as a short string, so the whole family (and the
 * cat who gets the treat) sees it: strokes split by spaces, each a colour number and then two characters for
 * every point, on a grid of 64 x 64 laid over the treat.
 */
import type { TreatKind } from './items';

export interface Design {
  s: string;
  /** Who made it. */
  by: string;
}

/** Strokes of icing, and berries (colour BERRY, each point is one). Points are -1 to 1 around the treat's middle. */
export interface Stroke {
  c: number;
  pts: { x: number; y: number }[];
}

/** The treats with room for icing. */
export const DECORATE: TreatKind[] = ['biscuit', 'tart', 'fishcake', 'pancake'];
/** The number of icing colours; the one after them is for berries. */
export const BERRY = 4;
/** The longest design, in characters: plenty for a small drawing, and nothing for the connection to notice. */
export const DESIGN_MAX = 1600;

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const put = (v: number) => ABC[Math.max(0, Math.min(63, Math.round(((v + 1) / 2) * 63)))];
const get = (ch: string) => (ABC.indexOf(ch) / 63) * 2 - 1;

export const packDesign = (strokes: Stroke[]) =>
  strokes
    .filter((s) => s.pts.length)
    .map((s) => s.c + s.pts.map((p) => put(p.x) + put(p.y)).join(''))
    .join(' ');

export function unpackDesign(s: string): Stroke[] {
  const out: Stroke[] = [];
  for (const part of s.split(' ')) {
    if (!/^[0-4]([\w-]{2})+$/.test(part)) continue;
    const pts = [];
    for (let i = 1; i < part.length; i += 2) pts.push({ x: get(part[i]), y: get(part[i + 1]) });
    out.push({ c: Number(part[0]), pts });
  }
  return out;
}

/** Is this spot on the treat? */
export function onTreat(treat: TreatKind, x: number, y: number) {
  // A fish: the body, and the tail on the left
  if (treat === 'biscuit') return ((x - 0.14) / 0.74) ** 2 + (y / 0.5) ** 2 < 1 || (x > -0.9 && x < -0.45 && Math.abs(y) < (-0.35 - x) * 0.85);
  return Math.hypot(x, y) < (treat === 'tart' ? 0.76 : 0.88);
}

/** Reads the designs of a saved farm, leaving out anything odd. */
export function readDesigns(raw: unknown): Partial<Record<TreatKind, Design>> | undefined {
  const out: Partial<Record<TreatKind, Design>> = {};
  for (const t of DECORATE) {
    const d = (raw as Partial<Record<TreatKind, Partial<Design>>> | undefined)?.[t];
    if (d && typeof d.s === 'string' && d.s && d.s.length <= DESIGN_MAX) out[t] = { s: d.s, by: typeof d.by === 'string' ? d.by.slice(0, 24) : '' };
  }
  return Object.keys(out).length ? out : undefined;
}

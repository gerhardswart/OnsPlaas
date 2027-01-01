/**
 * The weapons for the Forest. A farmer attacks by themselves: whenever something to hit
 * is within reach of the weapon they hold, they swing (or shoot) at it.
 * The bow is much weaker and slower than the sword; what it gives you is distance.
 */
export type WeaponKind = 'sword' | 'bow';

export interface WeaponDef {
  name: string;
  /** How far it reaches, in tiles, from the farmer's middle to the target's middle. */
  range: number;
  /** Seconds between attacks. */
  every: number;
  /** Damage per hit. */
  damage: number;
}

export const WEAPONS: Record<WeaponKind, WeaponDef> = {
  sword: { name: 'Sword', range: 1.5, every: 0.6, damage: 3 },
  bow: { name: 'Bow', range: 5, every: 1.8, damage: 1 },
};

export const isWeapon = (t: string | null | undefined): t is WeaponKind => t === 'sword' || t === 'bow';

/** Arrow flight speed, in tiles per second. Arrows never run out. */
export const ARROW_SPEED = 12;

/** Hearts a farmer has in the woods. */
export const maxHearts = (difficulty: string) => (difficulty === 'easy' ? 8 : 5);

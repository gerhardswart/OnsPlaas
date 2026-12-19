/** Everything that can sit in the family storehouse. */
export type CropKind = 'carrot' | 'wheat' | 'berry' | 'pumpkin';
export type ItemId = CropKind | 'fish' | 'goldfish';

export const ITEM_IDS: ItemId[] = ['carrot', 'wheat', 'berry', 'pumpkin', 'fish', 'goldfish'];

export const ITEM_NAMES: Record<ItemId, { one: string; many: string }> = {
  carrot: { one: 'carrot', many: 'carrots' },
  wheat: { one: 'wheat', many: 'wheat' },
  berry: { one: 'berry basket', many: 'berry baskets' },
  pumpkin: { one: 'pumpkin', many: 'pumpkins' },
  fish: { one: 'fish', many: 'fish' },
  goldfish: { one: 'golden fish', many: 'golden fish' },
};

export const itemName = (id: ItemId, n: number) => (n === 1 ? ITEM_NAMES[id].one : ITEM_NAMES[id].many);

export interface CropDef {
  kind: CropKind;
  name: string;
  /** Seconds per growth stage. A crop has two stages (seed to sprout, sprout to ripe) and needs water before each. */
  stageSec: number;
  /** How many items one harvest gives. */
  yield: number;
}

/**
 * Growth times are real time, so the farm keeps growing while nobody plays.
 * Kept short for family testing in Phase 1; easy to lengthen later.
 */
export const CROP_DEFS: Record<CropKind, CropDef> = {
  carrot: { kind: 'carrot', name: 'Carrot', stageSec: 90, yield: 2 },
  wheat: { kind: 'wheat', name: 'Wheat', stageSec: 150, yield: 3 },
  berry: { kind: 'berry', name: 'Berries', stageSec: 300, yield: 3 },
  pumpkin: { kind: 'pumpkin', name: 'Pumpkin', stageSec: 600, yield: 1 },
};

export const SEED_ORDER: CropKind[] = ['carrot', 'wheat', 'berry', 'pumpkin'];

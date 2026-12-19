/** Everything that can sit in the family storehouse. */
export type CropKind = 'carrot' | 'wheat' | 'berry' | 'pumpkin';
export type MealKind = 'bread' | 'stew' | 'soup' | 'pie';
export type ItemId = CropKind | 'fish' | 'goldfish' | 'egg' | 'wool' | MealKind;

export const ITEM_IDS: ItemId[] = ['carrot', 'wheat', 'berry', 'pumpkin', 'fish', 'goldfish', 'egg', 'wool', 'bread', 'stew', 'soup', 'pie'];

export const ITEM_NAMES: Record<ItemId, { one: string; many: string }> = {
  carrot: { one: 'carrot', many: 'carrots' },
  wheat: { one: 'wheat', many: 'wheat' },
  berry: { one: 'berry basket', many: 'berry baskets' },
  pumpkin: { one: 'pumpkin', many: 'pumpkins' },
  fish: { one: 'fish', many: 'fish' },
  goldfish: { one: 'golden fish', many: 'golden fish' },
  egg: { one: 'egg', many: 'eggs' },
  wool: { one: 'bag of wool', many: 'bags of wool' },
  bread: { one: 'loaf of bread', many: 'loaves of bread' },
  stew: { one: 'carrot stew', many: 'carrot stews' },
  soup: { one: 'pumpkin soup', many: 'pumpkin soups' },
  pie: { one: 'berry pie', many: 'berry pies' },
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

/** A kitchen step. Chop: tap the board. Stir: draw circles in the pot. Bake: stop the dial in the gold part. */
export type CookStep = 'chop' | 'stir' | 'bake';

export interface Recipe {
  meal: MealKind;
  name: string;
  need: Partial<Record<ItemId, number>>;
  steps: CookStep[];
}

/** What the farmhouse kitchen can cook. Ingredients come out of the family storehouse. */
export const RECIPES: Recipe[] = [
  { meal: 'bread', name: 'Bread', need: { wheat: 3 }, steps: ['stir', 'bake'] },
  { meal: 'stew', name: 'Carrot stew', need: { carrot: 3, fish: 1 }, steps: ['chop', 'stir'] },
  { meal: 'soup', name: 'Pumpkin soup', need: { pumpkin: 1, carrot: 2 }, steps: ['chop', 'stir', 'bake'] },
  { meal: 'pie', name: 'Berry pie', need: { berry: 2, wheat: 2, egg: 1 }, steps: ['stir', 'chop', 'bake'] },
];

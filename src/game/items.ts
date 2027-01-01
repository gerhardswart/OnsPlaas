/** Everything that can sit in the family storehouse. */
export type CropKind = 'carrot' | 'wheat' | 'berry' | 'pumpkin' | 'corn';
/** Cat treats, baked in the farmhouse kitchen. */
export type TreatKind = 'biscuit' | 'crunchy' | 'tart' | 'puree' | 'custard' | 'fishcake' | 'pancake';
/** Building materials, dropped by the monsters of the Forest. */
export type MaterialKind = 'bark' | 'prickle' | 'fluff' | 'pebble' | 'bell';
export type ItemId = CropKind | 'fish' | 'goldfish' | 'egg' | 'wool' | TreatKind | MaterialKind;

export const TREATS: TreatKind[] = ['biscuit', 'crunchy', 'tart', 'puree', 'custard', 'fishcake', 'pancake'];
export const isTreat = (id: string): id is TreatKind => (TREATS as string[]).includes(id);

export const MATERIALS: MaterialKind[] = ['bark', 'prickle', 'fluff', 'pebble', 'bell'];

export const ITEM_IDS: ItemId[] = ['carrot', 'wheat', 'berry', 'pumpkin', 'corn', 'fish', 'goldfish', 'egg', 'wool', ...TREATS, ...MATERIALS];

/** The old kitchen meals, and the treat each one turns into in an older save. */
export const OLD_MEALS: Record<string, TreatKind> = { bread: 'biscuit', stew: 'crunchy', soup: 'puree', pie: 'tart' };

export const ITEM_NAMES: Record<ItemId, { one: string; many: string }> = {
  carrot: { one: 'carrot', many: 'carrots' },
  wheat: { one: 'wheat', many: 'wheat' },
  berry: { one: 'berry basket', many: 'berry baskets' },
  pumpkin: { one: 'pumpkin', many: 'pumpkins' },
  corn: { one: 'corn', many: 'corn' },
  fish: { one: 'fish', many: 'fish' },
  goldfish: { one: 'golden fish', many: 'golden fish' },
  egg: { one: 'egg', many: 'eggs' },
  wool: { one: 'bag of wool', many: 'bags of wool' },
  biscuit: { one: 'fish biscuit', many: 'fish biscuits' },
  crunchy: { one: 'carrot crunchy', many: 'carrot crunchies' },
  tart: { one: 'berry tart', many: 'berry tarts' },
  puree: { one: 'pumpkin purée', many: 'pumpkin purées' },
  custard: { one: 'egg custard', many: 'egg custards' },
  fishcake: { one: 'golden fish cake', many: 'golden fish cakes' },
  pancake: { one: 'plate of pancakes', many: 'plates of pancakes' },
  bark: { one: 'piece of bark', many: 'pieces of bark' },
  prickle: { one: 'prickle', many: 'prickles' },
  fluff: { one: 'tuft of thistle fluff', many: 'tufts of thistle fluff' },
  pebble: { one: 'shiny pebble', many: 'shiny pebbles' },
  bell: { one: 'Golden bell', many: 'Golden bells' },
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
  // One plant feeds all the chickens
  corn: { kind: 'corn', name: 'Corn', stageSec: 120, yield: 4 },
};

export const SEED_ORDER: CropKind[] = ['carrot', 'wheat', 'berry', 'pumpkin', 'corn'];

/** Food that can fly through the kitchen to be chopped. */
export type CutFood = 'carrot' | 'berry' | 'pumpkin' | 'goldfish';

/** A kitchen step. Chop: swipe through the food Koekie throws. Stir: swipe in circles to keep the bowl in the air. Bake: keep the fire warm and take the treat out when it is golden.
 * Roll: roll the dough flat. Flip: flip the pancake and catch it in the pan. */
export type CookStep = 'chop' | 'stir' | 'roll' | 'bake' | 'flip';

export interface Recipe {
  treat: TreatKind;
  name: string;
  need: Partial<Record<ItemId, number>>;
  steps: CookStep[];
  /** What Koekie throws in the chopping step, for recipes that have one. */
  cut?: CutFood;
  /** The colour of the drops when it is cut, and of the mix in the bowl. */
  chop: number;
  mix: number;
}

/** The cat treats the farmhouse kitchen can bake. Ingredients come out of the family storehouse. */
export const RECIPES: Recipe[] = [
  { treat: 'crunchy', name: 'Carrot crunchies', need: { carrot: 3 }, steps: ['chop', 'bake'], cut: 'carrot', chop: 0xef8a2b, mix: 0xe07a2e },
  { treat: 'biscuit', name: 'Fish biscuits', need: { wheat: 2, fish: 1 }, steps: ['roll', 'bake'], chop: 0x7fb2d6, mix: 0xf3e3c3 },
  { treat: 'tart', name: 'Berry tart', need: { berry: 2, wheat: 1, egg: 1 }, steps: ['roll', 'chop', 'bake'], cut: 'berry', chop: 0xe2344a, mix: 0xf3e3c3 },
  { treat: 'puree', name: 'Pumpkin purée', need: { pumpkin: 1, egg: 1 }, steps: ['chop', 'stir'], cut: 'pumpkin', chop: 0xf08a24, mix: 0xf0a030 },
  { treat: 'custard', name: 'Egg custard', need: { egg: 2, wheat: 1 }, steps: ['stir', 'bake'], chop: 0xf3dcc0, mix: 0xf6d77a },
  { treat: 'fishcake', name: 'Golden fish cake', need: { goldfish: 1, wheat: 2, egg: 1 }, steps: ['chop', 'stir', 'bake'], cut: 'goldfish', chop: 0xf0c23b, mix: 0xf3e3c3 },
  // New recipes go at the end: a baking together refers to a recipe by its index
  { treat: 'pancake', name: 'Pancakes', need: { wheat: 2, egg: 1 }, steps: ['stir', 'flip'], chop: 0xe8c45a, mix: 0xf3e0ae },
];

import { ItemId } from './items';

/**
 * Lord Snorbaard's builds: big shared goals with a progress bar, done one after another.
 * Anyone can give items from the storehouse, and finishing one changes the farm: it helps
 * the cats, brings a new cat, or opens a new part of the farm. (They are saved as "projects",
 * the name they had before the cats came, so finished ones carry over.)
 */
export type ProjectId = 'post' | 'cushions' | 'bridge' | 'greenhouse' | 'fountain' | 'palace';

export interface ProjectDef {
  id: ProjectId;
  name: string;
  /** What Lord Snorbaard says about it: one short line. */
  story: string;
  need: Partial<Record<ItemId, number>>;
  /** Purrs the family needs before it can be finished (purrs are kept, not spent). */
  purrs: number;
  /** What finishing it does, in a few words. */
  reward: string;
  /** The noticeboard line when the family finishes it (after the player's name). */
  doneLine: string;
}

/** In the order they are built. */
export const PROJECTS: ProjectDef[] = [
  {
    id: 'post',
    name: 'Scratching post',
    story: 'My cats need somewhere to sharpen their claws. Bring bark and prickles!',
    need: { bark: 4, prickle: 2 },
    purrs: 3,
    reward: 'Cats stay happy a little longer',
    doneLine: 'finished the Scratching post with the family! The cats stay happy longer.',
  },
  {
    id: 'cushions',
    name: 'Cushion pile',
    story: 'A soft pile of cushions might tempt a shy cat out of hiding.',
    need: { fluff: 6, wool: 3 },
    purrs: 8,
    reward: 'Skaduwee the shy cat moves in',
    doneLine: 'finished the Cushion pile with the family! Skaduwee the shy cat moved in.',
  },
  {
    id: 'bridge',
    name: 'Fix the bridge',
    story: 'My cats wish to explore the river meadow. Mend the old bridge.',
    need: { bark: 8, prickle: 4, biscuit: 2 },
    purrs: 15,
    reward: 'Opens the river meadow, with 12 more field plots',
    doneLine: 'finished the bridge with the family! The river meadow is open.',
  },
  {
    id: 'greenhouse',
    name: 'Sunny greenhouse',
    story: 'Mend the glass: faster crops, and a warm nap spot for Mielie.',
    need: { pebble: 3, bark: 6, tart: 2 },
    purrs: 25,
    reward: 'Seedlings start in the greenhouse, so every crop grows faster',
    doneLine: 'finished the greenhouse with the family! Every crop grows faster now.',
  },
  {
    id: 'fountain',
    name: 'Fish fountain',
    story: 'A proud cat called Hertog will only live near a fine fountain.',
    need: { pebble: 5, prickle: 6, goldfish: 1 },
    purrs: 35,
    reward: 'Hertog the proud cat moves in',
    doneLine: 'finished the Fish fountain with the family! Hertog the proud cat moved in.',
  },
  {
    id: 'palace',
    name: "Lord Snorbaard's palace",
    story: 'At last, a palace fit for a Cat Lord. Bring the Golden bell from Christoffel!',
    need: { bell: 1, bark: 10, prickle: 8, fluff: 8, pebble: 5, fishcake: 1 },
    purrs: 50,
    reward: 'A party with every cat, and all cats stay happy much longer',
    doneLine: "finished Lord Snorbaard's palace with the family! Party time for every cat!",
  },
];

export const projectDef = (id: string) => PROJECTS.find((p) => p.id === id);

/** How quickly crops grow once the greenhouse is repaired (time multiplier). */
export const GREENHOUSE_SPEED = 0.7;

/** How much longer each mood step lasts once the Scratching post, and the palace, are built. */
export const POST_PACE = 1.15;
export const PALACE_PACE = 1.5;

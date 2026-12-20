import { ItemId } from './items';

/**
 * Family projects: big shared goals with a progress bar. Anyone can give
 * items from the storehouse, and finishing one changes the farm.
 */
export type ProjectId = 'bridge' | 'greenhouse';

export interface ProjectDef {
  id: ProjectId;
  name: string;
  /** Who asks for it, and why: one short line. */
  story: string;
  need: Partial<Record<ItemId, number>>;
  /** Purrs the family needs before it can be finished (purrs are kept, not spent). */
  purrs: number;
  /** What finishing it does, in a few words. */
  reward: string;
  /** The noticeboard line when the family finishes it (after the player's name). */
  doneLine: string;
}

export const PROJECTS: ProjectDef[] = [
  {
    id: 'bridge',
    name: 'Fix the bridge',
    story: 'The cats want to explore the meadow. Fix the old bridge for them.',
    need: { carrot: 10, wheat: 10, biscuit: 2, crunchy: 2 },
    purrs: 3,
    reward: 'Opens the river meadow, with 12 more field plots',
    doneLine: 'finished the bridge with the family! The river meadow is open.',
  },
  {
    id: 'greenhouse',
    name: 'Repair the greenhouse',
    story: 'A warm greenhouse: faster crops, and a sunny nap spot for the cats.',
    need: { egg: 8, wool: 4, fish: 4, tart: 2, puree: 2 },
    purrs: 8,
    reward: 'Seedlings start in the greenhouse, so every crop grows faster',
    doneLine: 'finished the greenhouse with the family! Every crop grows faster now.',
  },
];

export const projectDef = (id: string) => PROJECTS.find((p) => p.id === id);

/** How quickly crops grow once the greenhouse is repaired (time multiplier). */
export const GREENHOUSE_SPEED = 0.7;

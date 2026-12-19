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
  /** Villager friendship needed before it can be finished (hearts are kept, not spent). */
  hearts: number;
  /** What finishing it does, in a few words. */
  reward: string;
  /** The noticeboard line when the family finishes it (after the player's name). */
  doneLine: string;
}

export const PROJECTS: ProjectDef[] = [
  {
    id: 'bridge',
    name: 'Fix the bridge',
    story: 'Oom Koos will fix the old bridge if the family feeds his helpers.',
    need: { carrot: 10, wheat: 10, bread: 2, stew: 2 },
    hearts: 3,
    reward: 'Opens the river meadow, with 12 more field plots',
    doneLine: 'finished the bridge with the family! The river meadow is open.',
  },
  {
    id: 'greenhouse',
    name: 'Repair the greenhouse',
    story: 'Tannie Sannie knows how to fix the glass, and she loves a treat.',
    need: { egg: 8, wool: 4, fish: 4, pie: 2, soup: 2 },
    hearts: 8,
    reward: 'Seedlings start in the greenhouse, so every crop grows faster',
    doneLine: 'finished the greenhouse with the family! Every crop grows faster now.',
  },
];

export const projectDef = (id: string) => PROJECTS.find((p) => p.id === id);

/** How quickly crops grow once the greenhouse is repaired (time multiplier). */
export const GREENHOUSE_SPEED = 0.7;

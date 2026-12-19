import { Critter } from '../art/characters';

/** The village folk who post wishes on the Wish board. Original characters. */
export interface Villager {
  name: string;
  look: Critter;
  scarf: number;
  /** What they say when you fill a wish. */
  thanks: string;
}

export const VILLAGERS: Villager[] = [
  {
    name: 'Oom Koos',
    look: { kind: 'hedgehog', name: 'Oom Koos', body: 0xc9b8a6, belly: 0xefe4d6, dark: 0x5e5148, accent: 0x5e5148 },
    scarf: 0x2f6e4f,
    thanks: 'Lekker! Thank you, neighbour.',
  },
  {
    name: 'Tannie Sannie',
    look: { kind: 'bunny', name: 'Tannie Sannie', body: 0xfdfbf7, belly: 0xffffff, dark: 0xd8cfc4, accent: 0xb9a3d9 },
    scarf: 0x6a8fd8,
    thanks: 'Ag, you are so kind!',
  },
  {
    name: 'Klein Pieter',
    look: { kind: 'frog', name: 'Klein Pieter', body: 0xb9a15a, belly: 0xf2e7c2, dark: 0x7d6a30, accent: 0xf2e7c2 },
    scarf: 0xe8662f,
    thanks: 'Yes! Thanks a million!',
  },
  {
    name: 'Juffrou Mia',
    look: { kind: 'fox', name: 'Juffrou Mia', body: 0xbfc6cf, belly: 0xffffff, dark: 0x7d8794, accent: 0x3a3f47 },
    scarf: 0xd94f8a,
    thanks: 'Wonderful, thank you!',
  },
];

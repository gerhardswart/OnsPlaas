import type { TreatKind, ItemId } from './items';

/**
 * The farm cats: the heart of the game. Each one is a fixed character with its own coat,
 * personality and favourite treat. Original characters, all drawn in code (art/cats.ts).
 */
export type CatId = 'mielie' | 'koekie' | 'vlekkie' | 'skaduwee' | 'hertog';
export type Personality = 'lazy' | 'greedy' | 'curious' | 'shy' | 'proud';

export interface CatCoat {
  body: number;
  dark: number;
  belly: number;
  eye: number;
  /** Stripes (tabby), brown patches, a white bib, or one colour. */
  pattern: 'tabby' | 'patches' | 'bib' | 'plain';
}

export interface CatDef {
  id: CatId;
  name: string;
  coat: CatCoat;
  personality: Personality;
  /** A few words about the cat, for its card. */
  about: string;
  fav: TreatKind;
  /** Where it likes to be (tiles). It naps here and wanders close by. */
  home: { x: number; y: number };
  /** How long each mood step lasts, compared with an ordinary cat (more is slower). */
  pace: number;
}

export const CATS: CatDef[] = [
  {
    id: 'mielie',
    name: 'Mielie',
    coat: { body: 0xf2a04e, dark: 0xc96f28, belly: 0xfff1dc, eye: 0x6aa84f, pattern: 'tabby' },
    personality: 'lazy',
    about: 'Lazy. Naps in the sun all day.',
    fav: 'puree',
    home: { x: 15.5, y: 7.4 },
    pace: 1.5,
  },
  {
    id: 'koekie',
    name: 'Koekie',
    coat: { body: 0xf3e2c4, dark: 0xd6b98c, belly: 0xfffaf0, eye: 0x5a8fd0, pattern: 'plain' },
    personality: 'greedy',
    about: 'Greedy. Every treat makes Koekie extra happy.',
    fav: 'biscuit',
    home: { x: 18.6, y: 6.6 },
    pace: 0.75,
  },
  {
    id: 'vlekkie',
    name: 'Vlekkie',
    coat: { body: 0xfdfaf4, dark: 0x9a6a40, belly: 0xffffff, eye: 0xe0a82e, pattern: 'patches' },
    personality: 'curious',
    about: 'Curious. Follows farmers to see what they do.',
    fav: 'tart',
    home: { x: 11.5, y: 9 },
    pace: 1,
  },
  {
    id: 'skaduwee',
    name: 'Skaduwee',
    coat: { body: 0x3a3440, dark: 0x25212a, belly: 0x4a4352, eye: 0xf2d43b, pattern: 'plain' },
    personality: 'shy',
    about: 'Shy. Stand still and Skaduwee comes closer.',
    fav: 'custard',
    home: { x: 5.2, y: 17.6 },
    pace: 1,
  },
  {
    id: 'hertog',
    name: 'Hertog',
    coat: { body: 0x9aa3ad, dark: 0x6d7682, belly: 0xffffff, eye: 0x7fc6a4, pattern: 'bib' },
    personality: 'proud',
    about: 'Proud. Only its favourite treat cheers it up a lot.',
    fav: 'fishcake',
    home: { x: 20.5, y: 11.4 },
    pace: 1,
  },
];

export const catDef = (id: string) => CATS.find((c) => c.id === id);

/** The cats a new farm starts with. The others move in later. */
export const STARTER_CATS: CatId[] = ['mielie', 'koekie', 'vlekkie'];

/** Moods from 0 to 4. */
export const MOODS = ['Sulky', 'Meh', 'Okay', 'Happy', 'Purring'] as const;
export const MOOD_MAX = 4;
export const HAPPY = 3;
export const OKAY = 2;

/**
 * How long a cat keeps a mood before it drops one step.
 * One hour while the family tests the game; slow it down to about half a day afterwards.
 */
export const MOOD_STEP_MS = 60 * 60 * 1000;

/** How often each farmer can pet the same cat (one mood step). */
export const PET_MS = MOOD_STEP_MS;

/** A happy cat leaves a little gift this long after the last one was picked up. */
export const GIFT_MS = 2 * MOOD_STEP_MS;

/** What a gift can be. Picked from the cat and the time, so every device agrees. */
export const GIFTS: ItemId[] = ['carrot', 'carrot', 'wheat', 'wheat', 'berry', 'fish', 'fish', 'egg', 'egg', 'wool', 'pumpkin', 'goldfish', 'pebble'];
export const GIFT_COUNT: Partial<Record<ItemId, number>> = { carrot: 3, wheat: 3, berry: 2, fish: 1, egg: 1, wool: 1, pumpkin: 1, goldfish: 1, pebble: 1 };

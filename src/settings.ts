import { STORAGE } from './config';

/** Per-player settings kept on this device. */
export type Difficulty = 'easy' | 'normal' | 'tricky';
/** How the farmer walks: tap a spot to walk there, or drag a joystick circle (keys work in both). */
export type WalkMode = 'tap' | 'stick';

export interface Settings {
  difficulty: Difficulty;
  /** Sound effects (taps, harvests, splashes). */
  sound: boolean;
  /** Background music. */
  music: boolean;
  walk: WalkMode;
}

const DEFAULTS: Settings = { difficulty: 'normal', sound: true, music: true, walk: 'tap' };

export function loadSettings(): Settings {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE.settings) || '{}') as Partial<Settings>;
    return {
      difficulty: v.difficulty === 'easy' || v.difficulty === 'tricky' ? v.difficulty : 'normal',
      sound: v.sound !== false,
      // Older saves had one switch for both: keep music the way sound was
      music: typeof v.music === 'boolean' ? v.music : v.sound !== false,
      walk: v.walk === 'stick' ? 'stick' : 'tap',
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(STORAGE.settings, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export const settings = loadSettings();

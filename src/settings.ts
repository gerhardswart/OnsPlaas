import { STORAGE } from './config';

/** Per-player settings kept on this device. */
export type Difficulty = 'easy' | 'normal' | 'tricky';

export interface Settings {
  difficulty: Difficulty;
  sound: boolean;
}

const DEFAULTS: Settings = { difficulty: 'normal', sound: true };

export function loadSettings(): Settings {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE.settings) || '{}') as Partial<Settings>;
    return {
      difficulty: v.difficulty === 'easy' || v.difficulty === 'tricky' ? v.difficulty : 'normal',
      sound: v.sound !== false,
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

import { STORAGE } from './config';

/** Per-player settings kept on this device. */
export type Difficulty = 'easy' | 'normal' | 'tricky';
/** How the farmer walks: tap a spot to walk there, or drag a joystick circle (keys work in both). */
export type WalkMode = 'tap' | 'stick';

/** When the daily cat reminder comes. */
export type Reminder = 'off' | 'morning' | 'afternoon' | 'evening';
/** The hour of each choice, on the player's own clock. */
export const REMINDER_HOURS: Record<Exclude<Reminder, 'off'>, number> = { morning: 8, afternoon: 16, evening: 18 };

export interface Settings {
  difficulty: Difficulty;
  /** Sound effects (taps, harvests, splashes). */
  sound: boolean;
  /** Background music. */
  music: boolean;
  walk: WalkMode;
  /** A notification once a day to care for the cats (src/reminders.ts). */
  reminder: Reminder;
}

const DEFAULTS: Settings = { difficulty: 'normal', sound: true, music: true, walk: 'tap', reminder: 'off' };

export function loadSettings(): Settings {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE.settings) || '{}') as Partial<Settings>;
    return {
      difficulty: v.difficulty === 'easy' || v.difficulty === 'tricky' ? v.difficulty : 'normal',
      sound: v.sound !== false,
      // Older saves had one switch for both: keep music the way sound was
      music: typeof v.music === 'boolean' ? v.music : v.sound !== false,
      walk: v.walk === 'stick' ? 'stick' : 'tap',
      reminder: v.reminder && v.reminder in REMINDER_HOURS ? v.reminder : 'off',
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

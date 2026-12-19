import { STORAGE } from './config';
import { CRITTERS, SCARVES } from './art/characters';

export interface PlayerLook {
  name: string;
  critter: number;
  scarf: number;
}

const DEFAULT: PlayerLook = { name: '', critter: 0, scarf: 0 };

/** Read this device's player choice. Storage can be missing or blocked, so never throw. */
export function loadLook(): PlayerLook {
  try {
    const raw = localStorage.getItem(STORAGE.player);
    if (!raw) return { ...DEFAULT };
    const v = JSON.parse(raw) as Partial<PlayerLook>;
    return {
      name: typeof v.name === 'string' ? v.name.slice(0, 16) : '',
      critter: clamp(v.critter, CRITTERS.length),
      scarf: clamp(v.scarf, SCARVES.length),
    };
  } catch {
    return { ...DEFAULT };
  }
}

export function saveLook(look: PlayerLook) {
  try {
    localStorage.setItem(STORAGE.player, JSON.stringify(look));
  } catch {
    /* private mode or blocked storage: the game still works, it just won't remember */
  }
}

export function hasSavedLook() {
  try {
    return !!localStorage.getItem(STORAGE.player);
  } catch {
    return false;
  }
}

function clamp(n: unknown, len: number) {
  return typeof n === 'number' && n >= 0 && n < len ? Math.floor(n) : 0;
}

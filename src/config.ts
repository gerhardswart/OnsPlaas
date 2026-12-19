/** One map tile, in world units. Everything in the world is measured in tiles. */
export const TILE = 48;

/** Canvas pixels per CSS pixel. Capped at 2 so older phones stay smooth. */
export const DPR = Math.min(window.devicePixelRatio || 1, 2);

/** Walking speed in tiles per second. */
export const WALK_SPEED = 4;

export const FONT = 'Fredoka, system-ui, sans-serif';

/** Keys used for saving on this device (Phase 0/1). Phase 2 moves the farm online. */
export const STORAGE = {
  player: 'onsplaas.player.v1',
  farm: 'onsplaas.farm.v1',
  settings: 'onsplaas.settings.v1',
  family: 'onsplaas.family.v1',
  feedSeen: 'onsplaas.feedseen.v1',
};

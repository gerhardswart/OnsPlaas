/** One map tile, in world units. Everything in the world is measured in tiles. */
export const TILE = 48;

/**
 * Canvas pixels per CSS pixel. Capped at 2 on computers, and at 1.5 on phones and tablets: their screens pack
 * so many pixels that drawing every one of them was a big part of what made the game slow there, and at
 * 1.5 the art still looks sharp at arm's length.
 */
const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
export const DPR = Math.min(window.devicePixelRatio || 1, TOUCH ? 1.5 : 2);

/** Walking speed in tiles per second. */
export const WALK_SPEED = 4;

export const FONT = 'Fredoka, system-ui, sans-serif';

/** Keys used for saving on this device (Phase 0/1). Phase 2 moves the farm online. */
export const STORAGE = {
  player: 'onsplaas.player.v1',
  farm: 'onsplaas.farm.v1',
  settings: 'onsplaas.settings.v1',
  family: 'onsplaas.family.v1',
  cooking: 'onsplaas.cooking.v1',
  cared: 'onsplaas.cared.v1',
  feedSeen: 'onsplaas.feedseen.v1',
};

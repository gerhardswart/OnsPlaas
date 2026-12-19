import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { button, text, u } from '../ui';
import { itemIcon } from '../art/icons';
import { ItemId, itemName } from '../game/items';
import { store } from '../game/store';
import { settings, saveSettings, Difficulty } from '../settings';
import { sfx } from '../sfx';

/** Shared pieces for the mini games: top bar, how-to card, reward card and leaving. */

export const DIFF_ORDER: Difficulty[] = ['easy', 'normal', 'tricky'];
export const DIFF_NAME: Record<Difficulty, string> = { easy: 'Easy', normal: 'Normal', tricky: 'Tricky' };

/** Done on the left, the player's own difficulty on the right. `canChange` says whether a change restarts now. */
export function topBar(scene: Phaser.Scene, onDone: () => void, canChange: () => boolean) {
  const W = scene.scale.width;
  button(scene, u(12) + u(55), u(12) + u(25), 'Done', onDone, { w: 110, size: 16, fill: C.cream, color: hex(C.ink) }).setDepth(50);
  button(scene, W - u(12) - u(75), u(12) + u(25), DIFF_NAME[settings.difficulty], () => {
    settings.difficulty = DIFF_ORDER[(DIFF_ORDER.indexOf(settings.difficulty) + 1) % DIFF_ORDER.length];
    saveSettings(settings);
    if (canChange()) scene.scene.restart();
  }, { w: 150, size: 16, fill: C.cream, color: hex(C.ink) }).setDepth(50);
}

/** A cream card in the middle of the screen. Returns its objects so they can be removed later. */
export function card(scene: Phaser.Scene, cx: number, cy: number, w: number, h: number) {
  const g = scene.add.graphics().setDepth(40);
  g.fillStyle(0x000000, 0.2);
  g.fillRoundedRect(cx - w / 2, cy - h / 2 + u(5), w, h, u(22));
  g.fillStyle(C.cream, 0.98);
  g.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, u(22));
  return g;
}

/** The how-to-play card with a Start button. */
export function introCard(scene: Phaser.Scene, title: string, lines: string[], onStart: () => void, startLabel = 'Start') {
  const W = scene.scale.width;
  const H = scene.scale.height;
  const w = Math.min(W - u(32), u(420));
  const h = u(130) + lines.length * u(30);
  const cy = H / 2 + u(20);
  const objs: Phaser.GameObjects.GameObject[] = [card(scene, W / 2, cy, w, h)];
  let y = cy - h / 2 + u(34);
  objs.push(text(scene, W / 2, y, title, 24, hex(C.ink), 700).setDepth(41));
  y += u(40);
  for (const l of lines) {
    const t = text(scene, W / 2, y, l, 15, hex(0x5b4a36), 600).setDepth(41);
    t.setWordWrapWidth(w - u(36), true);
    objs.push(t);
    y += u(30);
  }
  objs.push(button(scene, W / 2, cy + h / 2 - u(40), startLabel, onStart, { w: 200, size: 22, fill: C.roof }).setDepth(41));
  return objs;
}

/**
 * Put the rewards in the family storehouse and show them on a card.
 * `again` adds a Play again button.
 */
export function rewardCard(
  scene: Phaser.Scene,
  title: string,
  items: Partial<Record<ItemId, number>>,
  opts: { line?: string; again?: () => void; againLabel?: string } = {},
) {
  const list = (Object.entries(items) as [ItemId, number][]).filter(([, n]) => n > 0);
  store.addItems(items);
  if (list.length) sfx.catch();
  const W = scene.scale.width;
  const H = scene.scale.height;
  const w = Math.min(W - u(32), u(420));
  const h = u(opts.again ? 290 : 230) + (opts.line ? u(24) : 0);
  const cy = H / 2 + u(20);
  const objs: Phaser.GameObjects.GameObject[] = [card(scene, W / 2, cy, w, h)];
  let y = cy - h / 2 + u(34);
  objs.push(text(scene, W / 2, y, title, 22, hex(C.ink), 700).setDepth(41));
  if (opts.line) {
    y += u(30);
    objs.push(text(scene, W / 2, y, opts.line, 14, hex(0x5b4a36), 600).setDepth(41).setWordWrapWidth(w - u(36), true));
  }
  y += u(70);
  if (!list.length) {
    objs.push(text(scene, W / 2, y, 'Nothing this time. Try again?', 16, hex(0x5b4a36), 600).setDepth(41));
  } else {
    const slot = Math.min(u(90), (w - u(24)) / list.length);
    list.forEach(([id, n], i) => {
      const x = W / 2 + (i - (list.length - 1) / 2) * slot;
      objs.push(itemIcon(scene, id, x, y - u(8), Math.min(u(56), slot * 0.7)).setDepth(41));
      objs.push(text(scene, x, y + u(32), `+${n}`, 18, '#2e7d32', 700).setDepth(41));
    });
  }
  y += u(64);
  objs.push(text(scene, W / 2, y, list.length ? 'Added to the family storehouse' : '', 13, hex(0x8a7a62), 600).setDepth(41));
  if (opts.again) objs.push(button(scene, W / 2, cy + h / 2 - u(40), opts.againLabel ?? 'Play again', opts.again, { w: 200, size: 20, fill: C.roof }).setDepth(41));
  return objs;
}

/** "carrots ×3, wheat ×2" for the noticeboard. */
export function describe(items: Partial<Record<ItemId, number>>) {
  return (Object.entries(items) as [ItemId, number][])
    .filter(([, n]) => n > 0)
    .map(([id, n]) => `${n} ${itemName(id, n)}`)
    .join(', ');
}

/** Close the mini game and go back to the farm. */
export function leave(scene: Phaser.Scene) {
  scene.scene.stop();
  scene.scene.resume('Farm');
  scene.scene.wake('UI');
}

/** Restart the scene when the screen size changes (mini games lay out once). */
export function restartOnResize(scene: Phaser.Scene, canRestart: () => boolean) {
  const onResize = () => {
    if (canRestart()) scene.scene.restart();
  };
  scene.scale.on('resize', onResize);
  scene.events.once('shutdown', () => scene.scale.off('resize', onResize));
}

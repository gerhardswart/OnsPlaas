import Phaser from 'phaser';
import { DPR } from './config';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { FarmScene } from './scenes/FarmScene';
import { UIScene } from './scenes/UIScene';
import { FishingScene } from './scenes/FishingScene';
import { registerServiceWorker } from './pwa';
import { store } from './game/store';

async function start() {
  // Wait briefly for the Fredoka font so text is drawn in it from the first frame.
  try {
    await Promise.race([
      document.fonts.load('700 32px Fredoka'),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  } catch {
    /* fall back to the system font */
  }

  // Render at device resolution and scale the canvas down with CSS, so art stays sharp on phones.
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: '#2f5d3a',
    antialias: true,
    scale: {
      mode: Phaser.Scale.NONE,
      width: window.innerWidth * DPR,
      height: window.innerHeight * DPR,
      zoom: 1 / DPR,
    },
    input: { activePointers: 3 },
    scene: [BootScene, TitleScene, FarmScene, UIScene, FishingScene],
  });

  // Handy for testing from the browser console: onsPlaas.store.s shows the farm.
  (window as unknown as { onsPlaas: unknown }).onsPlaas = { game, store };

  window.addEventListener('resize', () => {
    game.scale.resize(window.innerWidth * DPR, window.innerHeight * DPR);
  });
}

start();
registerServiceWorker();

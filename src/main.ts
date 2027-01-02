import Phaser from 'phaser';
import { DPR } from './config';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { FarmScene } from './scenes/FarmScene';
import { UIScene } from './scenes/UIScene';
import { CropSwapScene } from './scenes/CropSwapScene';
import { KitchenScene } from './scenes/KitchenScene';
import { DecorateScene } from './scenes/DecorateScene';
import { WashScene } from './scenes/WashScene';
import { CafeScene } from './scenes/CafeScene';
import { EggsScene } from './scenes/EggsScene';
import { StableScene } from './scenes/StableScene';
import { RideScene } from './scenes/RideScene';
import { FishingScene } from './scenes/FishingScene';
import { registerServiceWorker } from './pwa';
import { watchForUpdates } from './update';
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
    scene: [BootScene, TitleScene, FarmScene, UIScene, FishingScene, CropSwapScene, KitchenScene, DecorateScene, WashScene, CafeScene, EggsScene, StableScene, RideScene],
  });

  // One picture per batch, as Phaser already does on phones. With more, some graphics chips mix up
  // which picture a tilted image belongs to and leave holes in it (a jumping horse lost its head).
  game.events.once(Phaser.Core.Events.READY, () => {
    if (game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) game.renderer.renderNodes.setMaxParallelTextureUnits(1);
  });

  // Handy for testing from the browser console: onsPlaas.store.s shows the farm.
  (window as unknown as { onsPlaas: unknown }).onsPlaas = { game, store };

  // Keep the canvas matched to the visible screen. Mobile browsers (Chrome, Brave) change the
  // visible height as their toolbars slide in and out, sometimes without a resize event.
  const host = document.getElementById('game')!;
  const fit = () => {
    const w = host.clientWidth || window.innerWidth;
    const h = host.clientHeight || window.innerHeight;
    if (Math.round(game.scale.width) !== Math.round(w * DPR) || Math.round(game.scale.height) !== Math.round(h * DPR)) {
      game.scale.resize(w * DPR, h * DPR);
    }
    game.scale.updateBounds();
  };
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', () => setTimeout(fit, 200));
  window.visualViewport?.addEventListener('resize', fit);
  new ResizeObserver(fit).observe(host);
  // Re-read where the canvas is on the page just before every tap, so a finger always
  // lands where it touches even if the page moved under it.
  window.addEventListener('pointerdown', () => game.scale.updateBounds(), { capture: true });
  window.addEventListener('scroll', () => window.scrollTo(0, 0));

  // Notice new releases. The player decides when to refresh.
  watchForUpdates();
}

start();
registerServiceWorker();

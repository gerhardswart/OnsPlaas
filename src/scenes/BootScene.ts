import Phaser from 'phaser';
import { loadFamily } from '../family';
import { isOnlineConfigured } from '../net/firebase';
import { reconnect, showFamilySetup } from '../setup';

/**
 * Nothing to download: all art is drawn from code.
 * First visit: ask to start or join a family farm. Later visits: reconnect, then go to the title.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }
  async create() {
    const fam = loadFamily();
    const toTitle = () => {
      document.getElementById('loading')?.remove();
      this.scene.start('Title');
    };
    if (!isOnlineConfigured()) return toTitle();
    if (!fam) {
      document.getElementById('loading')?.remove();
      showFamilySetup(toTitle);
      return;
    }
    if (fam.mode === 'online') {
      // Do not keep the family waiting forever on a bad connection: play offline after 6s.
      const err = await Promise.race([reconnect(), new Promise<string>((r) => setTimeout(() => r('slow'), 6000))]);
      if (err) console.warn('Ons Plaas: could not reach the family farm:', err);
    }
    toTitle();
  }
}

import Phaser from 'phaser';

/** Nothing to download: all art is drawn from code. Hide the HTML loader and go to the title. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }
  create() {
    document.getElementById('loading')?.remove();
    this.scene.start('Title');
  }
}

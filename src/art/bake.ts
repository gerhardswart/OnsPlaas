import Phaser from 'phaser';

/**
 * Baked art: draw a picture once with the usual Graphics calls, keep it as a texture, and show it as an Image.
 *
 * A Graphics object is turned into triangles again on every frame, which made phones slow with a few hundred
 * of them (the ground, every tree, crop, building and farmer). An Image of the same picture costs almost nothing
 * to draw. Pictures are kept by key, so every carrot at the same stage, and every farmer facing the same way,
 * shares one texture.
 *
 * The texture is drawn on a canvas, so it survives the phone dropping the WebGL context (Phaser uploads it again).
 */

type G = Phaser.GameObjects.Graphics;

/** Where each baked texture's drawing sits, and its resolution. */
const info = new Map<string, { box: Box; r: number }>();

/** The part of the drawing's own space to keep, in the units it was drawn in. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Texture pixels per drawing unit: 1 to 4, in quarter steps, so a few sizes cover every screen. */
export function resFor(scale: number) {
  return Phaser.Math.Clamp(Math.ceil(scale * 4) / 4, 1, 4);
}

/** Draw `draw` into a texture (once per key and resolution) and return the texture's key. */
export function bake(scene: Phaser.Scene, key: string, box: Box, res: number, draw: (g: G) => void): string {
  const full = `${key}@${res}`;
  const textures = scene.sys.textures;
  if (textures.exists(full) && info.has(full)) return full;
  if (textures.exists(full)) textures.remove(full);
  // Very big pictures (the whole ground) are drawn at a lower resolution so they fit in one texture.
  const max = maxTextureSize(scene);
  const r = Math.min(res, max / box.w, max / box.h);
  const tw = Math.max(1, Math.ceil(box.w * r));
  const th = Math.max(1, Math.ceil(box.h * r));
  const g = scene.make.graphics(undefined, false);
  draw(g);
  g.setScale(r);
  g.setPosition(-box.x * r, -box.y * r);
  // A plain canvas, not a Phaser CanvasTexture: that keeps a second copy of every pixel in JavaScript memory
  const canvas = document.createElement('canvas');
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext('2d')!;
  const cam = Phaser.GameObjects.Graphics.TargetCamera;
  cam.setScene(scene);
  cam.setViewport(0, 0, tw, th);
  cam.setScroll(0, 0);
  cam.setZoom(1);
  (g as unknown as { renderCanvas: (...a: unknown[]) => void }).renderCanvas(scene.sys.game.renderer, g, cam, null, ctx, false);
  cam.renderList.length = 0;
  textures.addImage(full, canvas as unknown as HTMLImageElement);
  info.set(full, { box, r });
  g.destroy();
  return full;
}

function maxTextureSize(scene: Phaser.Scene) {
  const r = scene.sys.game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  const gl = r.gl;
  // Stay well inside what any phone can hold, and inside the canvas size Chrome allows.
  return Math.min(4096, gl ? (gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) : 4096);
}

/**
 * An Image that shows baked art and is placed like the Graphics it replaces: its (0, 0) is the drawing's (0, 0),
 * and `setArtScale` scales it like `Graphics.setScale` would.
 */
export class Baked extends Phaser.GameObjects.Image {
  private r = 1;
  private sx = 1;
  private sy = 1;
  /** The key of the picture shown now, so showing the same one again does nothing. */
  art = '';

  constructor(scene: Phaser.Scene, x = 0, y = 0) {
    super(scene, x, y, '__DEFAULT');
    this.setVisible(false);
    scene.add.existing(this);
  }

  /** Show a picture: drawn now if this key was never drawn at this resolution, else taken from the cache. */
  show(key: string, box: Box, res: number, draw: (g: G) => void) {
    const full = bake(this.scene, key, box, res, draw);
    if (full === this.art) return this;
    // Coming back from hide() (or the first picture) makes it visible; switching pictures leaves that alone
    const wasHidden = !this.art;
    this.art = full;
    const { box: b, r } = info.get(full)!;
    this.r = r;
    this.setTexture(full);
    this.setDisplayOrigin(-b.x * r, -b.y * r);
    this.applyScale();
    return wasHidden ? this.setVisible(true) : this;
  }

  /** Show nothing (like an empty Graphics). */
  hide() {
    this.art = '';
    return this.setVisible(false);
  }

  setArtScale(sx: number, sy = sx) {
    if (sx === this.sx && sy === this.sy) return this;
    this.sx = sx;
    this.sy = sy;
    return this.applyScale();
  }

  private applyScale() {
    this.setScale(this.sx / this.r, this.sy / this.r);
    return this;
  }
}

/** Bake a picture and show it as a new Image at (x, y), in one go. */
export function baked(scene: Phaser.Scene, key: string, box: Box, res: number, draw: (g: G) => void, x = 0, y = 0) {
  return new Baked(scene, x, y).show(key, box, res, draw);
}

let frozen = 0;

/**
 * Swap a Graphics that is already drawn, and will not change again, for an Image of it. `box` is the part of the
 * Graphics' own space to keep (for screen-sized backgrounds, the whole screen). The texture goes with the Image.
 */
export function freeze(g: G, box: Box, res = 1) {
  const cmds = g.commandBuffer.slice();
  const key = `frozen:${++frozen}`;
  const img = new Baked(g.scene, g.x, g.y).show(key, box, res, (gr) => {
    gr.commandBuffer = cmds;
  });
  img.setDepth(g.depth).setScrollFactor(g.scrollFactorX, g.scrollFactorY).setAlpha(g.alpha).setVisible(g.visible);
  // Keep its place among the scene's objects, so it still draws above and below the same things
  const list = g.scene.children;
  list.moveTo(img, list.getIndex(g));
  const textures = g.scene.sys.textures;
  const full = img.art;
  g.destroy();
  img.once(Phaser.GameObjects.Events.DESTROY, () => {
    info.delete(full);
    textures.remove(full);
  });
  return img;
}

import Phaser from 'phaser';
import { TILE, WALK_SPEED, FONT, DPR } from '../config';
import { C, hex } from '../art/palette';
import { CRITTERS, SCARVES, CritterSprite } from '../art/characters';
import { drawGround, drawPenFence, drawTree, drawProp, drawCrop, drawChicken, drawSheep, CROPS } from '../art/world';
import { buildGround, isSolid, Ground, MAP_W, MAP_H, PROPS, PEN, FIELD, SPAWN, Prop, hash } from '../world/map';
import { loadLook } from '../save';

const T = TILE;
const RADIUS = T * 0.28;

interface Animal {
  g: Phaser.GameObjects.Graphics;
  kind: 'chicken' | 'sheep';
  x: number;
  y: number;
  vx: number;
  vy: number;
  wait: number;
  walkT: number;
  frame: number;
}

/**
 * The shared farm. In Phase 0 this is an art and feel preview: walk around,
 * see the buildings, crops and animals. Farming arrives in Phase 1.
 */
export class FarmScene extends Phaser.Scene {
  private ground!: Ground[][];
  private player!: CritterSprite;
  private target: { x: number; y: number } | null = null;
  private keys!: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;
  private animals: Animal[] = [];
  private bubble?: Phaser.GameObjects.Container;
  private marker!: Phaser.GameObjects.Graphics;

  constructor() {
    super('Farm');
  }

  create() {
    this.ground = buildGround();
    this.animals = [];
    this.target = null;

    const ground = this.add.graphics().setDepth(-10);
    drawGround(ground, this.ground);

    // Sample crops in the field so the look can be judged at every stage
    for (let y = FIELD.y; y < FIELD.y + FIELD.h; y++) {
      for (let x = FIELD.x; x < FIELD.x + FIELD.w; x++) {
        const col = x - FIELD.x;
        const kind = CROPS[Math.floor(col / 2) % CROPS.length];
        const stage = y - FIELD.y >= 2 ? 2 : y - FIELD.y;
        const g = this.add.graphics().setPosition(x * T, y * T).setDepth(y * T + 1 - T);
        drawCrop(g, kind, stage, stage < 2 && (x + y) % 2 === 0);
      }
    }

    // Trees
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        if (this.ground[y][x] !== 'T') continue;
        const g = this.add.graphics().setPosition(x * T, y * T - T * 0.25).setDepth((y + 1) * T);
        drawTree(g, hash(x * 3, y * 5));
      }
    }
    // A row of trees across the top edge of the meadow, beyond the river
    for (let y = 1; y < MAP_H - 1; y += 2) {
      const g = this.add.graphics().setPosition(28.3 * T, y * T).setDepth((y + 1) * T).setAlpha(0.95);
      drawTree(g, hash(y, 9));
    }

    // Buildings and props with labels
    for (const p of PROPS) {
      const g = this.add.graphics().setPosition(p.x * T, p.y * T).setDepth((p.y + p.h) * T - 2);
      drawProp(g, p);
      this.label(p.label, (p.x + p.w / 2) * T, (p.y + p.h) * T + 10);
    }
    this.label('Fields', (FIELD.x + FIELD.w / 2) * T, (FIELD.y + FIELD.h) * T + 10);
    this.label('Pond', 21.5 * T, 18.2 * T);
    this.label('Broken bridge', 26.5 * T, 11.2 * T);

    const fence = this.add.graphics().setDepth(PEN.y * T + 2);
    drawPenFence(fence);

    // Animals in the pen
    for (let i = 0; i < 6; i++) {
      const kind = i < 4 ? 'chicken' : 'sheep';
      const g = this.add.graphics();
      this.animals.push({
        g,
        kind,
        x: (PEN.x + 0.6 + Math.random() * (PEN.w - 1.2)) * T,
        y: (PEN.y + 0.8 + Math.random() * (PEN.h - 1.2)) * T,
        vx: 0,
        vy: 0,
        wait: Math.random() * 2,
        walkT: 0,
        frame: -1,
      });
    }

    // Player
    const look = loadLook();
    this.player = new CritterSprite(this, SPAWN.x * T, SPAWN.y * T, CRITTERS[look.critter], SCARVES[look.scarf], T * 1.15);

    this.marker = this.add.graphics().setDepth(-5);

    // Input
    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('up,down,left,right,w,a,s,d') as FarmScene['keys'];
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onTap(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.isDown) this.setTarget(p.worldX, p.worldY);
    });

    // Camera
    const cam = this.cameras.main;
    cam.setBounds(0, 0, MAP_W * T, MAP_H * T);
    cam.startFollow(this.player.g, true, 0.12, 0.12);
    this.fitCamera();
    const onResize = () => this.fitCamera();
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));

    this.scene.launch('UI');
  }

  private fitCamera() {
    const cam = this.cameras.main;
    const { width, height } = this.scale;
    cam.setSize(width, height);
    // Show about 11 tiles of height, but never fewer than 9 tiles across (portrait phones).
    cam.setZoom(Math.min(height / (11 * T), width / (9 * T)));
  }

  private label(str: string, x: number, y: number) {
    this.add
      .text(x, y, str, {
        fontFamily: FONT,
        fontSize: '11px',
        fontStyle: '600',
        color: hex(C.ink),
        backgroundColor: 'rgba(255,248,234,0.88)',
        padding: { x: 5, y: 2 },
        resolution: DPR * 2.5,
      })
      .setOrigin(0.5, 0)
      .setDepth(10000);
  }

  private propAt(wx: number, wy: number): Prop | undefined {
    return PROPS.find((p) => wx >= p.x * T && wx <= (p.x + p.w) * T && wy >= p.y * T - T * 0.5 && wy <= (p.y + p.h) * T);
  }

  private onTap(p: Phaser.Input.Pointer) {
    const prop = this.propAt(p.worldX, p.worldY);
    if (prop) {
      this.showBubble(prop);
      this.setTarget((prop.x + prop.w / 2) * T, (prop.y + prop.h) * T + T * 0.55);
      return;
    }
    this.setTarget(p.worldX, p.worldY);
  }

  private setTarget(x: number, y: number) {
    this.target = { x, y };
    this.marker.clear();
    this.marker.lineStyle(2, C.cream, 0.9);
    this.marker.strokeEllipse(x, y, 18, 8);
  }

  private showBubble(p: Prop) {
    this.bubble?.destroy();
    const x = (p.x + p.w / 2) * T;
    const y = p.y * T - 6;
    const t = this.add
      .text(0, 0, `${p.label}\n${p.note}`, {
        fontFamily: FONT,
        fontSize: '12px',
        fontStyle: '600',
        color: hex(C.ink),
        align: 'center',
        wordWrap: { width: 190 },
        lineSpacing: 2,
        resolution: DPR * 2.5,
      })
      .setOrigin(0.5, 1);
    const bg = this.add.graphics();
    const w = t.width + 18, h = t.height + 12;
    bg.fillStyle(C.cream, 0.97);
    bg.fillRoundedRect(-w / 2, -h - 6, w, h, 10);
    bg.fillTriangle(-7, -7, 7, -7, 0, 2);
    t.setY(-12);
    const c = this.add.container(x, y, [bg, t]).setDepth(20000).setAlpha(0);
    this.bubble = c;
    this.tweens.add({ targets: c, alpha: 1, y: y - 4, duration: 160 });
    this.time.delayedCall(3200, () => {
      if (this.bubble === c) this.tweens.add({ targets: c, alpha: 0, duration: 250, onComplete: () => c.destroy() });
    });
  }

  private blocked(x: number, y: number) {
    const r = RADIUS;
    for (const [ox, oy] of [[-r, -r * 0.6], [r, -r * 0.6], [-r, r * 0.4], [r, r * 0.4]]) {
      if (isSolid(this.ground, Math.floor((x + ox) / T), Math.floor((y + oy) / T))) return true;
    }
    return false;
  }

  update(_t: number, dtMs: number) {
    const dt = Math.min(dtMs / 1000, 0.05);
    const k = this.keys;
    let dx = (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0);
    let dy = (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0);
    if (dx || dy) {
      this.target = null;
      this.marker.clear();
    } else if (this.target) {
      const tx = this.target.x - this.player.x;
      const ty = this.target.y - this.player.y;
      const d = Math.hypot(tx, ty);
      if (d < 4) {
        this.target = null;
        this.marker.clear();
      } else {
        dx = tx / d;
        dy = ty / d;
      }
    }
    const len = Math.hypot(dx, dy);
    if (len > 0) {
      dx /= len;
      dy /= len;
      const step = WALK_SPEED * T * dt;
      const nx = this.player.x + dx * step;
      const ny = this.player.y + dy * step;
      let moved = false;
      if (!this.blocked(nx, this.player.y)) {
        this.player.x = nx;
        moved = true;
      }
      if (!this.blocked(this.player.x, ny)) {
        this.player.y = ny;
        moved = true;
      }
      if (!moved && this.target) {
        this.target = null;
        this.marker.clear();
      }
    }
    this.player.move(dx, dy, dt);

    for (const a of this.animals) this.updateAnimal(a, dt);
  }

  private updateAnimal(a: Animal, dt: number) {
    a.wait -= dt;
    if (a.wait <= 0) {
      a.wait = 0.8 + Math.random() * 2.2;
      const still = Math.random() < 0.4;
      const ang = Math.random() * Math.PI * 2;
      const sp = (a.kind === 'chicken' ? 0.9 : 0.5) * T * (still ? 0 : 1);
      a.vx = Math.cos(ang) * sp;
      a.vy = Math.sin(ang) * sp;
    }
    const minX = (PEN.x + 0.4) * T, maxX = (PEN.x + PEN.w - 0.4) * T;
    const minY = (PEN.y + 0.6) * T, maxY = (PEN.y + PEN.h - 0.2) * T;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    if (a.x < minX || a.x > maxX) {
      a.vx *= -1;
      a.x = Phaser.Math.Clamp(a.x, minX, maxX);
    }
    if (a.y < minY || a.y > maxY) {
      a.vy *= -1;
      a.y = Phaser.Math.Clamp(a.y, minY, maxY);
    }
    const moving = Math.abs(a.vx) + Math.abs(a.vy) > 1;
    a.walkT = moving ? a.walkT + dt * 6 : 0;
    const frame = Math.floor(a.walkT) % 2;
    if (frame !== a.frame) {
      a.frame = frame;
      if (a.kind === 'chicken') drawChicken(a.g, frame);
      else drawSheep(a.g, frame);
    }
    if (Math.abs(a.vx) > 1) a.g.setScale(a.vx < 0 ? -1 : 1, 1);
    a.g.setPosition(a.x, a.y).setDepth(a.y);
  }
}

import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { button, text, u } from '../ui';
import { DPR } from '../config';
import { store } from '../game/store';
import { canFill, FarmState, WATER_MAX } from '../game/state';
import { CROP_DEFS, ITEM_IDS, ItemId, itemName, SEED_ORDER } from '../game/items';
import { VILLAGERS } from '../game/villagers';
import { CritterSprite } from '../art/characters';
import { itemIcon, drawHeart, drawCan, drawCrate, drawDrop } from '../art/icons';
import { drawProp } from '../art/world';
import { PROPS } from '../world/map';
import { settings, saveSettings } from '../settings';
import { sfx, unlockAudio } from '../sfx';

type PanelKind = 'wishes' | 'store' | 'seeds';

/** Screen-space overlay: hearts, seeds, watering can, storehouse, wishes and hints. */
export class UIScene extends Phaser.Scene {
  private hud!: Phaser.GameObjects.Container;
  private panel?: Phaser.GameObjects.Container;
  private panelKind: PanelKind | null = null;
  private flash?: Phaser.GameObjects.Text;

  constructor() {
    super('UI');
  }

  get panelOpen() {
    return this.panelKind !== null;
  }

  /** True when a tap landed on the overlay, so the farm should ignore it. */
  isPointerOverUI(p: Phaser.Input.Pointer) {
    if (!this.scene.isActive()) return false;
    return this.panelOpen || this.input.hitTestPointer(p).length > 0;
  }

  create() {
    this.panelKind = null;
    this.buildHud();
    const onChange = () => this.buildHud();
    store.on('change', onChange);
    const onResize = () => {
      this.buildHud();
      if (this.panelKind) this.open(this.panelKind);
    };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => {
      store.off('change', onChange);
      this.scale.off('resize', onResize);
    });
    this.events.on('wake', () => this.buildHud());
  }

  // ---------- HUD ----------

  private buildHud() {
    this.hud?.destroy();
    const W = this.scale.width;
    const H = this.scale.height;
    const s = store.s;
    const c = this.add.container(0, 0);
    this.hud = c;
    const m = u(12);

    // Hearts pill, top left
    const pillH = u(46);
    const heartsText = text(this, 0, 0, String(s.hearts), 20, hex(C.ink), 700).setOrigin(0, 0.5);
    const pillW = u(46) + heartsText.width + u(18);
    const pill = this.add.graphics();
    pill.fillStyle(C.cream, 0.95);
    pill.fillRoundedRect(m, m, pillW, pillH, pillH / 2);
    drawHeart(pill, m + u(24), m + pillH / 2, u(26));
    heartsText.setPosition(m + u(42), m + pillH / 2);
    c.add([pill, heartsText]);

    // Farmer button, top right
    c.add(
      button(this, W - m - u(55), m + pillH / 2 + u(2), 'Farmer', () => {
        this.scene.stop('Farm');
        this.scene.start('Title');
      }, { w: 110, size: 15, fill: C.cream, color: hex(C.ink) }),
    );

    // Hint, under the top row
    const hint = hintFor(s);
    const narrow = W / DPR < 640;
    const hintY = narrow ? m + pillH + u(20) : m + pillH / 2;
    const ht = text(this, W / 2, hintY, hint, 15, hex(C.ink), 600);
    ht.setWordWrapWidth(narrow ? W - u(32) : W - u(360), true);
    const hb = this.add.graphics();
    const hw = ht.width + u(24);
    const hh = ht.height + u(10);
    hb.fillStyle(0xfff3c4, 0.95);
    hb.fillRoundedRect(W / 2 - hw / 2, hintY - hh / 2, hw, hh, u(12));
    c.add([hb, ht]);

    // Bottom left: seed button and watering can
    const r = u(34);
    const by = H - m - r - u(14);
    const seedX = m + r + u(4);
    c.add(this.roundButton(seedX, by, r, `${CROP_DEFS[s.seed].name} seeds`, (g) => {
      const icon = itemIcon(this, s.seed, seedX, by, r * 1.35);
      void g;
      return [icon];
    }, () => this.open('seeds')));

    // The can sits beside the seed button, or above it when the screen is narrow
    const canW = u(56) + u(13) * 4;
    const roomy = seedX + r * 2 + u(18) + canW < W - m - r * 4 - u(24);
    const canX = roomy ? seedX + r * 2 + u(18) : m + u(8);
    const canY = roomy ? by : by - r - u(64);
    const can = this.add.graphics();
    can.fillStyle(C.cream, 0.95);
    can.fillRoundedRect(canX - u(8), canY - u(26), canW, u(52), u(16));
    drawCan(can, canX + u(20), canY - u(2), u(40));
    for (let i = 0; i < WATER_MAX; i++) {
      const dx = canX + u(48) + (i % 4) * u(13);
      const dy = canY - u(9) + Math.floor(i / 4) * u(17);
      if (i < s.water) drawDrop(can, dx, dy, u(14));
      else {
        can.fillStyle(0xcfc6b4, 1);
        can.fillCircle(dx, dy + u(2), u(3.5));
      }
    }
    c.add(can);

    // Bottom right: wishes and storehouse
    const storeX = W - m - r - u(4);
    const total = ITEM_IDS.reduce((t, id) => t + s.store[id], 0);
    c.add(this.roundButton(storeX, by, r, 'Storehouse', (g) => {
      drawCrate(g, storeX, by + u(2), r * 1.3);
      return [];
    }, () => this.open('store'), total ? String(total) : undefined));

    const wishX = storeX - r * 2 - u(16);
    const board = PROPS.find((p) => p.kind === 'board')!;
    c.add(this.roundButton(wishX, by, r, 'Wishes', () => {
      const g = this.add.graphics();
      drawProp(g, board);
      const sc = (r * 1.25) / 48;
      g.setScale(sc).setPosition(wishX - 24 * sc, by - 26 * sc);
      return [g];
    }, () => this.open('wishes'), store.anyWishReady() ? '!' : undefined));
  }

  /** A round HUD button with a picture, a caption under it and an optional badge. */
  private roundButton(
    x: number,
    y: number,
    r: number,
    caption: string,
    drawInside: (g: Phaser.GameObjects.Graphics) => Phaser.GameObjects.GameObject[],
    onClick: () => void,
    badge?: string,
  ) {
    const c = this.add.container(0, 0);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.18);
    g.fillCircle(x, y + u(3), r);
    g.fillStyle(C.cream, 0.97);
    g.fillCircle(x, y, r);
    const extra = drawInside(g);
    const cap = text(this, x, y + r + u(10), caption, 12, hex(C.cream), 700);
    cap.setStroke(hex(0x3a2a1a), u(4));
    c.add([g, ...extra, cap]);
    if (badge) {
      const b = this.add.graphics();
      b.fillStyle(C.roof, 1);
      b.fillCircle(x + r * 0.72, y - r * 0.72, u(12));
      const bt = text(this, x + r * 0.72, y - r * 0.72, badge, 12, hex(C.cream), 700);
      c.add([b, bt]);
    }
    const hit = this.add.zone(x, y, r * 2 + u(8), r * 2 + u(8)).setInteractive({ useHandCursor: true });
    hit.on('pointerup', () => {
      unlockAudio();
      sfx.tap();
      onClick();
    });
    c.add(hit);
    return c;
  }

  // ---------- Panels ----------

  openWishes() {
    this.open('wishes');
  }

  openSeeds() {
    this.open('seeds');
  }

  private close() {
    this.panel?.destroy();
    this.panel = undefined;
    this.panelKind = null;
  }

  private open(kind: PanelKind) {
    this.panel?.destroy();
    this.panelKind = kind;
    const W = this.scale.width;
    const H = this.scale.height;
    const c = this.add.container(0, 0).setDepth(100);
    this.panel = c;

    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x1d2b1f, 0.55).setInteractive();
    dim.on('pointerup', () => this.close());
    const pw = Math.min(W - u(24), u(560));
    const ph = Math.min(H - u(24), u(kind === 'store' ? 420 : 440));
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;
    const card = this.add.graphics();
    card.fillStyle(0x000000, 0.2);
    card.fillRoundedRect(px, py + u(5), pw, ph, u(22));
    card.fillStyle(C.cream, 1);
    card.fillRoundedRect(px, py, pw, ph, u(22));
    // Swallow taps on the card so they do not close the panel
    const cardHit = this.add.zone(px + pw / 2, py + ph / 2, pw, ph).setInteractive();
    const title = text(this, px + u(22), py + u(30), titleFor(kind), 22, hex(C.ink), 700).setOrigin(0, 0.5);
    const close = button(this, px + pw - u(34), py + u(30), '✕', () => this.close(), { w: 48, size: 18, fill: 0xeadfc8, color: hex(C.ink) });
    c.add([dim, card, cardHit, title, close]);

    const area = { x: px + u(16), y: py + u(60), w: pw - u(32), h: ph - u(72) };
    if (kind === 'wishes') this.fillWishes(c, area);
    if (kind === 'store') this.fillStore(c, area);
    if (kind === 'seeds') this.fillSeeds(c, area);
  }

  private fillWishes(c: Phaser.GameObjects.Container, a: { x: number; y: number; w: number; h: number }) {
    const s = store.s;
    const rowH = Math.min(u(116), a.h / 3);
    s.wishes.forEach((w, i) => {
      const y = a.y + i * rowH;
      const v = VILLAGERS[w.villager];
      const ready = canFill(s, w);
      const bg = this.add.graphics();
      bg.fillStyle(ready ? 0xe9f5d8 : 0xf4ecd8, 1);
      bg.fillRoundedRect(a.x, y + u(4), a.w, rowH - u(8), u(16));
      c.add(bg);
      const portraitSize = Math.min(rowH * 0.85, u(84));
      const sprite = new CritterSprite(this, a.x + u(10) + portraitSize / 2, y + rowH / 2 + portraitSize * 0.42, v.look, v.scarf, portraitSize);
      c.add(sprite.g);
      const tx = a.x + u(18) + portraitSize;
      c.add(text(this, tx, y + rowH * 0.3, v.name, 16, hex(C.ink), 700).setOrigin(0, 0.5));
      // What they need
      let ix = tx;
      const iy = y + rowH * 0.66;
      for (const [id, n] of Object.entries(w.need) as [ItemId, number][]) {
        c.add(itemIcon(this, id, ix + u(16), iy, u(34)));
        const have = Math.min(s.store[id], n);
        const enough = s.store[id] >= n;
        c.add(text(this, ix + u(34), iy, `${have}/${n}`, 15, enough ? '#2e7d32' : '#8a5a3a', 700).setOrigin(0, 0.5));
        ix += u(84);
      }
      // Reward and give button
      const bx = a.x + a.w - u(62);
      const hearts = this.add.graphics();
      for (let h = 0; h < w.hearts; h++) drawHeart(hearts, bx - u(20) + h * u(20), y + rowH * 0.28, u(17));
      c.add(hearts);
      const give = button(this, bx, y + rowH * 0.64, ready ? 'Give' : 'Need more', () => {
        if (!ready) {
          sfx.nope();
          return;
        }
        const r = store.fillWish(w.id);
        if (r) {
          sfx.wish();
          this.open('wishes');
          this.say(`${v.name}: “${r.thanks}” +${r.hearts} ♥`);
        }
      }, { w: 108, size: ready ? 17 : 13, fill: ready ? 0x3f9a4a : 0xcfc4ad, color: ready ? hex(C.cream) : hex(0x6b5a45) });
      c.add(give);
    });
  }

  private fillStore(c: Phaser.GameObjects.Container, a: { x: number; y: number; w: number; h: number }) {
    const s = store.s;
    const cols = a.w / DPR < 380 ? 2 : 3;
    const cw = a.w / cols;
    const ch = Math.min(u(86), (a.h - u(70)) / Math.ceil(ITEM_IDS.length / cols));
    ITEM_IDS.forEach((id, i) => {
      const x = a.x + (i % cols) * cw;
      const y = a.y + Math.floor(i / cols) * ch;
      const bg = this.add.graphics();
      bg.fillStyle(0xf4ecd8, 1);
      bg.fillRoundedRect(x + u(4), y + u(4), cw - u(8), ch - u(8), u(14));
      c.add(bg);
      c.add(itemIcon(this, id, x + u(34), y + ch / 2, Math.min(u(44), ch * 0.6)));
      c.add(text(this, x + u(62), y + ch / 2 - u(10), String(s.store[id]), 20, hex(C.ink), 700).setOrigin(0, 0.5));
      c.add(text(this, x + u(62), y + ch / 2 + u(12), itemName(id, 2), 12, hex(0x6b5a45), 600).setOrigin(0, 0.5));
    });
    const fy = a.y + a.h - u(28);
    c.add(text(this, a.x + u(6), fy, `${s.wishesDone} wishes filled · ${s.fishCaught} fish caught`, 14, hex(0x6b5a45), 600).setOrigin(0, 0.5));
    c.add(
      button(this, a.x + a.w - u(70), fy, settings.sound ? 'Sound on' : 'Sound off', () => {
        settings.sound = !settings.sound;
        saveSettings(settings);
        this.open('store');
      }, { w: 130, size: 14, fill: 0xeadfc8, color: hex(C.ink) }),
    );
  }

  private fillSeeds(c: Phaser.GameObjects.Container, a: { x: number; y: number; w: number; h: number }) {
    const s = store.s;
    const cols = a.w / DPR < 420 ? 2 : 4;
    const rows = Math.ceil(SEED_ORDER.length / cols);
    const cw = a.w / cols;
    const ch = Math.min(u(170), (a.h - u(30)) / rows);
    SEED_ORDER.forEach((kind, i) => {
      const def = CROP_DEFS[kind];
      const x = a.x + (i % cols) * cw;
      const y = a.y + Math.floor(i / cols) * ch;
      const on = s.seed === kind;
      const bg = this.add.graphics();
      bg.fillStyle(on ? 0xffffff : 0xf4ecd8, 1);
      bg.fillRoundedRect(x + u(5), y + u(5), cw - u(10), ch - u(10), u(16));
      if (on) {
        bg.lineStyle(u(3), C.roof, 1);
        bg.strokeRoundedRect(x + u(5), y + u(5), cw - u(10), ch - u(10), u(16));
      }
      c.add(bg);
      c.add(itemIcon(this, kind, x + cw / 2, y + ch * 0.32, Math.min(u(56), ch * 0.4)));
      c.add(text(this, x + cw / 2, y + ch * 0.62, def.name, 16, hex(C.ink), 700));
      const mins = Math.round((def.stageSec * 2) / 60);
      c.add(text(this, x + cw / 2, y + ch * 0.8, `${mins} min · gives ${def.yield}`, 12, hex(0x6b5a45), 600));
      const hit = this.add.zone(x + cw / 2, y + ch / 2, cw - u(10), ch - u(10)).setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => {
        sfx.tap();
        store.setSeed(kind);
        this.close();
      });
      c.add(hit);
    });
    c.add(text(this, a.x + a.w / 2, a.y + a.h - u(12), 'Seeds are free. Tap the soil to plant, then water twice.', 13, hex(0x6b5a45), 600));
  }

  /** A short message across the top of the screen. */
  say(msg: string) {
    this.flash?.destroy();
    const t = text(this, this.scale.width / 2, this.scale.height * 0.2, msg, 17, hex(C.cream), 700).setDepth(200);
    t.setStroke(hex(0x2f5d3a), u(5));
    t.setWordWrapWidth(this.scale.width - u(40), true);
    this.flash = t;
    this.tweens.add({ targets: t, alpha: 0, delay: 2200, duration: 600, onComplete: () => t.destroy() });
  }
}

function titleFor(k: PanelKind) {
  return k === 'wishes' ? 'Wish board' : k === 'store' ? 'Family storehouse' : 'Choose seeds';
}

/** One friendly line telling the player what they could do next. */
function hintFor(s: FarmState) {
  const plots = Object.values(s.plots);
  if (plots.some((p) => p.crop && p.stage === 2)) return 'Tap a sparkling crop to harvest it';
  if (s.wishes.some((w) => canFill(s, w))) return 'A wish is ready: tap Wishes to give it';
  const thirsty = plots.some((p) => p.crop && p.stage < 2 && p.wateredAt == null);
  if (thirsty && s.water === 0) return 'Your can is empty: tap the well to fill it';
  if (thirsty) return 'Tap the crops with a drop to water them';
  if (plots.some((p) => !p.crop) && plots.filter((p) => p.crop).length < 6) return 'Tap empty soil to plant seeds';
  return 'Crops are growing. Try fishing at the pond!';
}

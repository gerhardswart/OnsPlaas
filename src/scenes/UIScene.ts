import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { button, text, u } from '../ui';
import { DPR, FONT } from '../config';
import { store, EMOTES, mapOf } from '../game/store';
import { FarmState, WATER_MAX, stillNeeds, currentBuild, msToDrop, petWait, giftReady, treatLift } from '../game/state';
import { PROJECTS } from '../game/projects';
import { CROP_DEFS, ITEM_IDS, ItemId, itemName, SEED_ORDER, TREATS, RECIPES } from '../game/items';
import { CatId, catDef, MOODS, HAPPY } from '../game/cats';
import { drawCat, drawMoodFace, drawPaw, drawGift } from '../art/cats';
import { drawCatLord } from '../art/catBuilds';
import { CritterSprite } from '../art/characters';
import { itemIcon, drawHeart, drawCan, drawCrate, drawDrop, drawScythe, drawSword, drawBow } from '../art/icons';
import { WEAPONS } from '../game/weapons';
import { settings, saveSettings, Difficulty } from '../settings';
import { sfx, unlockAudio } from '../sfx';
import { STORAGE } from '../config';
import { CRITTERS, SCARVES } from '../art/characters';
import type { FeedItem } from '../net/remote';
import { LIVE_NAME, LIVE_SCENE } from '../net/live';
import type { FarmScene } from './FarmScene';
import { loadLook } from '../save';
import { askReset } from '../reset';
import { updates, onUpdates, checkForUpdates, applyUpdate } from '../update';

const NOTES = ['Hello, family!', 'Please water the crops', 'I fed the cats!', 'Thank you!', 'Come fishing with me', 'Good night!'];

function feedSeen() {
  try {
    return Number(localStorage.getItem(STORAGE.feedSeen)) || 0;
  } catch {
    return 0;
  }
}
function markFeedSeen(t: number) {
  try {
    localStorage.setItem(STORAGE.feedSeen, String(t));
  } catch {
    /* ignore */
  }
}

function ago(at: number, now: number) {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

type PanelKind = 'cats' | 'cat' | 'store' | 'seeds' | 'family' | 'projects' | 'settings' | 'updates';
const DIFF_ORDER: Difficulty[] = ['easy', 'normal', 'tricky'];
const DIFF_NAME: Record<Difficulty, string> = { easy: 'Easy', normal: 'Normal', tricky: 'Tricky' };

/** Screen-space overlay: purrs, seeds, watering can, storehouse, cats and hints. */
export class UIScene extends Phaser.Scene {
  private hud!: Phaser.GameObjects.Container;
  private invite: Phaser.GameObjects.Container | null = null;
  private picker: Phaser.GameObjects.Container | null = null;
  /** The drop-down under the Menu button, while it is open. */
  private menu: Phaser.GameObjects.Container | null = null;
  private menuOpen = false;
  private inviteKey = '';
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
    this.menuOpen = false;
    this.buildHud();
    const onChange = () => this.buildHud();
    store.on('change', onChange);
    const onFeed = () => {
      this.buildHud();
      if (this.panelKind === 'family') this.open('family');
    };
    store.on('feed', onFeed);
    store.on('connection', onChange);
    const onLive = () => this.buildInvite();
    store.on('live', onLive);
    const offUpdates = onUpdates(() => {
      this.buildHud(); // the badge on Menu and Settings
      if (this.panelKind === 'updates') this.open('updates');
    });
    const onResize = () => {
      this.picker?.destroy();
      this.picker = null;
      this.buildHud();
      this.buildInvite(true);
      if (this.panelKind) this.open(this.panelKind);
    };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => {
      store.off('change', onChange);
      store.off('feed', onFeed);
      store.off('connection', onChange);
      store.off('live', onLive);
      offUpdates();
      this.scale.off('resize', onResize);
    });
    this.events.on('wake', () => {
      this.menuOpen = false;
      this.buildHud();
      this.buildInvite(true);
    });
    this.buildInvite(true);
  }

  // ---------- Invite to a game together ----------

  /** "Ouma wants to play Crop Swap together [Join]", while someone else's lobby is open. */
  private buildInvite(force = false) {
    const l = store.live;
    const uid = store.remote?.uid;
    const show = !!l && !!uid && l.phase === 'lobby' && l.host !== uid && !l.players[uid];
    const key = show ? `${l!.id}|${l!.game}|${this.scale.width}x${this.scale.height}` : '';
    if (key === this.inviteKey && !force) return;
    this.inviteKey = key;
    this.invite?.destroy();
    this.invite = null;
    if (!show || !l) return;
    const W = this.scale.width;
    const narrow = W / DPR < 640;
    const y = narrow ? u(132) : u(96);
    const c = this.add.container(0, 0).setDepth(30);
    this.invite = c;
    const msg = text(this, 0, 0, `${l.hostName} wants to play ${LIVE_NAME[l.game]} together`, 15, hex(C.ink), 700).setOrigin(0, 0.5);
    msg.setWordWrapWidth(Math.min(W - u(170), u(420)), true);
    const bw = u(96);
    const w = msg.width + bw + u(36);
    const h = Math.max(u(58), msg.height + u(20));
    const x0 = W / 2 - w / 2;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.18);
    g.fillRoundedRect(x0, y - h / 2 + u(4), w, h, u(18));
    g.fillStyle(0xe3f4dc, 0.98);
    g.fillRoundedRect(x0, y - h / 2, w, h, u(18));
    g.lineStyle(u(3), 0x3f9a4a, 1);
    g.strokeRoundedRect(x0, y - h / 2, w, h, u(18));
    msg.setPosition(x0 + u(14), y);
    const join = button(this, x0 + w - u(12) - bw / 2, y, 'Join', () => {
      unlockAudio();
      sfx.tap();
      const live = store.live;
      if (!live || live.phase !== 'lobby') return this.buildInvite(true);
      if (this.panelKind) this.close();
      const farm = this.scene.get('Farm') as FarmScene;
      farm.goMini(LIVE_SCENE[live.game] as Parameters<FarmScene['goMini']>[0], { join: true });
    }, { w: 96, size: 18, fill: 0x3f9a4a });
    c.add([g, msg, join]);
    this.tweens.add({ targets: c, alpha: { from: 0, to: 1 }, duration: 300 });
    if (!force) sfx.wish();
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

    // Top left: the family's purrs on the farm (tap for the cats), or this farmer's health bar in the woods
    const pillH = u(46);
    let pillW: number;
    if (store.map !== 'woods') {
      const purrText = text(this, 0, 0, String(s.purrs), 20, hex(C.ink), 700).setOrigin(0, 0.5);
      pillW = u(46) + purrText.width + u(18);
      const pill = this.add.graphics();
      pill.fillStyle(C.cream, 0.95);
      pill.fillRoundedRect(m, m, pillW, pillH, pillH / 2);
      drawPaw(pill, m + u(24), m + pillH / 2, u(26));
      purrText.setPosition(m + u(42), m + pillH / 2);
      const phit = this.add.zone(m + pillW / 2, m + pillH / 2, pillW, pillH + u(8)).setInteractive({ useHandCursor: true });
      phit.on('pointerup', () => {
        unlockAudio();
        sfx.tap();
        this.open('cats');
      });
      c.add([pill, purrText, phit]);
    } else {
      const max = store.maxHealth;
      // Smaller hearts on a narrow phone, so the Family and Farmer buttons still fit beside them
      const small = W / DPR < 480;
      const hs = u(small ? (max > 5 ? 12 : 15) : 22);
      const gap = u(small ? 2 : 4);
      pillW = u(14) + max * hs + (max - 1) * gap + u(14);
      const pill = this.add.graphics();
      pill.fillStyle(C.cream, 0.95);
      pill.fillRoundedRect(m, m, pillW, pillH, pillH / 2);
      for (let i = 0; i < max; i++) {
        drawHeart(pill, m + u(14) + hs / 2 + i * (hs + gap), m + pillH / 2, hs, i < store.health ? C.berry : 0xd8cdb8);
      }
      c.add(pill);
    }

    // Family pill: who is connected, and new notes on the noticeboard
    if (store.remote) {
      const fx = m + pillW + u(8);
      const label = text(this, 0, 0, 'Family', 16, hex(C.ink), 700).setOrigin(0, 0.5);
      const fw = u(34) + label.width + u(16);
      const fp = this.add.graphics();
      fp.fillStyle(C.cream, 0.95);
      fp.fillRoundedRect(fx, m, fw, pillH, pillH / 2);
      fp.fillStyle(store.online ? 0x3f9a4a : 0xb7ab94, 1);
      fp.fillCircle(fx + u(20), m + pillH / 2, u(6));
      label.setPosition(fx + u(32), m + pillH / 2);
      c.add([fp, label]);
      const fresh = this.newNotes();
      if (fresh) {
        const b = this.add.graphics();
        b.fillStyle(C.roof, 1);
        b.fillCircle(fx + fw - u(4), m + u(4), u(11));
        c.add([b, text(this, fx + fw - u(4), m + u(4), String(Math.min(fresh, 9)), 12, hex(C.cream), 700)]);
      }
      const hit = this.add.zone(fx + fw / 2, m + pillH / 2, fw, pillH + u(8)).setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => {
        unlockAudio();
        sfx.tap();
        this.open('family');
      });
      c.add(hit);
    }

    // Menu button, top right: opens a drop-down with Cats, Projects, Storehouse, Farmer and Settings
    const farm = store.map !== 'woods';
    const catsCall = farm && (store.anyCatSad() || this.anyGift());
    const projReady = farm && canGiveAny(s);
    const mw = u(108);
    const mx = W - m - mw;
    const mb = this.add.graphics();
    mb.fillStyle(0x000000, 0.18);
    mb.fillRoundedRect(mx, m + u(3), mw, pillH, pillH / 2);
    mb.fillStyle(C.cream, 0.97);
    mb.fillRoundedRect(mx, m, mw, pillH, pillH / 2);
    if (this.menuOpen) {
      mb.lineStyle(u(3), C.gold, 1);
      mb.strokeRoundedRect(mx, m, mw, pillH, pillH / 2);
    }
    // Three short lines: the menu picture
    mb.fillStyle(C.ink, 1);
    for (let i = 0; i < 3; i++) mb.fillRoundedRect(mx + u(16), m + pillH / 2 - u(9) + i * u(7.5), u(22), u(3.5), u(1.75));
    const ml = text(this, mx + u(46), m + pillH / 2, 'Menu', 16, hex(C.ink), 700).setOrigin(0, 0.5);
    c.add([mb, ml]);
    if (catsCall || projReady || updates.latest) {
      const b = this.add.graphics();
      b.fillStyle(C.roof, 1);
      b.fillCircle(mx + mw - u(4), m + u(4), u(11));
      c.add([b, text(this, mx + mw - u(4), m + u(4), '!', 12, hex(C.cream), 700)]);
    }
    const mhit = this.add.zone(mx + mw / 2, m + pillH / 2, mw + u(8), pillH + u(12)).setInteractive({ useHandCursor: true });
    mhit.on('pointerup', () => {
      unlockAudio();
      sfx.tap();
      if (this.picker) {
        this.picker.destroy();
        this.picker = null;
      }
      this.menuOpen = !this.menuOpen;
      this.buildHud();
    });
    c.add(mhit);
    this.buildMenu(W - m, m + pillH + u(10), catsCall, projReady);

    // Hint, under the top row
    const hint = store.map === 'woods' ? woodsHint(store.tool) : store.map === 'palace' ? palaceHint(s) : hintFor(s);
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
    // Farm tools stay on the farm; in the woods these buttons are not shown
    if (store.map === 'farm') {
      const seedX = m + r + u(4);
      // Tap to hold the seed bag; tap again (while holding it) to choose a different seed
      const seedsOn = store.tool === 'seeds';
      c.add(this.roundButton(seedX, by, r, `${CROP_DEFS[s.seed].name} seeds`, (g) => {
        const icon = itemIcon(this, s.seed, seedX, by, r * 1.35);
        void g;
        return [icon];
      }, () => {
        if (seedsOn) this.open('seeds');
        else {
          store.setTool('seeds');
          this.say('Holding the seed bag: walk over empty soil to plant');
        }
      }, undefined, seedsOn));

      // The can sits beside the seed button, or above it when the screen is narrow
      const canW = u(56) + u(13) * 4;
      const roomy = seedX + r * 2 + u(18) + canW + u(80) < W - m - r * 2 - u(40);
      const canX = roomy ? seedX + r * 2 + u(18) : m + u(8);
      const canY = roomy ? by : by - r - u(64);
      const canOn = store.tool === 'can';
      const can = this.add.graphics();
      can.fillStyle(0x000000, 0.18);
      can.fillRoundedRect(canX - u(8), canY - u(23), canW, u(52), u(16));
      can.fillStyle(C.cream, 0.97);
      can.fillRoundedRect(canX - u(8), canY - u(26), canW, u(52), u(16));
      if (canOn) {
        can.lineStyle(u(4), C.gold, 1);
        can.strokeRoundedRect(canX - u(8), canY - u(26), canW, u(52), u(16));
      }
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
      const canCap = text(this, canX - u(8) + canW / 2, canY + u(36), canOn ? 'Holding' : 'Watering can', 12, hex(C.cream), 700);
      canCap.setStroke(hex(0x3a2a1a), u(4));
      c.add(canCap);
      const canHit = this.add.zone(canX - u(8) + canW / 2, canY, canW + u(8), u(60)).setInteractive({ useHandCursor: true });
      canHit.on('pointerup', () => {
        unlockAudio();
        sfx.tap();
        if (canOn) {
          store.setTool(null);
          this.say('Watering can put away');
          return;
        }
        store.setTool('can');
        this.say(s.water > 0 ? 'Holding the can: walk over thirsty crops to water them' : 'The can is empty: walk to the well to fill it');
      });
      c.add(canHit);

      // The scythe: beside the can, or above it on a narrow screen
      const scW = u(64);
      const scX = roomy ? canX - u(8) + canW + u(12) : m;
      const scY = roomy ? canY : canY - u(84);
      const scOn = store.tool === 'scythe';
      const sc = this.add.graphics();
      sc.fillStyle(0x000000, 0.18);
      sc.fillRoundedRect(scX, scY - u(23), scW, u(52), u(16));
      sc.fillStyle(C.cream, 0.97);
      sc.fillRoundedRect(scX, scY - u(26), scW, u(52), u(16));
      if (scOn) {
        sc.lineStyle(u(4), C.gold, 1);
        sc.strokeRoundedRect(scX, scY - u(26), scW, u(52), u(16));
      }
      drawScythe(sc, scX + scW / 2, scY, u(42));
      c.add(sc);
      const scCap = text(this, scX + scW / 2, scY + u(36), scOn ? 'Holding' : 'Scythe', 12, hex(C.cream), 700);
      scCap.setStroke(hex(0x3a2a1a), u(4));
      c.add(scCap);
      const scHit = this.add.zone(scX + scW / 2, scY, scW + u(8), u(60)).setInteractive({ useHandCursor: true });
      scHit.on('pointerup', () => {
        unlockAudio();
        sfx.tap();
        if (scOn) {
          store.setTool(null);
          this.say('Scythe put away');
          return;
        }
        store.setTool('scythe');
        this.say('Holding the scythe: walk over sparkling crops to harvest them');
      });
      c.add(scHit);
    }

    // In the woods: big Sword and Bow buttons instead of the farm tools
    if (store.map === 'woods') {
      const x1 = m + r + u(4);
      const x2 = x1 + r * 2 + u(16);
      for (const [x, kind] of [[x1, 'sword'], [x2, 'bow']] as const) {
        const on = store.tool === kind;
        c.add(this.roundButton(x, by, r, on ? 'Holding' : WEAPONS[kind].name, (g) => {
          if (kind === 'sword') drawSword(g, x, by, r * 1.3);
          else drawBow(g, x, by, r * 1.3);
          return [];
        }, () => {
          if (on) return;
          store.setTool(kind);
          this.say(kind === 'sword' ? 'Sword: strong, but you must be close' : 'Bow: weak and slow, but it reaches far');
        }, undefined, on));
      }
    }

    const storeX = W - m - r - u(4);

    // Emoji button in the bottom right corner: show a feeling over your farmer's head
    const emoY = by;
    c.add(this.roundButton(storeX, emoY, r * 0.82, 'Say hi', () => {
      const t = this.add.text(storeX, emoY, '😀', { fontFamily: FONT, fontSize: `${Math.round(r * 0.95)}px`, resolution: 2 }).setOrigin(0.5);
      return [t];
    }, () => this.togglePicker(storeX, emoY - r * 0.82 - u(10)), undefined, !!this.picker));
  }

  /** The drop-down under the Menu button. Big rows with a picture each; a tap outside closes it. */
  private buildMenu(right: number, top: number, catsCall: boolean, projReady: boolean) {
    this.menu?.destroy();
    this.menu = null;
    if (!this.menuOpen) return;
    const W = this.scale.width;
    const H = this.scale.height;
    const c = this.add.container(0, 0).setDepth(50);
    this.menu = c;
    // A tap anywhere else closes the menu (and does not walk the farmer there)
    const back = this.add.zone(W / 2, H / 2, W, H).setInteractive();
    back.on('pointerup', () => this.closeMenu());
    c.add(back);

    type Row = { label: string; badge?: string; icon: (g: Phaser.GameObjects.Graphics, x: number, y: number, r: number) => Phaser.GameObjects.GameObject[]; go: () => void };
    const s = store.s;
    const rows: Row[] = [];
    // The woods keep the screen clear for fighting: farm jobs stay on the farm
    if (store.map !== 'woods') {
      const total = ITEM_IDS.reduce((t, id) => t + s.store[id], 0);
      rows.push(
        {
          label: 'Cats',
          badge: catsCall ? '!' : undefined,
          icon: (_g, x, y, r) => {
            const g = this.add.graphics();
            drawCat(g, catDef('mielie')!.coat, 'sit', 3);
            const sc = (r * 1.9) / 40;
            g.setScale(sc).setPosition(x - 2 * sc, y + r * 0.95);
            return [g];
          },
          go: () => this.open('cats'),
        },
        {
          label: 'Lord Snorbaard',
          badge: projReady ? '!' : undefined,
          icon: (_g, x, y, r) => {
            const g = this.add.graphics();
            drawCatLord(g);
            const sc = (r * 2.3) / 96;
            g.setScale(sc).setPosition(x - 48 * sc, y - 46 * sc);
            return [g];
          },
          go: () => this.openProjects(),
        },
        { label: 'Storehouse', badge: total ? String(total) : undefined, icon: (g, x, y, r) => (drawCrate(g, x, y + u(1), r * 1.3), []), go: () => this.open('store') },
      );
    }
    rows.push(
      {
        label: 'Farmer',
        icon: (_g, x, y, r) => {
          const look = loadLook();
          const sp = new CritterSprite(this, x, y + r * 0.8, CRITTERS[look.critter] ?? CRITTERS[0], SCARVES[look.scarf] ?? SCARVES[0], r * 1.9);
          return [sp.g];
        },
        go: () => {
          this.scene.stop('Farm');
          this.scene.start('Title');
        },
      },
      { label: 'Settings', badge: updates.latest ? '!' : undefined, icon: (g, x, y, r) => (drawGear(g, x, y, r), []), go: () => this.open('settings') },
    );

    const rowH = u(58);
    const pad = u(8);
    const w = Math.min(u(230), W - u(24));
    const h = rows.length * rowH + pad * 2;
    const x0 = right - w;
    const y0 = top;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.2);
    g.fillRoundedRect(x0, y0 + u(4), w, h, u(18));
    g.fillStyle(C.cream, 1);
    g.fillRoundedRect(x0, y0, w, h, u(18));
    const card = this.add.zone(x0 + w / 2, y0 + h / 2, w, h).setInteractive();
    c.add([g, card]);
    rows.forEach((row, i) => {
      const y = y0 + pad + i * rowH + rowH / 2;
      if (i > 0) {
        g.fillStyle(0xe6dcc6, 1);
        g.fillRect(x0 + u(14), y - rowH / 2, w - u(28), u(1.5));
      }
      const ix = x0 + u(34);
      const ir = u(17);
      const ig = this.add.graphics();
      c.add(ig);
      c.add(row.icon(ig, ix, y, ir));
      c.add(text(this, x0 + u(66), y, row.label, 18, hex(C.ink), 700).setOrigin(0, 0.5));
      if (row.badge) {
        const b = this.add.graphics();
        b.fillStyle(C.roof, 1);
        b.fillCircle(x0 + w - u(26), y, u(12));
        c.add([b, text(this, x0 + w - u(26), y, row.badge, 12, hex(C.cream), 700)]);
      }
      const hit = this.add.zone(x0 + w / 2, y, w, rowH).setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => {
        unlockAudio();
        sfx.tap();
        this.closeMenu();
        row.go();
      });
      c.add(hit);
    });
  }

  private closeMenu() {
    if (!this.menuOpen) return;
    this.menuOpen = false;
    this.buildHud();
  }

  /** A small pop-up of emojis above the emoji button. Tap one to show it to the family. */
  private togglePicker(rx: number, bottom: number) {
    if (this.picker) {
      this.closePicker();
      return;
    }
    const cols = 4;
    const cell = u(54);
    const pad = u(10);
    const w = cols * cell + pad * 2;
    const rows = Math.ceil(EMOTES.length / cols);
    const h = rows * cell + pad * 2;
    const x0 = Math.min(this.scale.width - u(8) - w, rx + u(30) - w);
    const y0 = bottom - h;
    const c = this.add.container(0, 0).setDepth(40);
    this.picker = c;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.18);
    g.fillRoundedRect(x0, y0 + u(4), w, h, u(18));
    g.fillStyle(C.cream, 1);
    g.fillRoundedRect(x0, y0, w, h, u(18));
    // Swallow taps on the card so the farmer does not walk there
    const back = this.add.zone(x0 + w / 2, y0 + h / 2, w, h).setInteractive();
    c.add([g, back]);
    EMOTES.forEach((e, i) => {
      const cx = x0 + pad + (i % cols) * cell + cell / 2;
      const cy = y0 + pad + Math.floor(i / cols) * cell + cell / 2;
      const t = this.add.text(cx, cy, e, { fontFamily: FONT, fontSize: `${Math.round(cell * 0.6)}px`, resolution: 2 }).setOrigin(0.5);
      const hit = this.add.zone(cx, cy, cell, cell).setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => {
        unlockAudio();
        store.emote(e);
        this.closePicker();
      });
      c.add([t, hit]);
    });
    this.buildHud();
  }

  private closePicker() {
    if (!this.picker) return;
    this.picker.destroy();
    this.picker = null;
    this.buildHud();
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
    selected = false,
  ) {
    const c = this.add.container(0, 0);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.18);
    g.fillCircle(x, y + u(3), r);
    g.fillStyle(C.cream, 0.97);
    g.fillCircle(x, y, r);
    if (selected) {
      g.lineStyle(u(4), C.gold, 1);
      g.strokeCircle(x, y, r);
    }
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

  openCats() {
    this.open('cats');
  }

  private focusCat: CatId = 'mielie';

  /** The card of one cat: pet it, or give it a treat. */
  openCat(id: CatId) {
    this.focusCat = id;
    this.open('cat');
  }

  private anyGift() {
    const now = store.now();
    return store.cats().some((id) => giftReady(store.s, id, now));
  }

  openSeeds() {
    this.open('seeds');
  }

  /** Lord Snorbaard's builds. */
  openProjects() {
    this.open('projects');
  }

  private close() {
    this.panel?.destroy();
    this.panel = undefined;
    this.panelKind = null;
  }

  private open(kind: PanelKind) {
    if (this.picker) this.closePicker();
    this.closeMenu();
    this.panel?.destroy();
    this.panelKind = kind;
    const W = this.scale.width;
    const H = this.scale.height;
    const c = this.add.container(0, 0).setDepth(100);
    this.panel = c;

    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x1d2b1f, 0.55).setInteractive();
    dim.on('pointerup', () => this.close());
    const pw = Math.min(W - u(24), u(kind === 'store' ? 800 : 560));
    const ph = Math.min(H - u(24), u(kind === 'store' ? 560 : kind === 'family' || kind === 'projects' || kind === 'cat' ? 560 : kind === 'cats' ? 520 : kind === 'settings' ? 530 : 440));
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;
    const card = this.add.graphics();
    card.fillStyle(0x000000, 0.2);
    card.fillRoundedRect(px, py + u(5), pw, ph, u(22));
    card.fillStyle(C.cream, 1);
    card.fillRoundedRect(px, py, pw, ph, u(22));
    // Swallow taps on the card so they do not close the panel
    const cardHit = this.add.zone(px + pw / 2, py + ph / 2, pw, ph).setInteractive();
    const title = text(this, px + u(22), py + u(30), kind === 'cat' ? catDef(this.focusCat)!.name : titleFor(kind), 22, hex(C.ink), 700).setOrigin(0, 0.5);
    const close = button(this, px + pw - u(34), py + u(30), '✕', () => this.close(), { w: 48, size: 18, fill: 0xeadfc8, color: hex(C.ink) });
    c.add([dim, card, cardHit, title, close]);

    const area = { x: px + u(16), y: py + u(60), w: pw - u(32), h: ph - u(72) };
    if (kind === 'cats') this.fillCats(c, area);
    if (kind === 'cat') this.fillCat(c, area);
    if (kind === 'store') this.fillStore(c, area);
    if (kind === 'seeds') this.fillSeeds(c, area);
    if (kind === 'family') this.fillFamily(c, area);
    if (kind === 'projects') this.fillProjects(c, area);
    if (kind === 'settings') this.fillSettings(c, area);
    if (kind === 'updates') {
      // A way back to Settings, left of the title
      const back = button(this, px + u(38), py + u(30), '←', () => this.open('settings'), { w: 48, size: 18, fill: 0xeadfc8, color: hex(C.ink) });
      title.setX(px + u(74));
      c.add(back);
      this.fillUpdates(c, area);
    }
  }

  /** Settings for this device: music, sounds, how the farmer walks, and how hard the games are. */
  private fillSettings(c: Phaser.GameObjects.Container, a: { x: number; y: number; w: number; h: number }) {
    const rows: { label: string; value: string; pick: () => void }[] = [
      {
        label: 'Music',
        value: settings.music ? 'On' : 'Off',
        pick: () => {
          settings.music = !settings.music;
          saveSettings(settings);
        },
      },
      {
        label: 'Sounds',
        value: settings.sound ? 'On' : 'Off',
        pick: () => {
          settings.sound = !settings.sound;
          saveSettings(settings);
        },
      },
      {
        label: 'Walk',
        value: settings.walk === 'stick' ? 'Joystick' : 'Tap a spot',
        pick: () => {
          settings.walk = settings.walk === 'stick' ? 'tap' : 'stick';
          saveSettings(settings);
        },
      },
      {
        label: 'Games',
        value: DIFF_NAME[settings.difficulty],
        pick: () => {
          settings.difficulty = DIFF_ORDER[(DIFF_ORDER.indexOf(settings.difficulty) + 1) % DIFF_ORDER.length];
          saveSettings(settings);
        },
      },
    ];
    rows.push({ label: 'Updates', value: 'Open', pick: () => this.open('updates') });
    rows.push({
      label: 'Progress',
      value: 'Reset',
      pick: () => {
        this.close();
        askReset(store.code, () => {
          store.resetFarm();
          // Draw the fresh farm from the start: the farmer goes back to the middle
          (this.scene.get('Farm') as FarmScene).scene.restart();
          this.time.delayedCall(400, () => this.say('A fresh start! The cats are waiting for you.'));
        });
      },
    });
    // A phone on its side is too low for one column: use two, so every button keeps its full size
    const cols = (a.h - u(28)) / rows.length < u(56) ? 2 : 1;
    const colW = (a.w - u(10) * (cols - 1)) / cols;
    const rowH = Math.min(u(84), (a.h - u(28)) / Math.ceil(rows.length / cols));
    const bw = Math.min(170, (colW / DPR) * 0.5);
    rows.forEach((row, i) => {
      const x = a.x + (i % cols) * (colW + u(10));
      const y = a.y + Math.floor(i / cols) * rowH;
      const bg = this.add.graphics();
      bg.fillStyle(0xf4ecd8, 1);
      bg.fillRoundedRect(x, y + u(3), colW, rowH - u(6), u(16));
      c.add(bg);
      c.add(text(this, x + u(18), y + rowH / 2, row.label, 18, hex(C.ink), 700).setOrigin(0, 0.5));
      c.add(
        button(this, x + colW - u(12) - u(bw / 2), y + rowH / 2, row.value, () => {
          sfx.tap();
          row.pick();
          if (row.label !== 'Progress' && row.label !== 'Updates') this.open('settings');
        }, { w: bw, size: 16, fill: row.label === 'Progress' ? 0xf1cfc4 : 0xeadfc8, color: row.label === 'Progress' ? '#9a3a24' : hex(C.ink) }),
      );
    });
    if (updates.latest) {
      // The same badge as on Menu, on the corner of the Updates button
      const i = rows.findIndex((r) => r.label === 'Updates');
      const bx = a.x + (i % cols) * (colW + u(10)) + colW - u(18);
      const by = a.y + Math.floor(i / cols) * rowH + rowH / 2 - u(18);
      const b = this.add.graphics();
      b.fillStyle(C.roof, 1);
      b.fillCircle(bx, by, u(11));
      c.add([b, text(this, bx, by, '!', 12, hex(C.cream), 700)]);
    }
    c.add(text(this, a.x + a.w / 2, a.y + a.h - u(10), 'Tap a button to change it', 13, hex(0x6b5a45), 600));
  }

  /** Updates: this version, what is waiting, and a button to check. The game never updates by itself. */
  private fillUpdates(c: Phaser.GameObjects.Container, a: { x: number; y: number; w: number; h: number }) {
    const { status, latest, lastChecked } = updates;
    const low = a.h < u(330);
    const box = (y: number, h: number) => {
      const g = this.add.graphics();
      g.fillStyle(0xf4ecd8, 1);
      g.fillRoundedRect(a.x, y, a.w, h, u(16));
      c.add(g);
    };
    const rowH = u(low ? 40 : 54);
    box(a.y, rowH);
    c.add(text(this, a.x + u(18), a.y + rowH / 2, 'Your version', 18, hex(C.ink), 700).setOrigin(0, 0.5));
    c.add(text(this, a.x + a.w - u(18), a.y + rowH / 2, __VERSION__, 18, hex(C.ink), 700).setOrigin(1, 0.5));

    let head = 'Not checked yet';
    let more = '';
    if (status === 'checking') head = 'Checking…';
    else if (status === 'getting') head = 'Getting the new version…';
    else if (status === 'get-failed') [head, more] = ['Could not get the new version.', 'You can keep playing this one.'];
    else if (status === 'check-failed') [head, more] = ['Could not check. Try again later.', 'You can keep playing.'];
    else if (latest) [head, more] = [`🌱 Version ${latest.version} is ready`, latest.notes];
    else if (status === 'current') head = '✓ You have the newest version';
    const msgY = a.y + rowH + u(8);
    const msgH = u(low ? 74 : 96);
    box(msgY, msgH);
    const wrap = a.w - u(32);
    const t1 = text(this, a.x + u(18), msgY + u(low ? 8 : 14), head, 17, hex(C.ink), 700).setOrigin(0, 0).setAlign('left');
    const t2 = text(this, a.x + u(18), msgY + u(low ? 32 : 42), more, 14, hex(0x6b5a45), 600).setOrigin(0, 0).setAlign('left');
    t2.setWordWrapWidth(wrap, true).setMaxLines(2);
    c.add([t1, t2]);

    const busy = status === 'checking' || status === 'getting';
    const quiet = { size: 17, fill: 0xeadfc8, color: hex(busy ? 0x9a8c78 : C.ink) };
    const check = () => {
      sfx.tap();
      if (!busy) void checkForUpdates();
    };
    const refresh = () => {
      sfx.tap();
      if (!busy) void applyUpdate();
    };
    const y = msgY + msgH + u(low ? 32 : 38);
    const mid = a.x + a.w / 2;
    const full = Math.min(300, a.w / DPR);
    if (latest && low) {
      const half = a.w / DPR / 2 - 6;
      c.add(button(this, a.x + u(half / 2), y, 'Refresh ↻', refresh, { w: half, size: 17 }));
      c.add(button(this, a.x + a.w - u(half / 2), y, 'Check for updates', check, { ...quiet, w: half }));
    } else if (latest) {
      c.add(button(this, mid, y, 'Refresh ↻', refresh, { w: full, size: 18 }));
      c.add(button(this, mid, y + u(62), 'Check for updates', check, { ...quiet, w: full }));
    } else c.add(button(this, mid, y, 'Check for updates', check, { ...quiet, w: full }));
    const when = lastChecked ? `Last checked: ${ago(lastChecked, Date.now())}` : 'Last checked: not yet';
    c.add(text(this, mid, a.y + a.h - u(8), when, 13, hex(0x6b5a45), 600));
  }

  /** Every cat on the farm: its mood, its favourite treat, and a gift if it left one. Tap a cat for its card. */
  private fillCats(c: Phaser.GameObjects.Container, a: { x: number; y: number; w: number; h: number }) {
    const s = store.s;
    const now = store.now();
    const ids = store.cats();
    const foot = u(30);
    const rowH = Math.min(u(92), (a.h - foot) / Math.max(ids.length, 3));
    ids.forEach((id, i) => {
      const def = catDef(id)!;
      const mood = store.mood(id);
      const y = a.y + i * rowH;
      const bg = this.add.graphics();
      bg.fillStyle(mood <= 1 ? 0xf6e2d6 : mood >= HAPPY ? 0xe9f5d8 : 0xf4ecd8, 1);
      bg.fillRoundedRect(a.x, y + u(4), a.w, rowH - u(8), u(16));
      c.add(bg);
      const pic = this.add.graphics();
      drawCat(pic, def.coat, mood === 0 ? 'sit' : 'sit', mood);
      const sc = (rowH * 0.8) / 40;
      pic.setScale(sc).setPosition(a.x + u(12) + 13 * sc, y + rowH / 2 + 15 * sc);
      c.add(pic);
      const tx = a.x + u(24) + 30 * sc;
      c.add(text(this, tx, y + rowH * 0.34, def.name, 17, hex(C.ink), 700).setOrigin(0, 0.5));
      const face = this.add.graphics();
      drawMoodFace(face, tx + u(11), y + rowH * 0.68, u(22), mood);
      c.add(face);
      c.add(text(this, tx + u(28), y + rowH * 0.68, MOODS[mood], 14, mood <= 1 ? '#a04a2a' : '#2e7d32', 700).setOrigin(0, 0.5));
      // Favourite treat, and a gift waiting
      const rx = a.x + a.w - u(14);
      c.add(itemIcon(this, def.fav, rx - u(20), y + rowH / 2, Math.min(u(38), rowH * 0.5)));
      c.add(text(this, rx - u(20), y + rowH / 2 + Math.min(u(24), rowH * 0.32), 'Loves', 11, hex(0x8a7a62), 700));
      if (giftReady(s, id, now)) {
        const gg = this.add.graphics();
        drawGift(gg);
        gg.setScale(u(1.6)).setPosition(rx - u(66), y + rowH / 2 + u(14));
        c.add(gg);
      }
      const hit = this.add.zone(a.x + a.w / 2, y + rowH / 2, a.w, rowH - u(8)).setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => {
        sfx.tap();
        this.openCat(id);
      });
      c.add(hit);
    });
    c.add(text(this, a.x + a.w / 2, a.y + a.h - foot / 2, `${s.purrs} purrs · Tap a cat to pet it or give a treat`, 13, hex(0x6b5a45), 600));
  }

  /** One cat's card: how it feels, what it loves, a Pet button and the treats to give. */
  private fillCat(c: Phaser.GameObjects.Container, a: { x: number; y: number; w: number; h: number }) {
    const s = store.s;
    const id = this.focusCat;
    const def = catDef(id)!;
    const now = store.now();
    const mood = store.mood(id);
    const narrow = a.w / DPR < 420;

    // Picture and mood
    const picH = Math.min(u(130), a.h * 0.3);
    const pic = this.add.graphics();
    drawCat(pic, def.coat, 'sit', mood);
    const sc = picH / 40;
    pic.setScale(sc).setPosition(a.x + u(8) + 14 * sc, a.y + picH - u(2));
    c.add(pic);
    const tx = a.x + u(20) + 30 * sc;
    const about = text(this, tx, a.y + u(14), def.about, 14, hex(0x6b5a45), 600).setOrigin(0, 0);
    about.setWordWrapWidth(a.x + a.w - tx - u(4), true).setAlign('left');
    c.add(about);
    const my = a.y + about.height + u(36);
    const face = this.add.graphics();
    drawMoodFace(face, tx + u(16), my, u(32), mood);
    c.add(face);
    c.add(text(this, tx + u(40), my - u(8), MOODS[mood], 20, mood <= 1 ? '#a04a2a' : '#2e7d32', 700).setOrigin(0, 0.5));
    // Five pips: how happy, out of five
    const pips = this.add.graphics();
    for (let i = 0; i < 5; i++) {
      pips.fillStyle(i <= mood ? 0xf7a64a : 0xe2d6bd, 1);
      pips.fillRoundedRect(tx + u(40) + i * u(17), my + u(8), u(14), u(8), u(4));
    }
    c.add(pips);
    const drop = msToDrop(s, id, now);
    const left = drop == null ? 'Needs cheering up' : `Gets sadder in ${mins(drop)}`;
    c.add(text(this, tx, my + u(32), left, 12, hex(0x8a7a62), 600).setOrigin(0, 0.5));

    // Pet button
    const py = a.y + picH + u(30);
    const wait = petWait(s, id, store.playerKey(), now);
    const petLabel = wait > 0 ? `Petted · again in ${mins(wait)}` : `Pet ${def.name}`;
    c.add(
      button(this, a.x + a.w / 2, py, petLabel, () => {
        unlockAudio();
        if (wait > 0) {
          sfx.nope();
          this.say(`${def.name} was petted a moment ago. Try a treat!`);
          return;
        }
        const r = store.pet(id);
        if (!r) return;
        if (r.mood >= HAPPY) sfx.purr();
        else sfx.meow();
        this.cheer(id);
        this.open('cat');
        this.say(r.purrs ? `${def.name} purrs! +${r.purrs} purr` : r.mood > mood ? `${def.name} feels ${MOODS[r.mood]} now` : `${def.name} enjoyed that. A treat would cheer it up more!`);
      }, { w: Math.min(300, a.w / DPR - 20), size: 18, fill: wait > 0 ? 0xcfc4ad : 0x3f9a4a, color: wait > 0 ? hex(0x6b5a45) : hex(C.cream) }),
    );

    // Treats
    const ty0 = py + u(42);
    c.add(text(this, a.x + u(4), ty0, 'Give a treat', 15, hex(0x6b5a45), 700).setOrigin(0, 0.5));
    const cols = narrow ? 3 : 6;
    const rows = Math.ceil(TREATS.length / cols);
    const tw = a.w / cols;
    const th = Math.min(u(104), (a.y + a.h - ty0 - u(40)) / rows);
    TREATS.forEach((t, i) => {
      const x = a.x + (i % cols) * tw;
      const y = ty0 + u(16) + Math.floor(i / cols) * th;
      const have = s.store[t] ?? 0;
      const fav = def.fav === t;
      const tile = this.add.graphics();
      tile.fillStyle(have > 0 ? 0xffffff : 0xebe2cd, 1);
      tile.fillRoundedRect(x + u(3), y + u(3), tw - u(6), th - u(6), u(12));
      if (fav) {
        tile.lineStyle(u(3), C.gold, 1);
        tile.strokeRoundedRect(x + u(3), y + u(3), tw - u(6), th - u(6), u(12));
      }
      c.add(tile);
      c.add(itemIcon(this, t, x + tw / 2, y + th * 0.36, Math.min(u(44), th * 0.46)));
      c.add(text(this, x + tw / 2, y + th * 0.7, have > 0 ? `${have}` : '0', 15, have > 0 ? hex(C.ink) : '#9a8a72', 700));
      if (fav) c.add(text(this, x + tw / 2, y + th * 0.88, 'Favourite', 11, '#b07a12', 700));
      else c.add(text(this, x + tw / 2, y + th * 0.88, `+${treatLift(id, t)}`, 11, '#8a7a62', 700));
      const hit = this.add.zone(x + tw / 2, y + th / 2, tw - u(6), th - u(6)).setInteractive({ useHandCursor: have > 0 });
      hit.on('pointerup', () => {
        unlockAudio();
        if (have <= 0) {
          sfx.nope();
          const r = RECIPES.find((x) => x.treat === t)!;
          this.say(`No ${itemName(t, 2)} yet. Bake ${r.name.toLowerCase()} in the kitchen!`);
          return;
        }
        const r = store.feedCat(id, t);
        if (!r) return;
        sfx.meow();
        if (r.fav) sfx.purr();
        this.cheer(id);
        this.open('cat');
        this.say(r.fav ? `${def.name} loves it! ${MOODS[r.mood]} · +${r.purrs} purrs` : `${def.name} feels ${MOODS[r.mood]} · +${r.purrs} purr`);
      });
      c.add(hit);
    });
    c.add(text(this, a.x + a.w / 2, a.y + a.h - u(14), 'Bake treats in the farmhouse kitchen', 12, hex(0x8a7a62), 600));
  }

  /** Tell the farm the cat was cheered up, so it looks up and sends little hearts. */
  private cheer(id: CatId) {
    const farm = this.scene.get('Farm') as FarmScene;
    farm.cheerCat?.(id);
  }

  private fillStore(c: Phaser.GameObjects.Container, a: { x: number; y: number; w: number; h: number }) {
    const s = store.s;
    // As many columns as fit, so all the items show at once, also on a phone held sideways
    const cols = Math.max(2, Math.min(5, Math.floor(a.w / u(150))));
    const cw = a.w / cols;
    const ch = Math.min(u(80), (a.h - u(56)) / Math.ceil(ITEM_IDS.length / cols));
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
    c.add(text(this, a.x + a.w / 2, fy, `${s.purrs} purrs · ${s.fishCaught} fish caught`, 13, hex(0x6b5a45), 600));
  }

  private fillSeeds(c: Phaser.GameObjects.Container, a: { x: number; y: number; w: number; h: number }) {
    const s = store.s;
    const cols = a.w / DPR < 420 ? 2 : SEED_ORDER.length;
    const rows = Math.ceil(SEED_ORDER.length / cols);
    const cw = a.w / cols;
    const ch = Math.min(u(160), (a.h - u(90)) / rows);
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
    c.add(text(this, a.x + a.w / 2, a.y + a.h - u(70), 'Seeds are free. Walk over empty soil to plant.', 13, hex(0x6b5a45), 600));
    if (store.tool === 'seeds') {
      c.add(
        button(this, a.x + a.w / 2, a.y + a.h - u(28), 'Put the seed bag away', () => {
          store.setTool(null);
          this.close();
          this.say('Hands empty');
        }, { w: 240, size: 15, fill: 0xeadfc8, color: hex(C.ink) }),
      );
    }
  }

  private newNotes() {
    const seen = feedSeen();
    const me = store.remote?.uid;
    return store.feed.filter((f) => f.at > seen && f.uid !== me).length;
  }

  private fillFamily(c: Phaser.GameObjects.Container, a: { x: number; y: number; w: number; h: number }) {
    const now = store.now();
    const seen = feedSeen();
    markFeedSeen(now);
    this.time.delayedCall(10, () => this.buildHud());

    // Who plays here
    const members = [...store.members].sort((x, y) => Number(y.online) - Number(x.online) || y.lastSeen - x.lastSeen).slice(0, 6);
    const cols = Math.max(1, Math.min(members.length, Math.floor(a.w / u(96))));
    const mw = a.w / Math.max(cols, 1);
    const mh = u(86);
    members.slice(0, cols).forEach((mb, i) => {
      const cx = a.x + mw * i + mw / 2;
      const sprite = new CritterSprite(this, cx, a.y + u(50), CRITTERS[mb.critter] ?? CRITTERS[0], SCARVES[mb.scarf] ?? SCARVES[0], u(52));
      c.add(sprite.g);
      c.add(text(this, cx, a.y + u(60), mb.name, 13, hex(C.ink), 700));
      c.add(text(this, cx, a.y + u(76), mb.online ? (mb.pos ? WHERE[mapOf(mb)] : 'on the farm now') : ago(mb.lastSeen, now), 11, mb.online ? '#2e7d32' : '#7a6a52', 600));
    });

    // Quick notes
    const notesH = u(110);
    const ny = a.y + a.h - notesH;
    c.add(text(this, a.x + u(4), ny + u(6), 'Send a note', 14, hex(0x6b5a45), 700).setOrigin(0, 0.5));
    const perRow = a.w / DPR < 420 ? 2 : 3;
    const bw = (a.w - u(8) * (perRow - 1)) / perRow;
    NOTES.forEach((n, i) => {
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      if (row > 1) return;
      const b = button(this, a.x + col * (bw + u(8)) + bw / 2, ny + u(40) + row * u(52), n, () => {
        store.note(n);
        sfx.wish();
        this.say('Note sent to the family');
      }, { w: bw / DPR, size: 13, fill: 0xeadfc8, color: hex(C.ink) });
      c.add(b);
    });

    // Noticeboard
    const fy = a.y + mh + u(6);
    const fh = ny - fy - u(8);
    const bg = this.add.graphics();
    bg.fillStyle(0xf4ecd8, 1);
    bg.fillRoundedRect(a.x, fy, a.w, fh, u(14));
    c.add(bg);
    const rowH = u(30);
    const rows = Math.max(1, Math.floor((fh - u(12)) / rowH));
    const items: FeedItem[] = store.feed.slice(0, rows);
    if (!items.length) c.add(text(this, a.x + a.w / 2, fy + fh / 2, 'Nothing yet. What will you do first?', 14, hex(0x7a6a52), 600));
    items.forEach((f, i) => {
      const y = fy + u(8) + i * rowH + rowH / 2;
      const fresh = f.at > seen && f.uid !== store.remote?.uid;
      const dot = this.add.graphics();
      dot.fillStyle(SCARVES[f.scarf] ?? C.roof, 1);
      dot.fillCircle(a.x + u(16), y, u(6));
      c.add(dot);
      const line = f.kind === 'note' ? `${f.who}: “${f.text}”` : `${f.who} ${f.text}`;
      const t = text(this, a.x + u(30), y, line, 14, hex(C.ink), fresh ? 700 : 500).setOrigin(0, 0.5);
      const when = text(this, a.x + a.w - u(10), y, ago(f.at, now), 12, hex(0x8a7a62), 600).setOrigin(1, 0.5);
      const maxW = a.w - u(44) - when.width - u(10);
      if (t.width > maxW) {
        let s = line;
        while (s.length > 4 && t.width > maxW) {
          s = s.slice(0, -2);
          t.setText(s + '…');
        }
      }
      c.add([t, when]);
    });
  }

  /**
   * Lord Snorbaard's builds, done one after another. Finished builds are short rows with a tick,
   * the one he wants now is a full card with a tile per item to give, and later ones wait their turn.
   */
  private fillProjects(c: Phaser.GameObjects.Container, a: { x: number; y: number; w: number; h: number }) {
    const s = store.s;
    const cur = currentBuild(s);
    const small = u(30);
    const gap = u(6);
    const curIdx = cur ? PROJECTS.findIndex((p) => p.id === cur) : PROJECTS.length;
    const others = PROJECTS.length - (cur ? 1 : 0);
    // On a short screen (a phone on its side) the other builds fold into one line under the card
    const roomy = !cur || a.h - others * (small + gap) - gap >= u(210);
    if (!roomy) {
      const built = PROJECTS.filter((p) => s.projects[p.id]?.done).length;
      const next = PROJECTS[curIdx + 1];
      this.buildCard(c, PROJECTS[curIdx], { x: a.x, y: a.y, w: a.w, h: a.h - small - gap });
      c.add(text(this, a.x + a.w / 2, a.y + a.h - small / 2, `Built ${built} of ${PROJECTS.length}${next ? ` · Next: ${next.name}` : ''}`, 13, hex(0x6b5a45), 700));
      return;
    }
    const cardH = cur ? a.h - others * (small + gap) - gap : 0;
    let y = a.y;
    PROJECTS.forEach((def, i) => {
      if (def.id !== cur) {
        const done = i < curIdx || !!s.projects[def.id]?.done;
        const bg = this.add.graphics();
        bg.fillStyle(done ? 0xe9f5d8 : 0xefe6d2, 1);
        bg.fillRoundedRect(a.x, y, a.w, small, u(10));
        c.add(bg);
        c.add(text(this, a.x + u(12), y + small / 2, `${done ? '✓ ' : ''}${def.name}`, 14, done ? '#2e7d32' : '#9a8a72', 700).setOrigin(0, 0.5));
        const note = text(this, a.x + a.w - u(10), y + small / 2, done ? 'Built' : 'Later', 12, done ? '#2e7d32' : '#9a8a72', 600).setOrigin(1, 0.5);
        c.add(note);
        y += small + gap;
        return;
      }
      this.buildCard(c, def, { x: a.x, y, w: a.w, h: cardH });
      y += cardH + gap;
    });
    if (!cur) {
      c.add(text(this, a.x + a.w / 2, y + u(30), 'Everything is built! Lord Snorbaard is very pleased.', 15, '#2e7d32', 700).setWordWrapWidth(a.w, true));
    }
  }

  /** The card of the build Lord Snorbaard wants now. */
  private buildCard(c: Phaser.GameObjects.Container, def: (typeof PROJECTS)[number], r: { x: number; y: number; w: number; h: number }) {
    const s = store.s;
    const st = s.projects[def.id];
    const bg = this.add.graphics();
    bg.fillStyle(0xfff3c4, 1);
    bg.fillRoundedRect(r.x, r.y, r.w, r.h, u(16));
    bg.lineStyle(u(2.5), C.gold, 1);
    bg.strokeRoundedRect(r.x, r.y, r.w, r.h, u(16));
    c.add(bg);
    c.add(text(this, r.x + u(14), r.y + u(20), def.name, 17, hex(C.ink), 700).setOrigin(0, 0.5));
    // Purrs needed (kept, not spent)
    const hg = this.add.graphics();
    drawPaw(hg, r.x + r.w - u(70), r.y + u(20), u(18));
    c.add(hg);
    const purrsOk = s.purrs >= def.purrs;
    c.add(text(this, r.x + r.w - u(58), r.y + u(20), `${Math.min(s.purrs, def.purrs)}/${def.purrs}`, 14, purrsOk ? '#2e7d32' : '#8a5a3a', 700).setOrigin(0, 0.5));
    const story = text(this, r.x + u(14), r.y + u(36), `“${def.story}”`, 13, hex(0x6b5a45), 600).setOrigin(0, 0);
    story.setWordWrapWidth(r.w - u(28), true).setAlign('left');
    c.add(story);
    const reward = text(this, r.x + u(14), r.y + u(42) + story.height, `Reward: ${def.reward}`, 12, '#2e7d32', 700).setOrigin(0, 0);
    reward.setWordWrapWidth(r.w - u(28), true).setAlign('left');
    c.add(reward);

    // Progress bar
    const need = Object.entries(def.need) as [ItemId, number][];
    const total = need.reduce((t, [, n]) => t + n, 0);
    const got = need.reduce((t, [id, n]) => t + Math.min(n, st?.got[id] ?? 0), 0);
    const barY = reward.y + reward.height + u(10);
    const bar = this.add.graphics();
    bar.fillStyle(0xe2d6bd, 1);
    bar.fillRoundedRect(r.x + u(14), barY, r.w - u(28), u(12), u(6));
    bar.fillStyle(C.gold, 1);
    const pw = (r.w - u(28)) * (got / total);
    if (pw > 0) bar.fillRoundedRect(r.x + u(14), barY, Math.max(pw, u(12)), u(12), u(6));
    c.add(bar);

    // One tile per item: tap it to give what the storehouse has
    const foot = purrsOk ? u(6) : u(24);
    const cols = Math.min(need.length, r.w / DPR < 400 ? 3 : 6);
    const rows = Math.ceil(need.length / cols);
    const tw = (r.w - u(20)) / cols;
    const top = barY + u(20);
    const th = Math.min(u(92), (r.y + r.h - top - foot) / rows - u(4));
    need.forEach(([id, n], k) => {
      const tx = r.x + u(10) + (k % cols) * tw;
      const ty = top + Math.floor(k / cols) * (th + u(4));
      const left = stillNeeds(s, def.id, id);
      const can = left > 0 && s.store[id] > 0;
      const tile = this.add.graphics();
      tile.fillStyle(left === 0 ? 0xd6ecc4 : can ? 0xffffff : 0xebe2cd, 1);
      tile.fillRoundedRect(tx + u(3), ty, tw - u(6), th, u(12));
      if (can) {
        tile.lineStyle(u(2.5), 0x3f9a4a, 1);
        tile.strokeRoundedRect(tx + u(3), ty, tw - u(6), th, u(12));
      }
      c.add(tile);
      c.add(itemIcon(this, id, tx + tw / 2, ty + th * 0.34, Math.min(u(38), th * 0.45)));
      c.add(text(this, tx + tw / 2, ty + th * 0.7, `${n - left}/${n}`, 13, left === 0 ? '#2e7d32' : hex(C.ink), 700));
      if (can) c.add(text(this, tx + tw / 2, ty + th * 0.88, 'Give', 11, '#2e7d32', 700));
      else if (left > 0) c.add(text(this, tx + tw / 2, ty + th * 0.88, `have ${s.store[id]}`, 10, '#8a7a62', 600));
      const hit = this.add.zone(tx + tw / 2, ty + th / 2, tw - u(6), th).setInteractive({ useHandCursor: can });
      hit.on('pointerup', () => {
        if (!can) {
          sfx.nope();
          this.say(left === 0 ? 'That part is done!' : whereFrom(id));
          return;
        }
        const given = store.give(def.id, id);
        if (store.s.projects[def.id]?.done) sfx.fanfare();
        else sfx.wish();
        this.open('projects');
        if (store.s.projects[def.id]?.done) this.say(`${def.name}: finished! ${def.reward}.`);
        else if (given) this.say(`Gave ${given} ${itemName(id, given)}`);
      });
      c.add(hit);
    });
    if (!purrsOk) c.add(text(this, r.x + r.w / 2, r.y + r.h - u(14), 'Pet the cats and give them treats to earn purrs', 12, '#8a5a3a', 700));
  }

  /** A short message across the top of the screen. */
  /** A big message in the middle of the screen, for big moments in the woods. */
  banner(msg: string, ms = 2600) {
    const t = text(this, this.scale.width / 2, this.scale.height * 0.36, msg, 30, hex(C.cream), 700).setDepth(210);
    t.setStroke(hex(0x3a2a1a), u(7));
    t.setWordWrapWidth(this.scale.width - u(40), true);
    t.setScale(0.4);
    this.tweens.add({ targets: t, scale: 1, duration: 260, ease: 'Back.Out' });
    this.tweens.add({ targets: t, alpha: 0, delay: ms - 500, duration: 500, onComplete: () => t.destroy() });
  }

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
  if (k === 'family') return store.code ? `Family farm · ${store.code}` : 'Family';
  if (k === 'projects') return "Lord Snorbaard's builds";
  if (k === 'settings') return 'Settings';
  if (k === 'updates') return 'Updates';
  if (k === 'cats') return 'The farm cats';
  return k === 'store' ? 'Family storehouse' : 'Choose seeds';
}

/** The hint line in Die Bos, the woods. */
/** "45 min", "2 h" or "1 h 20 min". */
function mins(ms: number) {
  const m = Math.max(1, Math.ceil(ms / 60000));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

/** Where a family member is, in the family panel. */
const WHERE = { farm: 'on the farm now', woods: 'in Die Bos now', palace: 'at the palace now' } as const;

function palaceHint(s: FarmState) {
  if (s.projects.palace?.done) return "Lord Snorbaard's palace: follow the carpet down to go home";
  return 'Tap the building site to help build the palace';
}

function woodsHint(tool: string | null) {
  if (store.health <= 2 && store.health < store.maxHealth) return 'Low on hearts: rest by the campfire in Die Kamp';
  if (tool === 'sword') return 'Walk close to a monster: you swing by yourself';
  if (tool === 'bow') return 'Keep a little away from monsters: you shoot by yourself';
  return 'Tap Sword or Bow to hold a weapon';
}

/** One friendly line telling the player what they could do next. */
function hintFor(s: FarmState) {
  const plots = Object.values(s.plots);
  const now = store.now();
  const cats = store.cats();
  const sulky = cats.find((id) => store.mood(id) === 0);
  if (sulky) return `${catDef(sulky)!.name} is sulky: tap ${catDef(sulky)!.name} to cheer it up`;
  if (cats.some((id) => giftReady(s, id, now))) return 'A happy cat left a gift: tap the parcel';
  if (plots.some((p) => p.crop && p.stage === 2))
    return store.tool === 'scythe' ? 'Walk over the sparkling crops to harvest them' : 'Crops are ripe: hold the scythe and walk over them';
  const hasTreat = TREATS.some((t) => s.store[t] > 0);
  const sad = cats.find((id) => store.mood(id) < HAPPY);
  if (sad && hasTreat) return `Give ${catDef(sad)!.name} a treat: tap ${catDef(sad)!.name}`;
  if (sad && RECIPES.some((r) => store.canCook(r))) return 'Bake a cat treat in the farmhouse kitchen';
  const thirsty = plots.some((p) => p.crop && p.stage < 2 && p.wateredAt == null);
  if (thirsty && s.water === 0) return 'Your can is empty: walk to the well to fill it';
  if (thirsty && store.tool !== 'can') return 'Crops need water: tap the watering can';
  if (thirsty) return 'Walk over the crops with a drop to water them';
  if (plots.some((p) => !p.crop) && plots.filter((p) => p.crop).length < 6)
    return store.tool === 'seeds' ? 'Walk over empty soil to plant seeds' : 'Tap the seed bag to hold it, then walk over empty soil';
  if (canGiveAny(s)) return 'Lord Snorbaard can use what is in the storehouse: tap him';
  const cur = currentBuild(s);
  const def = cur && PROJECTS.find((p) => p.id === cur);
  const miss = def && (Object.keys(def.need) as ItemId[]).find((id) => stillNeeds(s, def.id, id) > 0 && s.store[id] <= 0);
  if (miss && Math.floor(Date.now() / 20000) % 2 === 0) return `For Lord Snorbaard: ${whereFrom(miss)}`;
  const tips = ['Crops are growing. Try fishing at the pond!', 'Bake cat treats in the kitchen', 'Pet the cats: tap a cat', 'Ring the bell for Crop Swap', 'Feed the chickens corn, then hunt for eggs in the pen'];
  return tips[Math.floor(Date.now() / 20000) % tips.length];
}

/** Can anything in the storehouse go to the build Lord Snorbaard wants now? */
function canGiveAny(s: FarmState) {
  const cur = currentBuild(s);
  const def = cur && PROJECTS.find((p) => p.id === cur);
  return !!def && Object.keys(def.need).some((id) => stillNeeds(s, def.id, id as ItemId) > 0 && s.store[id as ItemId] > 0);
}

/** Where to find an item the storehouse has none of. */
function whereFrom(id: ItemId) {
  if (id === 'bark') return 'Bark comes from Knorstomp in Die Bos';
  if (id === 'prickle') return 'Prickles come from Doringbol in Die Bos';
  if (id === 'fluff') return 'Thistle fluff comes from Distelspringer in Die Bos';
  if (id === 'pebble') return 'Shiny pebbles: monsters drop them now and then, and happy cats bring some';
  if (id === 'bell') return 'Beat Christoffel in Die Grot for the Golden bell';
  if (id === 'egg') return 'Feed the chickens 4 corn, then find their eggs in the pen';
  if (id === 'wool') return 'Find all the eggs in the pen and the sheep give wool';
  if (id === 'fish' || id === 'goldfish') return 'Catch fish at the pond';
  const r = RECIPES.find((x) => x.treat === id);
  if (r) return `Bake ${r.name.toLowerCase()} in the kitchen`;
  return `The storehouse has no ${itemName(id, 2)} yet`;
}

/** A little cog, for the Settings row. */
function drawGear(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number) {
  const s = r / 17;
  g.fillStyle(0x8f9aa3, 1);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.fillCircle(x + Math.cos(a) * 12 * s, y + Math.sin(a) * 12 * s, 4 * s);
  }
  g.fillCircle(x, y, 12 * s);
  g.fillStyle(C.cream, 1);
  g.fillCircle(x, y, 5 * s);
}

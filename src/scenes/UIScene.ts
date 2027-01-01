import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { button, text, u } from '../ui';
import { DPR, FONT } from '../config';
import { store, EMOTES, mapOf } from '../game/store';
import { FarmState, WATER_MAX, stillNeeds, currentBuild, petWait, giftReady } from '../game/state';
import { PROJECTS } from '../game/projects';
import { CROP_DEFS, ITEM_IDS, ItemId, itemName, SEED_ORDER, TREATS, RECIPES } from '../game/items';
import { CatId, catDef, MOODS, HAPPY } from '../game/cats';
import { drawMoodFace, drawPaw } from '../art/cats';
import { CritterSprite } from '../art/characters';
import { itemIcon, drawHeart, drawCan, drawCrate, drawDrop, drawScythe, drawSword, drawBow } from '../art/icons';
import { WEAPONS } from '../game/weapons';
import { settings, saveSettings, Difficulty, Reminder } from '../settings';
import { setReminder } from '../reminders';
import { sfx, unlockAudio } from '../sfx';
import { STORAGE } from '../config';
import { CRITTERS, SCARVES } from '../art/characters';
import type { FeedItem } from '../net/remote';
import { LIVE_NAME, LIVE_SCENE } from '../net/live';
import type { FarmScene, Near } from './FarmScene';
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

type PanelKind = 'store' | 'seeds' | 'family' | 'settings' | 'updates';
const REMINDER_ORDER: Reminder[] = ['off', 'morning', 'afternoon', 'evening'];
const REMINDER_NAME: Record<Reminder, string> = { off: 'Off', morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' };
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
    this.near = null;
    this.nearParts = null;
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

    // Top left: the family's purrs on the farm or this farmer's health bar in the woods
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
      // Swallow taps, so the farmer does not walk there
      const phit = this.add.zone(m + pillW / 2, m + pillH / 2, pillW, pillH).setInteractive();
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

    // Menu button, top right: opens a drop-down with Storehouse, Farmer and Settings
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
    if (updates.latest) {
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
    this.buildMenu(W - m, m + pillH + u(10));

    // Hint, under the top row
    const beside = this.near;
    const hint = beside?.kind === 'cat' ? catHint(beside.id) : store.map === 'woods' ? woodsHint(store.tool) : store.map === 'palace' ? palaceHint(s) : hintFor(s);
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
    // Lord Snorbaard speaks for himself
    if (beside?.kind === 'build') [hb, ht].forEach((o) => o.setVisible(false));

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
  private buildMenu(right: number, top: number) {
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

  openSeeds() {
    this.open('seeds');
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
    const ph = Math.min(H - u(24), u(kind === 'store' ? 560 : kind === 'family' ? 560 : kind === 'settings' ? 590 : 440));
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
    if (kind === 'store') this.fillStore(c, area);
    if (kind === 'seeds') this.fillSeeds(c, area);
    if (kind === 'family') this.fillFamily(c, area);
    if (kind === 'settings') this.fillSettings(c, area);
    if (kind === 'updates') {
      // A way back to Settings, left of the title
      const back = button(this, px + u(38), py + u(30), '←', () => this.open('settings'), { w: 48, size: 18, fill: 0xeadfc8, color: hex(C.ink) });
      title.setX(px + u(74));
      c.add(back);
      this.fillUpdates(c, area);
    }
  }

  /** What went wrong with the last tap in Settings, shown once at the bottom of the panel. */
  private settingsNote = '';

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
        label: 'Difficulty',
        value: DIFF_NAME[settings.difficulty],
        pick: () => {
          settings.difficulty = DIFF_ORDER[(DIFF_ORDER.indexOf(settings.difficulty) + 1) % DIFF_ORDER.length];
          saveSettings(settings);
        },
      },
    ];
    rows.push({
      label: 'Cat reminder',
      value: REMINDER_NAME[settings.reminder],
      pick: () => {
        this.settingsNote = store.code ? '' : 'Reminders work on a family farm';
        if (!store.code) return;
        const next = REMINDER_ORDER[(REMINDER_ORDER.indexOf(settings.reminder) + 1) % REMINDER_ORDER.length];
        void setReminder(next).then((wrong) => {
          if (!this.scene.isActive()) return;
          this.settingsNote = wrong;
          // The phone may have asked first, so show what it became
          if (this.panelKind === 'settings') this.open('settings');
        });
      },
    });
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
    const bw = Math.min(170, (colW / DPR) * (cols > 1 ? 0.44 : 0.5));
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
    c.add(text(this, a.x + a.w / 2, a.y + a.h - u(10), this.settingsNote || 'Tap a button to change it', this.settingsNote ? 14 : 13, this.settingsNote ? '#9a3a24' : hex(0x6b5a45), 600));
    this.settingsNote = '';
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

  // ---------- Beside a cat or Lord Snorbaard ----------

  /** What the farmer stands by now, and its buttons. The farm scene says where it is on every frame. */
  private near: Near | null = null;
  private nearParts: {
    /** Follows the thing itself: a cat's name, or the tip of the speech bubble. */
    tag: Phaser.GameObjects.Container;
    /** The buttons or the card, kept inside the screen. */
    box: Phaser.GameObjects.Container;
    w: number;
    h: number;
    sig: string;
  } | null = null;

  /** Show what can be done beside the farmer. `at` is its spot on the screen, and `feet` how far down the farmer stands. */
  showNear(near: Near | null, at: { x: number; y: number; feet: number } | null) {
    if (near !== this.near) {
      this.near = near;
      this.dropNear();
      if (this.scene.isActive()) this.buildHud(); // the hint line says who it is
    }
    if (!near || !at || !this.scene.isActive()) return;
    const sig = this.nearSig(near);
    if (this.nearParts?.sig !== sig) {
      this.dropNear();
      const parts = near.kind === 'cat' ? this.catButtons(near.id) : this.buildBubble();
      parts.tag.setDepth(21);
      parts.box.setDepth(20);
      this.nearParts = { ...parts, sig };
    }
    const { tag, box, w, h } = this.nearParts!;
    const W = this.scale.width;
    const H = this.scale.height;
    const x = Phaser.Math.Clamp(at.x, w / 2 + u(10), Math.max(w / 2 + u(10), W - w / 2 - u(10)));
    const low = Math.max(at.y, at.feet);
    if (near.kind === 'cat') {
      tag.setPosition(at.x, at.y - u(64));
      // Under the cat, or above it when it sits near the bottom of the screen
      const under = low + u(22);
      box.setPosition(x, under + h < H - u(8) ? under : at.y - u(88) - h);
    } else {
      const y = Math.max(u(8), Math.min(low + u(18), H - h - u(8)));
      box.setPosition(x, y);
      tag.setPosition(Phaser.Math.Clamp(at.x, x - w / 2 + u(28), x + w / 2 - u(28)), y);
    }
    const show = !this.panelOpen;
    tag.setVisible(show);
    box.setVisible(show);
  }

  private dropNear() {
    this.nearParts?.tag.destroy();
    this.nearParts?.box.destroy();
    this.nearParts = null;
  }

  /** Changes whenever the buttons would look different. */
  private nearSig(near: Near) {
    const s = store.s;
    const size = `${this.scale.width}x${this.scale.height}`;
    if (near.kind === 'cat') {
      const wait = petWait(s, near.id, store.playerKey(), store.now());
      return `${size}|${near.id}|${store.mood(near.id)}|${wait > 0 ? mins(wait) : ''}|${TREATS.map((t) => s.store[t]).join()}`;
    }
    const cur = currentBuild(s);
    const need = cur ? (Object.keys(PROJECTS.find((p) => p.id === cur)!.need) as ItemId[]) : [];
    return `${size}|${cur}|${s.purrs}|${need.map((id) => `${stillNeeds(s, cur!, id)}:${s.store[id]}`).join()}`;
  }

  /** A cat's name and mood over its head, and round buttons to pet it or give it a treat from the storehouse. */
  private catButtons(id: CatId) {
    const s = store.s;
    const def = catDef(id)!;
    const mood = store.mood(id);

    const tag = this.add.container(0, 0);
    const name = text(this, 0, 0, def.name, 16, hex(C.ink), 700).setOrigin(0, 0.5);
    const tw = name.width + u(50);
    const tg = this.add.graphics();
    tg.fillStyle(C.cream, 0.97);
    tg.fillRoundedRect(-tw / 2, -u(16), tw, u(32), u(16));
    drawMoodFace(tg, -tw / 2 + u(19), 0, u(24), mood);
    name.setX(-tw / 2 + u(36));
    tag.add([tg, name]);

    const box = this.add.container(0, 0);
    // Its favourite first (also when there is none, to show what to bake), then the other treats the family has
    const treats = [def.fav, ...TREATS.filter((t) => t !== def.fav && s.store[t] > 0)];
    const n = treats.length + 1;
    const cols = Math.min(n, this.scale.width / DPR < 500 ? 4 : 7);
    const r = u(27);
    const cw = u(66);
    const ch = u(80);
    const spot = (i: number) => {
      const row = Math.floor(i / cols);
      const inRow = Math.min(cols, n - row * cols);
      return { x: ((i % cols) - (inRow - 1) / 2) * cw, y: row * ch + r };
    };
    const round = (i: number, o: { fill: number; ring?: number; label?: string; count?: number; off?: boolean }, go: () => void) => {
      const { x, y } = spot(i);
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.18);
      g.fillCircle(x, y + u(3), r);
      g.fillStyle(o.fill, 1);
      g.fillCircle(x, y, r);
      if (o.ring != null) {
        g.lineStyle(u(3.5), o.ring, 1);
        g.strokeCircle(x, y, r);
      }
      box.add(g);
      const hit = this.add.zone(x, y, u(62), u(62)).setInteractive({ useHandCursor: !o.off });
      hit.on('pointerup', () => {
        unlockAudio();
        go();
      });
      box.add(hit);
      if (o.label) {
        const t = text(this, x, y + u(40), o.label, 13, hex(C.cream), 700);
        t.setStroke(hex(0x3a2a1a), u(4));
        box.add(t);
      }
      return { x, y, g };
    };
    const count = (x: number, y: number, k: number) => {
      const g = this.add.graphics();
      g.fillStyle(C.ink, 1);
      g.fillCircle(x + u(20), y - u(20), u(10));
      box.add([g, text(this, x + u(20), y - u(20), String(k), 12, hex(C.cream), 700)]);
    };

    const wait = petWait(s, id, store.playerKey(), store.now());
    const pet = round(0, { fill: wait > 0 ? 0xcfc4ad : 0x3f9a4a, label: wait > 0 ? `in ${mins(wait)}` : 'Pet', off: wait > 0 }, () => {
      if (petWait(store.s, id, store.playerKey(), store.now()) > 0) {
        sfx.nope();
        this.say(`${def.name} was petted a moment ago. Try a treat!`);
        return;
      }
      const res = store.pet(id);
      if (!res) return;
      if (res.mood >= HAPPY) sfx.purr();
      else sfx.meow();
      this.cheer(id);
      this.say(res.purrs ? `${def.name} purrs! +${res.purrs} purr` : res.mood > mood ? `${def.name} feels ${MOODS[res.mood]} now` : `${def.name} enjoyed that. A treat would cheer it up more!`);
    });
    drawPaw(pet.g, pet.x, pet.y, u(30), wait > 0 ? 0x8a7a62 : C.cream);

    treats.forEach((t, i) => {
      const have = s.store[t];
      const fav = t === def.fav;
      const b = round(i + 1, { fill: have > 0 ? 0xffffff : 0xebe2cd, ring: fav ? C.gold : undefined, label: fav ? 'Loves' : undefined, off: have <= 0 }, () => {
        if (store.s.store[t] <= 0) {
          sfx.nope();
          this.say(`No ${itemName(t, 2)} yet. Bake ${RECIPES.find((x) => x.treat === t)!.name.toLowerCase()} in the kitchen!`);
          return;
        }
        const res = store.feedCat(id, t);
        if (!res) return;
        sfx.meow();
        if (res.fav) sfx.purr();
        this.cheer(id);
        this.say(res.fav ? `${def.name} loves it! ${MOODS[res.mood]} · +${res.purrs} purrs` : `${def.name} feels ${MOODS[res.mood]} · +${res.purrs} purr`);
      });
      const pic = itemIcon(this, t, b.x, b.y, u(36));
      if (have <= 0) pic.setAlpha(0.5);
      box.add(pic);
      count(b.x, b.y, have);
    });
    return { tag, box, w: cols * cw, h: Math.ceil(n / cols) * ch };
  }

  /** Lord Snorbaard's speech bubble: the build he wants now, with a tile per item to give. Its top middle is at (0, 0). */
  private buildBubble() {
    const s = store.s;
    const W = this.scale.width;
    const cur = currentBuild(s);
    const def = PROJECTS.find((p) => p.id === cur);
    const need = Object.entries(def?.need ?? {}) as [ItemId, number][];
    const cols = Math.min(need.length, W / DPR >= 660 ? 6 : 3);
    const w = Math.min(W - u(20), u(Math.max(330, cols * 104 + 18)));
    const left = -w / 2 + u(16);
    const wrap = w - u(32);

    const tag = this.add.container(0, 0);
    const tip = this.add.graphics();
    tip.fillStyle(C.cream, 1);
    tip.fillTriangle(-u(11), u(1), u(11), u(1), 0, -u(14));
    tag.add(tip);

    const box = this.add.container(0, 0);
    const bg = this.add.graphics();
    box.add(bg);
    const line = (x: number, y: number, str: string, size: number, color: string, weight = 700) => {
      const t = text(this, x, y, str, size, color, weight).setOrigin(0, 0).setAlign('left');
      t.setWordWrapWidth(wrap, true);
      box.add(t);
      return t;
    };
    const card = (h: number) => {
      bg.fillStyle(0x000000, 0.18);
      bg.fillRoundedRect(-w / 2, u(4), w, h, u(20));
      bg.fillStyle(C.cream, 1);
      bg.fillRoundedRect(-w / 2, 0, w, h, u(20));
      // Swallow taps on the card, so the farmer does not walk there
      box.addAt(this.add.zone(0, h / 2, w, h).setInteractive(), 1);
      return { tag, box, w, h };
    };
    if (!def) {
      const t = line(left, u(16), 'Everything is built! Lord Snorbaard is very pleased.', 15, '#2e7d32');
      return card(t.height + u(32));
    }

    line(left, u(12), def.name, 18, hex(C.ink));
    const art = this.add.graphics();
    box.add(art);
    // Purrs needed (kept, not spent)
    const purrsOk = s.purrs >= def.purrs;
    const pt = text(this, w / 2 - u(16), u(23), `${Math.min(s.purrs, def.purrs)}/${def.purrs}`, 15, purrsOk ? '#2e7d32' : '#8a5a3a', 700).setOrigin(1, 0.5);
    drawPaw(art, pt.x - pt.width - u(14), u(23), u(20));
    box.add(pt);
    const story = line(left, u(38), `“${def.story}”`, 13, hex(0x6b5a45), 600);
    const reward = line(left, story.y + story.height + u(3), def.reward, 13, '#2e7d32');

    // One tile per item: tap it to give what the storehouse has
    const top = reward.y + reward.height + u(10);
    const gap = u(6);
    const tw = (w - u(24) - gap * (cols - 1)) / cols;
    const th = u(88);
    need.forEach(([id, n], i) => {
      const x = -w / 2 + u(12) + (i % cols) * (tw + gap);
      const y = top + Math.floor(i / cols) * (th + gap);
      const more = stillNeeds(s, def.id, id);
      const can = more > 0 && s.store[id] > 0;
      art.fillStyle(more === 0 ? 0xd6ecc4 : can ? 0xffffff : 0xebe2cd, 1);
      art.fillRoundedRect(x, y, tw, th, u(14));
      if (can) {
        art.lineStyle(u(3), 0x3f9a4a, 1);
        art.strokeRoundedRect(x, y, tw, th, u(14));
      }
      box.add(itemIcon(this, id, x + tw / 2, y + u(27), u(36)));
      box.add(text(this, x + tw / 2, y + u(55), `${n - more}/${n}`, 14, more === 0 ? '#2e7d32' : hex(C.ink), 700));
      box.add(text(this, x + tw / 2, y + u(74), more === 0 ? 'Done' : can ? 'Give' : `have ${s.store[id]}`, 13, more === 0 || can ? '#2e7d32' : '#8a7a62', 700));
      const hit = this.add.zone(x + tw / 2, y + th / 2, tw, th).setInteractive({ useHandCursor: can });
      hit.on('pointerup', () => {
        unlockAudio();
        if (!can) {
          sfx.nope();
          this.say(more === 0 ? 'That part is done!' : whereFrom(id));
          return;
        }
        const given = store.give(def.id, id);
        if (store.s.projects[def.id]?.done) {
          sfx.fanfare();
          this.say(`${def.name}: finished! ${def.reward}.`);
        } else {
          sfx.wish();
          if (given) this.say(`Gave ${given} ${itemName(id, given)}`);
        }
      });
      box.add(hit);
    });
    const rows = Math.ceil(need.length / cols);
    const fy = top + rows * th + (rows - 1) * gap + u(9);
    const built = PROJECTS.filter((p) => s.projects[p.id]?.done).length;
    const next = PROJECTS[PROJECTS.indexOf(def) + 1];
    const onlyPurrs = !purrsOk && need.every(([id]) => stillNeeds(s, def.id, id) === 0);
    const foot = onlyPurrs ? 'Pet the cats and give them treats to earn purrs' : `Built ${built} of ${PROJECTS.length}${next ? `  ·  Next: ${next.name}` : ''}`;
    const ft = text(this, 0, fy, foot, 12, onlyPurrs ? '#8a5a3a' : hex(0x6b5a45), 700).setOrigin(0.5, 0);
    box.add(ft);
    return card(fy + ft.height + u(12));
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
  if (k === 'settings') return 'Settings';
  if (k === 'updates') return 'Updates';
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

/** Who this cat is and what it loves, while the farmer stands by it. */
function catHint(id: CatId) {
  const d = catDef(id)!;
  return `${d.name} is ${d.personality} and loves ${itemName(d.fav, 2)}${d.tip ? `. ${d.tip}` : ''}`;
}

function palaceHint(s: FarmState) {
  if (s.projects.palace?.done) return "Lord Snorbaard's palace: follow the carpet down to go home";
  if (currentBuild(s) !== 'palace') return 'Lord Snorbaard has other builds to finish before his palace';
  return 'Walk up to the building site to help build the palace';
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
  if (sulky) return `${catDef(sulky)!.name} is sulky: find ${catDef(sulky)!.name} to cheer it up`;
  if (cats.some((id) => giftReady(s, id, now))) return 'A happy cat left a gift: walk to the parcel';
  if (plots.some((p) => p.crop && p.stage === 2))
    return store.tool === 'scythe' ? 'Walk over the sparkling crops to harvest them' : 'Crops are ripe: hold the scythe and walk over them';
  const hasTreat = TREATS.some((t) => s.store[t] > 0);
  const sad = cats.find((id) => store.mood(id) < HAPPY);
  if (sad && hasTreat) return `Give ${catDef(sad)!.name} a treat: walk up to ${catDef(sad)!.name}`;
  if (sad && RECIPES.some((r) => store.canCook(r))) return 'Bake a cat treat in the farmhouse kitchen';
  const thirsty = plots.some((p) => p.crop && p.stage < 2 && p.wateredAt == null);
  if (thirsty && s.water === 0) return 'Your can is empty: walk to the well to fill it';
  if (thirsty && store.tool !== 'can') return 'Crops need water: tap the watering can';
  if (thirsty) return 'Walk over the crops with a drop to water them';
  if (plots.some((p) => !p.crop) && plots.filter((p) => p.crop).length < 6)
    return store.tool === 'seeds' ? 'Walk over empty soil to plant seeds' : 'Tap the seed bag to hold it, then walk over empty soil';
  if (canGiveAny(s)) return 'Lord Snorbaard can use what is in the storehouse: walk up to him';
  const cur = currentBuild(s);
  const def = cur && PROJECTS.find((p) => p.id === cur);
  const miss = def && (Object.keys(def.need) as ItemId[]).find((id) => stillNeeds(s, def.id, id) > 0 && s.store[id] <= 0);
  if (miss && Math.floor(Date.now() / 20000) % 2 === 0) return `For Lord Snorbaard: ${whereFrom(miss)}`;
  const tips = ['Crops are growing. Try fishing at the pond!', 'Bake cat treats in the kitchen', 'Pet the cats: walk up to a cat', 'Ring the bell for Crop Swap', 'Feed the chickens corn, then hunt for eggs in the pen'];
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

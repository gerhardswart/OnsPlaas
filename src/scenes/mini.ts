import Phaser from 'phaser';
import { C, hex } from '../art/palette';
import { button, text, u } from '../ui';
import { itemIcon } from '../art/icons';
import { ItemId, itemName } from '../game/items';
import { store } from '../game/store';
import { settings, saveSettings, Difficulty } from '../settings';
import { sfx } from '../sfx';
import { CRITTERS, SCARVES, CritterSprite } from '../art/characters';
import { LiveGame, LiveState, playerOrder } from '../net/live';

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
export function introCard(scene: Phaser.Scene, title: string, lines: string[], onStart: () => void, startLabel = 'Start', onTogether?: () => void) {
  const W = scene.scale.width;
  const H = scene.scale.height;
  const w = Math.min(W - u(32), u(420));
  const together = !!onTogether && canPlayTogether();
  const h = u(130) + lines.length * u(30) + (together ? u(62) : 0);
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
  if (together) {
    objs.push(button(scene, W / 2, cy + h / 2 - u(102), startLabel, onStart, { w: 220, size: 21, fill: C.roof }).setDepth(41));
    objs.push(button(scene, W / 2, cy + h / 2 - u(40), 'Play together', onTogether!, { w: 220, size: 19, fill: 0x3f9a4a }).setDepth(41));
  } else objs.push(button(scene, W / 2, cy + h / 2 - u(40), startLabel, onStart, { w: 200, size: 22, fill: C.roof }).setDepth(41));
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
  opts: { line?: string; again?: () => void; againLabel?: string; noAdd?: boolean } = {},
) {
  const list = (Object.entries(items) as [ItemId, number][]).filter(([, n]) => n > 0);
  if (!opts.noAdd) store.addItems(items);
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

/** Can this player start or join a game together right now? */
export const canPlayTogether = () => !!store.remote && store.online;

/**
 * The together part of a mini game: the lobby card, the countdown, and
 * following the shared session. Leaving the scene leaves the session.
 */
export class Together {
  private objs: Phaser.GameObjects.GameObject[] = [];
  private id: string | null = null;
  private started = false;
  private counting = false;
  active = false;

  constructor(
    private scene: Phaser.Scene,
    private game: LiveGame,
    private title: string,
    private h: { onStart: (l: LiveState) => void; onLive?: (l: LiveState) => void; onGone?: () => void },
  ) {
    const on = () => this.follow();
    store.on('live', on);
    scene.events.once('shutdown', () => {
      store.off('live', on);
      this.clear();
      if (this.active && store.inLive()) void store.liveLeave();
      this.active = false;
    });
  }

  get live(): LiveState | null {
    const l = store.live;
    return l && l.game === this.game && (!this.id || l.id === this.id) ? l : null;
  }

  get isHost() {
    return store.isLiveHost();
  }

  /** Start a game together (or join the lobby already waiting). */
  async host(extra: Partial<LiveState> = {}) {
    this.active = true;
    this.lobbyCard('Starting…');
    const ok = await store.liveCreate(this.game, extra);
    if (!ok) {
      this.active = false;
      this.clear();
      this.say(
        store.live
          ? 'The family is already playing another game together'
          : store.liveDenied
            ? 'Games together are not switched on yet. Publish the new database rules in Firebase (see docs/firebase-setup.md).'
            : 'Could not start a game together right now',
      );
      this.h.onGone?.();
      return;
    }
    this.follow();
  }

  /** Join the lobby someone else started (from an invite). */
  async join() {
    this.active = true;
    this.lobbyCard('Joining…');
    if (!store.live) await new Promise((r) => setTimeout(r, 400));
    const ok = await store.liveJoin();
    if (!ok) {
      this.active = false;
      this.clear();
      this.say('That game already started or ended');
      this.h.onGone?.();
      return;
    }
    this.follow();
  }

  private say(msg: string) {
    const sc = this.scene;
    const t = text(sc, sc.scale.width / 2, sc.scale.height - u(50), msg, 16, hex(C.cream), 700).setDepth(60);
    t.setStroke(hex(0x3a2a1a), u(5));
    t.setWordWrapWidth(sc.scale.width - u(30), true);
    sc.tweens.add({ targets: t, alpha: 0, delay: msg.length > 60 ? 6000 : 2200, duration: 500, onComplete: () => t.destroy() });
  }

  private clear() {
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
  }

  private follow() {
    if (!this.active) return;
    const l = store.live;
    if (!l || (this.id && l.id !== this.id) || l.game !== this.game || !store.inLive()) {
      if (this.id || this.started) {
        this.active = false;
        this.clear();
        if (!this.started || l?.phase !== 'done') this.say('The game together has ended');
        this.h.onGone?.();
      }
      return;
    }
    this.id = l.id;
    if (l.phase === 'lobby') this.lobbyCard();
    else if (l.phase === 'play' && !this.started && !this.counting) this.countdown(l);
    if (this.started) this.h.onLive?.(l);
  }

  private lobbyCard(status?: string) {
    this.clear();
    const sc = this.scene;
    const W = sc.scale.width;
    const H = sc.scale.height;
    const l = this.live;
    const w = Math.min(W - u(32), u(440));
    const h = u(300);
    const cy = H / 2 + u(20);
    this.objs.push(card(sc, W / 2, cy, w, h));
    this.objs.push(text(sc, W / 2, cy - h / 2 + u(32), `${this.title} together`, 22, hex(C.ink), 700).setDepth(41));
    const ids = l ? playerOrder(l) : [];
    const shown = ids.slice(0, 6);
    const slot = Math.min(u(70), (w - u(20)) / Math.max(1, shown.length));
    shown.forEach((uid, i) => {
      const p = l!.players[uid];
      const x = W / 2 + (i - (shown.length - 1) / 2) * slot;
      const sprite = new CritterSprite(sc, x, cy - u(6), CRITTERS[p.critter] ?? CRITTERS[0], SCARVES[p.scarf] ?? SCARVES[0], u(56));
      sprite.g.setDepth(42);
      this.objs.push(sprite.g);
      this.objs.push(text(sc, x, cy + u(10), p.name, 12, hex(C.ink), 700).setDepth(42));
    });
    let line = status ?? '';
    if (!status && l) {
      line = this.isHost
        ? ids.length > 1
          ? 'Everyone here? Tap Start.'
          : 'Waiting for family to join. Anyone on the farm sees an invite.'
        : `Waiting for ${l.hostName} to start…`;
    }
    const t = text(sc, W / 2, cy + u(46), line, 14, hex(0x5b4a36), 600).setDepth(41);
    t.setWordWrapWidth(w - u(36), true);
    this.objs.push(t);
    if (!status && l && this.isHost) {
      this.objs.push(
        button(sc, W / 2, cy + h / 2 - u(42), ids.length > 1 ? 'Start' : 'Start anyway', () => this.hostStart(), { w: 200, size: 20, fill: C.roof }).setDepth(42),
      );
    }
  }

  /** Extra shared state the host adds when pressing Start (set by the scene). */
  startExtra: () => Partial<LiveState> = () => ({});

  private hostStart() {
    sfx.tap();
    store.liveStart(this.startExtra());
  }

  private countdown(l: LiveState) {
    this.counting = true;
    this.clear();
    const sc = this.scene;
    const t = text(sc, sc.scale.width / 2, sc.scale.height / 2, '', 64, hex(C.cream), 700).setDepth(60);
    t.setStroke(hex(0x3a2a1a), u(8));
    this.objs.push(t);
    const tick = () => {
      if (!this.active) return;
      const left = ((l.startAt ?? 0) - store.now()) / 1000;
      if (left <= 0) {
        t.destroy();
        this.counting = false;
        this.started = true;
        sfx.wish();
        this.h.onStart(this.live ?? l);
        return;
      }
      const n = String(Math.ceil(left));
      if (t.text !== n) {
        t.setText(n);
        sfx.tap();
      }
      sc.time.delayedCall(100, tick);
    };
    tick();
  }
}

/** The end of a game together: everyone's score, the family total and the shared reward. */
export function togetherResult(
  scene: Phaser.Scene,
  l: LiveState,
  title: string,
  scores: Record<string, number>,
  unit: string,
  reward: Partial<Record<ItemId, number>>,
  addReward: boolean,
) {
  const ids = playerOrder(l).filter((id) => l.players[id]);
  const total = Object.values(scores).reduce((t, n) => t + n, 0);
  const line = ids
    .map((id) => `${l.players[id].name} ${scores[id] ?? 0}`)
    .join(' · ');
  return rewardCard(scene, title, reward, { line: `${line}\nFamily total: ${total} ${unit}`, noAdd: !addReward });
}

import Phaser from 'phaser';
import { TILE, WALK_SPEED, FONT, DPR } from '../config';
import { C, hex } from '../art/palette';
import { CRITTERS, SCARVES, CritterSprite } from '../art/characters';
import { drawGround, drawWoodsGround, drawPalaceGround, drawPenFence, drawPenFront, drawTree, drawProp, drawCrop, drawChicken, drawSheep, drawTrough, drawCob } from '../art/world';
import { drawItem, drawDrop, drawCan, drawSeedBag, drawScythe, drawSword, drawBow, drawArrow } from '../art/icons';
import { WEAPONS, WeaponKind, isWeapon, ARROW_SPEED } from '../game/weapons';
import { WoodsMonsters, Mob, forestSeed } from './woodsMonsters';
import { WildsNet } from '../net/wilds';
import { CAMP } from '../world/woods';
import { rollLoot, BOSS_LOOT } from '../game/monsters';
import { CookStep, itemName, ItemId, RECIPES, TREATS, TreatKind } from '../game/items';
import { Design, unpackDesign } from '../game/icing';
import { drawIcing, drawTop } from '../art/icing';
import { atFence, farmWalls, headFor, horsePenWalls, outOfPen, penWalls, PEN_CORNERS } from '../world/around';
import { BRIDGE, buildGround, isSolid, Ground, HOUSE_DOOR, KITCHEN_DOOR_COL, MAP_W, MAP_H, PROPS, propsFor, unlockSig, PEN, HORSE_PEN, FIELD, MEADOW_FIELD, SPAWN, Prop, hash, Unlocks, MapId, EXITS, arriveAt } from '../world/map';
import { HENS, WATER_MAX, currentBuild, pilesOf } from '../game/state';
import { buildWoods, WOODS_PROPS } from '../world/woods';
import { buildPalace, palaceProps } from '../world/palace';
import { buildKitchen, KITCHEN_PROPS, KOEKIE_DECO, KOEKIE_HOME, STEPS } from '../world/kitchen';
import { drawPile } from '../art/dishes';
import { drawHorse, drawHorseTrough, drawShoe, HORSE_BOX, HorsePose } from '../art/horse';
import { HorseId, HORSES } from '../game/ride';
import { CHEF_BOX, ChefPose, drawChef, drawDish, drawKitchenProp, drawRoom, ROOM_BOX } from '../art/kitchen';
import { cooking } from '../game/cooking';
import type { KitchenData } from './KitchenScene';
import { loadLook } from '../save';
import { store, ActResult, EMOTES, EMOTE_MS, mapOf } from '../game/store';
import { sfx, music, unlockAudio, ANIMAL_SOUNDS } from '../sfx';
import { settings } from '../settings';
import { u } from '../ui';
import type { UIScene } from './UIScene';
import type { Member } from '../net/remote';
import { CROP_DEFS, CropKind } from '../game/items';
import { Baked, baked, resFor } from '../art/bake';
import { FarmCats } from './farmCats';
import { catDef, CatId } from '../game/cats';
import { PROJECTS, ProjectId, projectDef } from '../game/projects';
import { itemName as nameOf } from '../game/items';

/** A family member seen walking on this farm. */
interface Other {
  sprite: CritterSprite;
  tag: Phaser.GameObjects.Text;
  tx: number;
  ty: number;
  look: string;
  /** What they hold ("can", "scythe", "seeds:carrot"), drawn in their hand. */
  held: Phaser.GameObjects.Graphics;
  heldCode: string;
  heldSig: string;
  /** The emoji bubble above their head, and the time of the emoji it shows. */
  bubble: Phaser.GameObjects.Container | null;
  emoteAt: number;
  /** Their latest attack, as shared ("s12:24.5:14.4"), so each one plays once. */
  atk: string;
  /** Their hearts in the woods (0: fainted, so monsters leave them alone). */
  hp: number | null;
}

/** Something a farmer can hit in the woods. For now only the practice dummy. */
interface Target {
  /** Its middle, in world units. */
  x: number;
  y: number;
  g: Baked;
  homeX: number;
}

const T = TILE;
const RADIUS = T * 0.28;
/** The pen and its fence, for a farmer's feet (see `blocked`). */
const PEN_WALLS = penWalls(RADIUS, RADIUS * 0.6, RADIUS * 0.4);
const HORSE_WALLS = horsePenWalls(RADIUS, RADIUS * 0.6, RADIUS * 0.4);
const ALL_WALLS = farmWalls(RADIUS, RADIUS * 0.6, RADIUS * 0.4);
/** The joystick circle, in CSS pixels: its size, the wiggle it ignores, and how long a press still counts as a tap. */
const STICK_R = 54;
const STICK_DEAD = 8;
const TAP_MS = 350;
/** How close (from the feet to the edge of a thing) the farmer must be to use it. */
const REACH = T * 0.8;
/** Walk this close to the edge of the map on the path, and you go to the next map. */
const EXIT_EDGE = T * 0.6;
/** Heading of the list of family members on another map. */
const AWAY_ON: Record<MapId, string> = { farm: 'On the farm', woods: 'In the Forest', palace: 'At Die Paleis', kitchen: 'In the kitchen' };
/** The name shown when you arrive on a map. */
const MAP_NAME: Record<MapId, string> = { farm: 'Ons Plaas', woods: 'Forest', palace: 'Die Paleis', kitchen: 'Die Kombuis' };

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Job =
  | { kind: 'plot'; tx: number; ty: number; rect: Rect }
  | { kind: 'prop'; prop: Prop; rect: Rect }
  | { kind: 'cat'; id: CatId; rect: Rect }
  | { kind: 'gift'; id: CatId; rect: Rect }
  | { kind: 'pond'; rect: Rect }
  | { kind: 'pen'; rect: Rect }
  | { kind: 'horses'; rect: Rect };

/** What the farmer stands by: its buttons (a cat) or the build that Lord Snorbaard wants (him, or the place it goes) are shown beside it. */
export type Near = { kind: 'cat'; id: CatId } | { kind: 'build' | 'shed' | 'book' | 'deco' | 'wash' | 'cafe'; rect: Rect } | { kind: 'step'; step: CookStep; rect: Rect };

/** How far the farmer can step away from what they stand by before its buttons close. */
const LEAVE = T * 2;

interface Animal {
  g: Baked;
  kind: 'chicken' | 'sheep' | HorseId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  wait: number;
  walkT: number;
  frame: number;
  /** A horse that stands still: has it got its head down to graze? */
  graze?: boolean;
}

interface PlotView {
  tx: number;
  ty: number;
  crop: Baked;
  marker: Baked;
  sig: string;
}

/** The shared farm: walk, plant, water, harvest, fish and look after the cats. */
export class FarmScene extends Phaser.Scene {
  private stepT = 0;
  private myBubble: Phaser.GameObjects.Container | null = null;
  private stepLeft = false;
  private ground!: Ground[][];
  private player!: CritterSprite;
  private others = new Map<string, Other>();
  private target: { x: number; y: number } | null = null;
  private job: Job | null = null;
  private keys!: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;
  private animals: Animal[] = [];
  private cats: FarmCats | null = null;
  /** Seconds since this farmer last moved (shy cats watch for it). */
  private still = 0;
  private near: Near | null = null;
  /** What was open when the farmer set off walking: walking up to something else takes its place. */
  private leaving: Near | null = null;
  /** Did the farmer walk in the last frame, and how long a walk to a cat has got nowhere. */
  private walked = false;
  private stuckT = 0;
  /** Spots to walk by on the way to a cat, a gift or Lord Snorbaard, when something stands in between. */
  private route: { x: number; y: number }[] = [];
  private plots: PlotView[] = [];
  /** The chickens' trough and nest, and the bubble above it when it can be used. */
  private trough: { g: Baked; marker: Baked; y: number } | null = null;
  private horseTrough: { g: Baked; marker: Baked; y: number } | null = null;
  private bubble?: Phaser.GameObjects.Container;
  /** In the kitchen: Koekie, the picture over the next place to go, and the food that hops while someone is busy there. */
  private helper: { g: Baked; x: number; y: number; walkT: number } | null = null;
  /** In the kitchen: the plates that wait to be washed. */
  private plates: Baked | null = null;
  private nextSign: { g: Baked; ring: Phaser.GameObjects.Graphics; x: number; y: number } | null = null;
  private marker!: Phaser.GameObjects.Graphics;
  private highlight!: Phaser.GameObjects.Graphics;
  private tickTimer = 0;
  /** The field tile (and tool) the farmer last stood on, so each step acts once. */
  private walkKey = '';
  /** What the farmer is holding, drawn beside them. */
  private held!: Phaser.GameObjects.Graphics;
  private heldSig = '';
  private open: Unlocks = { bridge: false, greenhouse: false };
  /** Which map this scene shows: the farm, or the Forest (the woods). */
  mapId: MapId = 'farm';
  private props: Prop[] = PROPS;
  /** True while fading out to another map, so the farmer is not taken off the family's screens. */
  private switching = false;
  /** "In the Forest: Mia" beside each way out, so you know who is on the map it leads to. */
  private awayTags: { to: MapId; tag: Phaser.GameObjects.Text }[] = [];
  /** Things to hit in the woods, and the time until this farmer's next attack. */
  private targets: Target[] = [];
  private atkCd = 0;
  /** The monsters (in the woods only), arrows in flight towards them, and this farmer's health timers. */
  private mobs: WoodsMonsters | null = null;
  private arrows: { g: Phaser.GameObjects.Graphics; mob: Mob; dmg: number }[] = [];
  /** Seconds this farmer can't be bumped again (they blink), and since the last bump. */
  private invuln = 0;
  private sinceHit = 99;
  private regenT = 0;
  private fainted = false;
  private clearing = false;
  /** The seed of the forest shown now, its ground picture and its trees, and what to do once it is known. */
  private forest = 0;
  private woodsGround: Baked | null = null;
  private woodsTrees: Baked[] = [];
  private reveal: (() => void) | null = null;
  /** Texture pixels per world unit for baked art, from the camera zoom. */
  private res = 2;
  /**
   * Joystick walking: where the finger went down (the circle's middle) and where it is now, in screen pixels.
   * Until the finger moves a little it may still be a tap on something, like a plot or the well.
   */
  private stick: { id: number; sx: number; sy: number; x: number; y: number; t0: number; moved: boolean } | null = null;
  private stickG!: Phaser.GameObjects.Graphics;

  constructor() {
    super('Farm');
  }

  private get ui() {
    return this.scene.get('UI') as UIScene;
  }

  private get onFarm() {
    return this.mapId === 'farm';
  }

  private get inKitchen() {
    return this.mapId === 'kitchen';
  }

  private get inWoods() {
    return this.mapId === 'woods';
  }

  create(data?: { x?: number; y?: number; cheer?: string; map?: MapId; arrived?: boolean; from?: MapId }) {
    this.mapId = data?.map ?? 'farm';
    store.setMap(this.mapId);
    this.switching = false;
    this.open = store.unlocks();
    this.ground = this.onFarm ? buildGround(this.open) : this.inWoods ? buildWoods((this.forest = forestSeed(store.remote?.code ?? null))) : this.inKitchen ? buildKitchen() : buildPalace(this.open);
    this.props = this.onFarm ? propsFor(this.open) : this.inWoods ? WOODS_PROPS : this.inKitchen ? KITCHEN_PROPS : palaceProps(this.open);
    this.animals = [];
    this.plots = [];
    this.trough = null;
    this.horseTrough = null;
    this.helper = null;
    this.nextSign = null;
    this.plates = null;
    this.target = null;
    this.job = null;
    this.walkKey = '';
    this.targets = [];
    this.atkCd = 0;
    this.arrows = [];
    this.invuln = 0;
    this.sinceHit = 99;
    this.fainted = false;
    this.clearing = false;
    this.mobs = null;
    this.reveal = null;
    this.woodsGround = null;
    this.woodsTrees = [];
    this.stick = null;
    this.near = null;
    this.walked = false;
    this.leaving = null;
    this.stuckT = 0;
    this.route = [];

    // Everything that stands still is drawn once into a texture (see art/bake.ts): far cheaper on phones.
    // The camera zoom is set first, so the art is baked as sharp as it is shown.
    this.fitCamera();
    const res = (this.res = resFor(this.cameras.main.zoom));
    if (this.inWoods) this.drawForest();
    else {
      const groundKey = `ground:${this.mapId}:${unlockSig(this.open)}`;
      const ground = baked(this, groundKey, this.inKitchen ? ROOM_BOX : { x: 0, y: 0, w: MAP_W * T, h: MAP_H * T }, res, (g) => {
        if (this.onFarm) drawGround(g, this.ground);
        else if (this.inKitchen) drawRoom(g);
        else drawPalaceGround(g, this.ground);
      }).setDepth(-10);
      // The ground is the one big texture: let it go with the map, so two maps never sit in memory together
      this.events.once('shutdown', () => this.textures.remove(ground.art));
    }
    this.highlight = this.add.graphics().setDepth(-4);

    // Field plots, redrawn from the farm state
    for (const f of !this.onFarm ? [] : this.open.bridge ? [FIELD, MEADOW_FIELD] : [FIELD]) {
      for (let y = f.y; y < f.y + f.h; y++) {
        for (let x = f.x; x < f.x + f.w; x++) {
          const crop = new Baked(this, x * T, y * T).setDepth(y * T + T * 0.5);
          const marker = new Baked(this, x * T, y * T).setDepth(9000);
          this.plots.push({ tx: x, ty: y, crop, marker, sig: '' });
        }
      }
    }
    this.refreshPlots();
    const onChange = () => {
      // Asleep under a mini game: catch up when it wakes
      if (this.sys.isSleeping()) return;
      // A family project opened a new part of the farm (maybe on someone else's phone): rebuild the map.
      const u = store.unlocks();
      if (!this.inWoods && unlockSig(u) !== unlockSig(this.open)) {
        const fresh = PROJECTS.filter((p) => u[p.id] && !this.open[p.id]).pop();
        const cheer = fresh ? `${fresh.name} is finished! ${fresh.reward}.` : '';
        this.scene.restart({ map: this.mapId, x: this.player.x, y: this.player.y, cheer });
        return;
      }
      this.refreshPlots();
      this.refreshTrough();
      this.refreshHorseTrough();
      this.cats?.sync();
    };
    store.on('change', onChange);

    if (!this.inWoods) this.plantTrees();
    if (this.onFarm && !this.open.bridge) {
      // The overgrown meadow across the river
      for (let y = 1; y < MAP_H - 1; y += 2) {
        this.tree(28.3 * T, y * T, hash(y, 9)).setDepth((y + 1) * T);
      }
    }

    for (const p of this.props) {
      if (p.kind === 'trough') {
        const g = new Baked(this, p.x * T, p.y * T).setDepth((p.y + p.h) * T - 2);
        this.trough = { g, marker: new Baked(this, p.x * T, p.y * T).setDepth(9000), y: p.y * T };
        this.refreshTrough();
        continue;
      }
      if (p.kind === 'horsetrough') {
        const g = new Baked(this, p.x * T, p.y * T).setDepth((p.y + p.h) * T - 2);
        this.horseTrough = { g, marker: new Baked(this, p.x * T, p.y * T).setDepth(9000), y: p.y * T };
        this.refreshHorseTrough();
        continue;
      }
      const fixed = p.kind === 'greenhouse' && this.open.greenhouse;
      // The palace's tower roofs and flags reach high above it
      const up = p.kind === 'palace' ? T * 2.8 : T * 1.5;
      const box = { x: -T, y: -up, w: (p.w + 2) * T, h: p.h * T + up + T * 0.5 };
      const g = baked(this, `prop:${this.mapId}:${p.kind}:${p.x}:${p.y}:${p.w}:${p.h}:${fixed}`, box, res, (gr) => (this.inKitchen ? drawKitchenProp(gr, p) : drawProp(gr, p, fixed)), p.x * T, p.y * T);
      g.setDepth((p.y + p.h) * T - 2);
      if (p.kind === 'dummy') this.targets.push({ x: (p.x + 0.5) * T, y: (p.y + 0.5) * T, g, homeX: g.x });
    }
    // Who is on the other maps, shown by each way out
    this.awayTags = this.props.filter((p) => p.kind === 'post' && p.to).map((p) => ({ to: p.to!, tag: this.makeAwayTag((p.x + 0.5) * T, p.y * T - T * 0.35) }));
    // The farmhouse door, from both sides
    if (this.onFarm) this.awayTags.push({ to: 'kitchen', tag: this.makeAwayTag((HOUSE_DOOR.col + 0.5) * T, (HOUSE_DOOR.row - 1.45) * T) });
    if (this.inKitchen) {
      this.awayTags.push({ to: 'farm', tag: this.makeAwayTag((KITCHEN_DOOR_COL + 0.5) * T, (MAP_H - 1.15) * T) });
      this.buildKitchenBits();
    } else this.leaveBaking();
    if (this.onFarm) {
      this.buildFarmBits();
      const cats = (this.cats = new FarmCats(this, this.ground, res));
      this.events.once('shutdown', () => {
        cats.destroy();
        if (this.cats === cats) this.cats = null;
      });
    } else if (this.inWoods) {
      // On a family farm the monsters are shared through the database
      const net = store.remote ? new WildsNet(store.remote) : null;
      this.mobs = new WoodsMonsters(
        this,
        this.ground,
        {
          forest: (seed) => this.growForest(seed),
          bump: (m) => this.bumped(m),
          beaten: (m) => this.beaten(m),
          bossWakes: () => this.bossWakes(),
          cleared: () => this.woodsCleared(),
        },
        net,
      );
      net?.start();
      this.events.once('shutdown', () => {
        this.mobs?.destroy();
        net?.stop();
      });
    }
    // Music for this map. It rests while a mini game is open on top (they have their own sounds).
    music.play(this.inWoods ? 'woods' : 'farm');
    const onPause = () => music.stop();
    const onMusicResume = () => {
      if (!this.inWoods) music.play('farm');
      else if (this.mobs && !this.clearing) music.play(this.mobs.bossAwake ? 'boss' : 'woods');
    };
    this.events.on('pause', onPause);
    this.events.on('resume', onMusicResume);
    this.events.once('shutdown', () => {
      music.stop();
      this.events.off('pause', onPause);
      this.events.off('resume', onMusicResume);
    });

    const look = loadLook();
    this.player = new CritterSprite(this, data?.x ?? SPAWN.x * T, data?.y ?? SPAWN.y * T, CRITTERS[look.critter], SCARVES[look.scarf], T * 1.15);
    if (data?.arrived && data.from) {
      // Face into the map, away from the edge just walked through
      const side = arriveAt(this.mapId, data.from).side;
      const dx = side === 'left' ? T : side === 'right' ? -T : 0;
      const dy = side === 'top' ? T : side === 'bottom' ? -T : 0;
      this.player.lookAt(this.player.x + dx, this.player.y + dy);
    }
    this.marker = this.add.graphics().setDepth(-5);
    this.held = this.add.graphics();
    this.heldSig = '';

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('up,down,left,right,w,a,s,d') as FarmScene['keys'];
    kb.on('keydown-SPACE', () => this.actInFront());
    kb.on('keydown-E', () => this.actInFront());
    // The joystick is drawn in screen space, on top of the farm
    this.stickG = this.add.graphics().setScrollFactor(0).setDepth(40000);
    // A second finger, so a button (like the Sword) can be pressed while the other thumb walks
    if (this.input.manager.pointersTotal < 3) this.input.addPointer(1);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (settings.walk === 'stick') this.stickDown(p);
      else this.onTap(p);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (settings.walk === 'stick') return this.stickMove(p);
      if (!p.isDown || this.job || this.ui.isPointerOverUI(p)) return;
      const w = this.toWorld(p);
      this.setTarget(w.x, w.y);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.stickUp(p));
    this.input.on('pointerupoutside', (p: Phaser.Input.Pointer) => this.stickUp(p));

    const cam = this.cameras.main;
    cam.startFollow(this.player.g, true, 0.12, 0.12);
    this.fitCamera();
    const onResize = () => this.fitCamera();
    this.scale.on('resize', onResize);
    const onMembers = () => this.syncOthers();
    store.on('members', onMembers);
    const onEmote = (e: string) => {
      this.myBubble = this.emoteBubble(this.myBubble, e);
      sfx.pop();
    };
    store.on('emote', onEmote);
    this.events.once('shutdown', () => store.off('emote', onEmote));
    this.syncOthers();
    this.events.once('shutdown', () => {
      this.scale.off('resize', onResize);
      store.off('change', onChange);
      store.off('members', onMembers);
      // Going to another map keeps this farmer on the family's screens: the new map shares where they are next
      if (!this.switching) store.sendPos(null, true);
      this.others.forEach((o) => this.dropOther(o));
      this.others.clear();
    });
    const onResume = () => onChange();
    this.events.on('wake', onResume);
    this.events.once('shutdown', () => this.events.off('wake', onResume));

    this.scene.launch('UI');
    if (data?.arrived) {
      if (this.mobs && !this.mobs.ready) {
        // Stay dark until the family's forest is known, so it never changes in view (but not for long)
        cam.fadeOut(1, 0, 0, 0);
        this.reveal = () => {
          this.reveal = null;
          if (!this.switching) cam.fadeIn(300, 0, 0, 0);
        };
        this.time.delayedCall(1500, () => this.reveal?.());
      } else cam.fadeIn(300, 0, 0, 0);
      const name = MAP_NAME[this.mapId];
      this.time.delayedCall(250, () => this.toast(name, this.player.x, this.player.y - T * 1.4));
    }
    if (data?.cheer) {
      const msg = data.cheer;
      this.time.delayedCall(400, () => {
        sfx.catch();
        this.toast(msg, this.player.x, this.player.y - T * 1.6);
        this.burst(this.player.x, this.player.y - T, C.gold);
      });
    }
  }

  /** The farm's two pens and their animals. */
  private buildFarmBits() {
    const pen = { x: (PEN.x - 1) * T, y: (PEN.y - 1) * T, w: (PEN.w + 2) * T, h: (PEN.h + 2) * T };
    baked(this, 'penFence', pen, this.res, drawPenFence).setDepth(PEN.y * T + 2);
    // The front fence stands in front of the animals
    baked(this, 'penFront', pen, this.res, drawPenFront).setDepth((PEN.y + PEN.h) * T);

    const stable = { x: (HORSE_PEN.x - 1) * T, y: (HORSE_PEN.y - 1) * T, w: (HORSE_PEN.w + 2) * T, h: (HORSE_PEN.h + 2) * T };
    baked(this, 'horseFence', stable, this.res, (g) => drawPenFence(g, HORSE_PEN)).setDepth(HORSE_PEN.y * T + 2);
    baked(this, 'horseFront', stable, this.res, (g) => drawPenFront(g, HORSE_PEN)).setDepth((HORSE_PEN.y + HORSE_PEN.h) * T);
    HORSES.forEach((h, i) => {
      this.animals.push({
        g: new Baked(this),
        kind: h.id,
        x: (HORSE_PEN.x + [1.2, 3.8, 2.2][i]) * T,
        y: (HORSE_PEN.y + [1.5, 2.4, 3.6][i]) * T,
        vx: 0,
        vy: 0,
        wait: 1 + Math.random() * 3,
        walkT: 0,
        frame: -1,
        graze: i === 2,
      });
    });

    for (let i = 0; i < 6; i++) {
      this.animals.push({
        g: new Baked(this),
        kind: i < 4 ? 'chicken' : 'sheep',
        x: (PEN.x + 0.6 + Math.random() * (PEN.w - 1.2)) * T,
        y: (PEN.y + 0.8 + Math.random() * (PEN.h - 1.2)) * T,
        vx: 0,
        vy: 0,
        wait: Math.random() * 2,
        walkT: 0,
        frame: -1,
      });
    }
  }

  private makeAwayTag(x: number, y: number) {
    return this.add
      .text(x, y, '', {
        fontFamily: FONT,
        fontSize: '10px',
        fontStyle: '700',
        color: hex(C.cream),
        backgroundColor: 'rgba(43,33,24,0.78)',
        padding: { x: 5, y: 2 },
        align: 'center',
        resolution: DPR * 2.5,
      })
      .setOrigin(0.5, 1)
      .setDepth(10000)
      .setVisible(false);
  }

  /** Fade out and walk onto the other map, arriving on its path by the way back. */
  private goMap(map: MapId, force = false) {
    if (this.switching || (this.ui.panelOpen && !force)) return;
    this.switching = true;
    this.target = null;
    this.job = null;
    this.marker.clear();
    this.highlight.clear();
    sfx.tap();
    const from = this.mapId;
    const to = arriveAt(map, from);
    const cam = this.cameras.main;
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart({ map, x: to.x * T, y: to.y * T, arrived: true, from }));
    cam.fadeOut(300, 0, 0, 0);
  }

  /** The family starts baking together: everyone goes to the kitchen, from wherever they are. */
  toKitchen() {
    if (!this.inKitchen) this.goMap('kitchen', true);
  }

  /** On the path, at the edge of the map: time to go to the other map. */
  private checkExit() {
    if (this.switching) return;
    const { x, y } = this.player;
    const row = Math.floor(y / T);
    const col = Math.floor(x / T);
    for (const e of EXITS) {
      if (e.map !== this.mapId) continue;
      const out =
        e.side === 'left' ? row === e.at && x < EXIT_EDGE
        : e.side === 'right' ? row === e.at && x > MAP_W * T - EXIT_EDGE
        : e.side === 'door' ? col === e.at && y < (e.row! + 0.3) * T && y > e.row! * T && this.walked && this.player.facing.y < 0
        : e.side === 'top' ? col === e.at && y < EXIT_EDGE
        : col === e.at && y > MAP_H * T - EXIT_EDGE;
      if (out) return this.goMap(e.to);
    }
  }

  /** A tree, baked once per size (the variant is rounded to 16 sizes, too small a step to see). */
  private tree(x: number, y: number, variant: number) {
    const v = Math.round(variant * 16) / 16;
    return baked(this, `tree:${v}`, { x: -T * 0.5, y: -T * 0.5, w: T * 2, h: T * 2 }, this.res, (g) => drawTree(g, v), x, y);
  }

  /** A tree on every tree tile of this map. */
  private plantTrees() {
    const trees: Baked[] = [];
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        if (this.ground[y][x] !== 'T') continue;
        trees.push(this.tree(x * T, y * T - T * 0.25, hash(x * 3, y * 5)).setDepth((y + 1) * T));
      }
    }
    return trees;
  }

  /** Draw this round's forest: its ground and its trees, instead of the one shown before. */
  private drawForest() {
    const old = this.woodsGround;
    if (old) {
      const art = old.art;
      old.destroy();
      this.textures.remove(art);
    } else this.events.once('shutdown', () => this.woodsGround && this.textures.remove(this.woodsGround.art));
    this.woodsTrees.forEach((t) => t.destroy());
    this.woodsGround = baked(this, `ground:woods:${this.forest}`, { x: 0, y: 0, w: MAP_W * T, h: MAP_H * T }, this.res, (g) => drawWoodsGround(g, this.ground)).setDepth(-10);
    this.woodsTrees = this.plantTrees();
  }

  /** The round is known: change to its forest, if that is not the one already here. */
  private growForest(seed: number) {
    if (seed !== this.forest) {
      this.forest = seed;
      // The same rows, filled again: the monsters look at this ground too
      buildWoods(seed).forEach((row, y) => (this.ground[y] = row));
      this.drawForest();
      this.target = null;
      this.job = null;
      this.route = [];
      // A tree may have grown where the farmer stands: back to the campfire
      if (this.player?.g.active && this.blocked(this.player.x, this.player.y)) this.toCampfire();
    }
    this.reveal?.();
  }

  private toCampfire() {
    const fire = WOODS_PROPS.find((p) => p.kind === 'campfire')!;
    this.player.x = (fire.x + 0.5) * T;
    this.player.y = (fire.y + 1.6) * T;
  }

  private fitCamera() {
    const cam = this.cameras.main;
    const { width, height } = this.scale;
    cam.setSize(width, height);
    // Show about 11 tiles of height, but never fewer than 9 tiles across (portrait phones).
    cam.setZoom(Math.min(height / (11 * T), width / (9 * T)));
    if (!this.inKitchen) {
      cam.setBounds(0, 0, MAP_W * T, MAP_H * T);
      return;
    }
    // The kitchen is a small room: where the screen is bigger, it sits in the middle with dark around it
    cam.setBackgroundColor(0x3b2a20);
    const w = Math.max(ROOM_BOX.w, width / cam.zoom);
    // Room above the back wall, so the buttons at the top never hide the book and the oven
    const over = Math.max(u(66) / cam.zoom, (height / cam.zoom - ROOM_BOX.h) / 2);
    cam.setBounds(ROOM_BOX.x - (w - ROOM_BOX.w) / 2, ROOM_BOX.y - over, w, Math.max(ROOM_BOX.h + over, height / cam.zoom));
  }

  // ---------- Family members on the farm ----------

  /** Add, update or remove the farmers of family members who are on the farm right now. */
  private syncOthers() {
    const here = new Set<string>();
    const away = store.othersAround().filter((m) => mapOf(m) !== this.mapId);
    for (const { to, tag } of this.awayTags) {
      // The way home to the farm shows everyone who is away from here; other ways show the map they lead to
      const lines = (Object.keys(AWAY_ON) as MapId[])
        .filter((map) => map !== this.mapId && (map === to || to === 'farm'))
        .map((map) => {
          const names = away.filter((m) => mapOf(m) === map).map((m) => m.name);
          return names.length ? `${AWAY_ON[map]}:\n${names.slice(0, 3).join(', ')}${names.length > 3 ? '…' : ''}` : '';
        })
        .filter(Boolean);
      tag.setText(lines.join('\n')).setVisible(lines.length > 0);
    }
    for (const m of store.othersOnMap(this.mapId)) {
      here.add(m.uid);
      const crit = CRITTERS[m.critter] ?? CRITTERS[0];
      const scarf = SCARVES[m.scarf] ?? SCARVES[0];
      const look = `${m.critter}|${m.scarf}|${m.name}`;
      const o = this.others.get(m.uid);
      // A copy of the game from before the fence was solid can still share a spot inside the pen
      const { x: tx, y: ty } = this.aroundPen(m.pos!.x * T, m.pos!.y * T);
      if (!o) {
        const sprite = new CritterSprite(this, tx, ty, crit, scarf, T * 1.15);
        const tag = this.makeTag(m);
        // An emoji from before they came into view is old news
        this.others.set(m.uid, { sprite, tag, tx, ty, look, held: this.add.graphics(), heldCode: m.pos!.t ?? '', heldSig: '', bubble: null, emoteAt: m.emote?.at ?? 0, atk: m.pos!.a ?? '', hp: m.pos!.h ?? null });
        sprite.g.setAlpha(0);
        this.tweens.add({ targets: [sprite.g, tag], alpha: 1, duration: 400 });
      } else {
        o.tx = tx;
        o.ty = ty;
        o.heldCode = m.pos!.t ?? '';
        o.hp = m.pos!.h ?? null;
        const tagText = this.tagText(m);
        if (o.tag.text !== tagText) o.tag.setText(tagText);
        const a = m.pos!.a ?? '';
        if (a && a !== o.atk) this.playOtherAttack(o, a);
        o.atk = a;
        const em = m.emote;
        if (em && em.at !== o.emoteAt) {
          o.emoteAt = em.at;
          if (EMOTES.includes(em.e) && Math.abs(store.now() - em.at) < EMOTE_MS) {
            o.bubble = this.emoteBubble(o.bubble, em.e);
            sfx.pop();
          }
        }
        if (o.look !== look) {
          o.look = look;
          o.sprite.setLook(crit, scarf);
          o.tag.setText(this.tagText(m));
        }
      }
    }
    for (const [uid, o] of this.others) {
      if (here.has(uid)) continue;
      this.others.delete(uid);
      this.tweens.add({ targets: [o.sprite.g, o.tag], alpha: 0, duration: 400, onComplete: () => this.dropOther(o) });
    }
  }

  private makeTag(m: Member) {
    return this.add
      .text(0, 0, m.name, {
        fontFamily: FONT,
        fontSize: '10px',
        fontStyle: '700',
        color: hex(C.ink),
        backgroundColor: 'rgba(255,248,234,0.9)',
        padding: { x: 4, y: 1 },
        resolution: DPR * 2.5,
      })
      .setOrigin(0.5, 1)
      .setAlpha(0);
  }

  private dropOther(o: Other) {
    o.sprite.destroy();
    o.tag.destroy();
    o.held.destroy();
    o.bubble?.destroy();
  }

  /** Walk each family member smoothly toward the last spot their device shared. */
  private updateOthers(dt: number) {
    for (const o of this.others.values()) {
      const sp = o.sprite;
      const far = Math.hypot(o.tx - sp.x, o.ty - sp.y);
      const to = this.onFarm ? headFor(ALL_WALLS, PEN_CORNERS, sp.x, sp.y, { x: o.tx, y: o.ty }) : { x: o.tx, y: o.ty };
      const dx = to.x - sp.x;
      const dy = to.y - sp.y;
      const d = Math.hypot(dx, dy);
      let mx = 0;
      let my = 0;
      if (far > T * 5) {
        sp.x = o.tx; // far behind (for example after a pause): jump there
        sp.y = o.ty;
      } else if (far > 2 && d > 0) {
        // A little faster than walking, so they catch up between updates.
        const step = Math.min(d, WALK_SPEED * T * 1.25 * dt);
        mx = dx / d;
        my = dy / d;
        sp.x += mx * step;
        sp.y += my * step;
      }
      sp.move(mx, my, dt);
      o.tag.setPosition(sp.x, sp.y - T * 1.05).setDepth(sp.y + 1);
      this.drawOtherHeld(o);
      o.bubble?.setPosition(sp.x, sp.y - T * 1.55).setDepth(10001 + sp.y);
    }
  }

  // ---------- Field drawing ----------

  private refreshPlots() {
    for (const v of this.plots) {
      const p = store.plot(v.tx, v.ty);
      if (!p) continue;
      const sig = `${p.crop}|${p.stage}|${p.wateredAt != null}`;
      if (sig === v.sig) continue;
      v.sig = sig;
      const res = this.res;
      const box = { x: -T * 0.5, y: -T, w: T * 2, h: T * 2 };
      const { crop, stage } = p;
      const wet = p.wateredAt != null;
      if (crop) v.crop.show(`crop:${crop}:${stage}:${wet}`, box, res, (g) => drawCrop(g, crop, stage, wet));
      else v.crop.hide();
      if (crop && stage < 2 && !wet) v.marker.show('needsWater', box, res, (g) => drawDrop(g, T * 0.78, T * 0.12, 14));
      else if (crop && stage === 2) {
        v.marker.show('ready', box, res, (g) => {
          g.fillStyle(C.white, 0.95);
          g.fillCircle(T * 0.82, T * 0.12, 3);
          g.fillCircle(T * 0.7, T * 0.02, 2);
          g.fillStyle(C.gold, 1);
          g.fillCircle(T * 0.9, T * 0.02, 2.2);
        });
      } else v.marker.hide();
    }
  }

  /** Corn in the trough, eggs in the nest, and a bubble above when the chickens want corn or there are eggs to find. */
  private refreshTrough() {
    const t = this.trough;
    if (!t) return;
    const state = store.hens();
    const eggs = Math.min(4, store.eggsLeft());
    t.g.show(`trough:${state}:${eggs}`, { x: -T * 0.5, y: -T * 0.5, w: T * 3, h: T * 2 }, this.res, (g) => drawTrough(g, state, eggs));
    if (state === 'eating') {
      t.marker.hide();
      return;
    }
    const x = state === 'eggs' ? T * 1.5 : T * 0.52;
    t.marker.show(`trough:want:${state}`, { x: -T * 0.5, y: -T, w: T * 3, h: T * 2 }, this.res, (g) => {
      g.fillStyle(C.cream, 0.95);
      g.fillCircle(x, -T * 0.16, 13);
      g.fillTriangle(x - 5, -T * 0.16 + 11, x + 5, -T * 0.16 + 11, x, -T * 0.16 + 18);
      if (state === 'hungry') drawCob(g, x, -T * 0.16, 20);
      else {
        g.fillStyle(C.strawLine, 1);
        g.fillEllipse(x, -T * 0.16, 13, 17);
        g.fillStyle(0xf3dcc0, 1);
        g.fillEllipse(x, -T * 0.16, 11, 15);
      }
    });
  }

  /** The horses' trough, with a bubble above it: a horseshoe when there is a horse to ride, a carrot when they are all hungry. */
  private refreshHorseTrough() {
    const t = this.horseTrough;
    if (!t) return;
    const fed = HORSES.some((h) => store.rideLeft(h.id) > 0);
    t.g.show(`horsetrough:${fed}`, { x: -T * 0.5, y: -T * 0.5, w: T * 3, h: T * 2 }, this.res, (g) => drawHorseTrough(g, fed));
    t.marker.show(`horsetrough:want:${fed}`, { x: -T * 0.5, y: -T, w: T * 3, h: T * 2 }, this.res, (g) => {
      const y = -T * 0.16;
      g.fillStyle(C.cream, 0.95);
      g.fillCircle(T, y, 13);
      g.fillTriangle(T - 5, y + 11, T + 5, y + 11, T, y + 18);
      if (fed) return drawShoe(g, T, y, 7);
      g.fillStyle(C.leaf, 1);
      g.fillTriangle(T - 6, y - 9, T - 1, y - 9, T, y - 2);
      g.fillTriangle(T + 6, y - 9, T + 1, y - 9, T, y - 2);
      g.fillStyle(C.carrot, 1);
      g.fillTriangle(T - 5, y - 3, T + 5, y - 3, T, y + 10);
    });
  }

  /** The trough: give the chickens corn, or look for the eggs they laid. */
  private useTrough(p: Prop) {
    const x = (p.x + p.w / 2) * T;
    const y = p.y * T - T * 0.4;
    if (store.hens() !== 'hungry') return this.useFedPen(x, y);
    const n = store.feedHens();
    if (!n) return this.sayHungry();
    sfx.plant();
    this.toast(`Yum! ${n} corn for the chickens`, x, y);
    this.burst((p.x + 0.5) * T, (p.y + 0.5) * T, C.corn);
  }

  /** The pen: Egg Hunt, once every chicken has had its corn and laid. */
  private usePen() {
    if (store.hens() === 'hungry') return this.sayHungry();
    this.useFedPen((PEN.x + PEN.w / 2) * T, (PEN.y + 0.8) * T);
  }

  private useFedPen(x: number, y: number) {
    if (store.hens() === 'eggs') this.goMini('Eggs');
    else this.toast(`Yum! Eggs in ${fmt(store.eggSeconds())}`, x, y);
  }

  private sayHungry() {
    const have = store.s.store.corn;
    this.ui.say(
      have >= HENS
        ? `The chickens are hungry! Tap their trough to give them ${HENS} corn.`
        : `The chickens are hungry! Give them ${HENS} corn first. You have ${have}.`,
    );
  }

  // ---------- Tapping and doing ----------

  private propAt(wx: number, wy: number): Prop | undefined {
    return this.props.find((p) => wx >= p.x * T && wx <= (p.x + p.w) * T && wy >= p.y * T - T * 0.5 && wy <= (p.y + p.h) * T);
  }

  /**
   * Where on the farm a finger or mouse is. Worked out from the camera every time:
   * Phaser only fills in pointer.worldX when the tap hits an interactive object, so
   * on open ground it held screen pixels and taps landed in the wrong place.
   */
  private toWorld(p: Phaser.Input.Pointer) {
    return this.cameras.main.getWorldPoint(p.x, p.y);
  }

  /** Tap to walk: tap a thing to walk to it and use it, or open ground to walk there. */
  private onTap(p: Phaser.Input.Pointer) {
    unlockAudio();
    if (this.ui.isPointerOverUI(p)) return;
    if (this.tapThing(p.x, p.y)) return;
    const { x: wx, y: wy } = this.toWorld(p);
    this.near = null;
    this.job = null;
    this.highlight.clear();
    this.setTarget(wx, wy);
  }

  /** If there is something to use at this spot on the screen, walk over and use it. False on open ground. */
  private tapThing(sx: number, sy: number) {
    const { x: wx, y: wy } = this.cameras.main.getWorldPoint(sx, sy);
    // Just missed a button: don't pick a cat that sits behind them
    if (this.ui.isBetweenButtons(sx, sy) && this.cats?.catAt(wx, wy)) return true;
    const tx = Math.floor(wx / T);
    const ty = Math.floor(wy / T);
    // Cats and their gifts come first: they sit in front of everything else
    const gift = this.cats?.giftAt(wx, wy);
    if (gift) {
      const at = this.cats!.giftSpot(gift);
      this.startJob({ kind: 'gift', id: gift, rect: { x: at.x - T * 0.2, y: at.y - T * 0.35, w: T * 0.4, h: T * 0.4 } });
      return true;
    }
    const cat = this.cats?.catAt(wx, wy);
    const at = cat && this.cats!.where(cat);
    if (cat && at) {
      // The cat waits while the farmer walks over (see `held`)
      this.startJob({ kind: 'cat', id: cat, rect: { x: at.x - T * 0.35, y: at.y - T * 0.5, w: T * 0.7, h: T * 0.55 } });
      return true;
    }
    const prop = this.propAt(wx, wy);
    if (prop) this.startJob({ kind: 'prop', prop, rect: { x: prop.x * T, y: prop.y * T, w: prop.w * T, h: prop.h * T } });
    else if (this.onFarm && store.plot(tx, ty)) this.startJob({ kind: 'plot', tx, ty, rect: { x: tx * T, y: ty * T, w: T, h: T } });
    else if (this.ground[ty]?.[tx] === 'b') {
      const sign = PROPS.find((q) => q.kind === 'sign')!;
      this.startJob({ kind: 'prop', prop: sign, rect: { x: tx * T, y: ty * T, w: T, h: T } });
    } else if (this.ground[ty]?.[tx] === 'w') this.startJob({ kind: 'pond', rect: { x: tx * T, y: ty * T, w: T, h: T } });
    else if (this.onFarm && this.ground[ty]?.[tx] === 'N') {
      const p = inHorsePen(tx) ? HORSE_PEN : PEN;
      const rect = { x: p.x * T, y: p.y * T, w: p.w * T, h: p.h * T };
      this.startJob(p === PEN ? { kind: 'pen', rect } : { kind: 'horses', rect });
    }
    else return false;
    return true;
  }

  // ---------- Joystick walking ----------

  /** A finger goes down: the joystick circle appears right there. */
  private stickDown(p: Phaser.Input.Pointer) {
    unlockAudio();
    if (this.stick || this.switching || this.ui.isPointerOverUI(p)) return;
    this.stick = { id: p.id, sx: p.x, sy: p.y, x: p.x, y: p.y, t0: this.time.now, moved: false };
  }

  private stickMove(p: Phaser.Input.Pointer) {
    const s = this.stick;
    if (!s || p.id !== s.id) return;
    s.x = p.x;
    s.y = p.y;
    const dx = s.x - s.sx;
    const dy = s.y - s.sy;
    const d = Math.hypot(dx, dy);
    if (!s.moved && d > u(STICK_DEAD)) {
      // Walking now: drop any walk-to-and-use that was going on
      s.moved = true;
      this.target = null;
      this.job = null;
      this.marker.clear();
      this.highlight.clear();
    }
    // Pulled past the edge: the circle follows the finger
    const R = u(STICK_R);
    if (d > R) {
      s.sx += (dx / d) * (d - R);
      s.sy += (dy / d) * (d - R);
    }
  }

  /** The finger lifts. A quick tap that did not move still uses the thing under it. */
  private stickUp(p: Phaser.Input.Pointer) {
    const s = this.stick;
    if (!s || p.id !== s.id) return;
    this.stick = null;
    this.stickG.clear();
    if (!s.moved && this.time.now - s.t0 < TAP_MS && !this.ui.panelOpen && !this.switching) {
      this.tapThing(s.sx, s.sy);
    }
  }

  /** Which way (and how hard, 0 to 1) the joystick is pushed. */
  private stickDir() {
    const s = this.stick;
    if (!s || !s.moved) return null;
    const dx = s.x - s.sx;
    const dy = s.y - s.sy;
    const d = Math.hypot(dx, dy);
    const dead = u(STICK_DEAD);
    if (d <= dead) return { x: 0, y: 0 };
    // Most of the circle is full speed, so small hands do not have to stretch
    const pace = Math.min(1, (d - dead) / (u(STICK_R) * 0.6 - dead));
    return { x: (dx / d) * pace, y: (dy / d) * pace };
  }

  /** Draw the joystick circle and knob where the finger is (screen pixels, undoing the camera zoom). */
  private drawStick() {
    const g = this.stickG;
    g.clear();
    const s = this.stick;
    if (!s || (!s.moved && this.time.now - s.t0 < 120)) return;
    const cam = this.cameras.main;
    const z = cam.zoom;
    const cx = cam.width / 2;
    const cy = cam.height / 2;
    const at = (x: number, y: number) => ({ x: cx + (x - cx) / z, y: cy + (y - cy) / z });
    const b = at(s.sx, s.sy);
    const R = u(STICK_R) / z;
    let kx = s.x - s.sx;
    let ky = s.y - s.sy;
    const d = Math.hypot(kx, ky);
    if (d > u(STICK_R)) {
      kx = (kx / d) * u(STICK_R);
      ky = (ky / d) * u(STICK_R);
    }
    const k = at(s.sx + kx, s.sy + ky);
    g.fillStyle(C.ink, 0.22);
    g.fillCircle(b.x, b.y, R);
    g.lineStyle(u(3) / z, C.cream, 0.85);
    g.strokeCircle(b.x, b.y, R);
    g.fillStyle(0x000000, 0.18);
    g.fillCircle(k.x, k.y + u(3) / z, R * 0.45);
    g.fillStyle(C.cream, 0.95);
    g.fillCircle(k.x, k.y, R * 0.45);
  }

  /** Walk to the nearest spot beside the thing, then do it. */
  private startJob(job: Job) {
    this.job = job;
    this.near = null;
    this.stuckT = 0;
    const r = job.rect;
    if (job.kind === 'prop' && job.prop.kind === 'house') {
      // Straight to the door
      this.setTarget((HOUSE_DOOR.col + 0.5) * T, (HOUSE_DOOR.row + 0.4) * T);
    } else if (job.kind === 'plot') {
      // Field tiles can be walked on: stand just below the tile so the crop stays visible.
      this.setTarget(r.x + r.w / 2, r.y + r.h + T * 0.15);
    } else {
      const px = Phaser.Math.Clamp(this.player.x, r.x, r.x + r.w);
      const py = Phaser.Math.Clamp(this.player.y, r.y, r.y + r.h);
      const dx = this.player.x - px;
      const dy = this.player.y - py;
      const d = Math.hypot(dx, dy) || 1;
      const spot = { x: px + (dx / d) * T * 0.55, y: py + (dy / d) * T * 0.55 };
      this.setTarget(...(job.kind === 'pen' ? atFence(PEN_WALLS, spot) : job.kind === 'horses' ? atFence(HORSE_WALLS, spot) : ([spot.x, spot.y] as const)));
    }
    this.highlight.clear();
    this.highlight.lineStyle(2.5, C.cream, 0.95);
    this.highlight.strokeRoundedRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, 6);
    if (this.inReach(r)) this.doJob();
    else if (job.kind === 'cat' || job.kind === 'gift' || (job.kind === 'prop' && (this.inKitchen || ['catlord', 'shed', 'well'].includes(job.prop.kind)))) this.route = this.routeTo(r);
  }

  private inReach(r: Rect, { x, y }: { x: number; y: number } = this.player) {
    const cy = y - T * 0.2;
    const px = Phaser.Math.Clamp(x, r.x, r.x + r.w);
    const py = Phaser.Math.Clamp(cy, r.y, r.y + r.h);
    return Math.hypot(x - px, cy - py) <= REACH;
  }

  /** Can the farmer walk straight from one spot to another? */
  private clearWay(a: { x: number; y: number }, b: { x: number; y: number }) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6);
    for (let i = 1; i <= n; i++) if (this.blocked(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n)) return false;
    return true;
  }

  /** The shortest way, tile by tile, to where the farmer can reach this, as the few spots to turn at. Empty if there is none. */
  private routeTo(r: Rect) {
    const mid = (i: number) => ({ x: ((i % MAP_W) + 0.5) * T, y: (Math.floor(i / MAP_W) + 0.6) * T });
    const from = Math.floor(this.player.y / T) * MAP_W + Math.floor(this.player.x / T);
    const back = new Map<number, number>([[from, -1]]);
    const queue = [from];
    for (const i of queue) {
      if (i !== from && this.inReach(r, mid(i))) {
        const way: { x: number; y: number }[] = [];
        for (let k = i; k !== from; k = back.get(k)!) way.unshift(mid(k));
        // Cut the corners: from each spot, straight to the farthest one in the clear
        const out: typeof way = [];
        let at: { x: number; y: number } = this.player;
        for (let k = 0; k < way.length; k++) {
          let far = k;
          for (let j = way.length - 1; j > k; j--) {
            if (this.clearWay(at, way[j])) {
              far = j;
              break;
            }
          }
          out.push((at = way[(k = far)]));
        }
        return out;
      }
      const x = i % MAP_W;
      const y = Math.floor(i / MAP_W);
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const n = ny * MAP_W + nx;
        if (isSolid(this.ground, nx, ny) || back.has(n)) continue;
        back.set(n, i);
        queue.push(n);
      }
    }
    return [];
  }

  private doJob() {
    const job = this.job;
    if (!job) return;
    this.job = null;
    this.target = null;
    this.marker.clear();
    this.highlight.clear();
    this.player.lookAt(job.rect.x + job.rect.w / 2, job.rect.y + job.rect.h / 2);
    if (job.kind === 'plot') this.usePlot(job.tx, job.ty);
    else if (job.kind === 'pond') this.goMini('Fishing');
    else if (job.kind === 'pen') this.usePen();
    else if (job.kind === 'horses') this.goMini('Stable');
    else if (job.kind === 'cat') this.meetCat(job.id);
    else if (job.kind === 'gift') this.pickGift(job.id);
    else this.useProp(job.prop);
  }

  /** Keyboard: use whatever is in front of the farmer. */
  private actInFront() {
    unlockAudio();
    if (this.ui.panelOpen) return;
    const f = this.player.facing;
    const fx = this.player.x + f.x * T * 0.7;
    const fy = this.player.y - T * 0.2 + f.y * T * 0.7;
    const tx = Math.floor(fx / T);
    const ty = Math.floor(fy / T);
    const cat = this.cats?.catAt(fx, fy + T * 0.2);
    if (cat) return this.meetCat(cat);
    const gift = this.cats?.giftAt(fx, fy + T * 0.2);
    if (gift) return this.pickGift(gift);
    const prop = this.propAt(fx, fy);
    if (prop) return this.useProp(prop);
    if (!this.onFarm) return;
    if (store.plot(tx, ty)) return this.usePlot(tx, ty);
    const hx = Math.floor(this.player.x / T);
    const hy = Math.floor((this.player.y - 4) / T);
    if (store.plot(hx, hy)) return this.usePlot(hx, hy);
    if (this.ground[ty]?.[tx] === 'w') return this.goMini('Fishing');
    if (this.ground[ty]?.[tx] === 'N') return inHorsePen(tx) ? this.goMini('Stable') : this.usePen();
  }

  /** Draw the seed bag or watering can in the farmer's hand, on the side they face. */
  private drawHeld(time: number) {
    const tool = store.carrying ?? store.tool;
    const sig = `${tool}|${store.s.seed}|${store.s.water > 0}`;
    if (sig !== this.heldSig) {
      this.heldSig = sig;
      const g = this.held;
      g.clear();
      if (tool === 'can') drawCan(g, 0, 0, 30);
      else if (tool === 'seeds') drawSeedBag(g, 0, 0, 30, store.s.seed);
      else if (tool === 'scythe') drawScythe(g, 0, -4, 36);
      else if (tool === 'sword') drawSword(g, 0, -6, 34);
      else if (tool === 'bow') drawBow(g, 0, -2, 34);
      else if (store.carrying) this.drawCarried(g, store.carrying);
      if (tool === 'can' && store.s.water === 0) g.setAlpha(0.6);
      else g.setAlpha(1);
    }
    if (!tool) return;
    const f = this.player.facing;
    if (store.carrying) return this.placeDish(this.held, this.player);
    // Held in front when facing down, to the side otherwise, and behind when walking away
    const side = f.x !== 0 ? f.x : 1;
    const bob = Math.sin(time / 180) * 1.2;
    const hx = this.player.x + side * T * 0.38;
    const hy = this.player.y - T * 0.42 + bob;
    // The scythe is drawn with its blade to the left, so flip it to point away from the farmer
    const flip = (side < 0 ? -1 : 1) * (tool === 'scythe' ? -1 : 1);
    this.held.setPosition(hx, hy).setScale(flip, 1).setDepth(f.y < 0 ? this.player.y - 1 : this.player.y + 1);
  }

  /** A speech bubble with an emoji, popping up over a farmer and fading after a few seconds. */
  private emoteBubble(old: Phaser.GameObjects.Container | null, e: string) {
    old?.destroy();
    const c = this.add.container(0, 0);
    const g = this.add.graphics();
    const w = 40;
    const h = 34;
    g.fillStyle(0x000000, 0.15);
    g.fillRoundedRect(-w / 2, -h + 2, w, h, 12);
    g.fillStyle(0xffffff, 0.97);
    g.fillRoundedRect(-w / 2, -h, w, h, 12);
    g.fillTriangle(-6, -1, 6, -1, 0, 8);
    const t = this.add
      .text(0, -h / 2, e, { fontFamily: FONT, fontSize: '22px', resolution: DPR * 2.5 })
      .setOrigin(0.5);
    c.add([g, t]);
    c.setScale(0.3);
    this.tweens.add({ targets: c, scale: 1, duration: 220, ease: 'Back.Out' });
    this.tweens.add({
      targets: c,
      alpha: 0,
      delay: EMOTE_MS - 500,
      duration: 500,
      onComplete: () => c.destroy(),
    });
    return c;
  }

  /** Another farmer's seed bag, can or scythe, in their hand. */
  private drawOtherHeld(o: Other) {
    const [tool, seed] = o.heldCode.split(':');
    if (o.heldCode !== o.heldSig) {
      o.heldSig = o.heldCode;
      const g = o.held;
      g.clear();
      if (tool === 'can') drawCan(g, 0, 0, 30);
      else if (tool === 'seeds') drawSeedBag(g, 0, 0, 30, seed in CROP_DEFS ? (seed as CropKind) : 'carrot');
      else if (tool === 'scythe') drawScythe(g, 0, -4, 36);
      else if (tool === 'sword') drawSword(g, 0, -6, 34);
      else if (tool === 'bow') drawBow(g, 0, -2, 34);
      else if (tool === 'dish') this.drawCarried(g, o.heldCode);
    }
    if (!tool) return;
    const sp = o.sprite;
    if (tool === 'dish') {
      this.placeDish(o.held, sp);
      o.held.setAlpha(sp.g.alpha);
      return;
    }
    const f = sp.facing;
    const side = f.x !== 0 ? f.x : 1;
    o.held
      .setPosition(sp.x + side * T * 0.38, sp.y - T * 0.42)
      .setScale((side < 0 ? -1 : 1) * (tool === 'scythe' ? -1 : 1), 1)
      .setDepth(f.y < 0 ? sp.y - 1 : sp.y + 1)
      .setAlpha(sp.g.alpha);
  }

  /** The food or the bowl a cook carries ("dish:2:1", see game/cooking.ts). */
  private drawCarried(g: Phaser.GameObjects.Graphics, code: string) {
    const [, r, done] = code.split(':').map(Number);
    if (RECIPES[r]) drawDish(g, RECIPES[r], done || 0);
  }

  /** A dish is carried in front with both hands. */
  private placeDish(g: Phaser.GameObjects.Graphics, sp: CritterSprite) {
    const f = sp.facing;
    g.setPosition(sp.x + f.x * T * 0.36, sp.y - T * (f.x ? 0.34 : 0.26))
      .setScale(0.9)
      .setDepth(f.y < 0 ? sp.y - 1 : sp.y + 1);
  }

  // ---------- The kitchen ----------

  private buildKitchenBits() {
    const b = cooking.now();
    const at = b ? STEPS[b.step].koekie : cooking.fresh ? KOEKIE_DECO : KOEKIE_HOME;
    this.helper = { g: new Baked(this), x: at.x * T, y: at.y * T, walkT: 0 };
    const sink = KITCHEN_PROPS.find((p) => p.kind === 'sink')!;
    this.plates = new Baked(this, sink.x * T, sink.y * T).setDepth((sink.y + sink.h) * T - 1);
    this.nextSign = { g: new Baked(this).setDepth(9000), ring: this.add.graphics().setDepth(9001), x: 0, y: 0 };
  }

  /** Koekie runs to the next place, where a bubble shows what the cook is carrying there. */
  private updateKitchen(dt: number, time: number) {
    store.carrying = this.inKitchen ? cooking.carried() : null;
    const h = this.helper;
    const sign = this.nextSign;
    if (!h || !sign) return;
    // Plates to wash pile up by the sink, with foam in the water
    const piles = pilesOf(store.s);
    if (piles) this.plates?.show(`plates:${piles}`, { x: -T, y: -T, w: T * 5, h: T * 3 }, this.res, (g) => drawPile(g, piles));
    else this.plates?.hide();
    const b = cooking.now();
    const l = store.live;
    if (!b && !this.switching && !this.ui.panelOpen && l?.game === 'kitchen' && l.phase === 'done' && store.inLive() && cooking.seen !== l.id) {
      // The family's treat is out of the oven
      cooking.seen = l.id;
      return this.goMini('Kitchen', { result: true });
    }

    // A treat that just came out can be decorated; that is never a must, so the recipe book works as always
    const fresh = !b && cooking.fresh && store.s.store[cooking.fresh] > 0 ? cooking.fresh : null;
    const to = b ? STEPS[b.step].koekie : fresh ? KOEKIE_DECO : KOEKIE_HOME;
    const dx = to.x * T - h.x;
    const dy = to.y * T - h.y;
    const d = Math.hypot(dx, dy);
    const busy = !!b && !b.mine && b.busy > 0;
    let pose: ChefPose = 'sit';
    if (d > 2) {
      const step = Math.min(d, WALK_SPEED * 1.3 * T * dt);
      h.x += (dx / d) * step;
      h.y += (dy / d) * step;
      h.walkT += dt * 9;
      pose = Math.floor(h.walkT) % 2 ? 'walk1' : 'walk0';
      if (Math.abs(dx) > 2) h.g.setArtScale(dx < 0 ? -1.15 : 1.15, 1.15);
    } else {
      h.g.setArtScale(1.15);
      if (busy) pose = Math.floor(time / 450) % 2 ? 'throw' : 'sit';
    }
    h.g.show(`chef:${pose}`, CHEF_BOX, 4, (g) => drawChef(g, pose)).setPosition(h.x, h.y).setDepth(h.y);

    // The bubble: over the next place, or over the recipe book while there is something to bake
    const kind = b ? STEPS[b.step].place : fresh ? 'decotable' : RECIPES.some((r) => store.canCook(r)) ? 'book' : null;
    const p = kind && this.props.find((q) => q.kind === kind);
    sign.ring.clear();
    if (!p) {
      sign.g.hide();
      return;
    }
    const r = b?.recipe ?? RECIPES[0];
    const done = b?.at ?? 0;
    sign.g.show(`next:${b ? `${r.treat}:${done}` : fresh ?? 'book'}`, { x: -24, y: -24, w: 48, h: 56 }, this.res, (g) => {
      g.fillStyle(C.cream, 0.97);
      g.fillCircle(0, 0, 21);
      g.fillTriangle(-7, 18, 7, 18, 0, 29);
      if (b) return drawDish(g, r, done);
      g.save();
      g.translateCanvas(-15, -15);
      g.scaleCanvas(0.62, 0.62);
      drawItem(g, fresh ?? r.treat);
      g.restore();
    });
    const off = p.kind === 'book' ? T * 0.2 : p.kind === 'choptable' || p.kind === 'decotable' ? T * 0.04 : p.kind === 'mixtable' ? -T * 0.04 : 0;
    sign.x = (p.x + p.w / 2) * T + off;
    sign.y = p.y * T - (p.kind === 'book' ? T * 0.2 : p.kind === 'oven' ? T * 0.6 : T * 0.45);
    const y = sign.y + Math.sin(time / 300) * 2;
    sign.g.setPosition(sign.x, y);
    if (busy) {
      // Someone is at it: a green ring fills up around the bubble
      sign.ring.lineStyle(4, 0xe2d6bd, 1);
      sign.ring.strokeCircle(sign.x, y, 21);
      sign.ring.lineStyle(4, 0x3f9a4a, 1);
      sign.ring.beginPath();
      sign.ring.arc(sign.x, y, 21, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, b!.busy));
      sign.ring.strokePath();
    }
  }

  /** Close the buttons or the card beside the farmer. */
  closeNear() {
    this.near = null;
  }

  /** What the farmer can do at this thing in the kitchen: pick a recipe at the book, or the next step at its place. */
  private kitchenSpot(p: Prop): Near | null {
    const b = cooking.now();
    if (p.kind === 'book') return b ? null : { kind: 'book', rect: this.rectOf(p) };
    if (p.kind === 'decotable') return !b?.mine && cooking.toDecorate() ? { kind: 'deco', rect: this.rectOf(p) } : null;
    if (p.kind === 'sink') return !b?.mine && pilesOf(store.s) ? { kind: 'wash', rect: this.rectOf(p) } : null;
    if (p.kind === 'cafe') return !b?.mine && TREATS.some((t) => store.s.store[t] > 0) ? { kind: 'cafe', rect: this.rectOf(p) } : null;
    return b?.mine && STEPS[b.step].place === p.kind ? { kind: 'step', step: b.step, rect: this.rectOf(p) } : null;
  }

  /** Anywhere but the kitchen with something half baked (walked out, or the page was closed): there is no treat. */
  private leaveBaking() {
    store.carrying = null;
    cooking.fresh = null;
    const tell = (r: 'used' | 'back' | null) => {
      if (r) this.time.delayedCall(900, () => this.toast(r === 'back' ? 'Ingredients put back' : 'Not finished: ingredients used up', this.player.x, this.player.y - T * 1.1));
    };
    tell(cooking.putAway());
    void cooking.leaveTogether().then((r) => this.scene.isActive() && tell(r));
  }

  // ---------- Fighting in the woods ----------

  /** Where a farmer's weapon swings from: their middle, a little above the feet. */
  private chest(sp: { x: number; y: number }) {
    return { x: sp.x, y: sp.y - T * 0.4 };
  }

  /**
   * Auto attack: while holding a weapon, swing (or shoot) at the nearest thing in reach,
   * as often as the weapon allows. The farmer only has to walk close enough.
   */
  private autoAttack(dt: number) {
    this.atkCd = Math.max(0, this.atkCd - dt);
    const tool = store.tool;
    if (!this.inWoods || !isWeapon(tool) || this.atkCd > 0 || this.switching) return;
    const w = WEAPONS[tool];
    const c = this.chest(this.player);
    if (this.fainted) return;
    // Monsters first; the practice dummy when none is in reach
    const mob = this.mobs?.nearest(c.x, c.y, w.range * T) ?? null;
    let best: { x: number; y: number } | null = mob ? this.mobs!.middle(mob) : null;
    if (!best) {
      let bestD = w.range * T;
      for (const t of this.targets) {
        const d = Math.hypot(t.x - c.x, t.y - c.y);
        if (d <= bestD) {
          best = t;
          bestD = d;
        }
      }
    }
    if (!best) return;
    this.atkCd = w.every;
    this.player.lookAt(best.x, best.y);
    this.playAttack(this.player, tool, best.x, best.y, true, mob);
    store.attack(tool, best.x / T, best.y / T);
  }

  /** Arrows aimed at a monster follow it, so a hop doesn't make them miss. */
  private flyArrows(dt: number) {
    for (const a of [...this.arrows]) {
      const alive = this.mobs?.alive(a.mob);
      const to = alive ? this.mobs!.middle(a.mob) : { x: a.g.x, y: a.g.y };
      const dx = to.x - a.g.x;
      const dy = to.y - a.g.y;
      const d = Math.hypot(dx, dy);
      const step = ARROW_SPEED * T * dt;
      if (!alive || d <= step + 4) {
        a.g.destroy();
        this.arrows = this.arrows.filter((q) => q !== a);
        if (alive) this.hitMob(a.mob, a.dmg);
        continue;
      }
      a.g.x += (dx / d) * step;
      a.g.y += (dy / d) * step;
      a.g.setRotation(Math.atan2(dy, dx));
    }
  }

  /** This farmer's hit lands on a monster. */
  private hitMob(m: Mob, dmg: number) {
    if (!this.mobs?.alive(m)) return;
    const c = this.mobs.middle(m);
    sfx.thud();
    this.damageNumber(c.x, c.y, dmg, true);
    this.mobs.hit(m, dmg, this.player.x, this.player.y);
  }

  private damageNumber(x: number, y: number, dmg: number, mine: boolean) {
    const n = this.add
      .text(x + (Math.random() - 0.5) * 14, y - T * 0.4, `-${dmg}`, {
        fontFamily: FONT,
        fontSize: mine ? '16px' : '13px',
        fontStyle: '700',
        color: mine ? '#ffe066' : '#fff8ea',
        stroke: hex(0x3a2a1a),
        strokeThickness: 4,
        resolution: DPR * 2.5,
      })
      .setOrigin(0.5, 1)
      .setDepth(30000);
    this.tweens.add({ targets: n, y: n.y - 22, alpha: { from: 1, to: 0 }, delay: 250, duration: 600, onComplete: () => n.destroy() });
  }

  // ---------- Health in the woods ----------

  /** A monster bumped this farmer: lose a heart, get pushed back, blink for a moment. */
  private bumped(m: Mob) {
    if (this.invuln > 0 || this.fainted || this.clearing) return;
    this.invuln = 1;
    this.sinceHit = 0;
    store.setHealth(store.health - m.def.bump);
    sfx.oof();
    this.cameras.main.shake(120, 0.004);
    const a = Math.atan2(this.player.y - m.y, this.player.x - m.x);
    for (let i = 0; i < 6; i++) {
      const nx = this.player.x + Math.cos(a) * T * 0.15;
      const ny = this.player.y + Math.sin(a) * T * 0.15;
      if (!this.blocked(nx, this.player.y)) this.player.x = nx;
      if (!this.blocked(this.player.x, ny)) this.player.y = ny;
    }
    this.target = null;
    this.marker.clear();
    if (store.health <= 0) this.faint();
  }

  /** Out of hearts: the farmer faints and wakes up at the campfire. Nothing is lost. */
  private faint() {
    this.fainted = true;
    this.target = null;
    this.job = null;
    this.toast('Oof! Too many bumps…', this.player.x, this.player.y - T * 1.3, '#ffe2d6');
    this.tweens.add({ targets: this.player.g, angle: 90, duration: 300 });
    this.time.delayedCall(1600, () => {
      const cam = this.cameras.main;
      cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.toCampfire();
        this.player.g.setAngle(0);
        this.player.lookAt(this.player.x, this.player.y + T);
        store.setHealth(store.maxHealth);
        this.fainted = false;
        this.invuln = 1.5;
        cam.fadeIn(400, 0, 0, 0);
        this.time.delayedCall(300, () => this.toast('Back at the campfire, all better', this.player.x, this.player.y - T * 1.3));
      });
      cam.fadeOut(400, 0, 0, 0);
    });
  }

  /** Hearts come back slowly when nothing has hit you for a while, and all at once by the campfire. */
  private heal(dt: number) {
    this.invuln = Math.max(0, this.invuln - dt);
    this.player.g.setAlpha(this.invuln > 0 && !this.fainted ? (Math.floor(this.invuln * 10) % 2 ? 0.35 : 1) : 1);
    this.sinceHit += dt;
    if (this.fainted || store.health >= store.maxHealth) {
      this.regenT = 0;
      return;
    }
    const fire = WOODS_PROPS.find((p) => p.kind === 'campfire')!;
    if (Math.hypot(this.player.x - (fire.x + 0.5) * T, this.player.y - (fire.y + 0.8) * T) < T * 1.7) {
      store.setHealth(store.maxHealth);
      sfx.cosy();
      this.burst(this.player.x, this.player.y - T * 0.6, C.berry);
      this.toast('Warm and cosy: hearts full', this.player.x, this.player.y - T * 1.3);
      return;
    }
    if (this.sinceHit < 5) return;
    this.regenT += dt;
    if (this.regenT >= 6) {
      this.regenT = 0;
      store.setHealth(store.health + 1);
    }
  }

  // ---------- Beating monsters ----------

  private beaten(m: Mob) {
    const c = this.mobs!.middle(m);
    sfx.harvest();
    if (m.kind === 'christoffel') {
      const got: Partial<Record<ItemId, number>> = { ...BOSS_LOOT };
      store.addItems(got);
      const list = Object.entries(got).map(([id, n]) => `${n} ${itemName(id as ItemId, n!)}`).join(', ');
      this.toast(`Christoffel left ${list}!`, c.x, c.y - T);
      return;
    }
    const id = rollLoot(m.kind);
    store.addItem(id, 1);
    this.toast(`+1 ${itemName(id, 1)}`, c.x, c.y);
  }

  private bossWakes() {
    sfx.roar();
    music.play('boss');
    this.cameras.main.shake(700, 0.008);
    this.ui.banner('Christoffel is wakker!');
  }

  /** Christoffel is beaten: celebrate, then everyone in the woods goes home and the woods reset. */
  private woodsCleared() {
    this.clearing = true;
    music.stop();
    sfx.cleared();
    store.setHealth(store.maxHealth);
    store.remote?.post('helped clear the Forest: Christoffel is beaten!');
    this.ui.banner('The Forest is clear!', 2400);
    [3, 2, 1].forEach((n, i) => this.time.delayedCall(2600 + i * 900, () => this.ui.banner(`Home in ${n}…`, 900)));
    this.time.delayedCall(2600 + 3 * 900, () => {
      this.mobs?.resetRound();
      this.goMap('farm', true);
    });
  }

  private tagText(m: Member) {
    const h = m.pos?.h;
    return mapOf(m) === 'woods' && typeof h === 'number' ? `${m.name} ${'♥'.repeat(Math.max(0, Math.min(8, h)))}` : m.name;
  }

  /** Show a swing or an arrow from a farmer towards a spot, then the hit when it lands. */
  private playAttack(sp: { x: number; y: number }, kind: WeaponKind, tx: number, ty: number, mine = true, mob: Mob | null = null) {
    const c = this.chest(sp);
    const ang = Math.atan2(ty - c.y, tx - c.x);
    const dmg = WEAPONS[kind].damage;
    if (kind === 'sword') {
      const g = this.add.graphics().setDepth(sp.y + 2).setPosition(c.x, c.y);
      g.lineStyle(6, C.white, 0.85);
      g.beginPath();
      g.arc(0, 0, T * 0.7, ang - 1, ang + 1, false);
      g.strokePath();
      g.lineStyle(2.5, C.gold, 0.9);
      g.beginPath();
      g.arc(0, 0, T * 0.82, ang - 0.8, ang + 0.8, false);
      g.strokePath();
      this.tweens.add({ targets: g, alpha: 0, scale: 1.15, duration: 220, onComplete: () => g.destroy() });
      if (mine) sfx.swish();
      this.time.delayedCall(90, () => (mob ? this.hitMob(mob, dmg) : this.hitAt(tx, ty, dmg, mine)));
      return;
    }
    const g = this.add.graphics().setDepth(20000).setPosition(c.x, c.y).setRotation(ang);
    drawArrow(g, T * 0.6);
    if (mob) {
      if (mine) sfx.twang();
      this.arrows.push({ g, mob, dmg });
      return;
    }
    const d = Math.hypot(tx - c.x, ty - c.y);
    if (mine) sfx.twang();
    this.tweens.add({
      targets: g,
      x: tx,
      y: ty,
      duration: Math.max(60, (d / (ARROW_SPEED * T)) * 1000),
      onComplete: () => {
        g.destroy();
        this.hitAt(tx, ty, dmg, mine);
      },
    });
  }

  /** Another farmer attacked: play their swing or arrow from where they stand. */
  private playOtherAttack(o: Other, code: string) {
    const [head, xs, ys] = code.split(':');
    const kind: WeaponKind | null = head[0] === 's' ? 'sword' : head[0] === 'b' ? 'bow' : null;
    const tx = Number(xs) * T;
    const ty = Number(ys) * T;
    if (!kind || !Number.isFinite(tx) || !Number.isFinite(ty)) return;
    o.sprite.lookAt(tx, ty);
    this.playAttack(o.sprite, kind, tx, ty, false);
  }

  /** A hit lands: the target wobbles and shows how much damage it took. */
  private hitAt(x: number, y: number, dmg: number, mine: boolean) {
    const t = this.targets.find((q) => Math.hypot(q.x - x, q.y - y) < T * 0.6);
    if (!t) return;
    if (mine) sfx.thud();
    this.tweens.killTweensOf(t.g);
    t.g.x = t.homeX;
    this.tweens.add({ targets: t.g, x: t.homeX + 4, duration: 50, yoyo: true, repeat: 2, onComplete: () => (t.g.x = t.homeX) });
    this.damageNumber(x, y, dmg, mine);
  }

  /** Plant or water the field tile under the farmer's feet, depending on the tool in hand. */
  private walkOverField() {
    if (!this.onFarm) return;
    const tx = Math.floor(this.player.x / T);
    const ty = Math.floor((this.player.y - 4) / T);
    const key = `${tx},${ty},${store.tool}`;
    if (key === this.walkKey) return;
    this.walkKey = key;
    const r = store.walkOver(tx, ty);
    if (!r) return;
    const x = (tx + 0.5) * T;
    const y = ty * T;
    if (!r.ok) {
      // Only say "the can is empty" now and then, not on every step
      if (this.time.now - this.lastWalkMsg > 2500) {
        this.lastWalkMsg = this.time.now;
        this.feedback(r, x, y);
      }
      return;
    }
    // Quiet feedback while walking: a sound and a little puff, no words
    if (r.kind === 'water') {
      sfx.water();
      this.burst(x, y + T * 0.5, 0x4aa3d8);
    } else if (r.kind === 'harvest') {
      // Harvests do say how much, since that is the reward
      sfx.harvest();
      this.burst(x, y + T * 0.5, C.gold);
      this.toast(r.msg, x, y);
    } else {
      sfx.plant();
      this.burst(x, y + T * 0.5, C.leafLight);
    }
  }
  private lastWalkMsg = -99999;

  /** Walking close to the well fills the watering can, no tap needed. */
  private refillNearWell() {
    if (!this.onFarm || store.s.water >= WATER_MAX) return;
    const well = this.props.find((p) => p.kind === 'well');
    if (!well) return;
    const cx = (well.x + well.w / 2) * T;
    const cy = (well.y + well.h / 2) * T;
    if (Math.hypot(this.player.x - cx, this.player.y - cy) > T * 1.6) return;
    this.fillCan(well, false);
  }

  /** Fill the can at the well, with the sound of water running in (none when it was already full). */
  private fillCan(well: Prop, takeCan: boolean) {
    const share = 1 - store.s.water / WATER_MAX;
    const r = store.refillWater(takeCan);
    this.feedback(r, (well.x + 0.5) * T, well.y * T, () => { if (share > 0) sfx.fillCan(share); });
  }

  private usePlot(tx: number, ty: number) {
    const r = store.usePlot(tx, ty);
    const x = (tx + 0.5) * T;
    const y = ty * T;
    if (r.kind === 'info') {
      const left = store.secondsLeft(tx, ty);
      this.toast(left != null ? `Growing… ${fmt(left)} to go` : r.msg, x, y);
      return;
    }
    this.feedback(r, x, y);
    if (r.kind === 'harvest') this.burst(x, y + T * 0.5, C.gold);
    if (r.kind === 'water' && r.ok) this.burst(x, y + T * 0.5, 0x4aa3d8);
  }

  /** The farmer stands by a cat: the cat looks up, and its buttons (pet, treats) appear beside it. */
  private meetCat(id: CatId) {
    const at = this.cats?.where(id);
    if (!at) return;
    this.player.lookAt(at.x, at.y);
    sfx.tap();
    this.near = { kind: 'cat', id };
  }

  /** The place a build goes, if it is the one Lord Snorbaard wants now: give to it right there. */
  private meetSite(id: ProjectId, rect: Rect) {
    const cur = currentBuild(store.s);
    if (cur === id) this.near = { kind: 'build', rect };
    else if (cur) this.ui.say(`Lord Snorbaard wants the ${projectDef(cur)!.name} first`);
  }

  private rectOf(p: Prop): Rect {
    return { x: p.x * T, y: p.y * T, w: p.w * T, h: p.h * T };
  }

  /** The farmer just stopped: if they walked up to a cat, the tool shed, Lord Snorbaard or the place of his build, its buttons appear. */
  private meetInFront() {
    if (this.inWoods || (this.near && this.near !== this.leaving) || this.job || this.ui.panelOpen || this.switching) return;
    const { x, y, facing } = this.player;
    // Busy on the field with a tool in hand
    if (this.onFarm && store.tool && store.plot(Math.floor(x / T), Math.floor((y - 4) / T))) return;
    const cat = this.cats?.facedBy(x, y, facing);
    const open = this.near;
    const meet = () => {
      if (cat && !(open?.kind === 'cat' && open.id === cat)) this.meetCat(cat);
    };
    // A cat that came along by itself doesn't get in the way of a thing the farmer walked up to
    if (cat && !this.cats!.comesAlong(cat)) return meet();
    const cur = currentBuild(store.s);
    const spots: Near[] = this.inKitchen ? this.props.map((p) => this.kitchenSpot(p)).filter((n) => !!n) : this.props.filter((p) => p.kind === 'shed' || p.kind === 'catlord' || (cur === 'palace' && p.kind === 'palacesite') || (cur === 'greenhouse' && p.kind === 'greenhouse')).map((p) => ({ kind: p.kind === 'shed' ? ('shed' as const) : ('build' as const), rect: this.rectOf(p) }));
    if (this.onFarm && cur === 'bridge') spots.push({ kind: 'build', rect: { x: BRIDGE.x * T, y: BRIDGE.y * T, w: T, h: T } });
    for (const spot of spots) {
      if (spot.kind === 'cat') continue;
      const { rect } = spot;
      const dx = Phaser.Math.Clamp(x, rect.x, rect.x + rect.w) - x;
      const dy = Phaser.Math.Clamp(y - T * 0.2, rect.y, rect.y + rect.h) - (y - T * 0.2);
      const d = Math.hypot(dx, dy);
      // Right up against its front (d is 0) counts when facing up at it
      if (d > REACH || (d ? (dx * facing.x + dy * facing.y) / d : -facing.y) < 0.5) continue;
      if (open && open.kind === spot.kind && open.rect.x === rect.x && open.rect.y === rect.y) return;
      sfx.tap();
      this.near = spot;
      return;
    }
    meet();
  }

  /** Open, place and close the buttons beside what the farmer stands by. */
  private updateNear() {
    const { x, y } = this.player;
    if (this.cats && !this.near && !this.job && !this.walked && !this.ui.panelOpen) {
      const shy = this.cats.creptUp({ x, y, still: this.still });
      if (shy) this.near = { kind: 'cat', id: shy };
    }
    const n = this.near;
    let at: { x: number; y: number } | null = null;
    if (n?.kind === 'cat') {
      at = this.cats?.where(n.id) ?? null;
      if (!at || Math.hypot(at.x - x, at.y - y) > LEAVE) at = null;
    } else if (n) {
      const r = n.rect;
      const d = Math.hypot(x - Phaser.Math.Clamp(x, r.x, r.x + r.w), y - Phaser.Math.Clamp(y, r.y, r.y + r.h));
      if (d <= LEAVE * 0.75) at = { x: Phaser.Math.Clamp(x, r.x + Math.min(T, r.w / 2), r.x + r.w - Math.min(T, r.w / 2)), y: r.y + r.h };
    }
    if (!at || this.switching) this.near = null;
    if (this.cats) {
      this.cats.held = this.job?.kind === 'cat' ? this.job.id : this.near?.kind === 'cat' ? this.near.id : null;
      this.cats.named = this.near?.kind === 'cat' ? this.near.id : null;
    }
    const view = this.cameras.main.worldView;
    const z = this.cameras.main.zoom;
    this.ui.showNear(this.near, at ? { x: (at.x - view.x) * z, y: (at.y - view.y) * z, feet: (y - view.y) * z } : null);
  }

  /** Pick up the gift a happy cat left by its spot. */
  private pickGift(id: CatId) {
    const at = this.cats?.giftSpot(id);
    const g = at && store.pickGift(id);
    if (!g) return;
    sfx.harvest();
    this.toast(`A gift from ${catDef(id)!.name}: +${g.n} ${nameOf(g.item, g.n)}`, at.x, at.y - T * 0.8);
    this.burst(at.x, at.y - T * 0.3, C.gold);
  }

  /** After a pet or a treat : the cat looks up and purrs. */
  cheerCat(id: CatId) {
    this.cats?.greet(id, this.player.x);
  }

  /** The cat sees what the family drew on its treat: the plate hangs over it for a moment. */
  showDesign(id: CatId, treat: TreatKind, d: Design) {
    const at = this.cats?.at(id);
    if (!at) return;
    const c = this.add.container(at.x, at.y - T * 2.1).setDepth(10002).setScale(0.2);
    const g = this.add.graphics().setScale(0.46);
    drawTop(g, treat);
    const ice = this.add.graphics().setScale(0.46);
    drawIcing(ice, unpackDesign(d.s));
    c.add([g, ice]);
    if (d.by) {
      const t = this.add.text(0, 68, `by ${d.by}`, { fontFamily: FONT, fontSize: '15px', fontStyle: '700', color: hex(C.cream), resolution: Math.ceil(this.cameras.main.zoom) }).setOrigin(0.5);
      c.add(t.setStroke('#3a2a1a', 4));
    }
    this.tweens.add({ targets: c, scale: 1, duration: 260, ease: 'Back.Out' });
    this.tweens.add({ targets: c, alpha: 0, delay: 3200, duration: 500, onComplete: () => c.destroy() });
  }

  private useProp(p: Prop) {
    sfx.tap();
    switch (p.kind) {
      case 'shed':
        this.near = { kind: 'shed', rect: this.rectOf(p) };
        return;
      case 'well':
        return this.fillCan(p, true);
      case 'trough':
        return this.useTrough(p);
      case 'horsetrough':
        return this.goMini('Stable');
      case 'house':
        return this.goMap('kitchen');
      case 'book':
      case 'choptable':
      case 'mixtable':
      case 'oven':
      case 'sink':
      case 'cafe':
      case 'decotable': {
        const spot = this.kitchenSpot(p);
        if (spot) this.near = spot;
        else if (p.kind === 'book') {
          const b = cooking.now();
          if (b) this.ui.say(`First finish the ${b.recipe.name.toLowerCase()}`);
        } else this.showBubble(p);
        return;
      }
      case 'bell':
        return this.goMini('CropSwap');
      case 'catlord':
        this.near = { kind: 'build', rect: this.rectOf(p) };
        return;
      case 'greenhouse':
        if (this.open.greenhouse) return this.showBubble({ ...p, label: 'Sunny greenhouse', note: 'Seedlings start in here, so every crop grows faster.' });
        return this.meetSite('greenhouse', this.rectOf(p));
      case 'palacesite':
        return this.meetSite('palace', this.rectOf(p));
      case 'post':
        // The signpost to the other map: walk on along the path through the edge
        return this.showBubble(p);
      case 'sign':
        if (this.open.bridge) return this.showBubble({ ...p, note: 'The river meadow. Plant more crops in the meadow field!' });
        return this.meetSite('bridge', { x: BRIDGE.x * T, y: BRIDGE.y * T, w: T, h: T });
      default:
        return this.showBubble(p);
    }
  }

  private feedback(r: ActResult, x: number, y: number, sound?: () => void) {
    if (!r.msg) return;
    if (sound) sound();
    else if (r.kind === 'plant') sfx.plant();
    else if (r.kind === 'water' && r.ok) sfx.water();
    else if (r.kind === 'harvest') sfx.harvest();
    else if (!r.ok) sfx.nope();
    this.toast(r.msg, x, y, r.ok ? hex(C.cream) : '#ffe2d6');
  }

  /** Open a mini game on top of the farm. The farm waits, paused, until it closes. */
  goMini(key: 'Fishing' | 'Kitchen' | 'Decorate' | 'Wash' | 'Cafe' | 'Eggs' | 'CropSwap' | 'Stable' | 'Ride', data?: { join?: boolean } | KitchenData) {
    this.near = null;
    this.ui.showNear(null, null);
    this.stick = null;
    this.stickG.clear();
    this.job = null;
    this.target = null;
    this.marker.clear();
    this.highlight.clear();
    // Sleep, not pause: a paused scene is still drawn every frame under the mini game, which hid it anyway
    this.scene.sleep();
    this.scene.sleep('UI');
    this.scene.launch(key, data);
  }

  // ---------- Little bits of feedback ----------

  toast(msg: string, x: number, y: number, color = hex(C.cream)) {
    const t = this.add
      .text(x, y, msg, {
        fontFamily: FONT,
        fontSize: '13px',
        fontStyle: '700',
        color,
        stroke: hex(0x3a2a1a),
        strokeThickness: 4,
        resolution: DPR * 2.5,
      })
      .setOrigin(0.5, 1)
      .setDepth(30000);
    this.tweens.add({ targets: t, y: y - 26, alpha: { from: 1, to: 0 }, delay: 700, duration: 900, onComplete: () => t.destroy() });
  }

  private burst(x: number, y: number, color: number) {
    for (let i = 0; i < 7; i++) {
      const g = this.add.graphics().setDepth(29000);
      g.fillStyle(color, 1);
      g.fillCircle(0, 0, 2.5 + Math.random() * 1.5);
      g.setPosition(x, y);
      const a = Math.random() * Math.PI * 2;
      this.tweens.add({
        targets: g,
        x: x + Math.cos(a) * 18,
        y: y + Math.sin(a) * 12 - 10,
        alpha: 0,
        duration: 500 + Math.random() * 200,
        onComplete: () => g.destroy(),
      });
    }
  }

  /** On the farm, a spot inside one of the pens moves to just outside its fence. */
  private aroundPen(x: number, y: number) {
    if (!this.onFarm) return { x, y };
    const at = outOfPen(PEN_WALLS, x, y);
    return outOfPen(HORSE_WALLS, at.x, at.y);
  }

  private setTarget(wx: number, wy: number) {
    this.route = [];
    const { x, y } = this.aroundPen(wx, wy);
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
    const w = t.width + 18;
    const h = t.height + 12;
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

  // ---------- Moving ----------

  private blocked(x: number, y: number) {
    const r = RADIUS;
    for (const [ox, oy] of [[-r, -r * 0.6], [r, -r * 0.6], [-r, r * 0.4], [r, r * 0.4]]) {
      if (isSolid(this.ground, Math.floor((x + ox) / T), Math.floor((y + oy) / T))) return true;
    }
    return false;
  }

  update(time: number, dtMs: number) {
    const dt = Math.min(dtMs / 1000, 0.05);

    this.tickTimer -= dt;
    if (this.tickTimer <= 0) {
      this.tickTimer = 1;
      store.tick();
    }

    const k = this.keys;
    let dx = (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0);
    let dy = (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0);
    if (this.ui.panelOpen || this.switching || this.fainted) {
      dx = dy = 0;
      this.stick = null;
      if (this.fainted) this.target = null;
    }
    const st = dx || dy ? null : this.stickDir();
    if (st) {
      // Joystick: walk the way it is pushed. Walking over plots plants, waters and harvests as usual.
      dx = st.x;
      dy = st.y;
    } else if (dx || dy) {
      this.target = null;
      this.job = null;
      this.marker.clear();
      this.highlight.clear();
    } else if (this.job && this.inReach(this.job.rect)) {
      this.doJob();
    } else if (this.target && !this.switching) {
      const tx = this.target.x - this.player.x;
      const ty = this.target.y - this.player.y;
      const d = Math.hypot(tx, ty);
      if (d < 4) {
        this.target = null;
        this.marker.clear();
        if (this.job) this.doJob();
      } else {
        // Straight there, or around the pens when they are in the way
        while (this.route.length && Math.hypot(this.route[0].x - this.player.x, this.route[0].y - this.player.y) < 5) this.route.shift();
        const to = this.route[0] ?? (this.onFarm ? headFor(ALL_WALLS, PEN_CORNERS, this.player.x, this.player.y, this.target) : this.target);
        dx = to.x - this.player.x;
        dy = to.y - this.player.y;
      }
    }
    const len = Math.hypot(dx, dy);
    const from = { x: this.player.x, y: this.player.y };
    if (len > 0) {
      // Keys and taps walk at full speed; a gentle push on the joystick walks slower
      if (len > 1 || !st) {
        dx /= len;
        dy /= len;
      }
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
        if (this.job && this.inReach(this.job.rect)) this.doJob();
        else {
          this.job = null;
          this.highlight.clear();
        }
      }
    }
    this.player.move(dx, dy, dt);
    // Walking to a cat but something is in the way: stop trying, so the cat is free to go again
    if (this.job?.kind === 'cat') {
      this.stuckT = Math.hypot(this.player.x - from.x, this.player.y - from.y) < T * dt ? this.stuckT + dt : 0;
      if (this.stuckT > 0.8) {
        this.job = null;
        this.target = null;
        this.marker.clear();
        this.highlight.clear();
      }
    }
    // Soft footsteps while walking
    if (Math.abs(dx) + Math.abs(dy) > 0.001) {
      this.stepT -= dt;
      if (this.stepT <= 0) {
        this.stepT = 0.3;
        this.stepLeft = !this.stepLeft;
        sfx.step(this.stepLeft);
      }
    } else this.stepT = 0.08;
    this.updateKitchen(dt, time);
    if (!this.sys.isActive()) return; // a mini game just opened
    this.drawHeld(time);
    this.drawStick();
    this.myBubble?.setPosition(this.player.x, this.player.y - T * 1.25).setDepth(10001 + this.player.y);
    this.walkOverField();
    this.refillNearWell();
    if (this.mobs) {
      const others = [...this.others.values()].map((o) => ({ x: o.sprite.x, y: o.sprite.y, safe: o.hp === 0 || inCampAt(o.sprite.x, o.sprite.y) }));
      this.mobs.update(dt, { x: this.player.x, y: this.player.y, safe: this.fainted || this.clearing || this.switching }, others);
      this.heal(dt);
      this.flyArrows(dt);
      // Calm music, or the boss tune once Christoffel is up (also when arriving after he woke)
      if (!this.clearing && !this.switching) music.play(this.mobs.bossAwake ? 'boss' : 'woods');
    }
    this.autoAttack(dt);
    this.checkExit();
    store.sendPos({ x: this.player.x / T, y: this.player.y / T });
    this.updateOthers(dt);

    // Gentle bob on the "needs water" and "ready" markers
    const bob = Math.sin(time / 300) * 2;
    for (const v of this.plots) v.marker.y = v.ty * T + bob;

    if (this.trough) this.trough.marker.y = this.trough.y + bob;
    if (this.horseTrough) this.horseTrough.marker.y = this.horseTrough.y + bob;

    const eating = this.trough && store.hens() === 'eating';
    for (const a of this.animals) this.updateAnimal(a, dt, !!eating);
    this.animalSounds(dt);
    this.still = len > 0 ? 0 : this.still + dt;
    if (len > 0 && !this.walked) this.leaving = this.near;
    if (this.walked && len === 0) this.meetInFront();
    this.walked = len > 0;
    const gift = this.cats?.giftBy(this.player.x, this.player.y);
    if (gift) {
      if (this.job?.kind === 'gift') {
        this.job = null;
        this.highlight.clear();
      }
      this.pickGift(gift);
    }
    this.updateNear();
    this.cats?.update(dt, time, { x: this.player.x, y: this.player.y, still: this.still, busy: !!this.near });
  }

  /** Now and then a chicken clucks or a sheep baas, when the farmer is near the pen. */
  private animalT = 3;
  private animalSounds(dt: number) {
    if (!ANIMAL_SOUNDS || !this.onFarm || !this.animals.length) return;
    this.animalT -= dt;
    if (this.animalT > 0) return;
    this.animalT = 4 + Math.random() * 5;
    const cx = (PEN.x + PEN.w / 2) * T;
    const cy = (PEN.y + PEN.h / 2) * T;
    if (Math.hypot(this.player.x - cx, this.player.y - cy) > T * 7) return;
    if (Math.random() < 0.65) sfx.cluck();
    else sfx.baa();
  }

  private updateAnimal(a: Animal, dt: number, eating: boolean) {
    a.wait -= dt;
    const small = a.kind === 'chicken' || a.kind === 'sheep';
    const pen = small ? PEN : HORSE_PEN;
    if (a.wait <= 0) {
      a.wait = (small ? 0.8 : 2) + Math.random() * 2.2;
      const still = Math.random() < (small ? 0.4 : 0.65);
      a.graze = !small && still && Math.random() < 0.5;
      const ang = Math.random() * Math.PI * 2;
      const sp = (a.kind === 'chicken' ? 0.9 : 0.5) * T * (still ? 0 : 1);
      a.vx = Math.cos(ang) * sp;
      a.vy = Math.sin(ang) * sp;
      if (eating && a.kind === 'chicken' && Math.random() < 0.8) {
        // Corn in the trough: walk up to it, then stand there and eat
        const dx = (PEN.x + 1.1 + Math.random() * 1.2) * T - a.x;
        const dy = (PEN.y + 0.65) * T - a.y;
        const d = Math.hypot(dx, dy);
        const pace = T * 0.9;
        const near = d < T * 0.8;
        a.vx = near ? 0 : (dx / d) * pace;
        a.vy = near ? 0 : (dy / d) * pace;
        a.wait = near ? 1.5 + Math.random() * 3 : d / pace;
      }
    }
    const side = small ? 0.5 : 1.15;
    const minX = (pen.x + side) * T;
    const maxX = (pen.x + pen.w - side) * T;
    const minY = (pen.y + (small ? 0.6 : 1.3)) * T;
    const maxY = (pen.y + pen.h - 0.2) * T;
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
    a.walkT = moving ? a.walkT + dt * (small ? 6 : 4) : 0;
    const frame = moving || small ? Math.floor(a.walkT) % 2 : a.graze ? 3 : 2;
    if (frame !== a.frame) {
      a.frame = frame;
      const box = { x: -T, y: -T * 1.5, w: T * 2, h: T * 2 };
      const { kind } = a;
      if (kind !== 'chicken' && kind !== 'sheep') {
        const pose = (['walk0', 'walk1', 'stand', 'eat'] as HorsePose[])[frame];
        a.g.show(`horse:${kind}:${pose}`, HORSE_BOX, this.res, (g) => drawHorse(g, kind, pose));
      } else a.g.show(`${a.kind}:${frame}`, box, this.res, (g) => (a.kind === 'chicken' ? drawChicken(g, frame) : drawSheep(g, frame)));
    }
    const k = small ? 1 : HORSE_SIZE;
    if (Math.abs(a.vx) > 1) a.g.setArtScale(a.vx < 0 ? -k : k, k);
    else if (!small && a.g.scaleX > 0) a.g.setArtScale(k);
    a.g.setPosition(a.x, a.y).setDepth(a.y);
  }
}

/** How big the horses are on the farm. */
const HORSE_SIZE = 0.62;

/** The pens are side by side: is this column in the left one? */
const inHorsePen = (tx: number) => tx < HORSE_PEN.x + HORSE_PEN.w;

function fmt(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`;
}

/** Is this spot (world units) inside the safe camp in the woods? */
function inCampAt(x: number, y: number) {
  const tx = Math.floor(x / T);
  const ty = Math.floor(y / T);
  return tx >= CAMP.x && ty >= CAMP.y && tx < CAMP.x + CAMP.w && ty < CAMP.y + CAMP.h;
}

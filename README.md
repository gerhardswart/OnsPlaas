# Ons Plaas

*Our farm.* A cozy farming game the whole family shares. Everyone plays on their own
Android phone or computer, whenever it suits them, on **one shared farm**. Farm tasks
and short mini games earn resources, and the family spends them together to grow the farm.

Designed for players aged 9 to 60: tap to walk, tap to act, little reading,
teamwork over competition. All characters, art and the world are original.

## Status

**Phase 2: one shared family farm.** The first player taps *Start a new family farm* and
gets a 6-letter family code; everyone else types that code to join. From then on every
phone and computer sees the same fields, storehouse, wishes and hearts, crops keep growing
while nobody plays, and the Family button shows who is on the farm and a noticeboard of
what everyone did. Phase 1 farming (plant, water, harvest, fish, fill villager wishes)
works the same, and *Just play on this device* still plays offline.

Firebase setup for the shared farm: see [docs/firebase-setup.md](docs/firebase-setup.md).

How to play: tap a spot to walk there, tap something to use it. On a keyboard, use
WASD or the arrow keys to walk and Space or E to use what is in front of you.

| Phase | What it adds |
| --- | --- |
| 0 | Project setup, installable web app, art style preview |
| 1 | Farming on one device: plant, water, harvest, storehouse, villager wishes, Fishing |
| 2 | Shared online farm (Firebase): family code, profiles, real-time crop growth, noticeboard |
| 3 | Kitchen Rush, Harvest Rush, Animal Round-up, family projects, first unlockable area |
| 4 | Play together live when online at the same time |
| 5 | Sound, outfits, decorations, Woodpile, Market Day, a full first season |

## Play it

- **On a computer:** open the game link and use the mouse (tap/click to walk) or WASD / arrow keys.
- **On Android:** open the link in Chrome, then use the menu → **Add to Home screen** (or **Install app**).
  It opens full screen like an app.

## Develop

```bash
npm install
npm run dev       # local dev server, also reachable from a phone on the same Wi-Fi
npm run build     # type-check and build to dist/
npm run preview   # serve the built game
npm run icons     # redraw the app icons in public/icons
```

Built with [Phaser 4](https://phaser.io), TypeScript and Vite. Every picture in the
game is drawn from code (`src/art/`), so there are no image files to manage.

Pushing to `main` builds the game and publishes it with GitHub Pages
(see `.github/workflows/deploy.yml`).

## Project layout

```
src/
  main.ts            game start-up, sharp rendering on phones
  config.ts          tile size, walking speed, storage keys
  art/               palette, characters, buildings, crops, animals, icons (all drawn in code)
  world/map.ts       the farm layout
  game/              farm state, crops and items, villagers, the store that changes the farm
  scenes/            Boot, Title (pick a farmer), Farm, UI overlay, Fishing
  sfx.ts             small synthesised sound effects
  net/firebase.ts    Firebase settings and anonymous sign-in
  net/remote.ts      the shared farm, noticeboard and members in the Realtime Database
  family.ts          family code helpers;  setup.ts  the start / join screen
public/              web app manifest, service worker, icons
docs/                setup guides
database.rules.json  Realtime Database security rules (paste into the Firebase console)
```

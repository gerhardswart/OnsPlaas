# Ons Plaas: notes for Claude

A cozy, shared family farming game. Owner: the person in the Claude project "FamilyGame".
The approved plan is the doc "Family farm game plan" in that project.

## Rules for this repo

- Everything is original: never copy names, characters, art, maps or music from existing games
  (Stardew Valley was named only as genre inspiration).
- Players are 9 to 60: tap-to-walk and tap-to-act, big touch targets (44px+), short words with pictures,
  no fail states, teamwork over competition, no chat with strangers, no ads, no purchases.
- Must run well in Chrome on Android phones and on desktop browsers, portrait and landscape.
- Art is drawn in code with the palette in `src/art/palette.ts`. Keep that look consistent.
- Draw art that stands still (or switches between a few looks) once with `src/art/bake.ts` and show it as an Image.
  A Graphics object is rebuilt every frame, which made phones slow. Keep live Graphics for things that change every frame.
- One shared farm per family in the Firebase Realtime Database (`farms/{CODE}`). Crop growth is worked out
  from timestamps. Change the shared farm only through `store.apply` with a pure op from `game/state.ts`,
  so it runs in a transaction. Test online code against the emulators with `?emulator=1`.
- Work phase by phase as in README.md; each phase ends with something playable for the family to test.
- Run `npm run build` (type-check + build) before every commit.

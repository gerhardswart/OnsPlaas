# Firebase setup (Phase 2: the shared family farm)

Ons Plaas keeps the shared family farm in a Firebase **Realtime Database**, so every
phone and computer sees the same farm. The project `ons-plaas` and its web app already
exist, and the web config is in `src/net/firebase.ts` (it is public by design; the
rules below decide who may read and change data). Two console steps remain, once:

1. **Turn on anonymous sign-in.** Firebase console → **Build → Authentication** →
   *Get started* (if shown) → **Sign-in method** → **Anonymous** → Enable → Save.
   Players never type a password; the 6-letter family code is what keeps a farm private.
2. **Set the database rules.** Firebase console → **Build → Realtime Database** →
   **Rules** tab. Replace everything with the contents of
   [`database.rules.json`](../database.rules.json) and click **Publish**.

What the rules allow:

- Only signed-in players (every device signs in anonymously by itself) can read or write.
- Nobody can list all farms; you must know a farm's code to open it.
- Noticeboard lines can be added but not changed or deleted.
- Each player can only change their own name and look.
- Each player can read and change only their own reminder note (`reminders`).
  (Added with the daily cat reminder: publish the rules again.)
- Family members can write the live game session (`live`), used for games together.
  (Added in Phase 4: publish the rules again if you set them up before.)
- Family members can write the shared woods (`wilds`): the monsters of the Forest.
  (Added with the shared monsters: publish the rules again. Until then each player
  fights their own monsters.)

## Data layout

```
farms/{CODE}/farm      plots, storehouse, wishes, hearts (shared, changed in transactions)
farms/{CODE}/feed      noticeboard lines
farms/{CODE}/members   who plays on this farm, who is on it right now, and where they stand
farms/{CODE}/live      the game the family is playing together right now, if any
farms/{CODE}/wilds     The Forest: the round, monster health and positions, who moves them
reminders/{player}     when and where to send the daily cat reminder, and when that player last cared for a cat
```

Each player's chosen seed and watering can are kept on their own device.

## The daily cat reminder

A job on GitHub (`.github/workflows/reminders.yml`) runs once an hour and sends the reminders that are due
through Firebase Cloud Messaging, which is free. It needs one private key, once:

1. Firebase console → **Project settings → Service accounts** → **Generate new private key**. A file is downloaded.
2. GitHub → **Settings → Secrets and variables → Actions → New repository secret**. Name it
   `FIREBASE_SERVICE_ACCOUNT` and paste everything in the file as the secret. Then delete the file.

This key opens the whole Firebase project, so never put it in the code, a message or an issue. If it ever gets out,
delete it in the Google Cloud console (IAM → Service accounts → Keys) and make a new one.

GitHub pauses the job after 60 days without a change to the repo. To start it again: **Actions → Cat reminders →
Enable workflow**.

## Testing locally

`npx firebase-tools@15 emulators:start` (version 16 needs Java 25) uses `firebase.json` (database on port 9000,
auth on 9099). Open the game with `?emulator=1` added to the address to use them.

## Free plan

The Spark plan gives 1 GB stored and 10 GB downloaded a month, and 100 devices
connected at once, far more than one family uses.

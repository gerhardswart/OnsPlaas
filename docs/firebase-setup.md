# Firebase setup (for Phase 2)

Ons Plaas keeps the shared family farm in Firebase, so every phone and computer
sees the same farm. You only need to do this once, when we reach Phase 2.
It takes about 5 minutes and is free for a family.

1. Go to <https://console.firebase.google.com> and sign in with a Google account.
2. Click **Create a project** and name it `ons-plaas`. Google Analytics is not needed.
3. In the project, open **Build → Firestore Database** and click **Create database**.
   Pick a location close to you and start in **production mode**.
4. Open **Build → Authentication → Get started** and enable the **Anonymous** sign-in method.
   (The family invite code is checked by the game; players never type a password.)
5. Open **Project settings → General → Your apps**, click the **</>** (web) icon,
   name the app `ons-plaas-web`, and copy the `firebaseConfig` values it shows.
6. Send those values to Claude in the project thread, or put them in `.env.local`
   using `.env.example` as the template.

The web config values are not secret: Firestore security rules, which Claude adds
in Phase 2, decide who can read and change the farm.

Free plan limits (Spark): about 50,000 reads and 20,000 writes a day, which is far
more than one family uses. See <https://firebase.google.com/docs/firestore/quotas>.

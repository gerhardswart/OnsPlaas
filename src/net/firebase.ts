import { initializeApp, FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, connectAuthEmulator, Auth } from 'firebase/auth';
import { getDatabase, connectDatabaseEmulator, Database } from 'firebase/database';

/**
 * Firebase settings for the shared family farm.
 *
 * These web settings are not secret: every web app ships them to the browser.
 * The database security rules (database.rules.json) decide who can read and write.
 * Values can be overridden with VITE_FIREBASE_* variables (see .env.example).
 */
const env = import.meta.env;
export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || 'AIzaSyAlGCMY8Grd4hi1y749mpRjGvTSA1Y7IJI',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'ons-plaas.firebaseapp.com',
  databaseURL: env.VITE_FIREBASE_DATABASE_URL || 'https://ons-plaas-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'ons-plaas',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || 'ons-plaas.firebasestorage.app',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '488116436256',
  appId: env.VITE_FIREBASE_APP_ID || '1:488116436256:web:c0e24b4f0978a132b22b45',
};

/** True once the Firebase values have been filled in. */
export function isOnlineConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.databaseURL && firebaseConfig.appId);
}

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Database | null = null;

/**
 * Start Firebase and sign this device in anonymously (players never type a password;
 * the family code is what keeps the farm private). Add ?emulator=1 to the page
 * address to use local Firebase emulators while developing.
 */
export async function connectFirebase(): Promise<{ db: Database; uid: string }> {
  if (!app) {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getDatabase(app);
    if (new URLSearchParams(location.search).has('emulator')) {
      connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      connectDatabaseEmulator(db, '127.0.0.1', 9000);
    }
  }
  const cred = auth!.currentUser ? { user: auth!.currentUser } : await signInAnonymously(auth!);
  return { db: db!, uid: cred.user.uid };
}

/** Turn a Firebase error into a sentence a family member can act on. */
export function friendlyError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  const msg = String((e as { message?: string })?.message ?? e);
  if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation')
    return 'Anonymous sign-in is not turned on yet in Firebase (Authentication → Sign-in method → Anonymous).';
  if (/permission[_ ]denied/i.test(code + msg))
    return 'Firebase said no. The database rules may not be set yet (see docs/firebase-setup.md).';
  if (code === 'auth/network-request-failed' || /network|offline/i.test(msg))
    return 'No internet connection. Try again when you are online.';
  return 'Something went wrong connecting to the family farm. Please try again.';
}

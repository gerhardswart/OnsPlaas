import { getMessaging, onRegistered, register, unregister } from 'firebase/messaging';
import { get, ref, update } from 'firebase/database';
import { connectFirebase } from './net/firebase';
import { STORAGE } from './config';
import { settings, saveSettings, Reminder, REMINDER_HOURS } from './settings';

/**
 * The daily cat reminder: one phone notification a day, also while the game is closed.
 *
 * This device keeps one small note in the database, reminders/{uid}: where to send the message, at which
 * hour, in which time zone, and when this player last cared for a cat. Nobody else can read it. Once an hour
 * a job on GitHub (scripts/send-reminders.mjs) looks at the notes and sends the messages that are due.
 */

/** The date here, as 2027-01-31. The sender uses the same form. */
const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The first day to remind on: today, or tomorrow when today's hour has already passed. */
function firstDay(hour: number) {
  const d = new Date();
  if (d.getHours() >= hour) d.setDate(d.getDate() + 1);
  return dayOf(d);
}

async function note() {
  const { db, uid } = await connectFirebase();
  return ref(db, `reminders/${uid}`);
}

/** Ask Firebase for this device's message address. `again` drops the old one first. */
async function address(again = false): Promise<string> {
  const sw = await navigator.serviceWorker.getRegistration();
  if (!sw) throw new Error('no service worker');
  await connectFirebase();
  const messaging = getMessaging();
  if (again) await unregister(messaging).catch(() => {});
  return new Promise((resolve, reject) => {
    onRegistered(messaging, resolve);
    register(messaging, { serviceWorkerRegistration: sw }).catch(reject);
  });
}

/** Why this phone cannot show notifications, in words for the player. Empty when it can. */
function problem() {
  if ('Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator) return '';
  const apple = /iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  return apple ? 'Add the game to your Home Screen first' : 'This browser cannot show reminders';
}

function remember(r: Reminder) {
  settings.reminder = r;
  saveSettings(settings);
}

// Quick taps are saved one after the other, and only the last one counts.
let chain: Promise<unknown> = Promise.resolve();

/**
 * Choose when the reminder comes. Call this straight from a tap: phones only ask for permission then.
 * Returns what went wrong, in words for the player, or '' when all is well.
 */
export async function setReminder(r: Reminder): Promise<string> {
  if (r !== 'off') {
    const why = problem();
    if (why) return why;
    if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') {
      remember('off');
      return 'Allow notifications in your phone settings first';
    }
  }
  remember(r);
  const job = chain.then(async () => {
    if (settings.reminder !== r) return '';
    try {
      if (r === 'off') await update(await note(), { fid: null, hour: null });
      else await save(r, await address());
      return '';
    } catch {
      if (settings.reminder === r) remember('off');
      return r === 'off' ? 'Could not turn it off. Try again later.' : 'Could not set it. Try again later.';
    }
  });
  chain = job;
  return job;
}

function lastCared() {
  try {
    return Number(localStorage.getItem(STORAGE.cared)) || null;
  } catch {
    return null;
  }
}

async function save(r: Exclude<Reminder, 'off'>, fid: string) {
  const hour = REMINDER_HOURS[r];
  await update(await note(), { fid, hour, cared: lastCared(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, from: firstDay(hour) });
}

/** When the family farm opens: keep the address and time zone right, and notice if notifications were blocked. */
export async function refreshReminder() {
  const r = settings.reminder;
  if (r === 'off') return;
  if (problem() || Notification.permission !== 'granted') {
    remember('off');
    await update(await note(), { fid: null, hour: null }).catch(() => {});
    return;
  }
  try {
    const at = await note();
    const old = (await get(at)).val() as { fid?: string } | null;
    // The sender removes an address that stopped working, so ask for a fresh one.
    const fid = await address(!old?.fid);
    if (settings.reminder !== r) return;
    if (old?.fid) await update(at, { fid, tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
    else await save(r, fid);
  } catch {
    /* offline: the note from last time still works */
  }
}

/** This player petted or fed a cat: no reminder needed today. */
export function caredForCat() {
  const now = Date.now();
  try {
    localStorage.setItem(STORAGE.cared, String(now)); // for a reminder turned on later today
  } catch {
    /* ignore */
  }
  if (settings.reminder === 'off') return;
  void note()
    .then((at) => update(at, { cared: now }))
    .catch(() => {});
}

/**
 * Send the daily cat reminders that are due. Runs once an hour on GitHub (.github/workflows/reminders.yml).
 *
 * Needs the Firebase service key in FIREBASE_SERVICE_ACCOUNT (a GitHub secret, never in the code).
 * The log of a public repo is public, so print only counts: no keys, addresses or player ids.
 */
import { createSign } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const DATABASE = 'https://ons-plaas-default-rtdb.asia-southeast1.firebasedatabase.app';
/** A reminder that is later than this is left out, so nobody gets one in the middle of the night. */
const MAX_LATE_HOURS = 4;
const MESSAGE = { title: 'The cats miss you! 🐾', body: 'Come and pet them or bring a treat.' };

/** The date and hour in a time zone. Throws for a time zone that does not exist. */
export function localTime(ms, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit' }).formatToParts(ms);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

/** The player's date when a reminder is due now, or null. */
export function dueDay(r, now) {
  if (!r || typeof r.fid !== 'string' || typeof r.hour !== 'number' || typeof r.tz !== 'string') return null;
  let t;
  try {
    t = localTime(now, r.tz);
  } catch {
    return null;
  }
  if (t.hour < r.hour || t.hour >= r.hour + MAX_LATE_HOURS) return null;
  if (r.sent === t.day || (r.from && t.day < r.from)) return null;
  if (typeof r.cared === 'number' && localTime(r.cared, r.tz).day === t.day) return null;
  return t.day;
}

/** Send what is due. `db` reads and changes the notes; `send` returns 'ok', 'gone' or 'failed'. */
export async function sendDue({ db, send, now = Date.now() }) {
  const count = { ok: 0, gone: 0, failed: 0 };
  for (const [uid, r] of Object.entries((await db.all()) ?? {})) {
    const day = dueDay(r, now);
    if (!day) continue;
    // Write it down first: a job that stops halfway must never send the same reminder twice.
    await db.patch(uid, { sent: day });
    const result = await send(r.fid).catch(() => 'failed');
    count[result]++;
    if (result === 'gone') await db.patch(uid, { fid: null, hour: null });
    if (result === 'failed') await db.patch(uid, { sent: r.sent ?? null }); // the next run tries again
  }
  return count;
}

/** Swap the service key for a pass that works for an hour. */
async function signIn(key) {
  const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const iat = Math.floor(Date.now() / 1000);
  const scope = ['firebase.messaging', 'firebase.database', 'userinfo.email'].map((s) => `https://www.googleapis.com/auth/${s}`).join(' ');
  const aud = 'https://oauth2.googleapis.com/token';
  const claim = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ iss: key.client_email, scope, aud, iat, exp: iat + 3600 })}`;
  const assertion = `${claim}.${createSign('RSA-SHA256').update(claim).sign(key.private_key, 'base64url')}`;
  const res = await fetch(aud, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
  if (!res.ok) throw new Error(`Google did not accept the service key (${res.status})`);
  return (await res.json()).access_token;
}

async function main() {
  const secret = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!secret) {
    console.log('::notice::No reminders sent: the FIREBASE_SERVICE_ACCOUNT secret is not set yet (docs/firebase-setup.md).');
    return;
  }
  let key;
  try {
    key = JSON.parse(secret);
  } catch {
    // The parser's own message would show a piece of the key.
  }
  if (!key?.private_key || !key.client_email || !key.project_id) throw new Error('FIREBASE_SERVICE_ACCOUNT is not a whole service key file');

  const headers = { Authorization: `Bearer ${await signIn(key)}`, 'Content-Type': 'application/json' };
  const ask = async (path, init) => {
    const res = await fetch(`${DATABASE}/reminders${path}.json`, { ...init, headers });
    if (!res.ok) throw new Error(`The database answered ${res.status}`);
    return res.json();
  };
  const db = {
    all: () => ask(''),
    patch: (uid, change) => ask(`/${encodeURIComponent(uid)}`, { method: 'PATCH', body: JSON.stringify(change) }),
  };
  const send = async (fid) => {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${key.project_id}/messages:send`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message: { fid, data: MESSAGE, webpush: { headers: { TTL: String(MAX_LATE_HOURS * 3600), Urgency: 'high' } } },
      }),
    });
    if (!res.ok && res.status !== 404) console.log(`Firebase answered ${res.status}`);
    return res.ok ? 'ok' : res.status === 404 ? 'gone' : 'failed';
  };

  const { ok, gone, failed } = await sendDue({ db, send });
  console.log(`Sent ${ok}, no longer there ${gone}, failed ${failed}`);
  if (failed && !ok) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.log(`::error::${e.message}`);
    process.exitCode = 1;
  });
}

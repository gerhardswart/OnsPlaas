// Ons Plaas service worker: lets Android install the game, opens it offline, and keeps the saved
// version whole. A new version replaces the saved one only once every file it needs has arrived,
// so a lost connection halfway through an update can never leave a game that will not open.
const CACHE = 'onsplaas-v2';
const PAGE = new URL('./', self.location.href).href;
// With a saved version at hand, wait this long for a new one before opening the saved one.
const PATIENCE_MS = 15000;

const versionOf = (html) => (html.match(/name="ons-plaas-version" content="([\d.]+)"/) || [])[1] || '0.0.0';
const assetsOf = (html) => [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => new URL(m[1], PAGE).href);
const isOlder = (a, b) => {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] < pb[i];
  return false;
};

/** Fetch the newest page and all its files, then save them together. Throws if anything is missing. */
async function getNewest() {
  const cache = await caches.open(CACHE);
  const res = await fetch(PAGE, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`page ${res.status}`);
  const html = await res.clone().text();
  const saved = await cache.match(PAGE);
  // Never step back to an older version, for example from a slow copy on the host's side.
  if (saved && isOlder(versionOf(html), versionOf(await saved.clone().text()))) return saved;
  const assets = assetsOf(html);
  await Promise.all(
    assets.map(async (url) => {
      if (await cache.match(url)) return;
      const file = await fetch(url);
      if (!file.ok) throw new Error(`file ${file.status}`);
      await cache.put(url, file);
    }),
  );
  await cache.put(PAGE, res.clone());
  // The new version is complete: files of earlier versions can go.
  for (const req of await cache.keys()) {
    if (req.url.startsWith(`${PAGE}assets/`) && !assets.includes(req.url)) await cache.delete(req);
  }
  return res;
}

async function openPage(newest) {
  const saved = await (await caches.open(CACHE)).match(PAGE);
  if (!saved) return newest.catch(() => fetch(PAGE));
  const late = new Promise((r) => setTimeout(() => r(saved), PATIENCE_MS));
  return Promise.race([newest.catch(() => saved), late]);
}

// Saving a whole version first means the old service worker and its copy stay until this one is ready.
self.addEventListener('install', (e) => e.waitUntil(getNewest().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    const newest = getNewest();
    e.waitUntil(newest.catch(() => {}));
    e.respondWith(openPage(newest));
    return;
  }
  // The page is saved only by getNewest, and the version check must always ask the host.
  if (url.href.split('?')[0] === PAGE || url.pathname.endsWith('/version.json')) return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // Files in assets/ have their contents in their name, so a saved one is always right.
      const saved = await cache.match(req);
      if (saved && url.href.startsWith(`${PAGE}assets/`)) return saved;
      try {
        const res = await fetch(req);
        if (res.ok) await cache.put(req, res.clone());
        return res.ok ? res : saved || res;
      } catch (err) {
        if (saved) return saved;
        throw err;
      }
    })(),
  );
});

// The daily cat reminder (sent by scripts/send-reminders.mjs). Phones want every message shown.
self.addEventListener('push', (e) => {
  let text = {};
  try {
    text = e.data.json().data || {};
  } catch {
    /* no text came along: use the words below */
  }
  e.waitUntil(
    self.registration.showNotification(text.title || 'The cats miss you! 🐾', {
      body: text.body || 'Come and pet them or bring a treat.',
      icon: 'icons/icon-192.png',
      tag: 'cats',
    }),
  );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((open) => {
      const game = open.find((c) => c.url.startsWith(PAGE));
      return game ? game.focus() : self.clients.openWindow(PAGE);
    }),
  );
});

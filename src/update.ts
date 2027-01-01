/**
 * Notice when a new version of Ons Plaas has been released and refresh the game gently.
 *
 * Each release writes its version number and a line on what is new into version.json. A running
 * game checks that file when it opens, every few minutes, and whenever the player comes back to the
 * tab or the phone goes online. When that version is higher than this one (never for an older one),
 * a small notice slides in at the top with a big "Refresh" button. The game never refreshes by
 * itself: the player chooses when.
 *
 * Refresh first fetches the whole new version. If that fails, the game just keeps running.
 * The farm lives in Firebase, so a refresh never loses farm progress.
 */

const CHECK_EVERY_MS = 5 * 60 * 1000;
const GIVE_UP_MS = 60 * 1000;

export type UpdateStatus = 'idle' | 'checking' | 'current' | 'getting' | 'check-failed' | 'get-failed';

/** What the game knows about updates. `latest` stays set until the update is in, or is withdrawn. */
export const updates = {
  status: 'idle' as UpdateStatus,
  latest: null as { version: string; notes: string } | null,
  lastChecked: 0,
};

const listeners = new Set<() => void>();
/** Call `fn` whenever `updates` changes. Returns a function that stops it. */
export function onUpdates(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
function change(next: Partial<typeof updates>) {
  Object.assign(updates, next);
  drawNotice();
  drawLabel();
  listeners.forEach((fn) => fn());
}

/** True when version `a` is higher than `b` ("1.10.0" is higher than "1.9.0"). */
export function isNewer(a: string, b: string) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] > pb[i];
  return false;
}

/** Ask the host which version is live. */
export async function checkForUpdates() {
  if (updates.status === 'checking' || updates.status === 'getting') return;
  change({ status: 'checking' });
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(GIVE_UP_MS) });
    if (!res.ok) throw new Error(String(res.status));
    const { version, notes } = (await res.json()) as { version?: string; notes?: string };
    if (!version) throw new Error('no version');
    change({ status: 'current', lastChecked: Date.now(), latest: isNewer(version, __VERSION__) ? { version, notes: notes ?? '' } : null });
  } catch {
    // Offline or the host is busy. A new version seen earlier is still waiting.
    change({ status: 'check-failed' });
  }
}

/** Fetch the whole new version, and only then reload into it. */
export async function applyUpdate() {
  if (!updates.latest || updates.status === 'getting') return;
  change({ status: 'getting' });
  try {
    const signal = AbortSignal.timeout(GIVE_UP_MS);
    const page = await fetch('./', { cache: 'no-cache', signal });
    const html = await page.text();
    const version = html.match(/name="ons-plaas-version" content="([\d.]+)"/)?.[1];
    if (!page.ok || !version || !isNewer(version, __VERSION__)) throw new Error('not there yet');
    // The service worker saves these, so the reload opens straight away.
    const files = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
    await Promise.all(
      files.map(async (f) => {
        const res = await fetch(f, { signal });
        if (!res.ok) throw new Error(String(res.status));
        await res.arrayBuffer();
      }),
    );
    location.reload();
  } catch {
    change({ status: 'get-failed' });
  }
}

export function watchForUpdates() {
  if (!import.meta.env.PROD) return;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdates();
  });
  window.addEventListener('online', checkForUpdates);
  setInterval(checkForUpdates, CHECK_EVERY_MS);
  checkForUpdates();
}

/** The badges are drawn on the canvas, which screen readers cannot see, so say the same in hidden text. */
function drawLabel() {
  let el = document.getElementById('update-label');
  if (!el) {
    el = document.createElement('div');
    el.id = 'update-label';
    el.setAttribute('role', 'status');
    el.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
    document.body.append(el);
  }
  const label = updates.latest ? 'Update available' : '';
  if (el.textContent !== label) el.textContent = label;
}

/** The version whose notice the player put away with ✕. */
let putAway = '';

/** Show, change or remove the notice at the top, to match `updates`. */
function drawNotice() {
  const { latest, status } = updates;
  let box = document.getElementById('update-notice');
  if (!latest || latest.version === putAway) {
    box?.remove();
    return;
  }
  box ??= makeNotice();
  box.querySelector('b')!.textContent = latest.version;
  box.querySelector('small')!.textContent = status === 'get-failed' ? 'Could not get it. You can keep playing.' : latest.notes;
  const go = box.querySelector<HTMLButtonElement>('.go')!;
  go.textContent = status === 'getting' ? 'Getting it…' : 'Refresh ↻';
  go.disabled = status === 'getting';
}

function makeNotice() {
  document.getElementById('update-notice-css')?.remove();
  const style = document.createElement('style');
  style.id = 'update-notice-css';
  style.textContent = `
    #update-notice { position: fixed; left: 50%; top: max(10px, env(safe-area-inset-top)); z-index: 30;
      transform: translate(-50%, -150%); transition: transform 0.35s ease-out;
      display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 16px; width: max-content; max-width: min(460px, calc(100vw - 20px));
      box-sizing: border-box; background: #fff8ea; color: #2b2118; border-radius: 30px;
      box-shadow: 0 4px 0 rgba(0,0,0,0.18); font: 600 18px Fredoka, system-ui, sans-serif; touch-action: manipulation; }
    #update-notice.show { transform: translate(-50%, 0); }
    #update-notice button { min-height: 48px; border: 0; border-radius: 24px; cursor: pointer;
      font: 700 18px Fredoka, system-ui, sans-serif; touch-action: manipulation; }
    #update-notice small { display: block; font-size: 15px; font-weight: 500; line-height: 1.3; }
    #update-notice .go { flex: none; padding: 0 20px; background: #c8553d; color: #fff8ea; box-shadow: 0 3px 0 rgba(0,0,0,0.18); }
    #update-notice .go:active { transform: translateY(3px); box-shadow: none; }
    #update-notice .later { flex: none; width: 48px; background: transparent; color: #2b2118; font-size: 22px; }
  `;
  document.head.appendChild(style);

  const box = document.createElement('div');
  box.id = 'update-notice';
  box.setAttribute('role', 'status');
  box.innerHTML = `<span>🌱 Version <b></b><small></small></span>
    <button class="go" type="button">Refresh ↻</button>
    <button class="later" type="button" aria-label="Later">✕</button>`;
  // Keep taps on the notice away from the game underneath.
  for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'mousedown']) {
    box.addEventListener(ev, (e) => e.stopPropagation());
  }
  box.querySelector('.go')!.addEventListener('click', () => void applyUpdate());
  box.querySelector('.later')!.addEventListener('click', () => {
    putAway = updates.latest?.version ?? '';
    box.classList.remove('show');
    setTimeout(drawNotice, 400);
  });
  document.body.appendChild(box);
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('show')));
  return box;
}

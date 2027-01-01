/**
 * Notice when a new version of Ons Plaas has been deployed and refresh the game gently.
 *
 * Each release writes its version number and a line on what is new into version.json. A running game checks that file now and then
 * (every few minutes, and whenever the player comes back to the tab or the phone goes online).
 * When that version is higher than this one (never for an older one):
 * - a small notice slides in at the top with a big "Refresh" button, so nobody is cut off mid-task;
 * - and if the player leaves the game and comes back later, it refreshes by itself at that safe
 *   moment, unless a mini-game is still running.
 * The farm lives in Firebase, so a refresh never loses farm progress.
 */

const CHECK_EVERY_MS = 5 * 60 * 1000;

/** True when version `a` is higher than `b` ("1.10.0" is higher than "1.9.0"). */
export function isNewer(a: string, b: string) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] > pb[i];
  return false;
}

export function watchForUpdates(isBusy: () => boolean) {
  if (!import.meta.env.PROD) return;

  let newVersion = false;
  let checking = false;

  const check = async () => {
    if (newVersion || checking || !navigator.onLine) return;
    checking = true;
    try {
      const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const { version, notes } = (await res.json()) as { version?: string; notes?: string };
        if (version && isNewer(version, __VERSION__)) {
          newVersion = true;
          showNotice(version, notes ?? '');
        }
      }
    } catch {
      /* offline or the host is busy: try again later */
    } finally {
      checking = false;
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    // Coming back after being away is the safest moment to switch to the new version.
    if (newVersion && !isBusy()) location.reload();
    else check();
  });
  window.addEventListener('online', check);
  setInterval(check, CHECK_EVERY_MS);
  setTimeout(check, 30 * 1000);
}

function showNotice(version: string, notes: string) {
  if (document.getElementById('update-notice')) return;
  const style = document.createElement('style');
  style.textContent = `
    #update-notice { position: fixed; left: 50%; top: max(10px, env(safe-area-inset-top)); z-index: 30;
      transform: translate(-50%, -150%); transition: transform 0.35s ease-out;
      display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 16px; max-width: calc(100vw - 20px);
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
  box.innerHTML = `<span>🌱 New version <b></b><small></small></span>
    <button class="go" type="button">Refresh ↻</button>
    <button class="later" type="button" aria-label="Later">✕</button>`;
  box.querySelector('b')!.textContent = version;
  box.querySelector('small')!.textContent = notes;
  // Keep taps on the notice away from the game underneath.
  for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'mousedown']) {
    box.addEventListener(ev, (e) => e.stopPropagation());
  }
  box.querySelector('.go')!.addEventListener('click', () => location.reload());
  box.querySelector('.later')!.addEventListener('click', () => {
    box.classList.remove('show');
    setTimeout(() => box.remove(), 400);
  });
  document.body.appendChild(box);
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('show')));
}

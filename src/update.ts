/**
 * Notice when a new version of Ons Plaas has been deployed and refresh the game gently.
 *
 * Each build writes its id into version.json. A running game checks that file now and then
 * (every few minutes, and whenever the player comes back to the tab or the phone goes online).
 * When the id differs:
 * - a small notice slides in at the top with a big "Refresh" button, so nobody is cut off mid-task;
 * - and if the player leaves the game and comes back later, it refreshes by itself at that safe
 *   moment, unless a mini-game is still running.
 * The farm lives in Firebase, so a refresh never loses farm progress.
 */

const CHECK_EVERY_MS = 5 * 60 * 1000;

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
        const { build } = (await res.json()) as { build?: string };
        if (build && build !== __BUILD_ID__) {
          newVersion = true;
          showNotice();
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

function showNotice() {
  if (document.getElementById('update-notice')) return;
  const style = document.createElement('style');
  style.textContent = `
    #update-notice { position: fixed; left: 50%; top: max(10px, env(safe-area-inset-top)); z-index: 30;
      transform: translate(-50%, -150%); transition: transform 0.35s ease-out;
      display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 16px; max-width: calc(100vw - 20px);
      box-sizing: border-box; white-space: nowrap; background: #fff8ea; color: #2b2118; border-radius: 30px;
      box-shadow: 0 4px 0 rgba(0,0,0,0.18); font: 600 18px Fredoka, system-ui, sans-serif; touch-action: manipulation; }
    #update-notice.show { transform: translate(-50%, 0); }
    #update-notice button { min-height: 48px; border: 0; border-radius: 24px; cursor: pointer;
      font: 700 18px Fredoka, system-ui, sans-serif; touch-action: manipulation; }
    #update-notice .go { padding: 0 20px; background: #c8553d; color: #fff8ea; box-shadow: 0 3px 0 rgba(0,0,0,0.18); }
    #update-notice .go:active { transform: translateY(3px); box-shadow: none; }
    #update-notice .later { width: 48px; background: transparent; color: #2b2118; font-size: 22px; }
  `;
  document.head.appendChild(style);

  const box = document.createElement('div');
  box.id = 'update-notice';
  box.setAttribute('role', 'status');
  box.innerHTML = `<span>🌱 New version!</span>
    <button class="go" type="button">Refresh ↻</button>
    <button class="later" type="button" aria-label="Later">✕</button>`;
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

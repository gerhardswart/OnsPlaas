/**
 * Register the service worker so Android can install Ons Plaas to the home screen
 * and open it full screen. Only in production builds, and never fatal.
 */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* some hosts and embedded viewers do not allow service workers; the game still runs */
    });
  });
}

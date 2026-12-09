/** Daftarkan service worker hasil build (`./sw.js`) untuk PWA offline caching. */
export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (!import.meta.env.PROD) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* abaikan bila dijalankan dari skema non-http(s) */
    });
  });
}

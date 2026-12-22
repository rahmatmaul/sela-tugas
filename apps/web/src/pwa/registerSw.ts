/** Daftarkan service worker hasil build (`./sw.js`) untuk PWA offline caching. */
export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (!import.meta.env.PROD) return;
  // Di dalam APK Android WebView semua aset sudah terpaket lokal pada assets/web/.
  if (
    window.SelaAndroidV2 !== undefined ||
    window.location.hostname === 'appassets.androidplatform.net'
  ) {
    return;
  }
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* abaikan bila dijalankan dari skema non-http(s) */
    });
  });
}

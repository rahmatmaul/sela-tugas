import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { buildServiceWorkerSource } from './src/pwa/serviceWorkerTemplate';

/**
 * Plugin kecil tanpa dependency tambahan: setelah bundle selesai, tulis `sw.js`
 * berisi daftar aset hasil build (hash) + aset statis publik agar Web App tetap
 * terbuka saat sinyal kampus lemah.
 */
function selaServiceWorker(): Plugin {
  return {
    name: 'sela-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((file) => !file.endsWith('.map'));
      const publicAssets = [
        'index.html',
        'manifest.webmanifest',
        'icons/icon.svg',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/maskable-512.png',
        'icons/apple-touch-icon.png'
      ];
      const assets = Array.from(new Set(['./', ...publicAssets, ...built])).map((file) =>
        file === './' ? file : `./${file}`
      );
      const version = `sela-web-${Date.now().toString(36)}`;
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: buildServiceWorkerSource(assets, version)
      });
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), selaServiceWorker()],
  clearScreen: false,
  server: {
    host: '127.0.0.1',
    port: 4317,
    strictPort: true
  },
  build: {
    target: 'es2022',
    sourcemap: false
  }
});

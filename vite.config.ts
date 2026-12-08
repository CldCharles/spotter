import { execSync } from 'node:child_process';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

/** Short commit hash, joined to bug reports so a report points at the code it was made on. */
function appVersion() {
  try { return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim(); }
  catch { return 'dev'; }
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(appVersion()) },
  root: 'src/web',
  publicDir: '../../public',
  build: { outDir: '../../dist/web', emptyOutDir: true },
  server: {
    port: 5180,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:3010' },
  },
  plugins: [
    react(),
    tailwindcss(),
    // Installable app: the service worker caches the app itself so it opens even with a weak
    // signal in the gym. API responses are never cached. A new version takes over at once and
    // the page reloads by itself (registered in main.tsx).
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      workbox: {
        clientsClaim: true,
        skipWaiting: true,
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallbackDenylist: [/^\/api\//],
      },
      // One manifest for every language: the name works everywhere, the description is in
      // English, the language most friends share. The app itself follows each phone's choice.
      manifest: {
        name: 'Spotter',
        short_name: 'Spotter',
        description: 'Workout log for Gymbox Sinchon, in French, English, Korean and Thai.',
        lang: 'en',
        dir: 'ltr',
        start_url: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f1efe9',
        theme_color: '#f1efe9',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    root: '.',
    include: ['test/**/*.test.ts'],
  },
});

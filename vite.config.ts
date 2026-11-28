import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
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
      manifest: {
        name: 'Spotter',
        short_name: 'Spotter',
        description: 'Carnet d’entraînement pour Gymbox Sinchon.',
        lang: 'fr',
        start_url: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#111312',
        theme_color: '#111312',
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

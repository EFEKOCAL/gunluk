import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/gunluk/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Kalıcı kopyası kendi index.html'iyle açılsın; Günlük'ün sayfasına yönlendirilmesin.
      workbox: {
        navigateFallbackDenylist: [/\/kalici\//, /\/kendine-gel\//],
        // 3B vücut haritası (three + model, ~1,5 MB) baştan indirilmez; Spor sayfası ilk açılınca gelir, sonra çevrimdışı da çalışır.
        globIgnores: ['**/Vucut3B-*.js'],
        runtimeCaching: [{
          urlPattern: /\/assets\/(Vucut3B|vucut)-[^/]+\.(js|glb)$/,
          handler: 'CacheFirst',
          options: { cacheName: 'vucut-3b', expiration: { maxEntries: 4 } },
        }],
      },
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Günlük',
        short_name: 'Günlük',
        lang: 'tr',
        start_url: '/gunluk/',
        scope: '/gunluk/',
        display: 'standalone',
        background_color: '#181614',
        theme_color: '#181614',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        // Büyük kütüphaneler ayrı parça: ana parça küçülür, önbellekte ayrı kalır.
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined
          if (/node_modules\/(recharts|d3-[^/]+|victory-vendor|internmap|decimal\.js-light|es-toolkit|immer|reselect|redux|@reduxjs)\//.test(id)) return 'recharts'
          if (id.includes('node_modules/@supabase/')) return 'supabase'
          return undefined
        },
      },
    },
  },
})

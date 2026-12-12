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
      workbox: { navigateFallbackDenylist: [/\/kalici\//, /\/kendine-gel\//] },
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Günlük',
        short_name: 'Günlük',
        lang: 'tr',
        start_url: '/gunluk/',
        scope: '/gunluk/',
        display: 'standalone',
        background_color: '#f6f7f9',
        theme_color: '#2f6fed',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
})

import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

// Base path disesuaikan dengan nama repositori GitHub Pages: itocash
const basePath = '/itocash/'

export default defineConfig({
  base: basePath,
  resolve: {
    alias: {
      '@': '/src',
    },
  },
  plugins: [
    vue(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'ItoCash — Pencatat Keuangan Pribadi',
        short_name: 'ItoCash',
        description: 'Aplikasi pencatat keuangan pribadi offline-first dengan input cepat.',
        theme_color: '#10C088',
        background_color: '#F4F6F8',
        display: 'standalone',
        orientation: 'portrait',
        start_url: basePath,
        scope: basePath,
        lang: 'id',
        icons: [
          {
            src: 'favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
      },
    }),
  ],
  test: {
    environment: 'node',
    globals: true,
    include: ['src/**/*.test.ts'],
  },
})

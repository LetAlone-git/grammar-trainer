import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.svg'],
      manifest: {
        name: '语法伴读 · 英语语法新思维刷题室',
        short_name: '语法伴读',
        description: '紧贴《英语语法新思维》三册与84步伴读路线图的智能间隔复习刷题应用',
        theme_color: '#1D4ED8',
        background_color: '#F8FAFC',
        display: 'standalone',
        orientation: 'portrait-primary',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: 'pwa-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) return 'vendor';
          if (id.includes('/data/questions/unit00') || id.includes('/data/questions/unit01')) return 'q-beginner-1';
          if (id.includes('/data/questions/unit02') || id.includes('/data/questions/unit03')) return 'q-beginner-2';
          if (id.includes('/data/questions/unit04') || id.includes('/data/questions/unit05')) return 'q-intermediate-1';
          if (id.includes('/data/questions/unit06')) return 'q-intermediate-2';
          if (id.includes('/data/questions/unit07') || id.includes('/data/questions/unit08') || id.includes('/data/questions/unit09')) return 'q-advanced';
        },
      },
    },
  },
});

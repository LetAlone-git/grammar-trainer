import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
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

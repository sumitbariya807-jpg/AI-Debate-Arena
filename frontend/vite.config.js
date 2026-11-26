import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // The code editor chunk (CodeMirror + 5 languages) is ~680 kB but only
    // loads on coding problem pages
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        // Long-lived vendor chunks: they change rarely, so browsers keep them cached
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\/](react|react-dom|react-router|react-router-dom|scheduler)[\/]/.test(id)) return 'react';
          if (/[\/](chart\.js|react-chartjs-2)[\/]/.test(id)) return 'charts';
          if (/[\/]framer-motion[\/]/.test(id)) return 'motion';
          if (/[\/](@codemirror|@lezer|codemirror|crelt|style-mod|w3c-keyname)[\/]/.test(id)) return 'editor';
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true
  }
});


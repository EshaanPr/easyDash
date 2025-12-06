import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Optimize chunk splitting for better caching
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-mui': ['@mui/material', '@mui/icons-material', '@emotion/react', '@emotion/styled'],
          'vendor-utils': ['luxon', 'axios'],
        },
      },
      external: [
        'matrix-js-sdk',
        'electron',
        'electron-store',
        'sqlite3',
      ],
    },
    // Enable minification and source maps for production
    minify: 'terser',
    sourcemap: false, // Disable in production for smaller bundle
    // Optimize chunk size warnings
    chunkSizeWarningLimit: 1000,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  optimizeDeps: {
    exclude: ['matrix-js-sdk', 'electron', 'electron-store', 'sqlite3'],
  },
});

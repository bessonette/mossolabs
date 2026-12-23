import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  // The Playwright e2e stack runs a second Vite in this folder; keep its dep cache
  // separate so it never rewrites node_modules/.vite/deps under the dev server.
  cacheDir: process.env.VITE_CACHE_DIR || 'node_modules/.vite',
  plugins: [
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
    }),
    react(),
    tailwindcss()
  ],
  // Loaded on demand (Check spelling): named here so a cold dep cache does not find it late,
  // re-optimise and reload the page under the editor.
  optimizeDeps: { include: ['nspell'] },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
})

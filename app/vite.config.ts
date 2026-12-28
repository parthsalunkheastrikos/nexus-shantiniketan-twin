/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Pinned so this demo can run beside the other PoCs (5173-5175 are taken).
const SERVER = 'http://127.0.0.1:4180'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@data': new URL('../data', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1').replaceAll('%20', ' ') } },
  server: {
    port: 5180,
    strictPort: true,
    fs: { allow: ['..'] },
    proxy: { '/api': SERVER, '/ws': { target: SERVER, ws: true } },
  },
  build: { chunkSizeWarningLimit: 2000 },
  test: { environment: 'node' },
})

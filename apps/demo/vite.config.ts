import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@star/phone-games': path.resolve(root, '../../packages/phone-games/src/index.ts'),
    },
  },
  server: {
    port: 5179,
  },
})

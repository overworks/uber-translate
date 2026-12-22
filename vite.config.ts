import { defineConfig } from 'vite'
import { crx } from '@crxjs/vite-plugin'
import manifest from './manifest.config'
import { modelMetadata } from './scripts/model-metadata'

export default defineConfig({
  plugins: [crx({ manifest }), modelMetadata()],
  build: { chunkSizeWarningLimit: 1200 },
  server: {
    port: 5173,
    strictPort: true,
    hmr: {
      port: 5173,
    },
  },
})

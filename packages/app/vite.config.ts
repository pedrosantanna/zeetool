import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Always use the engine's source in dev and tests, so engine edits show up without a rebuild.
// The longer key must come first: '@zee-tool/engine' would otherwise also match '@zee-tool/engine/stage'.
const engineAliases = {
  '@zee-tool/engine/stage': path.resolve(import.meta.dirname, '../engine/src/stage/index.ts'),
  '@zee-tool/engine': path.resolve(import.meta.dirname, '../engine/src/index.ts'),
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: engineAliases },
  server: { port: 3002 },
  // three/webgpu alone is ~1.2 MB minified; the 500 kB default warning cannot be met by splitting.
  build: { chunkSizeWarningLimit: 2048 },
})

import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Always use the engine's source in dev and tests, so engine edits show up without a rebuild.
// Longer keys first: '@zee-tool/engine' would otherwise also match '@zee-tool/engine/stage'.
// `three` is not aliased: the root pnpm override keeps one copy (test/one-three.test.ts).
export const aliases = [
  { find: '@zee-tool/engine/stage', replacement: path.resolve(import.meta.dirname, '../engine/src/stage/index.ts') },
  { find: '@zee-tool/engine/mesh', replacement: path.resolve(import.meta.dirname, '../engine/src/mesh/index.ts') },
  { find: '@zee-tool/engine/rig', replacement: path.resolve(import.meta.dirname, '../engine/src/rig/index.ts') },
  { find: /^@zee-tool\/engine$/, replacement: path.resolve(import.meta.dirname, '../engine/src/index.ts') },
  // Transition alias: the old app's modules are imported, never copied (removed by task 8B.16).
  { find: /^@zee-app\//, replacement: path.resolve(import.meta.dirname, '../app/src') + '/' },
  { find: /^@\//, replacement: path.resolve(import.meta.dirname, 'src') + '/' },
]

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: aliases },
  server: { port: 3012, fs: { allow: [path.resolve(import.meta.dirname, '../..')] } },
  build: {
    // three/webgpu alone is ~1.2 MB minified.
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('/three/')) return 'three'
          return 'vendor'
        },
      },
    },
  },
})

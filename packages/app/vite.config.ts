import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Always use the engine's source in dev and tests, so engine edits show up without a rebuild.
// The longer key must come first: '@zee-tool/engine' would otherwise also match '@zee-tool/engine/stage'.
const engineAliases = {
  '@zee-tool/engine/stage': path.resolve(import.meta.dirname, '../engine/src/stage/index.ts'),
  '@zee-tool/engine/rig': path.resolve(import.meta.dirname, '../engine/src/rig/index.ts'),
  '@zee-tool/engine': path.resolve(import.meta.dirname, '../engine/src/index.ts'),
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: engineAliases },
  server: { port: 3002 },
  // three/webgpu alone is ~1.2 MB minified, so the vendor chunks stay above the 500 kB default.
  // three and the export/encoding libraries get their own chunks to keep the app chunk small and
  // cacheable across releases.
  build: {
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('/three/')) return 'three'
          if (/@gltf-transform|meshoptimizer|mediabunny|gifenc|three-bvh-csg|three-mesh-bvh/.test(id)) return 'export'
          return 'vendor'
        },
      },
    },
  },
})

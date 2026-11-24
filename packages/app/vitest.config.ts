import path from 'node:path'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Same engine aliases as vite.config.ts (longer key first). Plugin tests run in node;
// component tests opt into jsdom with a `// @vitest-environment jsdom` first line.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@zee-tool/engine/stage': path.resolve(import.meta.dirname, '../engine/src/stage/index.ts'),
      '@zee-tool/engine/rig': path.resolve(import.meta.dirname, '../engine/src/rig/index.ts'),
      '@zee-tool/engine': path.resolve(import.meta.dirname, '../engine/src/index.ts'),
    },
  },
  test: {
    name: 'app',
    environment: 'node',
    include: ['test/**/*.test.ts', 'test/**/*.test.tsx'],
    passWithNoTests: true,
  },
})

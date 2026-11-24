import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const here = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  resolve: {
    alias: [
      { find: '@zee-tool/engine/mesh', replacement: path.resolve(here, '../engine/src/mesh/index.ts') },
      { find: /^@zee-tool\/engine$/, replacement: path.resolve(here, '../engine/src/index.ts') },
    ],
  },
  test: { name: 'cli', environment: 'node', include: ['test/**/*.test.ts'], passWithNoTests: true },
})

import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const here = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  resolve: {
    alias: { '@zee-tool/engine': path.resolve(here, '../engine/src/index.ts') },
  },
  test: { name: 'cli', environment: 'node', include: ['test/**/*.test.ts'], passWithNoTests: true },
})

import { defineConfig } from 'vitest/config'

// Vitest 5 replaced workspace files with `projects`; each package owns its vitest.config.ts.
export default defineConfig({
  test: { projects: ['packages/*'] },
})

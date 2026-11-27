import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { aliases } from './vite.config'

// Node by default; component tests opt into jsdom with a `// @vitest-environment jsdom` first line.
export default defineConfig({
  plugins: [react()],
  resolve: { alias: aliases },
  test: {
    name: 'app-toolcraft',
    environment: 'node',
    include: ['test/**/*.test.ts', 'test/**/*.test.tsx'],
    passWithNoTests: true,
  },
})

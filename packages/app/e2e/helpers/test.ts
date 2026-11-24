import { test as base } from '@playwright/test'

export { expect } from '@playwright/test'

/** Vite HMR messages that would swap or reload app code mid-test, or cover it with the error overlay. */
const CODE_RELOADS = new Set(['update', 'full-reload', 'prune', 'error'])

/**
 * `test` with a `page` that keeps the app code it loaded: Vite's HMR updates and source-file full
 * reloads are dropped, so editing `packages/app/src` (or the engine) while the suite runs does not
 * reload the page under a test (nor show Vite's overlay for a half-written file). Everything else on
 * the HMR socket passes through: workspace events (`custom` messages), pings, and reloads after a
 * dependency re-optimisation (`path: '*'`).
 * On CI nothing edits sources during a run, so this is a no-op there.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.routeWebSocket(/.*/, (ws) => {
      const server = ws.connectToServer()
      server.onMessage((message) => {
        if (typeof message === 'string') {
          try {
            const payload = JSON.parse(message) as { type?: string; path?: string }
            if (payload.type && CODE_RELOADS.has(payload.type) && payload.path !== '*') return
          } catch {
            // not JSON: forward as is
          }
        }
        ws.send(message)
      })
    })
    await use(page)
  },
})

import { expect, test } from '@playwright/test'
import {
  copyFixtureGlb,
  createWorkspace,
  expectViewportRendered,
  glbObject,
  readObject,
  removeWorkspace,
  startDev,
  waitForViewportReady,
  writeObject,
  type DevServer,
  type Workspace,
} from './helpers/workspace'

// The Phase 0 gate as one named test: an agent writes an object file, the app shows and renders it,
// the human edits it, and the edit lands on disk.

let ws: Workspace
let server: DevServer

test.beforeEach(async () => {
  ws = await createWorkspace()
  server = await startDev(ws)
})

test.afterEach(async () => {
  await server?.close()
  await removeWorkspace(ws)
})

test('Phase 0 acceptance: write → inventory row → tab → status badge → edit → disk', async ({ page }) => {
  await page.goto(server.url)
  await expect(page.getByTestId('inventory-row').filter({ hasText: 'Sample Cube' })).toBeVisible()

  await copyFixtureGlb(ws, 'hero.glb')
  const heroPath = await writeObject(ws, 'hero', glbObject('hero', 'Hero', './hero.glb'))

  const row = page.getByTestId('inventory-row').filter({ hasText: 'Hero' })
  await expect(row).toBeVisible({ timeout: 2_000 })
  await row.click()
  await expect(page.getByTestId('tab').filter({ hasText: 'Hero' })).toHaveAttribute('data-active', 'true')

  await waitForViewportReady(page)
  await expect(page.getByTestId('status-badge')).toHaveText(/\d+ fps · [\d.]+ ms · (webgpu|webgl2)/)
  await expectViewportRendered(page)

  const posX = page.getByTestId('transform-position-x')
  await posX.fill('2')
  await posX.press('Enter')
  await expect
    .poll(async () => (await readObject(ws, heroPath)).transform.position[0], { timeout: 2_000 })
    .toBe(2)
})

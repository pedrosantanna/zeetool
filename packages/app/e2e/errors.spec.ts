import fs from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import {
  copyFixtureGlb,
  createWorkspace,
  expectViewportRendered,
  glbObject,
  removeWorkspace,
  startDev,
  waitForViewportReady,
  writeObject,
  type DevServer,
  type Workspace,
} from './helpers/workspace'

let ws: Workspace
let server: DevServer

test.beforeEach(async ({ page }) => {
  ws = await createWorkspace()
  server = await startDev(ws)
  await page.goto(server.url)
  await expect(page.getByTestId('inventory-row').filter({ hasText: 'Sample Cube' })).toBeVisible()
})

test.afterEach(async () => {
  await server?.close()
  await removeWorkspace(ws)
})

test('a file that fails the schema shows an error icon whose tooltip names the problem', async ({ page }) => {
  // Written literally, not through the schema helpers: the point is an invalid file.
  await fs.writeFile(path.join(ws.objects, 'broken.object.json'), '{"version": 99}')

  const row = page.locator('[data-testid="inventory-row"][data-path="objects/broken.object.json"]')
  await expect(row).toBeVisible({ timeout: 2_000 })
  const icon = row.getByTestId('inventory-error')
  await expect(icon).toBeVisible()
  await expect(icon).toHaveAttribute('title', /version/)
})

test('a missing GLB shows a placeholder that clears once the file arrives', async ({ page }) => {
  const ghostPath = await writeObject(ws, 'ghost', glbObject('ghost', 'Ghost', './missing.glb'))

  const row = page.locator(`[data-testid="inventory-row"][data-path="${ghostPath}"]`)
  await expect(row).toBeVisible({ timeout: 2_000 })
  await row.click()
  await expect(page.getByTestId('tab').filter({ hasText: 'Ghost' })).toHaveAttribute('data-active', 'true')

  const placeholder = page.getByTestId('viewport-placeholder')
  await expect(placeholder).toContainText('Missing file: missing.glb')

  await copyFixtureGlb(ws, 'missing.glb')
  await expect(placeholder).toBeHidden({ timeout: 2_000 })

  await waitForViewportReady(page)
  await expectViewportRendered(page)
})

import { expect, test } from '@playwright/test'
import {
  copyFixtureGlb,
  createWorkspace,
  diffRatio,
  expectViewportRendered,
  glbObject,
  readObject,
  removeWorkspace,
  screenshotPixels,
  startDev,
  waitForViewportReady,
  writeObject,
  type DevServer,
  type Workspace,
} from './helpers/workspace'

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

test('an object written to disk appears, renders, reacts to the camera and saves edits back', async ({ page }) => {
  await page.goto(server.url)
  // The template's sample cube proves the app is connected before we write anything.
  await expect(page.getByTestId('inventory-row').filter({ hasText: 'Sample Cube' })).toBeVisible()

  await copyFixtureGlb(ws, 'hero.glb')
  const heroPath = await writeObject(ws, 'hero', glbObject('hero', 'Hero', './hero.glb'))

  const row = page.getByTestId('inventory-row').filter({ hasText: 'Hero' })
  await expect(row).toBeVisible({ timeout: 2_000 })
  await expect(row).toHaveAttribute('data-path', heroPath)
  await row.click()

  await expect(page.getByTestId('tab').filter({ hasText: 'Hero' })).toHaveAttribute('data-active', 'true')

  await waitForViewportReady(page)
  await expect(page.getByTestId('status-badge')).toHaveText(/\d+ fps/)
  const before = await expectViewportRendered(page)

  await page.keyboard.press('5') // top preset
  await page.waitForTimeout(300)
  const after = await screenshotPixels(page.getByTestId('viewport-canvas'))
  expect(diffRatio(before, after)).toBeGreaterThan(0.01)

  const posX = page.getByTestId('transform-position-x')
  await posX.fill('2')
  await posX.press('Enter')
  await expect
    .poll(async () => (await readObject(ws, heroPath)).transform.position[0], { timeout: 2_000 })
    .toBe(2)
})

import { expect, test } from '@playwright/test'
import {
  createWorkspace,
  expectViewportRenderedSoon,
  openFromInventory,
  proceduralObject,
  removeWorkspace,
  startDev,
  writeObject,
  type DevServer,
  type Workspace,
} from './helpers/workspace'

// Review Focus 4: an empty CSG result renders nothing and warns `procedural mesh is empty`; it never throws.

let ws: Workspace
let server: DevServer
let pageErrors: string[]

test.beforeEach(async ({ page }) => {
  ws = await createWorkspace()
  server = await startDev(ws)
  pageErrors = []
  page.on('pageerror', (err) => pageErrors.push(err.message))
})

test.afterEach(async () => {
  await server?.close()
  await removeWorkspace(ws)
})

test('box minus sphere renders', async ({ page }) => {
  await writeObject(
    ws,
    'notched',
    proceduralObject('notched', 'Notched', {
      op: 'subtract',
      a: { op: 'primitive', primitive: 'box', size: [1.2, 1.2, 1.2] },
      b: { op: 'transform', of: { op: 'primitive', primitive: 'sphere', size: [1.2, 1.2, 1.2] }, position: [0.6, 0.6, 0.6] },
    }),
  )
  await page.goto(server.url)
  await openFromInventory(page, 'Notched')
  await expectViewportRenderedSoon(page)
  await expect(page.getByTestId('object-warnings')).toBeHidden()
  expect(pageErrors).toEqual([])
})

test('a small box minus a bigger box is empty and warns instead of throwing', async ({ page }) => {
  await writeObject(
    ws,
    'nothing',
    proceduralObject('nothing', 'Nothing', {
      op: 'subtract',
      a: { op: 'primitive', primitive: 'box', size: [0.5, 0.5, 0.5] },
      b: { op: 'primitive', primitive: 'box', size: [2, 2, 2] },
    }),
  )
  await page.goto(server.url)
  const row = page.getByTestId('inventory-row').filter({ hasText: 'Nothing' })
  await expect(row).toBeVisible({ timeout: 5_000 })
  await row.click()
  await expect(page.getByTestId('object-warnings')).toContainText('procedural mesh is empty', { timeout: 10_000 })
  await expect(page.getByTestId('viewport-placeholder')).toBeHidden()
  expect(pageErrors).toEqual([])
})

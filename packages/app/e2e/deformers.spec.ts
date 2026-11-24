import { expect, test } from './helpers/test'
import {
  blurInputs,
  copyExampleWorkspace,
  expectViewportChangedFrom,
  expectViewportRendered,
  openFromInventory,
  readObject,
  removeWorkspace,
  startDev,
  type DevServer,
  type Workspace,
  showAnimations,
} from './helpers/workspace'

// Phase 3 deformers: the twisted-column example renders, a bend added in the drawer changes the image,
// and the file keeps the bend angle in degrees (the Stage converts to radians only at runtime).

let ws: Workspace
let server: DevServer

test.beforeEach(async () => {
  ws = await copyExampleWorkspace()
  server = await startDev(ws)
})

test.afterEach(async () => {
  await server?.close()
  await removeWorkspace(ws)
})

const COLUMN = 'objects/twisted-column.object.json'

test('twisted column renders; adding a bend changes the image; the angle is stored in degrees', async ({ page }) => {
  await page.goto(server.url)
  await openFromInventory(page, 'Twisted column')
  const twisted = await expectViewportRendered(page)
  await showAnimations(page)
  await expect(page.getByTestId('deformer-row')).toHaveCount(2)
  await expect(page.getByTestId('deformer-row').nth(0)).toHaveAttribute('data-kind', 'twist')
  await expect(page.getByTestId('deformer-0-angle')).toHaveValue('120')

  await page.getByTestId('deformer-add').selectOption('bend')
  await expect(page.getByTestId('deformer-row')).toHaveCount(3)
  await expect.poll(async () => (await readObject(ws, COLUMN)).deformers.length).toBe(3)
  expect((await readObject(ws, COLUMN)).deformers[2]).toEqual({ kind: 'bend', axis: 'y', angle: 45, center: 0, extent: 1 })
  const bent = await expectViewportChangedFrom(page, twisted)

  // A typed angle is saved as typed: degrees.
  const angle = page.getByTestId('deformer-2-angle')
  await angle.fill('90')
  await angle.press('Enter')
  await blurInputs(page)
  await expect.poll(async () => (await readObject(ws, COLUMN)).deformers[2]).toMatchObject({ kind: 'bend', angle: 90 })
  await expectViewportChangedFrom(page, bent)
  const saved = await readObject(ws, COLUMN)
  expect(saved.deformers.map((d) => d.kind)).toEqual(['twist', 'taper', 'bend'])
  expect(saved.deformers[0]).toMatchObject({ kind: 'twist', angle: 120 })
})

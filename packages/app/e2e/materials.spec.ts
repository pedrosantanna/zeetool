import { expect, test } from './helpers/test'
import {
  blurInputs,
  createWorkspace,
  expectViewportChangedFrom,
  materialPreset,
  openFromInventory,
  readObject,
  removeWorkspace,
  screenshotPixels,
  startDev,
  writeObject,
  writeRawObject,
  type DevServer,
  type Workspace,
  showMaterial,
} from './helpers/workspace'

// Review Focus 1 (v1 file opens and is saved as v2 losslessly after one drawer edit) and
// Review Focus 2 (an out-of-range hand-edited param is clamped and the drawer warns).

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

const V1_HERO = {
  version: 1,
  id: 'hero',
  name: 'Hero',
  mesh: { kind: 'primitive', primitive: 'box' },
  transform: { position: [0.25, 0.5, 0], rotation: [0, 30, 0], scale: [1.2, 1.2, 1.2] },
  materials: [],
  rig: null,
  deformers: [],
  animations: [],
}

test('a v1 object is saved in the current version on the first material edit, presets render differently, a scrub saves once, bad params warn', async ({
  page,
}) => {
  const heroPath = await writeRawObject(ws, 'hero', V1_HERO)
  await page.goto(server.url)
  await openFromInventory(page, 'Hero')
  const canvas = page.getByTestId('viewport-canvas')
  const source = await screenshotPixels(canvas)

  // RF1: one drawer edit saves the file in the current version (v3) with every other field preserved.
  await showMaterial(page)
  await page.getByTestId('material-preset-toon').click()
  await expect(page.getByTestId('material-preset-toon')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await readObject(ws, heroPath)).version, { timeout: 2_000 }).toBe(3)
  const saved = await readObject(ws, heroPath)
  expect(materialPreset(saved)).toBe('toon')
  expect(saved).toEqual({
    ...V1_HERO,
    version: 3,
    materials: [{ id: 'main', preset: 'toon', params: {} }],
    activeAnimation: null,
  })

  // Toon must look different from PBR.
  const toon = await expectViewportChangedFrom(page, source)
  await page.getByTestId('material-preset-pbr').click()
  await expect.poll(async () => materialPreset(await readObject(ws, heroPath)), { timeout: 2_000 }).toBe('pbr')
  await expectViewportChangedFrom(page, toon)
  await page.getByTestId('material-preset-toon').click()
  await expect.poll(async () => materialPreset(await readObject(ws, heroPath)), { timeout: 2_000 }).toBe('toon')

  // A scrub is live while dragging and saves exactly once, on release.
  const puts: string[] = []
  page.on('request', (req) => {
    if (req.method() === 'PUT' && req.url().endsWith(`/file/${heroPath}`)) puts.push(req.url())
  })
  const handle = page.getByTestId('param-outlineWidth-scrub')
  await handle.scrollIntoViewIfNeeded()
  const box = (await handle.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let i = 1; i <= 3; i++) await page.mouse.move(x + 10 * i, y, { steps: 2 })
  await page.mouse.up()
  await expect.poll(async () => (await readObject(ws, heroPath)).materials[0]?.params.outlineWidth, { timeout: 2_000 }).toBeCloseTo(
    0.045,
    3,
  )
  await page.waitForTimeout(500)
  expect(puts).toHaveLength(1)
  await blurInputs(page)

  // RF2: an agent writes an out-of-range param; the app clamps it and the drawer says so.
  const current = await readObject(ws, heroPath)
  await writeObject(ws, 'hero', { ...current, materials: [{ id: 'main', preset: 'toon', params: { bands: 50 } }] })
  await expect(page.getByTestId('material-warnings')).toContainText('bands: 50 is outside 2–8, clamped to 8', { timeout: 5_000 })
  await expect(page.getByTestId('param-bands')).toHaveValue('8')
  await expect(page.getByTestId('material-error')).toBeHidden()
})

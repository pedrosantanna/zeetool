import { expect, test } from './helpers/test'
import {
  blurInputs,
  createWorkspace,
  diffRatio,
  expectLibraryRow,
  expectViewportRenderedSoon,
  openFromInventory,
  readObject,
  removeWorkspace,
  screenshotPixels,
  startDev,
  writeCharacter,
  type DevServer,
  type Workspace,
  showAnimations,
} from './helpers/workspace'

// Phase 3: a character the agent writes appears live and renders, its body params and style change the
// silhouette, and the file on disk holds `mesh.kind: 'character'` with the new values.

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

const PATH = 'objects/test-hero.object.json'

test('an agent-written character renders; height and style change the image and are saved', async ({ page }) => {
  await page.goto(server.url)
  await expect(page.getByTestId('library-empty-characters')).toBeVisible()
  // The agent generates the character; it shows up in the Library without a reload.
  await writeCharacter(ws, 'test-hero', 'Test Hero')
  await expectLibraryRow(page, PATH)
  await expect(page.getByTestId('library-empty-characters')).toBeHidden()
  await openFromInventory(page, 'Test Hero')
  await expectViewportRenderedSoon(page)
  const created = await readObject(ws, PATH)
  expect(created.mesh.kind).toBe('character')
  expect(created.rig).toEqual({ kind: 'procedural' })
  expect(created.activeAnimation).toBe('idle')

  // Stop the idle loop (rest pose), so only the edits below change the image.
  await showAnimations(page)
  await page.getByTestId('animation-play-idle').click()
  await expect.poll(async () => (await readObject(ws, PATH)).activeAnimation).toBeNull()
  await expect(page.getByTestId('animation-play-idle')).toHaveAttribute('aria-pressed', 'false')
  const canvas = page.getByTestId('viewport-canvas')
  await page.waitForTimeout(300)
  const rest = await screenshotPixels(canvas)
  await page.waitForTimeout(300)
  expect(diffRatio(rest, await screenshotPixels(canvas))).toBeLessThan(0.002)

  // Height 0.5 → 1: a taller silhouette.
  const height = page.getByTestId('character-param-height')
  await height.fill('1')
  await height.press('Enter')
  await blurInputs(page)
  await expect.poll(async () => {
    const f = await readObject(ws, PATH)
    return f.mesh.kind === 'character' ? f.mesh.params.height : null
  }).toBe(1)
  let tall = rest
  await expect
    .poll(async () => diffRatio(rest, (tall = await screenshotPixels(canvas))), { timeout: 10_000 })
    .toBeGreaterThan(0.01)

  // Style stylized → videogame.
  await page.getByTestId('character-style-videogame').click()
  await expect.poll(async () => {
    const f = await readObject(ws, PATH)
    return f.mesh.kind === 'character' ? f.mesh.style : null
  }).toBe('videogame')
  await expect.poll(async () => diffRatio(tall, await screenshotPixels(canvas)), { timeout: 10_000 }).toBeGreaterThan(0.01)

  const saved = await readObject(ws, PATH)
  expect(saved.mesh).toMatchObject({ kind: 'character', style: 'videogame', params: { height: 1, build: 0.5 } })
  expect(saved.version).toBe(3)
})

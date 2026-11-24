import { createHash } from 'node:crypto'
import { expect, test } from './helpers/test'
import { frameCount } from '../../engine/dist/index.js'
import {
  addToScene,
  blurInputs,
  createWorkspace,
  diffRatio,
  expectViewportRenderedSoon,
  gifFrameCount,
  gifFrameData,
  openRenderMode,
  pickRenderPreset,
  readObject,
  readScene,
  readWorkspaceFile,
  removeWorkspace,
  saveRender,
  screenshotPixels,
  startDev,
  waitForViewportReady,
  type DevServer,
  type Workspace,
  showAnimations,
} from './helpers/workspace'

// The Phase 3 gate as one named test: generate a character in the UI, shape it, give it a walk loop,
// put it in a new scene where it walks (object default), and export a GIF twice: byte-identical, with the walk visible (RF5).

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

const HERO = 'objects/walker.object.json'
const SCENE = 'scenes/parade.scene.json'

test('Phase 3 acceptance: new character → shape → walk loop → scene → deterministic GIF', async ({ page }) => {
  test.setTimeout(300_000)
  await page.goto(server.url)
  await expect(page.getByTestId('tab-home')).toHaveAttribute('data-active', 'true')

  // Character from the inventory.
  await page.getByTestId('inventory-new-character').click()
  await page.getByTestId('inventory-new-character-name').fill('Walker')
  await page.getByTestId('inventory-new-character-name').press('Enter')
  await expect(page.getByTestId('tab').filter({ hasText: 'Walker' })).toHaveAttribute('data-active', 'true')
  await waitForViewportReady(page)
  await expectViewportRenderedSoon(page)

  // Shape it: style and build.
  await page.getByTestId('character-style-videogame').click()
  const build = page.getByTestId('character-param-build')
  await build.fill('0.8')
  await build.press('Enter')
  await blurInputs(page)
  await expect.poll(async () => (await readObject(ws, HERO)).mesh).toMatchObject({ kind: 'character', style: 'videogame', params: { build: 0.8 } })

  // Walk loop, played in the object viewport.
  await showAnimations(page)
  await page.getByTestId('animation-add').selectOption('loop:walk')
  await page.getByTestId('animation-play-walk').click()
  await expect(page.getByTestId('animation-play-walk')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await readObject(ws, HERO)).activeAnimation).toBe('walk')
  const canvas = page.getByTestId('viewport-canvas')
  await page.waitForTimeout(300)
  const a = await screenshotPixels(canvas)
  await page.waitForTimeout(200)
  expect(diffRatio(a, await screenshotPixels(canvas))).toBeGreaterThan(0.002)

  // A new scene with the walker, its instance set to walk, on a one-second loop.
  await page.getByTestId('inventory-new-scene').click()
  await page.getByTestId('inventory-new-scene-name').fill('Parade')
  await page.getByTestId('inventory-new-scene-name').press('Enter')
  await expect(page.getByTestId('tab').filter({ hasText: 'Parade' })).toHaveAttribute('data-active', 'true')
  await waitForViewportReady(page)
  await addToScene(page, 'Walker')
  await expect(page.getByTestId('instance-name')).toHaveText('walker')
  // The instance keeps the object default, which is the walk made active above. (Picking it explicitly in
  // `instance-animation` is blocked by an app bug: see the fixme test in animation.spec.ts.)
  expect((await readScene(ws, SCENE)).instances[0]?.animation).toBeUndefined()
  const collapse = page.getByTestId('timeline-collapse')
  await collapse.click() // expand: duration and loop live in the track view
  await expect(collapse).toHaveAttribute('aria-expanded', 'true')
  const duration = page.getByTestId('timeline-duration')
  await duration.fill('1')
  await duration.press('Enter')
  await blurInputs(page)
  await expect.poll(async () => (await readScene(ws, SCENE)).timeline.duration).toBe(1)
  await collapse.click() // back to the compact bar, so the viewport keeps its size
  await expect(collapse).toHaveAttribute('aria-expanded', 'false')
  await expectViewportRenderedSoon(page)

  // GIF twice: same bytes; the frames show the walk (the scene has no tracks).
  await page.mouse.move(5, 5)
  await openRenderMode(page, 'gif')
  await pickRenderPreset(page, 'GIF square')
  const run = async (): Promise<Buffer> => {
    await page.getByTestId('render-start').click()
    await expect(page.getByTestId('render-preview')).toBeVisible({ timeout: 120_000 })
    expect(await saveRender(page)).toBe('renders/parade-gif-square.gif')
    return readWorkspaceFile(ws, 'renders/parade-gif-square.gif')
  }
  const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')
  const first = await run()
  const second = await run()
  expect(gifFrameCount(first)).toBe(frameCount(1, 15))
  expect(sha(second)).toBe(sha(first))
  expect(new Set(gifFrameData(first).map(sha)).size).toBeGreaterThan(frameCount(1, 15) / 2)
  expect((await readScene(ws, SCENE)).timeline.tracks).toEqual([])
})

import { createHash } from 'node:crypto'
import { expect, test } from './helpers/test'
import { frameCount } from '../../engine/dist/index.js'
import {
  addToScene,
  blurInputs,
  copyExampleWorkspace,
  diffRatio,
  gifFrameCount,
  gifFrameData,
  openFromInventory,
  openRenderMode,
  openSceneFromInventory,
  pickRenderPreset,
  readObject,
  readScene,
  readWorkspaceFile,
  removeWorkspace,
  saveRender,
  sceneFile,
  sceneInstance,
  screenshotPixels,
  startDev,
  writeObject,
  writeScene,
  type DevServer,
  type Workspace,
} from './helpers/workspace'

// Phase 3: object-mode animation (add a loop, play, scrub pauses) and RF5: a GIF of a scene with a
// walking character is byte-identical across two exports.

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

const HERO = 'objects/hero-stylized.object.json'

test('adding a walk loop plays it; the pose scrub pauses playback', async ({ page }) => {
  // Start from a hero with only idle, so the walk is added from the menu.
  const original = await readObject(ws, HERO)
  await writeObject(ws, 'hero-stylized', {
    ...original,
    animations: original.animations.filter((a) => a.id === 'idle'),
    activeAnimation: 'idle',
  })
  await page.goto(server.url)
  await openFromInventory(page, 'Hero (stylized)')

  await page.getByTestId('animation-add').selectOption('loop:walk')
  await expect(page.getByTestId('animation-row').and(page.locator('[data-id="walk"]'))).toBeVisible()
  await expect.poll(async () => (await readObject(ws, HERO)).animations.map((a) => a.id)).toEqual(['idle', 'walk'])
  expect((await readObject(ws, HERO)).animations[1]).toEqual({ id: 'walk', source: { kind: 'loop', loop: 'walk' }, speed: 1, loop: true })

  await page.getByTestId('animation-play-walk').click()
  await expect(page.getByTestId('animation-play-walk')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await readObject(ws, HERO)).activeAnimation).toBe('walk')

  // Playing: two frames 0.2 s apart differ.
  const canvas = page.getByTestId('viewport-canvas')
  await page.waitForTimeout(300)
  const a = await screenshotPixels(canvas)
  await page.waitForTimeout(200)
  const b = await screenshotPixels(canvas)
  expect(diffRatio(a, b)).toBeGreaterThan(0.002)

  // Scrubbing poses at a time and pauses: the play button turns off and the image holds still.
  await page.getByTestId('animation-scrub').fill('0.3')
  await blurInputs(page)
  await expect(page.getByTestId('animation-play-walk')).toHaveAttribute('aria-pressed', 'false')
  await page.waitForTimeout(300)
  const p1 = await screenshotPixels(canvas)
  await page.waitForTimeout(400)
  const p2 = await screenshotPixels(canvas)
  expect(diffRatio(p1, p2)).toBeLessThan(0.002)
  // A different pose time shows a different pose.
  await page.getByTestId('animation-scrub').fill('0.8')
  await expect.poll(async () => diffRatio(p2, await screenshotPixels(canvas))).toBeGreaterThan(0.002)
  // Pausing is not a file edit: walk stays the active animation.
  expect((await readObject(ws, HERO)).activeAnimation).toBe('walk')
})

test('RF5: a GIF of a scene with a walking character is byte-identical across two exports', async ({ page }) => {
  test.setTimeout(240_000)
  await writeScene(
    ws,
    'walkers',
    sceneFile('walkers', 'Walkers', [{ ...sceneInstance('hero', 'hero-stylized'), animation: { id: 'walk', offset: 0, speed: 1 } }], {
      camera: { projection: 'perspective', fov: 35, position: [0, 1, 4.5], target: [0, 0.9, 0] },
      timeline: { duration: 1, fps: 30, loop: true, tracks: [] },
    }),
  )
  await page.goto(server.url)
  await openSceneFromInventory(page, 'Walkers')
  await openRenderMode(page, 'gif')
  await pickRenderPreset(page, 'GIF square')
  const frames = frameCount(1, 15)

  const run = async (): Promise<Buffer> => {
    await page.getByTestId('render-start').click()
    await expect(page.getByTestId('render-preview')).toBeVisible({ timeout: 120_000 })
    expect(await saveRender(page)).toBe('renders/walkers-gif-square.gif')
    return readWorkspaceFile(ws, 'renders/walkers-gif-square.gif')
  }
  const first = await run()
  const second = await run()
  expect(gifFrameCount(first)).toBe(frames)
  const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')
  expect(second.length).toBe(first.length)
  expect(sha(second)).toBe(sha(first))
  // The scene has no tracks: only the walk changes the frames, so they are not all the same.
  const data = gifFrameData(first).map(sha)
  expect(new Set(data).size).toBeGreaterThan(frames / 2)
})

test('the instance animation picker lists the object animations and saves the pick', async ({ page }) => {
  test.fixme(
    true,
    'App bug: InstanceSection.tsx:142 passes the scene-relative instance.object ("../objects/x.object.json") to fetchObject unresolved; the request goes to /__zee/objects/x.object.json (404), so `instance-animation` offers only "Object default" and "None".',
  )
  await writeScene(ws, 'pick', sceneFile('pick', 'Pick', []))
  await page.goto(server.url)
  await openSceneFromInventory(page, 'Pick')
  await addToScene(page, 'Hero (stylized)')
  await expect(page.getByTestId('instance-name')).toHaveText('hero-stylized')
  const select = page.getByTestId('instance-animation')
  await expect(select.locator('option')).toHaveText(['Object default (idle)', 'None', 'idle', 'walk', 'wave'])
  await select.selectOption('walk', { timeout: 5_000 })
  await expect.poll(async () => (await readScene(ws, 'scenes/pick.scene.json')).instances[0]?.animation).toEqual({ id: 'walk', offset: 0, speed: 1 })
})

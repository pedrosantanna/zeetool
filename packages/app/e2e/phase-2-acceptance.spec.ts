import { expect, test } from './helpers/test'
import { frameCount } from '../../engine/dist/index.js'
import {
  addToScene,
  blurInputs,
  createWorkspace,
  dragGizmoX,
  expectViewportRenderedSoon,
  gifFrameCount,
  nonBackgroundRatio,
  openRenderMode,
  pickRenderPreset,
  primitiveObject,
  readScene,
  readWorkspaceFile,
  readWorkspacePng,
  removeWorkspace,
  runCli,
  saveRender,
  setTransformField,
  startDev,
  writeObject,
  type DevServer,
  type Workspace,
} from './helpers/workspace'

// The Phase 2 gate as one named test: a two-object looping scene built in the UI (new scene, add
// objects, place them, key an animation) → GIF and WebM exported from the Render dialog → a PNG of
// the same scene rendered by the CLI.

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

const SCENE = 'scenes/gate.scene.json'

test('Phase 2 acceptance: build a looping two-object scene → export GIF and WebM → CLI PNG', async ({ page }) => {
  test.setTimeout(300_000)
  await writeObject(ws, 'crate', primitiveObject('crate', 'Crate', 'box', [{ id: 'main', preset: 'toon', params: {} }]))
  await writeObject(ws, 'ball', primitiveObject('ball', 'Ball', 'sphere', [{ id: 'main', preset: 'pbr', params: {} }]))
  await page.goto(server.url)

  // Build the scene in the UI.
  await page.getByTestId('inventory-new-scene').click()
  await page.getByTestId('inventory-new-scene-name').fill('Gate')
  await page.getByTestId('inventory-new-scene-name').press('Enter')
  await expect(page.getByTestId('tab').filter({ hasText: 'Gate' })).toHaveAttribute('data-active', 'true')
  await expect(page.getByTestId('status-badge')).toHaveText(/\d+ fps/)
  await addToScene(page, 'Crate')
  await expect(page.getByTestId('instance-name')).toHaveText('crate')
  await setTransformField(page, 'position-x', -1.2)
  await addToScene(page, 'Ball')
  await expect(page.getByTestId('instance-name')).toHaveText('ball')
  await setTransformField(page, 'position-x', 1.2)
  await expectViewportRenderedSoon(page)

  // A one-second loop: key the ball's position at 0 s, then drag it at 1 s (auto-key).
  const collapse = page.getByTestId('timeline-collapse')
  await collapse.click() // expand: duration and loop live in the track view
  await expect(collapse).toHaveAttribute('aria-expanded', 'true')
  const duration = page.getByTestId('timeline-duration')
  await duration.fill('1')
  await duration.press('Enter')
  await blurInputs(page)
  await expect(page.getByTestId('timeline-loop')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await readScene(ws, SCENE)).timeline.duration).toBe(1)
  await collapse.click() // back to the compact bar, so the viewport keeps its size
  await expect(collapse).toHaveAttribute('aria-expanded', 'false')
  await page.getByTestId('timeline-key').click()
  await page.getByTestId('timeline-key-position').click()
  await expect.poll(async () => (await readScene(ws, SCENE)).timeline.tracks[0]?.keys.length).toBe(1)
  const scrubber = page.getByTestId('timeline-scrubber')
  await scrubber.focus()
  await scrubber.press('End')
  await expect(page.getByTestId('timeline-time')).toHaveText('00:01.00 / 00:01.00')
  await blurInputs(page)
  await page.waitForTimeout(300)
  const { camera } = await readScene(ws, SCENE)
  await dragGizmoX(page, camera, [1.2, 0, 0], -140)
  await expect.poll(async () => (await readScene(ws, SCENE)).timeline.tracks[0]?.keys.length).toBe(2)
  const built = await readScene(ws, SCENE)
  expect(built.instances.map((i) => i.id)).toEqual(['crate', 'ball'])
  expect(built.timeline).toMatchObject({ duration: 1, loop: true })
  const [k0, k1] = built.timeline.tracks[0]!.keys
  expect(built.timeline.tracks[0]!.target).toBe('instance:ball.position')
  expect([k0!.t, k1!.t]).toEqual([0, 1])
  expect((k1!.value as number[])[0]).toBeLessThan(1.2 - 0.3)

  // GIF from the dialog.
  await page.mouse.move(5, 5)
  await openRenderMode(page, 'gif')
  await pickRenderPreset(page, 'GIF square')
  await page.getByTestId('render-start').click()
  await expect(page.getByTestId('render-preview')).toBeVisible({ timeout: 120_000 })
  expect(await saveRender(page)).toBe('renders/gate-gif-square.gif')
  expect(gifFrameCount(await readWorkspaceFile(ws, 'renders/gate-gif-square.gif'))).toBe(frameCount(1, 15))

  // WebM from the same dialog.
  await page.getByTestId('render-mode-video').click()
  await pickRenderPreset(page, 'WebM 1080p30')
  await page.getByTestId('render-start').click()
  const video = page.getByTestId('render-video-preview')
  await expect(video).toBeVisible({ timeout: 180_000 })
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => (v.readyState >= 1 ? v.duration : -1)), { timeout: 15_000 })
    .toBeGreaterThan(0)
  expect(Math.abs((await video.evaluate((v: HTMLVideoElement) => v.duration)) - 1)).toBeLessThanOrEqual(1 / 30 + 1e-3)
  expect(await saveRender(page)).toBe('renders/gate-webm-hd.webm')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('render-start')).toBeHidden()

  // PNG of the same scene from the CLI.
  const cli = await runCli(['render', 'gate', '--preset', 'instagram-post'], ws.tmp, 120_000)
  expect(cli.code, `stdout:\n${cli.stdout}\nstderr:\n${cli.stderr}`).toBe(0)
  expect(cli.stderr).not.toContain('warning:')
  const png = await readWorkspacePng(ws, 'renders/gate-instagram-post.png')
  expect([png.width, png.height]).toEqual([1080, 1080])
  expect(nonBackgroundRatio(png)).toBeGreaterThan(0.02)
})

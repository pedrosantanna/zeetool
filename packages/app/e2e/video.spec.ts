import { expect, test } from './helpers/test'
import { frameCount } from '../../engine/dist/index.js'
import {
  createWorkspace,
  gifFrameCount,
  openRenderMode,
  openSceneFromInventory,
  pickRenderPreset,
  primitiveObject,
  readWorkspaceFile,
  removeWorkspace,
  saveRender,
  sceneFile,
  sceneInstance,
  startDev,
  writeObject,
  writeScene,
  type DevServer,
  type Workspace,
} from './helpers/workspace'

// Video and GIF export from the Render dialog: exact frame counts (RF3), a WebM whose duration matches
// the timeline, and an MP4 that either encodes or fails with the exact codec message (RF5).

let ws: Workspace
let server: DevServer

const DURATION = 1.2
const FPS = 30
const CODEC_MESSAGE = 'This browser cannot encode H.264; use a WebM preset or Google Chrome'

test.beforeEach(async () => {
  ws = await createWorkspace()
  server = await startDev(ws)
  await writeObject(ws, 'crate', primitiveObject('crate', 'Crate', 'box', [{ id: 'main', preset: 'toon', params: {} }]))
  await writeScene(
    ws,
    'spin',
    sceneFile('spin', 'Spin', [sceneInstance('crate', 'crate', [-1, 0, 0])], {
      timeline: {
        duration: DURATION,
        fps: FPS,
        loop: true,
        tracks: [
          {
            target: 'instance:crate.position',
            keys: [
              { t: 0, value: [-1, 0, 0], ease: 'linear' },
              { t: DURATION, value: [1, 0, 0], ease: 'linear' },
            ],
          },
          {
            target: 'instance:crate.rotation',
            keys: [
              { t: 0, value: [0, 0, 0], ease: 'linear' },
              { t: DURATION, value: [0, 180, 0], ease: 'linear' },
            ],
          },
        ],
      },
    }),
  )
})

test.afterEach(async () => {
  await server?.close()
  await removeWorkspace(ws)
})

test('GIF square export has frameCount(duration, 15) frames', async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto(server.url)
  await openSceneFromInventory(page, 'Spin')
  await openRenderMode(page, 'gif')
  await pickRenderPreset(page, 'GIF square')
  const frames = frameCount(DURATION, 15)
  await expect(page.getByTestId('render-fps')).toHaveText(`15 fps, ${frames} frames`)
  await expect(page.getByTestId('render-size')).toHaveText('600×600 px')
  await page.getByTestId('render-start').click()
  await expect(page.getByTestId('render-preview')).toBeVisible({ timeout: 120_000 })
  expect(await saveRender(page)).toBe('renders/spin-gif-square.gif')
  const gif = await readWorkspaceFile(ws, 'renders/spin-gif-square.gif')
  expect(gif.readUInt16LE(6)).toBe(600)
  expect(gif.readUInt16LE(8)).toBe(600)
  expect(gifFrameCount(gif)).toBe(frames)
})

test('WebM export plays for the scene duration; an MP4 preset encodes or shows the exact codec message', async ({ page }) => {
  test.setTimeout(240_000)
  await page.goto(server.url)
  await openSceneFromInventory(page, 'Spin')
  await openRenderMode(page, 'video')
  await pickRenderPreset(page, 'WebM 1080p30')
  await expect(page.getByTestId('render-fps')).toHaveText(`${FPS} fps, ${frameCount(DURATION, FPS)} frames`)
  await page.getByTestId('render-start').click()
  const video = page.getByTestId('render-video-preview')
  await expect(video).toBeVisible({ timeout: 180_000 })
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => (v.readyState >= 1 ? v.duration : -1)), { timeout: 15_000 })
    .toBeGreaterThan(0)
  const duration = await video.evaluate((v: HTMLVideoElement) => v.duration)
  expect(Math.abs(duration - DURATION)).toBeLessThanOrEqual(1 / FPS + 1e-3)
  expect(await video.evaluate((v: HTMLVideoElement) => [v.videoWidth, v.videoHeight])).toEqual([1920, 1080])
  expect(await saveRender(page)).toBe('renders/spin-webm-hd.webm')
  const webm = await readWorkspaceFile(ws, 'renders/spin-webm-hd.webm')
  expect(webm.subarray(0, 4).toString('hex')).toBe('1a45dfa3') // EBML header

  // MP4 (H.264): depends on the browser build. Either it encodes, or the exact message shows and the
  // dialog stays usable.
  await pickRenderPreset(page, 'Square video')
  await page.getByTestId('render-start').click()
  await expect(page.getByTestId('render-start')).toHaveText('Render', { timeout: 180_000 })
  const error = page.getByTestId('render-error')
  const unsupported = await error.isVisible()
  test.info().annotations.push({ type: 'mp4', description: unsupported ? 'codec message shown' : 'encoded' })
  console.log(`[video.spec] WebM duration ${duration} s; MP4 ${unsupported ? 'not supported (codec message)' : 'encoded'}`)
  if (unsupported) {
    await expect(error).toHaveText(CODEC_MESSAGE)
    await expect(page.getByTestId('render-start')).toBeEnabled()
    await expect(page.getByTestId('render-preset')).toBeEnabled()
  } else {
    await expect(page.getByTestId('render-video-preview')).toBeVisible()
    expect(await saveRender(page)).toBe('renders/spin-square-video.mp4')
    const mp4 = await readWorkspaceFile(ws, 'renders/spin-square-video.mp4')
    expect(mp4.toString('latin1', 4, 8)).toBe('ftyp')
  }
})

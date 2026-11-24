import { type Page } from '@playwright/test'
import { expect, test } from './helpers/test'
import type { PNG } from 'pngjs'
import {
  FRONT_CAMERA,
  blurInputs,
  createWorkspace,
  diffRatio,
  dragGizmoX,
  openSceneFromInventory,
  primitiveObject,
  projectToPage,
  readScene,
  removeWorkspace,
  sceneFile,
  sceneInstance,
  screenshotPixels,
  startDev,
  writeObject,
  writeScene,
  type DevServer,
  type Workspace,
} from './helpers/workspace'

// The timeline in the real app: key position at 0 s, move the playhead to 2 s and drag the gizmo
// (auto-key), then scrubbing and playback change what the viewport shows.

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

async function seek(page: Page, keys: string[], shown: string): Promise<void> {
  const scrubber = page.getByTestId('timeline-scrubber')
  await scrubber.focus()
  for (const k of keys) await scrubber.press(k)
  await expect(page.getByTestId('timeline-time')).toHaveText(shown)
}

/** Polls until the viewport is stable (two consecutive screenshots agree), then returns it. */
async function settledShot(page: Page): Promise<PNG> {
  const canvas = page.getByTestId('viewport-canvas')
  let prev = await screenshotPixels(canvas)
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(150)
    const next = await screenshotPixels(canvas)
    if (diffRatio(prev, next) < 0.001) return next
    prev = next
  }
  return prev
}

test('keys at 0 s and 2 s interpolate when scrubbing, and playback moves the image', async ({ page }) => {
  test.setTimeout(120_000)
  await writeObject(ws, 'crate', primitiveObject('crate', 'Crate', 'box', [{ id: 'main', preset: 'toon', params: {} }]))
  const rel = await writeScene(
    ws,
    'slide',
    sceneFile('slide', 'Slide', [sceneInstance('crate', 'crate', [-1.5, 0, 0])], {
      timeline: { duration: 4, fps: 30, loop: false, tracks: [] },
    }),
  )
  await page.goto(server.url)
  await openSceneFromInventory(page, 'Slide')
  await expect(page.getByTestId('timeline-time')).toHaveText('00:00.00 / 00:04.00')

  // Select the crate in the viewport and key its position at 0 s.
  const crate = await projectToPage(page, FRONT_CAMERA, [-1.5, 0, 0])
  await page.mouse.click(crate.x, crate.y)
  await expect(page.getByTestId('instance-name')).toHaveText('crate')
  await page.getByTestId('timeline-key').click()
  await page.getByTestId('timeline-key-position').click()
  await expect
    .poll(async () => (await readScene(ws, rel)).timeline.tracks.map((t) => [t.target, t.keys.map((k) => [k.t, k.value])]))
    .toEqual([['instance:crate.position', [[0, [-1.5, 0, 0]]]]])
  await expect(page.getByTestId('timeline-key-tick')).toHaveCount(1) // compact bar: a tick per key

  // At 2 s a gizmo drag on the animated property records a second key (auto-key), not a rest transform.
  await seek(page, ['Shift+ArrowRight', 'Shift+ArrowRight'], '00:02.00 / 00:04.00')
  await page.waitForTimeout(300)
  await dragGizmoX(page, FRONT_CAMERA, [-1.5, 0, 0], 160)
  await expect.poll(async () => (await readScene(ws, rel)).timeline.tracks[0]?.keys.length).toBe(2)
  const file = await readScene(ws, rel)
  const [k0, k2] = file.timeline.tracks[0]!.keys
  expect(k0!.t).toBe(0)
  expect(k2!.t).toBe(2)
  const x2 = (k2!.value as number[])[0]!
  expect(x2).toBeGreaterThan(-1.5 + 0.5)
  expect(file.instances[0]!.transform.position).toEqual([-1.5, 0, 0])
  await expect(page.getByTestId('timeline-key-tick')).toHaveCount(2)

  // Deselect (no gizmo in the shots) and move the pointer off the canvas.
  await page.mouse.move(5, 5)
  await blurInputs(page)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('instance-name')).toBeHidden()

  const at2 = await settledShot(page)
  await seek(page, ['Home'], '00:00.00 / 00:04.00')
  const at0 = await settledShot(page)
  expect(diffRatio(at0, at2)).toBeGreaterThan(0.005)
  await seek(page, ['Shift+ArrowRight'], '00:01.00 / 00:04.00')
  const at1 = await settledShot(page)
  expect(diffRatio(at1, at0)).toBeGreaterThan(0.005)
  expect(diffRatio(at1, at2)).toBeGreaterThan(0.005)

  // Play for 0.5 s from the start: the image changes.
  await seek(page, ['Home'], '00:00.00 / 00:04.00')
  const start = await settledShot(page)
  expect(diffRatio(start, at0)).toBeLessThan(0.005)
  await page.getByTestId('timeline-play').click()
  await expect(page.getByTestId('timeline-play')).toHaveAttribute('aria-pressed', 'true')
  await page.waitForTimeout(500)
  await page.getByTestId('timeline-play').click()
  await expect(page.getByTestId('timeline-play')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByTestId('timeline-time')).not.toHaveText('00:00.00 / 00:04.00')
  const played = await settledShot(page)
  expect(diffRatio(played, start)).toBeGreaterThan(0.002)
})

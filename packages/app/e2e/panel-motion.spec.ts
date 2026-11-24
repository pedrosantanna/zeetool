import type { Page } from '@playwright/test'
import { expect, test } from './helpers/test'
import { createWorkspace, openFromInventory, removeWorkspace, startDev, type DevServer, type Workspace } from './helpers/workspace'

// Panel motion: collapsing and expanding a side column slides it (transform + opacity) while the canvas
// keeps its drawing buffer; the Stage resizes once, after the motion settles. Reduced motion is instant.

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

interface Sample {
  t: number
  /** Frame time since the previous rAF, ms. */
  dt: number
  /** Drawing-buffer width of the viewport canvas. */
  buffer: number
  /** A shell layer is entering or exiting. */
  moving: boolean
}

interface Recording {
  frames: Sample[]
  /** performance.now() of the keydown. */
  pressedAt: number
}

/** Records one sample per animation frame for `ms`, pressing `key` after a short baseline. */
async function recordFrames(page: Page, key: string, ms: number): Promise<Recording> {
  await page.evaluate(() => {
    const w = window as unknown as { __zee: { frames: Sample[]; on: boolean; pressedAt: number } }
    w.__zee = { frames: [], on: true, pressedAt: 0 }
    document.addEventListener('keydown', () => (w.__zee.pressedAt ||= performance.now()), { capture: true, once: true })
    let last = performance.now()
    const tick = (now: number) => {
      const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="viewport-canvas"]')
      const moving = document.querySelector('[data-motion="entering"], [data-motion="exiting"]') !== null
      w.__zee.frames.push({ t: now, dt: now - last, buffer: canvas?.width ?? 0, moving })
      last = now
      if (w.__zee.on) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  await page.waitForTimeout(150) // a steady baseline before the toggle
  await page.keyboard.press(key)
  await page.waitForTimeout(ms)
  return page.evaluate(() => {
    const w = window as unknown as { __zee: { frames: Sample[]; on: boolean; pressedAt: number } }
    w.__zee.on = false
    return { frames: w.__zee.frames, pressedAt: w.__zee.pressedAt }
  })
}

/** Buffer resizes after the key press (time and width) and the longest frame while the panel moved. */
function analyse({ frames, pressedAt }: Recording) {
  const resizes: { at: number; width: number }[] = []
  for (let i = 1; i < frames.length; i++) {
    if (frames[i]!.buffer !== frames[i - 1]!.buffer) resizes.push({ at: frames[i]!.t - pressedAt, width: frames[i]!.buffer })
  }
  const during = frames.filter((f) => f.moving)
  return {
    before: frames[0]!.buffer,
    after: frames[frames.length - 1]!.buffer,
    resizes,
    movingFrames: during.length,
    maxFrameMs: Math.max(0, ...during.map((f) => f.dt)),
  }
}

test('collapsing and expanding the library slides it without resizing the canvas every frame', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(server.url)
  await openFromInventory(page, 'Sample Cube')
  await page.mouse.move(700, 450)

  // Collapse: the column slides out; the buffer keeps its width until the motion settles, then grows once.
  const collapse = analyse(await recordFrames(page, '[', 700))
  await expect(page.getByTestId('library-column')).toHaveCount(0)
  expect(collapse.movingFrames).toBeGreaterThan(2)
  expect(collapse.resizes).toHaveLength(1)
  expect(collapse.resizes[0]!.at).toBeGreaterThan(150) // after the motion (200 ms), not on the first frame
  expect(collapse.after).toBeGreaterThan(collapse.before)

  // Expand: the column slides in over the canvas; again one resize, after the motion.
  const expand = analyse(await recordFrames(page, '[', 700))
  await expect(page.getByTestId('library-column')).toBeVisible()
  expect(expand.movingFrames).toBeGreaterThan(2)
  expect(expand.resizes).toHaveLength(1)
  expect(expand.resizes[0]!.at).toBeGreaterThan(190) // after the motion (240 ms)
  expect(expand.after).toBeLessThan(expand.before)
  expect(expand.after).toBe(collapse.before)

  test.info().annotations.push({
    type: 'frame-time',
    description: `max frame while moving: collapse ${collapse.maxFrameMs.toFixed(1)} ms, expand ${expand.maxFrameMs.toFixed(1)} ms`,
  })
  console.log(JSON.stringify({ collapse, expand }))
})

test('with reduced motion the library collapses at once and the canvas resizes immediately', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(server.url)
  await openFromInventory(page, 'Sample Cube')
  const rec = analyse(await recordFrames(page, '[', 400))
  expect(rec.movingFrames).toBe(0)
  await expect(page.getByTestId('library-column')).toHaveCount(0)
  expect(rec.resizes).toHaveLength(1)
  expect(rec.resizes[0]!.at).toBeLessThan(100) // the next frame or so
  expect(rec.after).toBeGreaterThan(rec.before)
})

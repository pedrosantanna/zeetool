import fs from 'node:fs/promises'
import path from 'node:path'
import { PNG } from 'pngjs'
import { expect, test } from './helpers/test'
import { unrecognizedBonesGlb } from './helpers/gltf'
import {
  createWorkspace,
  diffRatio,
  expectViewportRenderedSoon,
  glbObject,
  openFromInventory,
  removeWorkspace,
  screenshotPixels,
  startDev,
  writeObject,
  type DevServer,
  type Workspace,
  showAnimations,
} from './helpers/workspace'

// Phase 3 Review Focus 4: a GLB whose bones match no humanoid name opens without crashing, the drawer
// lists `No humanoid bone map: <n> bones, none matched`, and the procedural loop is disabled.

/** `png` without its first `rows` rows. */
function below(png: PNG, rows: number): PNG {
  const out = new PNG({ width: png.width, height: png.height - rows })
  png.data.copy(out.data, 0, rows * png.width * 4)
  return out
}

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

test('a GLB with unrecognized bone names shows "No humanoid bone map" and still renders', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await fs.writeFile(path.join(ws.objects, 'odd-rig.glb'), await unrecognizedBonesGlb())
  await writeObject(ws, 'odd-rig', {
    ...glbObject('odd-rig', 'Odd rig', 'odd-rig.glb'),
    rig: { kind: 'glb', humanoid: 'auto' },
    animations: [{ id: 'walk', source: { kind: 'loop', loop: 'walk' }, speed: 1, loop: true }],
    activeAnimation: 'walk',
  })
  await page.goto(server.url)
  await openFromInventory(page, 'Odd rig')
  await expectViewportRenderedSoon(page)

  const warnings = page.getByTestId('object-warnings')
  await expect(warnings).toContainText('No humanoid bone map: 2 bones, none matched')
  // Loops are disabled: walk is the active animation in the file, but the Stage has no clip, so it does
  // not play and the mesh holds its rest pose.
  await showAnimations(page)
  await expect(page.getByTestId('animation-row').filter({ hasText: 'walk' })).toBeVisible()
  await expect(page.getByTestId('animation-play-walk')).toHaveAttribute('aria-pressed', 'false')
  const canvas = page.getByTestId('viewport-canvas')
  // Compare the stage only. The screenshot also captures the HUD row pinned over the canvas top (view
  // toolbar and fps badge, behind a blur): its FPS digits and toolbar repaint on their own and put up
  // to ~0.0024 of the pixels in motion while the mesh is perfectly still, which made this flaky.
  const hud = await page.evaluate(() => {
    const canvasRect = document.querySelector('[data-testid="viewport-canvas"]')!.getBoundingClientRect()
    let bottom = 0
    for (const el of document.querySelectorAll('[data-testid="viewport-quality"], [data-testid="status-badge"]')) {
      bottom = Math.max(bottom, (el.closest('.pointer-events-auto') ?? el).getBoundingClientRect().bottom - canvasRect.top)
    }
    return Math.ceil(bottom)
  })
  expect(hud).toBeGreaterThan(0)
  const a = await screenshotPixels(canvas)
  await page.waitForTimeout(400)
  const b = await screenshotPixels(canvas)
  expect(diffRatio(below(a, hud), below(b, hud))).toBeLessThan(0.002)
  expect(errors).toEqual([])
})

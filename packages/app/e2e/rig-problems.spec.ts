import fs from 'node:fs/promises'
import path from 'node:path'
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
  const a = await screenshotPixels(canvas)
  await page.waitForTimeout(400)
  expect(diffRatio(a, await screenshotPixels(canvas))).toBeLessThan(0.002)
  expect(errors).toEqual([])
})

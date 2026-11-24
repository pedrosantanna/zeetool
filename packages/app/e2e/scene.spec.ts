import fs from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from './helpers/test'
import { serializeSceneFile } from '../../engine/dist/index.js'
import {
  addToScene,
  blurInputs,
  countSaves,
  createWorkspace,
  dragGizmoX,
  expectViewportRenderedSoon,
  primitiveObject,
  projectToPage,
  readScene,
  removeWorkspace,
  setTransformField,
  startDev,
  writeObject,
  type DevServer,
  type Workspace,
} from './helpers/workspace'

// Scene tabs end to end: a new scene from the inventory, two objects added, a click in the viewport
// selects one, a gizmo drag writes the scene file once, and an outside edit during a drag wins (RF4).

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

const SCENE = 'scenes/shot.scene.json'

test('new scene, add two objects, pick one in the viewport, drag the gizmo; an outside edit mid-drag wins', async ({ page }) => {
  test.setTimeout(120_000)
  await writeObject(ws, 'crate', primitiveObject('crate', 'Crate', 'box', [{ id: 'main', preset: 'toon', params: {} }]))
  await writeObject(ws, 'ball', primitiveObject('ball', 'Ball', 'sphere', [{ id: 'main', preset: 'toon', params: {} }]))
  await page.goto(server.url)

  // New scene from the inventory's Scenes header.
  await page.getByTestId('inventory-new-scene').click()
  await page.getByTestId('inventory-new-scene-name').fill('Shot')
  await page.getByTestId('inventory-new-scene-name').press('Enter')
  await expect(page.getByTestId('tab').filter({ hasText: 'Shot' })).toHaveAttribute('data-active', 'true')
  await expect(page.getByTestId('inventory-scene-row').and(page.locator(`[data-path="${SCENE}"]`))).toBeVisible()
  await expect(page.getByTestId('scene-viewport')).toBeVisible()
  await expect(page.getByTestId('status-badge')).toHaveText(/\d+ fps/)

  // Two objects; each is selected when added. Spread them on X so a click picks exactly one.
  await addToScene(page, 'Crate')
  await expect(page.getByTestId('instance-name')).toHaveText('crate')
  await setTransformField(page, 'position-x', -1.2)
  await addToScene(page, 'Ball')
  await expect(page.getByTestId('instance-name')).toHaveText('ball')
  await setTransformField(page, 'position-x', 1.2)
  await expect
    .poll(async () => (await readScene(ws, SCENE)).instances.map((i) => [i.id, i.object, i.transform.position[0]]))
    .toEqual([
      ['crate', '../objects/crate.object.json', -1.2],
      ['ball', '../objects/ball.object.json', 1.2],
    ])
  await expectViewportRenderedSoon(page)

  // Escape deselects; a click on the crate in the viewport selects it.
  await blurInputs(page)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('instance-name')).toBeHidden()
  const { camera } = await readScene(ws, SCENE)
  const crate = await projectToPage(page, camera, [-1.2, 0, 0])
  await page.mouse.click(crate.x, crate.y)
  await expect(page.getByTestId('instance-name')).toHaveText('crate')
  await page.waitForTimeout(300) // the gizmo attaches on the next frame

  // A gizmo drag along X: the scene file changes once, only the crate's x.
  const shownX = async () => Number(await page.getByTestId('transform-position-x').inputValue())
  const saves = countSaves(page, SCENE)
  const before = await readScene(ws, SCENE)
  await dragGizmoX(page, camera, [-1.2, 0, 0], 120)
  await expect.poll(() => saves.count).toBe(1)
  const after = await readScene(ws, SCENE)
  const [cx, cy, cz] = after.instances[0]!.transform.position
  expect(cx).toBeGreaterThan(-1.2 + 0.2)
  expect(Math.abs(cy)).toBeLessThan(1e-6)
  expect(Math.abs(cz)).toBeLessThan(1e-6)
  expect(after.instances[1]).toEqual(before.instances[1])
  await expect.poll(() => shownX()).toBeCloseTo(cx, 2)
  await page.waitForTimeout(500)
  expect(saves.count).toBe(1)

  // RF4: an agent edits the file while the user drags; the disk version wins at gesture end.
  saves.reset()
  const outside = { ...after, instances: after.instances.map((i) => (i.id === 'ball' ? { ...i, transform: { ...i.transform, position: [1.2, 1, 0] as [number, number, number] } } : i)) }
  await dragGizmoX(page, camera, [cx, 0, 0], 120, async () => {
    await fs.writeFile(path.join(ws.root, SCENE), serializeSceneFile(outside))
    await page.waitForTimeout(800) // the scene-changed event arrives while the drag holds re-fetches
  })
  await page.waitForTimeout(800)
  const final = await readScene(ws, SCENE)
  expect(final).toEqual(outside)
  expect(saves.count).toBe(0)
  await expect(page.getByTestId('instance-name')).toHaveText('crate')
  await expect.poll(() => shownX()).toBeCloseTo(cx, 2)
})

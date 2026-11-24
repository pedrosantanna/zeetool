import { expect, test } from './helpers/test'
import { PNG } from 'pngjs'
import {
  FRONT_CAMERA,
  createWorkspace,
  expectViewportRenderedSoon,
  nonBackgroundRatio,
  openSceneFromInventory,
  primitiveObject,
  projectToPage,
  removeWorkspace,
  sceneFile,
  sceneInstance,
  startDev,
  writeObject,
  writeRawObject,
  writeScene,
  type DevServer,
  type Workspace,
} from './helpers/workspace'

// RF1: an instance whose object file is missing or invalid gets a per-instance error and a placeholder;
// the scene still opens and the other instances render.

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

test('a missing or invalid object shows a per-instance error and the other instance still renders', async ({ page }) => {
  test.setTimeout(90_000)
  await writeObject(ws, 'crate', primitiveObject('crate', 'Crate', 'box', [{ id: 'main', preset: 'toon', params: {} }]))
  await writeRawObject(ws, 'broken', { version: 2, id: 'broken', name: 'Broken', mesh: { kind: 'nope' } })
  await writeScene(
    ws,
    'errors',
    sceneFile('errors', 'Errors', [
      sceneInstance('good', 'crate', [-1.5, 0, 0]),
      sceneInstance('ghost', 'missing', [0, 0, 0]),
      sceneInstance('bad', 'broken', [1.5, 0, 0]),
    ]),
  )
  await page.goto(server.url)
  await openSceneFromInventory(page, 'Errors')
  await expect(page.getByTestId('scene-load-error')).toBeHidden()
  await expect(page.getByTestId('scene-error')).toBeHidden()
  await expectViewportRenderedSoon(page)

  // The good instance is drawn: the pixels around the crate are not background.
  const good = await projectToPage(page, FRONT_CAMERA, [-1.5, 0, 0])
  const crop = await page.screenshot({ clip: { x: good.x - 30, y: good.y - 30, width: 60, height: 60 } })
  expect(nonBackgroundRatio(PNG.sync.read(crop))).toBeGreaterThan(0.5)

  // Selecting the missing instance's placeholder shows `Missing object: <path>`.
  const ghost = await projectToPage(page, FRONT_CAMERA, [0, 0, 0])
  await page.mouse.click(ghost.x, ghost.y)
  await expect(page.getByTestId('instance-name')).toHaveText('ghost')
  await expect(page.getByTestId('instance-error')).toHaveText('Missing object: objects/missing.object.json')

  // The invalid object shows its schema message instead.
  const bad = await projectToPage(page, FRONT_CAMERA, [1.5, 0, 0])
  await page.mouse.click(bad.x, bad.y)
  await expect(page.getByTestId('instance-name')).toHaveText('bad')
  await expect(page.getByTestId('instance-error')).toContainText('objects/broken.object.json')
  await expect(page.getByTestId('instance-error')).not.toContainText('Missing object')

  // The good instance has no error.
  await page.mouse.click(good.x, good.y)
  await expect(page.getByTestId('instance-name')).toHaveText('good')
  await expect(page.getByTestId('instance-error')).toBeHidden()
})

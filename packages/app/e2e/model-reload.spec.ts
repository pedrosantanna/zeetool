import fs from 'node:fs/promises'
import path from 'node:path'
import { defaultObjectFile } from '../../engine/dist/index.js'
import { test } from './helpers/test'
import {
  createWorkspace,
  expectViewportChangedFrom,
  expectViewportRenderedSoon,
  openFromInventory,
  openSceneFromInventory,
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

// Editing a `*.model.js` module hot-reloads the object tab and scene tabs that show it: the app passes the
// module version to the Stage (`modelVersion`), which rebuilds model meshes loaded at another version.

let ws: Workspace
let server: DevServer

const moduleText = (color: string) =>
  `export default function build(kit) {\n  return kit.group([kit.block(1.2, 1.2, 1.2, '${color}', [0, 0, 0])]);\n}\n`

async function writeModule(color: string): Promise<void> {
  await fs.writeFile(path.join(ws.objects, 'crate.model.js'), moduleText(color))
}

test.beforeEach(async () => {
  ws = await createWorkspace()
  await writeModule('#ff4040')
  await writeObject(ws, 'crate', defaultObjectFile('crate', 'Crate', { kind: 'model', module: './crate.model.js' }))
  server = await startDev(ws)
})

test.afterEach(async () => {
  await server?.close()
  await removeWorkspace(ws)
})

test('editing a model module reloads the object tab and a scene tab', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto(server.url)
  await openFromInventory(page, 'Crate')
  await expectViewportRenderedSoon(page)
  let before = await screenshotPixels(page.getByTestId('viewport-canvas'))
  await writeModule('#40ff40')
  await expectViewportChangedFrom(page, before, 0.02)

  await writeScene(ws, 'shot', sceneFile('shot', 'Shot', [sceneInstance('crate-1', 'crate')]))
  await openSceneFromInventory(page, 'Shot')
  await expectViewportRenderedSoon(page)
  before = await screenshotPixels(page.getByTestId('viewport-canvas'))
  await writeModule('#4040ff')
  await expectViewportChangedFrom(page, before, 0.02)
})

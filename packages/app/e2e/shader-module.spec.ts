import { expect, test } from './helpers/test'
import {
  createWorkspace,
  expectViewportRenderedSoon,
  openFromInventory,
  primitiveObject,
  readExample,
  removeWorkspace,
  startDev,
  writeObject,
  writeShader,
  type DevServer,
  type Workspace,
  showMaterial,
} from './helpers/workspace'

// Review Focus 3: a broken custom shader module shows `Shader module failed`, the object keeps rendering
// with the default material, and fixing the file recovers without a page reload.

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

test('a custom module renders, a syntax error falls back with an error, and the fix recovers live', async ({ page }) => {
  const stripes = await readExample('shaders/stripes.tsl.js')
  const ref = await writeShader(ws, 'stripes.tsl.js', stripes)
  await writeObject(ws, 'striped', primitiveObject('striped', 'Striped', 'sphere', [{ id: 'stripes', module: ref, params: {} }]))

  await page.goto(server.url)
  await openFromInventory(page, 'Striped')
  await expectViewportRenderedSoon(page)
  await showMaterial(page)
  await expect(page.getByTestId('material-preset-custom')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('param-count')).toBeVisible()
  await expect(page.getByTestId('material-error')).toBeHidden()

  await writeShader(ws, 'stripes.tsl.js', 'export default function create( {\n')
  await expect(page.getByTestId('material-error')).toContainText('Shader module failed', { timeout: 5_000 })
  await expectViewportRenderedSoon(page)

  await writeShader(ws, 'stripes.tsl.js', stripes)
  await expect(page.getByTestId('material-error')).toBeHidden({ timeout: 3_000 })
  await expect(page.getByTestId('param-count')).toBeVisible()
  await expectViewportRenderedSoon(page)
})

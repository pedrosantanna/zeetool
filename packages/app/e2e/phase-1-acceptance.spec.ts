import { expect, test } from './helpers/test'
import {
  blurInputs,
  createWorkspace,
  expectViewportRenderedSoon,
  nonBackgroundRatio,
  materialPreset,
  openFromInventory,
  primitiveObject,
  readExample,
  readObject,
  readWorkspacePng,
  removeWorkspace,
  runCli,
  startDev,
  writeObject,
  writeRawObject,
  type DevServer,
  type Workspace,
  showMaterial,
} from './helpers/workspace'

// The Phase 1 gate as one named test: material edit → UI render saved → CLI render of the same object →
// undo restores the previous material → a CSG object renders.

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

test('Phase 1 acceptance: toon cube → UI render → CLI render → undo material → CSG renders', async ({ page }) => {
  test.setTimeout(180_000)
  const cubePath = await writeObject(ws, 'gate', primitiveObject('gate', 'Gate', 'box', [{ id: 'main', preset: 'pbr', params: {} }]))
  await page.goto(server.url)
  await openFromInventory(page, 'Gate')

  await showMaterial(page)
  await page.getByTestId('material-preset-toon').click()
  await expect.poll(async () => materialPreset(await readObject(ws, cubePath)), { timeout: 2_000 }).toBe('toon')

  await page.getByTestId('render-open').click()
  await expect(page.getByTestId('render-preset')).toContainText('Instagram post')
  await page.getByTestId('render-start').click()
  await expect(page.getByTestId('render-preview')).toBeVisible({ timeout: 30_000 })
  await page.getByTestId('render-save').click()
  await expect(page.getByTestId('render-saved')).toContainText('renders/gate-instagram-post.png')
  const ui = await readWorkspacePng(ws, 'renders/gate-instagram-post.png')
  expect([ui.width, ui.height]).toEqual([1080, 1080])
  expect(nonBackgroundRatio(ui)).toBeGreaterThan(0.02)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('render-start')).toBeHidden()

  const cli = await runCli(['render', 'gate', '--preset', 'app-icon'], ws.tmp)
  expect(cli.code, `stdout:\n${cli.stdout}\nstderr:\n${cli.stderr}`).toBe(0)
  const icon = await readWorkspacePng(ws, 'renders/gate-app-icon.png')
  expect([icon.width, icon.height]).toEqual([1024, 1024])

  await blurInputs(page)
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(async () => materialPreset(await readObject(ws, cubePath)), { timeout: 2_000 }).toBe('pbr')
  await expect(page.getByTestId('material-preset-pbr')).toHaveAttribute('aria-pressed', 'true')

  await writeRawObject(ws, 'csg-bracket', JSON.parse(await readExample('objects/csg-bracket.object.json')))
  await openFromInventory(page, 'CSG Bracket')
  await expectViewportRenderedSoon(page)
  await expect(page.getByTestId('object-warnings')).toBeHidden()
})
